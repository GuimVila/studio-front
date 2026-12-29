import * as THREE from "three";

// WebGLShadowMap substitutes a depth material at draw time. Compiling the
// visible materials alone misses these programs until a new caster enters
// the moving sun frustum. Only describe the attributes, never draw or upload.
export function shadowWarmup() {
  const stage = new THREE.Scene();
  const surface = new THREE.PlaneGeometry();
  const bare = new THREE.BufferGeometry();
  bare.setAttribute("position", new THREE.Float32BufferAttribute([], 3));
  const map = new THREE.Texture();
  const leaves = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, map, alphaTest: .5 });
  const solid = new THREE.MeshDepthMaterial({ side: THREE.BackSide });
  // Three includes the presence of normals in the program key, even for
  // depth-only geometry. Both variants occur on the path from the village.
  const positions = new THREE.MeshDepthMaterial({ side: THREE.BackSide });
  // Untextured two-sided casters have a different program from both
  // cutouts and solid back faces. Cover indexed surfaces and bare positions.
  const twoSided = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  const twoSidedPositions = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  const rock = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, map });
  const rocks = new THREE.InstancedMesh(surface, rock, 1);
  // A single mapped, double-sided caster needs neither USE_INSTANCING
  // (rocks) nor USE_ALPHATEST (leaves). Keep its program alive separately.
  const mapped = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, map });
  stage.add(new THREE.Mesh(surface, leaves), new THREE.Mesh(surface, solid), new THREE.Mesh(bare, positions), rocks);

  stage.add(new THREE.Mesh(surface, twoSided), new THREE.Mesh(bare, twoSidedPositions),
    new THREE.Mesh(surface, mapped));

  return {
    prepare(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
      // The shadow pass sees the current light counts but no fog/environment.
      // compileAsync collects lights synchronously. Borrow them only for that
      // traversal, keeping their parents and the live scene completely intact.
      const count = stage.children.length;
      try {
        scene.traverseVisible(object => {
          if (object instanceof THREE.Light) stage.children.push(object);
        });
        return renderer.compileAsync(stage, camera);
      } finally {
        stage.children.length = count;
      }
    },
    dispose() {
      // Retain a reference to each warmed program until the game closes.
      for (const material of [leaves, solid, positions, rock, twoSided, twoSidedPositions, mapped]) material.dispose();
      rocks.dispose();
      surface.dispose();
      bare.dispose();
      map.dispose();
    },
  };
}
