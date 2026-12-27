import * as THREE from "three";

// Draw just the static tree depth meshes first in the sun's shadow pass.
// The ordinary scene follows, so the player, fauna and all animated shadows
// still depth-test against those same leaves on every shadow refresh.
export class ForestDepth {
  readonly root = new THREE.Group();
  readonly trees = new THREE.Group();
  private boundary = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
  private saved?: THREE.WebGLRenderTarget;
  private matrix = new THREE.Matrix4();
  private region = new THREE.Box2();
  private destination = new THREE.Vector2();
  private dx = 0;
  private dy = 0;
  private scaleX = 0;
  private scaleY = 0;
  private source: THREE.DirectionalLightShadow | undefined;
  private lastMap: THREE.DirectionalLightShadow["map"] = null;
  private valid = false;
  private failed = false;

  constructor(layer: number) {
    // A zero-vertex marker runs the copy between static and dynamic casters.
    const marker = this.boundary;
    marker.layers.set(layer);
    marker.frustumCulled = false;
    marker.castShadow = true;
    marker.geometry.setAttribute("position", new THREE.Float32BufferAttribute([], 3));
    marker.onBeforeShadow = (renderer, _object, _camera, shadowCamera) => {
      const map = renderer.getRenderTarget();
      if (!this.source || shadowCamera !== this.source.camera || map !== this.source.map || !map?.depthTexture) return;
      this.transfer(renderer, map, map.depthTexture);
    };
    this.root.name = "Forest shadow depth";
    this.root.add(this.trees, marker);
    this.root.visible = false;
    marker.visible = false;
  }

  invalidate = () => {
    this.valid = false;
    this.trees.visible = true;
  };

  releaseTarget() {
    this.saved?.dispose();
    this.saved = undefined;
    this.invalidate();
  }

  get reusable() { return this.valid; }
  get fullMap() { return this.boundary.visible; }

  // Only an integral translation in the light's image plane preserves
  // both depth and the PCF sample grid. Always measure from the original
  // capture, never from a shifted copy that might contain moving actors.
  private align(shadow: THREE.DirectionalLightShadow) {
    const a = this.matrix.elements, b = shadow.matrix.elements;
    for (let i = 0; i < 16; i++) {
      if (i !== 12 && i !== 13 && Math.abs(a[i]! - b[i]!) > 1e-12) return false;
    }
    const { x: w, y: h } = shadow.mapSize;
    const tx = (b[12] - a[12]) * w, ty = (b[13] - a[13]) * h;
    const dx = Math.round(tx), dy = Math.round(ty);
    if (Math.abs(tx - dx) > 1e-6 || Math.abs(ty - dy) > 1e-6 ||
        Math.abs(dx) > w / 8 || Math.abs(dy) > h / 8) return false;
    this.dx = dx;
    this.dy = dy;
    this.region.min.set(Math.max(0, -dx), Math.max(0, -dy));
    this.region.max.set(w - Math.max(dx, 0), h - Math.max(dy, 0));
    this.destination.set(Math.max(0, dx), Math.max(0, dy));
    return true;
  }

  // Only trees reaching a newly exposed strip need to be drawn. Project
  // the conservative world sphere into the saved map's normalised UVs.
  reachesEdge(sphere: THREE.Sphere) {
    const { x, y, z } = sphere.center, m = this.matrix.elements;
    if (this.dx) {
      const u = x*m[0] + y*m[4] + z*m[8] + m[12];
      if ((this.dx > 0 ? u : 1 - u) <= sphere.radius * this.scaleX) return true;
    }
    if (this.dy) {
      const v = x*m[1] + y*m[5] + z*m[9] + m[13];
      if ((this.dy > 0 ? v : 1 - v) <= sphere.radius * this.scaleY) return true;
    }
    return false;
  }

  prepare(sun: THREE.DirectionalLight) {
    const shadow = sun.shadow;
    const stable = this.source === shadow && this.align(shadow);
    const map = shadow.map;
    const eligible = stable && !this.failed && map?.depthTexture?.type === THREE.UnsignedIntType &&
      map.depthTexture.format === THREE.DepthFormat && !map.samples &&
      map.width === shadow.mapSize.x && map.height === shadow.mapSize.y;
    if (!eligible || map !== this.lastMap) this.invalidate();
    this.source = shadow;
    if (!this.valid) this.matrix.copy(shadow.matrix);
    this.lastMap = map;
    this.boundary.visible = !!eligible;
    this.trees.visible = !this.valid || !!(this.dx || this.dy);
  }

  private transfer(renderer: THREE.WebGLRenderer, map: THREE.WebGLRenderTarget, depth: THREE.DepthTexture) {
    try {
      if (!this.saved || this.saved.width !== map.width || this.saved.height !== map.height) {
        this.saved?.dispose();
        this.saved = new THREE.WebGLRenderTarget(map.width, map.height, {
          format: THREE.RedFormat,
          depthTexture: new THREE.DepthTexture(map.width, map.height, THREE.UnsignedIntType),
        });
      }
      const cached = this.saved.depthTexture!;
      if (!this.valid) {
        renderer.initRenderTarget(this.saved);
        renderer.copyTextureToTexture(depth, cached);
        const m = this.matrix.copy(this.source!.matrix).elements;
        this.scaleX = Math.hypot(m[0], m[4], m[8]);
        this.scaleY = Math.hypot(m[1], m[5], m[9]);
        this.align(this.source!);
        this.valid = true;
      } else {
        // Edge casters have already written the strips. Overwrite just
        // the overlap, then let the ordinary scene draw dynamic depth.
        renderer.copyTextureToTexture(cached, depth, this.region, this.destination);
      }
    } catch {
      this.failed = true;
      this.invalidate();
      this.boundary.visible = false;
    } finally {
      // WebGLRenderer's depth blit releases both framebuffer bindings.
      renderer.setRenderTarget(map);
    }
  }

  dispose() {
    this.saved?.dispose();
    for (const mesh of this.trees.children) (mesh as THREE.InstancedMesh).dispose();
    this.trees.clear();
    this.boundary.geometry.dispose();
    this.boundary.material.dispose();
    this.root.removeFromParent();
  }
}
