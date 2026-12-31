import * as T from "three";

// Point lights normally specialize every lit material for their exact count.
// Changing the count recompiles even distant leaves and ground. Keep small,
// moving, non-shadowing lights in a uniform loop and let Three handle shadows,
// unlimited lights and any overflow. The outdoor antenna is always a native
// point light, so Three supplies PointLight and getPointLightInfo.
const CAPACITY = 16;
const fields = `
uniform int siteCount;
uniform vec4 sitePosition[${CAPACITY}];
uniform vec4 sitePower[${CAPACITY}];
`;
const irradiance = `
#if NUM_POINT_LIGHTS > 0 && defined( RE_Direct )
  for (int s = 0; s < siteCount; ++s) {
    vec4 posRange = sitePosition[s];
    vec3 delta = posRange.xyz - geometryPosition;
    if (dot(delta, delta) < posRange.w * posRange.w) {
      vec4 power = sitePower[s];
      PointLight lamp = PointLight(posRange.xyz, power.rgb, posRange.w, power.w);
      getPointLightInfo(lamp, geometryPosition, directLight);
      RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    }
  }
#endif
`;

// Three uploads pure uniform arrays on every material change, even if the
// shader loop has no iterations. Share prefix views across all cameras and
// only submit the vec4s that the current view can read.
function lightArray() {
  const data = new Float32Array(CAPACITY * 4);
  const views = Array.from({ length: CAPACITY + 1 }, (_, n) => data.subarray(0, n * 4));
  const uniform = { value: views[0]!, needsUpdate: false };
  return {
    data, uniform,
    select(count: number) {
      uniform.value = views[count]!;
      uniform.needsUpdate = count > 0;
    },
  };
}

export class SiteLights {
  readonly siteCount = { value: 0 };
  private positions = lightArray();
  private powers = lightArray();
  readonly sitePosition = this.positions.uniform;
  readonly sitePower = this.powers.uniform;
  private sources = new Set<T.PointLight>();
  enabled = true;
  private clip = new T.Matrix4();
  private view = new T.Frustum();
  private bounds = new T.Sphere();

  add(light: T.PointLight) {
    if (!this.enabled || light.layers.mask !== 1 || light.distance <= 0 || light.castShadow) return;
    this.sources.add(light);
    light.layers.disableAll();
  }

  remove(light: T.PointLight) {
    if (this.sources.delete(light)) light.layers.enable(0);
  }

  private select(count: number) {
    // Always upload the count, including zero after a lit view.
    this.siteCount.value = count;
    this.positions.select(count);
    this.powers.select(count);
  }

  clear() {
    this.select(0);
  }

  // This runs per camera, including the river mirror and the farmhouse
  // windows. Never cull by distance to the player or to the lamp's centre.
  prepare(scene: T.Scene, camera: T.Camera) {
    if (!this.sources.size) return this.clear();
    let count = 0;
    this.view.setFromProjectionMatrix(this.clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    next: for (const light of this.sources) {
      light.layers.disableAll();
      if (light.intensity === 0) continue;
      for (let node: T.Object3D | null = light; node !== scene; node = node.parent) {
        if (!node?.visible) continue next;
      }
      const p = this.bounds.center.setFromMatrixPosition(light.matrixWorld);
      this.bounds.radius = light.distance;
      if (!this.view.intersectsSphere(this.bounds)) continue;
      if (count === CAPACITY) {
        light.layers.enable(0);
        continue;
      }
      const index = count++ * 4;
      p.applyMatrix4(camera.matrixWorldInverse).toArray(this.positions.data, index);
      this.positions.data[index+3] = light.distance;
      const power = this.powers.data;
      power[index] = light.color.r * light.intensity;
      power[index+1] = light.color.g * light.intensity;
      power[index+2] = light.color.b * light.intensity;
      power[index+3] = light.decay;
    }
    this.select(count);
  }
}

const banks = new WeakMap<T.WebGLRenderer, SiteLights>();
const ready = new WeakSet<T.Material>();

function prepareMaterial(mat: T.Material) {
  if (ready.has(mat)) return;
  ready.add(mat);
  if (!(mat instanceof T.MeshStandardMaterial || mat instanceof T.MeshLambertMaterial ||
        mat instanceof T.MeshPhongMaterial || mat instanceof T.MeshToonMaterial)) return;
  const previous = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  if (key.endsWith("-site-lights")) return; // inherited with the compile hook
  mat.customProgramCacheKey = () => key + "-site-lights";
  mat.onBeforeCompile = function(shader, renderer) {
    previous.call(this, shader, renderer);
    const bank = banks.get(renderer);
    const end = "#include <lights_fragment_end>";
    // Tinted wood and cloth can inherit the source material’s compile hook.
    if (!bank || shader.uniforms.siteCount || !shader.fragmentShader.includes(end)) return;
    shader.uniforms.siteCount = bank.siteCount;
    shader.uniforms.sitePosition = bank.sitePosition;
    shader.uniforms.sitePower = bank.sitePower;
    shader.fragmentShader = fields + shader.fragmentShader.replace(end, irradiance + end);
  };
  mat.needsUpdate = true;
}

// Keep this renderer-local. Cover both prewarming and meshes streamed in
// later, without walking the scene on every frame or modifying ShaderChunk.
export function installSiteLights(renderer: T.WebGLRenderer, scene: T.Scene, bank: SiteLights) {
  // Reserve room for the original materials on small WebGL2 devices.
  // Leave native point lighting and shader preparation intact there.
  if (renderer.capabilities.maxFragmentUniforms < 256) {
    bank.enabled = false;
    return;
  }
  banks.set(renderer, bank);
  const prepare = renderer.compile, draw = renderer.renderBufferDirect;
  renderer.compile = function(root, camera, target) {
    if ((target ?? root) === scene) root.traverse(o => {
      const mat = (o as T.Mesh).material;
      if (Array.isArray(mat)) mat.forEach(prepareMaterial);
      else if (mat) prepareMaterial(mat);
    });
    return prepare.call(this, root, camera, target);
  };
  renderer.renderBufferDirect = function(camera, world, geometry, material, object, group) {
    if (world === scene) prepareMaterial(material);
    draw.call(this, camera, world, geometry, material, object, group);
  };
  const before = scene.onBeforeRender, after = scene.onAfterRender;
  scene.onBeforeRender = function(...args) {
    before.apply(this, args);
    bank.prepare(scene, args[2]);
  };
  scene.onAfterRender = function(...args) {
    bank.clear();
    after.apply(this, args);
  };
}
