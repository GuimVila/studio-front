import * as THREE from "three";

// Largest signed plane distance among the eight corners of a transformed
// local box. Choose the supporting corner in local space, with 2 cm of slack.
export function touchesPlane(box: THREE.Box3, matrix: THREE.Matrix4, plane: THREE.Plane) {
  const e = matrix.elements;
  const { x, y, z } = plane.normal;
  const a = x*e[0] + y*e[1] + z*e[2];
  const b = x*e[4] + y*e[5] + z*e[6];
  const c = x*e[8] + y*e[9] + z*e[10];
  const offset = x*e[12] + y*e[13] + z*e[14] + plane.constant;
  return offset + a*(a < 0 ? box.min.x : box.max.x) + b*(b < 0 ? box.min.y : box.max.y)
    + c*(c < 0 ? box.min.z : box.max.z) >= -.02;
}

function strip(plane: THREE.Plane, sphere: THREE.Sphere, box?: THREE.Box3, world?: THREE.Matrix4) {
  return plane.distanceToPoint(sphere.center) >= -sphere.radius &&
    (!box || !world || touchesPlane(box, world, plane));
}

// Draw fixed trees and architecture first in the sun's shadow pass.
// The ordinary scene follows, so the player, fauna and all animated shadows
// still depth-test against those same leaves on every shadow refresh.
export class ForestDepth {
  readonly root = new THREE.Group();
  readonly trees = new THREE.Group();
  private fixed = new THREE.Group();
  private buildings: { group: THREE.Group; visible: () => boolean; sources: THREE.Mesh[] }[] = [];
  private boundary = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
  private saved?: THREE.WebGLRenderTarget;
  // The overlap is copied from the original capture, even after several scrolls.
  readonly savedView = new THREE.Frustum();
  private matrix = new THREE.Matrix4();
  private region = new THREE.Box2();
  private destination = new THREE.Vector2();
  private dx = 0;
  private dy = 0;
  private edgeX = new THREE.Plane();
  private edgeY = new THREE.Plane();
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
    this.trees.visible = this.fixed.visible = true;
  };

  // Only for immobile, opaque meshes. Keep the originals in the scene for
  // colour and reflections. A light-only proxy shares their buffers and the
  // exact world transform. A moving bell or alpha mask stays in the live pass.
  addBuildings(meshes: THREE.Mesh[], visible: () => boolean) {
    const group = new THREE.Group(), sources: THREE.Mesh[] = [];
    for (const mesh of meshes) {
      const m = mesh.material;
      if (!mesh.castShadow || !mesh.visible || mesh.customDepthMaterial ||
          Array.isArray(m) || !m.visible || m.transparent || m.alphaTest || m.alphaToCoverage ||
          ("displacementMap" in m && m.displacementMap) || "isInstancedMesh" in mesh ||
          "isSkinnedMesh" in mesh || mesh.morphTargetInfluences) continue;
      // Newly merged meshes have local updates disabled and may never
      // have inherited the farm's translation before the first render.
      mesh.matrixWorldNeedsUpdate = true;
      mesh.updateWorldMatrix(true, false);
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const bounds = mesh.geometry.boundingBox!;
      const sphere = mesh.geometry.boundingSphere!.clone().applyMatrix4(mesh.matrixWorld);
      sphere.radius += .02;
      const caster = new THREE.Mesh(mesh.geometry, m);
      caster.matrixAutoUpdate = false;
      caster.matrix.copy(mesh.matrixWorld);
      caster.matrixWorldNeedsUpdate = true;
      caster.layers.mask = this.boundary.layers.mask;
      caster.castShadow = true;
      caster.intersectsFrustum = view => (!this.valid || this.reachesEdge(sphere, bounds, caster.matrix)) && view.intersectsSphere(sphere);
      group.add(caster);
      sources.push(mesh);
      mesh.castShadow = false;
    }
    if (!sources.length) return;
    if (!this.fixed.parent) {
      this.fixed.name = "Building shadow depth";
      this.root.remove(this.boundary);
      this.root.add(this.fixed, this.boundary);
    }
    group.visible = visible();
    this.fixed.add(group);
    this.buildings.push({ group, visible, sources });
    this.invalidate();
  }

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
    // A positive displacement opens the strip below UV 0 in the saved
    // map. A negative displacement opens it above UV 1. Point each plane
    // towards the newly visible strip, in world metres.
    if (dx) {
      const k = dx > 0 ? -1 : 1;
      this.edgeX.setComponents(k*a[0], k*a[4], k*a[8], k*a[12] - (dx < 0 ? 1 : 0)).normalize();
    }
    if (dy) {
      const k = dy > 0 ? -1 : 1;
      this.edgeY.setComponents(k*a[1], k*a[5], k*a[9], k*a[13] - (dy < 0 ? 1 : 0)).normalize();
    }
    this.dx = dx;
    this.dy = dy;
    this.region.min.set(Math.max(0, -dx), Math.max(0, -dy));
    this.region.max.set(w - Math.max(dx, 0), h - Math.max(dy, 0));
    this.destination.set(Math.max(0, dx), Math.max(0, dy));
    return true;
  }

  // The sphere is cheap but reaches far beyond a tall tree or a long
  // building. Refine borderline cases with the original oriented box.
  reachesEdge(sphere: THREE.Sphere, box?: THREE.Box3, world?: THREE.Matrix4) {
    return (!!this.dx && strip(this.edgeX, sphere, box, world)) ||
           (!!this.dy && strip(this.edgeY, sphere, box, world));
  }

  prepare(sun: THREE.DirectionalLight) {
    const shadow = sun.shadow;
    for (const entry of this.buildings) {
      const visible = entry.visible();
      if (visible !== entry.group.visible) {
        entry.group.visible = visible;
        this.invalidate();
      }
    }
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
    this.trees.visible = this.fixed.visible = !this.valid || !!(this.dx || this.dy);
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
        this.matrix.copy(this.source!.matrix);
        this.savedView.copy(this.source!.getFrustum());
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
    for (const entry of this.buildings) for (const mesh of entry.sources) mesh.castShadow = true;
    this.buildings.length = 0;
    this.fixed.clear();
    for (const mesh of this.trees.children) (mesh as THREE.InstancedMesh).dispose();
    this.trees.clear();
    this.boundary.geometry.dispose();
    this.boundary.material.dispose();
    this.root.removeFromParent();
  }
}
