import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

// Keep the five original filters and weights, but finish on their own small
// texture. Adding the result at output avoids reopening the 4x MSAA scene,
// blending over every sample and resolving its colour and depth a second time.
export class BloomField extends UnrealBloomPass {
  private quad = new FullScreenQuad();
  private horizontal = new THREE.Vector2(1, 0);
  private vertical = new THREE.Vector2(0, 1);

  get texture() {
    return this.renderTargetsHorizontal[0]!.texture;
  }

  override setSize(width: number, height: number) {
    super.setSize(Math.ceil(width * .5), Math.ceil(height * .5));
  }

  override render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    const draw = (material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget) => {
      renderer.setRenderTarget(target);
      this.quad.material = material;
      this.quad.render(renderer);
    };
    const high = this.materialHighPassFilter;
    high.uniforms.tDiffuse!.value = read.texture;
    high.uniforms.luminosityThreshold!.value = this.threshold;
    draw(high, this.renderTargetBright);
    let source = this.renderTargetBright.texture;
    for (let i = 0; i < this.nMips; i++) {
      const blur = this.separableBlurMaterials[i]!;
      const h = this.renderTargetsHorizontal[i]!, v = this.renderTargetsVertical[i]!;
      blur.uniforms.colorTexture!.value = source;
      blur.uniforms.direction!.value = this.horizontal;
      draw(blur, h);
      blur.uniforms.colorTexture!.value = h.texture;
      blur.uniforms.direction!.value = this.vertical;
      draw(blur, v);
      source = v.texture;
    }
    const composite = this.compositeMaterial;
    composite.uniforms.bloomStrength!.value = this.strength;
    composite.uniforms.bloomRadius!.value = this.radius;
    composite.uniforms.bloomTintColors!.value = this.bloomTintColors;
    draw(composite, this.renderTargetsHorizontal[0]!);
  }

  override dispose() {
    this.quad.dispose();
    super.dispose();
  }
}
