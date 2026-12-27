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

  get reusable() { return this.valid; }
  get fullMap() { return this.boundary.visible; }

  // At walking speed the light grid typically scrolls on every refresh.
  // Wait for a repeated projection before paying to retain a 2048² image.
  prepare(sun: THREE.DirectionalLight) {
    const shadow = sun.shadow;
    const stable = this.source === shadow && this.matrix.equals(shadow.matrix);
    if (!stable) this.invalidate();
    this.source = shadow;
    this.matrix.copy(shadow.matrix);
    const map = shadow.map;
    const eligible = stable && !this.failed && map?.depthTexture?.type === THREE.UnsignedIntType &&
      map.depthTexture.format === THREE.DepthFormat && !map.samples &&
      map.width === shadow.mapSize.x && map.height === shadow.mapSize.y;
    if (!eligible || map !== this.lastMap) this.invalidate();
    this.lastMap = map;
    this.boundary.visible = !!eligible;
    this.trees.visible = !this.valid;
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
      if (this.trees.visible) {
        renderer.initRenderTarget(this.saved);
        renderer.copyTextureToTexture(depth, cached);
        this.valid = true;
      } else {
        renderer.copyTextureToTexture(cached, depth);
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
