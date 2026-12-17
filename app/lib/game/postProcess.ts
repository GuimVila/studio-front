// Post-processing for the realistic style: ambient occlusion (GTAO), a little bloom, colour grading
// and a soft vignette, plus SMAA antialiasing. It all comes with three.js (examples/jsm), no new dependencies.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js";

const Grading = {
  uniforms: { tDiffuse: { value: null }, uContrast: { value: 1.06 }, uSat: { value: 1.08 }, uWarm: { value: 0.025 }, uVignette: { value: 0.28 } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uContrast, uSat, uWarm, uVignette; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec3 col = c.rgb;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSat);
      col = (col - 0.5) * uContrast + 0.5;
      col += vec3(uWarm, uWarm * 0.4, -uWarm);
      float d = distance(vUv, vec2(0.5));
      col *= 1.0 - uVignette * smoothstep(0.45, 0.85, d);
      gl_FragColor = vec4(col, c.a);
    }`,
};

export type PostProcess = { render: () => void; size: (w: number, h: number) => void; passes: Record<string, { enabled: boolean }> };

export function createPostProcess(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, w: number, h: number): PostProcess {
  // the scene is drawn with 4 samples per pixel (MSAA): smooth edges on thin things too (leaves, grass, hair),
  // which SMAA alone can't fix because they are thinner than a pixel
  const pr = renderer.getPixelRatio();
  const target = new THREE.WebGLRenderTarget(Math.round(w * pr), Math.round(h * pr), { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  // ambient occlusion at half resolution: it is soft anyway, and full resolution costs four times as much
  const ao = new GTAOPass(scene, camera, Math.round(w / 2), Math.round(h / 2));
  ao.blendIntensity = 0.85;
  ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1, scale: 1, samples: 8 });
  composer.addPass(ao);
  // ambient occlusion draws normals without transparency: the pictures of distant trees would show up
  // as rectangles. They are hidden during this pass (objects flagged with userData.noAO).
  let noAO: THREE.Object3D[] = [], latest = -1e9;
  const renderAO = ao.render.bind(ao);
  ao.render = (...args: Parameters<typeof ao.render>) => {
    const tNow = performance.now();
    if (tNow - latest > 2000) { latest = tNow; noAO = []; scene.traverse((o) => { if (o.userData.noAO) noAO.push(o); }); }
    const before = noAO.map((o) => o.visible);
    for (const o of noAO) o.visible = false;
    // the shadows were already drawn this frame by the first pass: don't draw them again
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderAO(...args);
    renderer.shadowMap.autoUpdate = shadows;
    noAO.forEach((o, i) => (o.visible = before[i]!));
  };
  const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.16, 0.5, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass()); // tone mapping and sRGB
  composer.addPass(new ShaderPass(Grading));
  const smaa = new SMAAPass();
  composer.addPass(smaa);
  return {
    render: () => composer.render(),
    size: (w2, h2) => { composer.setSize(w2, h2); ao.setSize(Math.round(w2 / 2), Math.round(h2 / 2)); },
    passes: { ao, bloom, smaa },
  };
}
