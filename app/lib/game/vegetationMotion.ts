import * as THREE from "three";

// The world target is RGBA16F and the colour grading pass reads only RGB.
// Even codes below 512 stay exact, including quarter steps on a resolved
// 4x edge. An incomplete mix against alpha=1 has a non-even code, so it
// cannot be mistaken for a reliable vector. Keep fractional alpha untouched
// when the MSAA attachment still needs it for leaf coverage.
// A signed square root gives small wind displacements sub-pixel precision.
const encode = `
  if (uCover > 0. || (uCover == 0. && gl_FragColor.a >= 1.)) {
    vec2 quantized = floor(clamp(sign(vFlow)*sqrt(abs(vFlow)*12.),-7.,7.)+7.5);
    gl_FragColor.a = 2.+dot(quantized,vec2(2.,32.));
  }`;

// Compare both positions in the previous camera. The resolve handles the
// camera motion itself. Current instance slots may refer to other trees in
// the previous frame, so evaluate the old wind on this tree's transform.
const project = `
  vFlow = vec2(0.);
  if (uCover >= 0. && uLastTime >= 0.) {
    #ifdef USE_INSTANCING
      foliageDelta = mat3(instanceMatrix) * foliageDelta;
    #endif
    vec4 fixedClip = uPreviousView * mvPosition;
    vec4 movedClip = fixedClip + uPreviousView * vec4(mat3(modelViewMatrix)*foliageDelta,0.);
    if (min(fixedClip.w,movedClip.w)>.01)
      vFlow = (movedClip.xy/movedClip.w - fixedClip.xy/fixedClip.w)*.5*uDisplay;
  }`;

type Shader = Parameters<THREE.Material["onBeforeCompile"]>[0];
type Clock = { value: number };

type Blend = Pick<THREE.Material, "blending" | "blendSrc" | "blendDst" | "blendSrcAlpha" |
  "blendDstAlpha" | "blendEquation" | "blendEquationAlpha">;

export class VegetationMotion {
  private overlays = new WeakMap<THREE.Material, Blend>();
  private active: THREE.Material[] = [];

  // Mist over a stationary canopy used to change its packed velocity.
  // Match Three's RGB factors and preserve the destination alpha, only on
  // the world pass. Actors use coverage in their own target.
  protect(m: THREE.Material) {
    if (!m.transparent || (m.blending !== THREE.NormalBlending && m.blending !== THREE.AdditiveBlending)) return;
    let saved = this.overlays.get(m);
    if (!saved) {
      saved = {} as Blend;
      this.overlays.set(m,saved);
    }
    saved.blending = m.blending;
    saved.blendSrc = m.blendSrc;
    saved.blendDst = m.blendDst;
    saved.blendSrcAlpha = m.blendSrcAlpha;
    saved.blendDstAlpha = m.blendDstAlpha;
    saved.blendEquation = m.blendEquation;
    saved.blendEquationAlpha = m.blendEquationAlpha;
    this.active.push(m);
    m.blending = THREE.CustomBlending;
    m.blendSrc = m.premultipliedAlpha ? THREE.OneFactor : THREE.SrcAlphaFactor;
    m.blendDst = saved.blending === THREE.AdditiveBlending ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor;
    m.blendEquation = m.blendEquationAlpha = THREE.AddEquation;
    m.blendSrcAlpha = THREE.ZeroFactor;
    m.blendDstAlpha = THREE.OneFactor;
  }

  restore() {
    for (const material of this.active) Object.assign(material,this.overlays.get(material)!);
    this.active.length = 0;
  }

  private meadow?: Clock;
  private canopy?: Clock;
  private canopyBand?: { value: THREE.Vector4 };
  private lastBand = { value: new THREE.Vector4(0, 0, 0, 1) };
  private centre?: { value: THREE.Vector2 };
  private grassTime = { value: -1 };
  private treeTime = { value: -1 };
  private lastCentre = { value: new THREE.Vector2() };
  private fromView = { value: new THREE.Matrix4() };
  private display = { value: new THREE.Vector2() };

  begin(previous: THREE.Matrix4, view: THREE.Camera, size: THREE.Vector2) {
    this.fromView.value.multiplyMatrices(previous,view.matrixWorld);
    this.display.value.copy(size);
  }

  bind(shader: Shader) {
    const u = shader.uniforms;
    if (u.uCanopyTime) {
      this.canopy = u.uCanopyTime;
      this.canopyBand = u.uCanopyBand;
      u.uLastBand = this.lastBand;
    }
    else if (u.uTime && u.uCenter) {
      this.meadow = u.uTime;
      this.centre = u.uCenter;
    } else return;
    u.uLastTime = u.uCanopyTime ? this.treeTime : this.grassTime;
    u.uLastCentre = this.lastCentre;
    u.uPreviousView = this.fromView;
    u.uDisplay = this.display;
    shader.vertexShader = `#define VEGETATION_HISTORY
      uniform float uCover, uLastTime;
      uniform vec2 uLastCentre, uDisplay;
      uniform vec4 uLastBand;
      uniform mat4 uPreviousView;
      varying vec2 vFlow;
    ` + shader.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n"+project);
    shader.fragmentShader = "varying vec2 vFlow;\n"+shader.fragmentShader
      .replace("#include <opaque_fragment>", "#include <opaque_fragment>\n"+encode);
  }

  commit() {
    this.grassTime.value = this.meadow?.value ?? -1;
    this.treeTime.value = this.canopy?.value ?? -1;
    if (this.canopyBand) this.lastBand.value.copy(this.canopyBand.value);
    if (this.centre) this.lastCentre.value.copy(this.centre.value);
  }

  reset() {
    this.grassTime.value = this.treeTime.value = -1;
  }
}
