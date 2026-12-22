// Post-processing for the realistic style: antialiasing (several samples per pixel), a little bloom, colour grading
// and a soft vignette. There is no ambient occlusion: it drew the whole world a second time every frame.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

// the grading goes in the same pass as tone mapping: one full-screen pass instead of two
const GRADING = `
  {
    vec3 col = gl_FragColor.rgb;
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(l), col, 1.08);
    col = (col - 0.5) * 1.06 + 0.5;
    col = mix(col, col * vec3(0.9, 1.0, 0.95), (1.0 - smoothstep(0.0, 0.4, l)) * 0.5); // shade leans cool and green
    col += vec3(0.025, 0.01, -0.025) * smoothstep(0.02, 0.35, l); // warm light, but not in the dark: the night turned brown
    col *= 1.0 - 0.28 * smoothstep(0.45, 0.85, distance(vUv, vec2(0.5)));
    gl_FragColor = vec4(max(col, vec3(0.0)), 1.0); // opaque: the half-transparent leaf edges let the page show through as white dots
  }
}`;

export type PostProcess = {
  render: () => void;
  size: (w: number, h: number) => void;
  quality: (pixels: number, samples: number, bloom: boolean) => void;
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
  const bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.16, 0.5, 0.92);
  composer.addPass(bloom);
  const output = new OutputPass();
  const material = (output as unknown as { material: THREE.RawShaderMaterial }).material;
  material.fragmentShader = material.fragmentShader.replace(/\}\s*$/, GRADING);
  output.needsSwap = false; // it is the last one: the scene is always drawn into the same buffer
  composer.addPass(output);
  return {
    render: () => composer.render(),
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
      if (composer.renderTarget2.samples !== samples) { composer.renderTarget2.samples = samples; composer.renderTarget2.dispose(); }
      composer.setPixelRatio(pixels);
    },
  };
}
