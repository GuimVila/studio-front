// Post-processing for the realistic style: antialiasing (several samples per pixel), a little bloom, colour grading
// and a soft vignette. There is no ambient occlusion: it drew the whole world a second time every frame.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";

// shafts of sunlight: the bright sky near the sun is smeared away from it, so trunks and leaves cut it into rays
const RAYS = {
  uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.7) }, uStrength: { value: 0 } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uSun; uniform float uStrength; varying vec2 vUv;
    void main(){
      vec4 base = texture2D(tDiffuse, vUv);
      vec2 stepv = (uSun - vUv) / 28.0 * 0.9; vec2 p = vUv + stepv * fract(sin(dot(vUv, vec2(12.9898, 78.233))) * 43758.5453);
      vec3 acc = vec3(0.0); float decay = 1.0;
      for (int i = 0; i < 28; i++) { p += stepv; vec3 s = texture2D(tDiffuse, p).rgb; float l = max(s.r, max(s.g, s.b)); acc += min(s, vec3(8.0)) * smoothstep(1.6, 5.0, l) * decay; decay *= 0.95; }
      gl_FragColor = vec4(base.rgb + acc / 28.0 * uStrength * vec3(1.0, 0.9, 0.66), base.a);
    }`,
};

// the grading goes in the same pass as tone mapping: one full-screen pass instead of two
const GRADING = `
  {
    vec3 col = gl_FragColor.rgb;
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(l), col, 0.98);
    col = (col - 0.5) * 1.035 + 0.5;
    col = mix(col, col * vec3(0.88, 0.98, 1.12), (1.0 - smoothstep(0.0, 0.4, l)) * 0.5); // shade leans cool and green
    col += vec3(0.015, 0.006, -0.009) * smoothstep(0.02, 0.35, l); // warm light, but not in the dark: the night turned brown
    col *= 1.0 - 0.19 * smoothstep(0.45, 0.85, distance(vUv, vec2(0.5)));
    gl_FragColor = vec4(max(col, vec3(0.0)), 1.0); // opaque: the half-transparent leaf edges let the page show through as white dots
  }
}`;

export type PostProcess = {
  render: () => void;
  size: (w: number, h: number) => void;
  quality: (pixels: number, samples: number, bloom: boolean) => void;
  /** Where the sun is on screen (0..1) and how strong its shafts are (0 turns them off). */
  rays: (x: number, y: number, strength: number) => void;
  prepare: () => Promise<unknown>;
};

export function createPostProcess(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, w: number, h: number): PostProcess {
  const pr = renderer.getPixelRatio();
  // 4 samples per pixel (MSAA): smooth edges on thin things too (leaves, grass, hair)
  const target = new THREE.WebGLRenderTarget(Math.round(w * pr), Math.round(h * pr), { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  // only the first pass has edges to smooth: the second buffer holds finished images
  composer.renderTarget1.samples = 0;
  composer.addPass(new RenderPass(scene, camera));
  const rays = new ShaderPass(RAYS);
  rays.enabled = false;
  composer.addPass(rays);
  let raysAllowed = true;
  const bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.16, 0.5, 0.92);
  composer.addPass(bloom);
  const output = new OutputPass();
  const material = (output as unknown as { material: THREE.RawShaderMaterial }).material;
  material.fragmentShader = material.fragmentShader.replace(/\}\s*$/, GRADING);
  output.needsSwap = false; // it is the last one: the scene is always drawn into the same buffer
  composer.addPass(output);
  return {
    render: () => composer.render(),
    rays: (x, y, strength) => { rays.enabled = raysAllowed && strength > 0.02; rays.uniforms.uSun!.value.set(x, y); rays.uniforms.uStrength!.value = strength; },
    size: (w2, h2) => composer.setSize(w2, h2),
    // compiles every shader without stopping the page, for the buffer the scene is really drawn into
    prepare: () => {
      renderer.setRenderTarget(composer.renderTarget2);
      const ready = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(null);
      return ready;
    },
    quality: (pixels, samples, withBloom) => {
      bloom.enabled = withBloom;
      raysAllowed = withBloom; // the weaker levels go without the shafts too
      if (composer.renderTarget2.samples !== samples) { composer.renderTarget2.samples = samples; composer.renderTarget2.dispose(); }
      composer.setPixelRatio(pixels);
    },
  };
}
