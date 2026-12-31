// Post-processing for the realistic style: antialiasing (several samples per pixel), a little bloom, colour grading
// and a soft vignette. Contact shading uses the existing depth buffer, without a second geometry pass.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { fruitBushWarmup } from "./fruitBushes";
import { animalCoatWarmup } from "./world3d";
import { shadowWarmup } from "./shadowWarmup";
import { configureSceneBuffer } from "./sceneColor";
import type { TemporalPreview } from "./temporalPreview";
import { BloomField } from "./bloomField";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { SunHaze } from "./sunHaze";

// the grading goes in the same pass as tone mapping: one full-screen pass instead of two
// Approximate the horizon on opposite sides of the pixel. Planar slopes cancel out,
// and samples past a silhouette are rejected instead of leaving a halo.
const DEPTH = `
uniform highp sampler2D tSceneZ;
uniform vec2 uClip;
uniform vec2 uPixel;
uniform float uFocal;
uniform bool uDetail;
uniform vec3 uRadiance;
uniform sampler2D uScattering, uBloom;
float viewZ(vec2 uv) {
  float d = texture2D(tSceneZ, uv).x;
  return uClip.x*uClip.y / (uClip.y - d * (uClip.y - uClip.x));
}
float obscurance(vec2 uv, float z) {
  vec2 dir = vec2(.92388,.38268);
  float sum = 0., edge = 0.;
  float screenScale = uFocal / z;
  for (int i=0; i<6; i++) {
    float px = clamp((.05+.060*float(i))*screenScale, 1.5, 33.);
    vec2 stepUV = dir * uPixel * px;
    vec2 delta = z - vec2(viewZ(uv + stepUV), viewZ(uv - stepUV));
    // Both samples share one projected radius. Work in radius units for
    // both the slope and the break test, keeping the falloff in metres.
    vec2 rise = delta * (screenScale / px);
    vec2 slopes = rise * inversesqrt(1. + rise*rise);
    float weight = 1.-smoothstep(.42,1.30,max(abs(delta.x),abs(delta.y)));
    // A continuous fold in a 2 m terrain cell bends the horizon too.
    // Require one pair with both a depth break relative to its footprint
    // and an angular break (grazing slopes can have large depth deltas).
    // A silhouette falling away on another axis is also evidence of a
    // separate object. It never adds shade by itself.
    float bend = slopes.x + slopes.y;
    float stepUp = min(rise.x + rise.y, 3.8*bend);
    edge = max(edge, max(stepUp, -12.*bend));
    sum += max(0.,bend-.055)*weight;
    dir = mat2(.5,.866025,-.866025,.5)*dir;
  }
  // Keep the full set of directions at a contact and the original cap.
  return min(.49, sum*.145*smoothstep(2.15,3.8,edge));
}`;

// Keep the fine grain of wood and leaves even after the bright parts bloom.
const GRADING = `
  {
    vec3 col = gl_FragColor.rgb;
    if (uDetail && path < 54.) col *= 1.0 - obscurance(vUv,path)*(1.0-smoothstep(22.,54.,path));
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    // Retain warm highlights and cool the low midtones without clipping black.
    col = mix(vec3(l), col, 1.014);
    col += (.22 * (l - .41)) * col * (1. - col);
    col = mix(col, col * vec3(0.88, 0.98, 1.12), (1.0 - smoothstep(0.0, 0.4, l)) * 0.5); // shade leans cool and green
    col += vec3(.014,.004,-.012)*smoothstep(.38,.76,l)*(1.-col);
    col *= 1.0 - 0.19 * smoothstep(0.45, 0.85, distance(vUv, vec2(0.5)));
    gl_FragColor = vec4(max(col, vec3(0.0)), 1.0); // opaque: the half-transparent leaf edges let the page show through as white dots
  }
}`;

export type PostProcess = {
  render: () => void;
  dispose: () => void;
  releaseTargets: () => void;
  size: (w: number, h: number) => void;
  quality: (pixels: number, samples: number, bloom: boolean, compact?: boolean, temporal?: boolean) => void;
  sunlight: (light: THREE.DirectionalLight, density: number) => void;
  prepare: (batch?: THREE.InstancedMesh, inMenu?: () => boolean) => Promise<void>;
};

export function createPostProcess(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, w: number, h: number, preview?: TemporalPreview): PostProcess {
  const pr = renderer.getPixelRatio();
  // 4 samples per pixel (MSAA): smooth edges on thin things too (leaves, grass, hair)
  const target = new THREE.WebGLRenderTarget(Math.round(w * pr), Math.round(h * pr), { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  // only the first pass has edges to smooth: the second buffer holds finished images
  composer.renderTarget1.samples = 0;
  const depth = new THREE.DepthTexture(target.width, target.height, THREE.UnsignedIntType);
  const sceneBuffer = composer.renderTarget2;
  composer.addPass(preview ?? new RenderPass(scene, camera));
  const rays = new SunHaze(camera, depth);
  rays.enabled = false;
  composer.addPass(rays);
  let raysAllowed = true;
  const bloom = new BloomField(new THREE.Vector2(w / 2, h / 2), 0.073, 0.33, 1.34);
  composer.addPass(bloom);
  const output = new OutputPass();
  const material = (output as unknown as { material: THREE.RawShaderMaterial }).material;
  material.depthTest = material.depthWrite = false;
  const pixel = new THREE.Vector2();
  const focal = { value: 1 }, detail = { value: false };
  Object.assign(material.uniforms, {
    uBloom: { value: bloom.texture }, uScattering: { value: rays.texture }, uRadiance: { value: rays.radiance },
    tSceneZ: { value: depth }, uPixel: { value: pixel }, uFocal: focal,
    uDetail: detail, uClip: { value: new THREE.Vector2(camera.near, camera.far) },
  });
  material.fragmentShader = material.fragmentShader
    .replace("void main()", DEPTH + "\nvoid main()")
    .replace("// tone mapping", `
      float path = 0.;
      if (uDetail) {
        gl_FragColor.rgb += texture2D(uBloom, vUv).rgb;
        path = viewZ(vUv);
        vec4 field = texture2D(uScattering, vUv);
        // Modulate the returned light by the receiver and favour shade.
        if (path < 35.) {
          vec3 receiver = sqrt(clamp(gl_FragColor.rgb, 0., 1.));
          gl_FragColor.rgb += field.rgb * receiver * (.67 - .45 * receiver) * (1. - smoothstep(25.,35.,path));
        }
        gl_FragColor.rgb += uRadiance * field.a * (1. - exp(-.058 * min(32.,path)));
      }`)
    .replace(/\}\s*$/, GRADING);
  output.needsSwap = false; // it is the last one: the scene is always drawn into the same buffer
  composer.addPass(output);
  if (preview) {
    // Capture the graded input at the same precision as the output canvas.
    composer.renderTarget1.texture.type = THREE.UnsignedByteType;
    composer.renderTarget1.depthBuffer = false;
    preview.init(output);
  }
  let bushes: ReturnType<typeof fruitBushWarmup> | undefined;
  let coats: ReturnType<typeof animalCoatWarmup> | undefined;
  let shadows: ReturnType<typeof shadowWarmup> | undefined;
  let loading = true, disposed = false;
  return {
    render: () => {
      loading = false;
      // Always start on the multisampled scene buffer with its attached depth.
      composer.readBuffer = sceneBuffer;
      composer.writeBuffer = composer.renderTarget1;
      pixel.set(1/sceneBuffer.width, 1/sceneBuffer.height);
      focal.value = .5 * sceneBuffer.height * camera.projectionMatrix.elements[5]!;
      // RenderPass explicitly clears the scene. The remaining passes
      // overwrite every pixel of their targets, including the final canvas.
      const clear = renderer.autoClear;
      renderer.autoClear = false;
      try { if (preview?.active) preview.draw(renderer,composer); else composer.render(); }
      finally { renderer.autoClear = clear; }
    },
    releaseTargets: () => {
      preview?.release();
      composer.renderTarget1.dispose();
      composer.renderTarget2.dispose();
      bloom.renderTargetBright.dispose();
      for (const target of bloom.renderTargetsHorizontal) target.dispose();
      for (const target of bloom.renderTargetsVertical) target.dispose();
      rays.texture.renderTarget?.dispose();
    },
    dispose: () => {
      disposed = true;
      shadows?.dispose();
      coats?.dispose();
      bushes?.dispose();
      loading = false;
      // The scene target owns its depth attachment while detail is enabled.
      if (!sceneBuffer.depthTexture) depth.dispose();
      preview?.dispose();
      bloom.dispose(); rays.dispose(); output.dispose(); composer.dispose();
    },
    sunlight: (light, density) => {
      rays.enabled = raysAllowed;
      rays.light(light, rays.enabled ? density : 0);
    },
    size: (w2, h2) => composer.setSize(w2, h2),
    // compiles every shader without stopping the page, for the buffer the scene is really drawn into
    prepare: async (batch, inMenu) => {
      if (disposed) return;
      const previous = renderer.getRenderTarget();
      const first = batch ? (renderer.info.programs?.length ?? 0) : 0;
      let ready;
      try {
        renderer.setRenderTarget(composer.renderTarget2);
        const world = renderer.compileAsync(batch ?? scene, camera, scene);
        if (batch) ready = world;
        else {
          coats ??= animalCoatWarmup();
          bushes ??= fruitBushWarmup();
          const berries = renderer.compileAsync(bushes.stage, camera, scene);
          const fur = renderer.compileAsync(coats.stage, camera, scene);
          if (renderer.shadowMap.enabled) shadows ??= shadowWarmup();
          ready = Promise.all([world, fur, berries, shadows?.prepare(renderer, scene, camera)]);
        }
      } finally {
        renderer.setRenderTarget(previous);
      }
      const programs = renderer.info.programs?.slice(first) ?? [];
      await ready;
      const canUpload = () => !disposed && (loading || inMenu?.()) && (!batch || !!batch.parent);
      // Even a linked program queries its uniforms and vertex attributes
      // lazily. Resolve them before the GPU has a queue of gameplay frames
      // to flush. Yield to the loading screen and respect the startup timeout.
      let until = performance.now() + 5;
      for (const program of programs) {
        if (!canUpload()) return;
        if (program.usedTimes > 0) program.getUniforms();
        if (performance.now() >= until) {
          await new Promise(resolve => setTimeout(resolve, 0));
          until = performance.now() + 5;
        }
      }
      if (!batch && bushes) {
        for (const map of bushes.maps) {
          if (!canUpload()) return;
          renderer.initTexture(map);
        }
      }
      if (batch && batch.material instanceof THREE.MeshStandardMaterial) {
        const m = batch.material;
        // GLTF may use one packed image for AO, roughness and metalness.
        // Never initiate a synchronous upload on a gameplay frame here.
        for (const map of new Set([m.map, m.normalMap, m.aoMap, m.metalnessMap, m.roughnessMap])) {
          if (!canUpload()) return;
          if (!map) continue;
          renderer.initTexture(map);
          if (performance.now() >= until) {
            await new Promise(resolve => setTimeout(resolve, 0));
            until = performance.now() + 5;
          }
        }
      }
    },
    quality: (pixels, samples, withBloom, compact = false, temporal = false) => {
      const sceneDepth = withBloom ? depth : null;
      if (preview) {
        preview.active = temporal && withBloom && samples === 4 && !compact;
        composer.renderToScreen = !preview.active;
        preview.release();
      }
      configureSceneBuffer(sceneBuffer, preview?.active ? preview.samples : samples, sceneDepth, compact);
      material.uniforms.tSceneZ!.value = sceneDepth;
      detail.value = withBloom;
      bloom.enabled = withBloom;
      raysAllowed = withBloom; // the weaker levels go without the shafts too
      composer.setPixelRatio(preview?.active ? Math.min(1,pixels) : pixels);
    },
  };
}
