import * as THREE from "three";
import { Pass, FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";

// Integrate sunlight through the air up to the nearest surface. The light's
// actual depth texture knows about branches, rooflines and the back of a hill.
// Render at reduced resolution. Only the fraction in sunlight is filtered,
// so the final pass can still end a shaft at the full-resolution silhouette.
export class SunHaze extends Pass {
  private readonly target = new THREE.WebGLRenderTarget(1, 1, {
    format: THREE.RedFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: false,
  });
  private readonly material: THREE.ShaderMaterial;
  private readonly quad: FullScreenQuad;
  private source: THREE.DirectionalLight | null = null;
  readonly radiance = new THREE.Color(0);
  readonly texture = this.target.texture;

  constructor(camera: THREE.PerspectiveCamera, depth: THREE.DepthTexture) {
    super();
    this.needsSwap = false;
    this.material = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uScene: { value: depth },
        uShadow: { value: null },
        uInverse: { value: camera.projectionMatrixInverse },
        uToWorld: { value: camera.matrixWorld },
        uSunMap: { value: new THREE.Matrix4() },
        uSunDir: { value: new THREE.Vector3() },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy,0.,1.);
        }`,
      fragmentShader: `
        varying vec2 vUv;
        uniform mat4 uInverse, uToWorld, uSunMap;
        uniform highp sampler2DShadow uShadow;
        uniform sampler2D uScene;
        uniform vec3 uSunDir;
        void main() {
          float depth = texture2D(uScene, vUv).r;
          vec4 pos = uInverse * vec4(vUv * 2. - 1., depth * 2. - 1., 1.);
          vec3 ray = mat3(uToWorld) * pos.xyz / pos.w;
          float d = length(ray);
          ray /= max(d, .001);
          // The sun's projection is orthographic. A ray is linear in shadow UVs.
          vec3 origin = (uSunMap * uToWorld[3]).xyz;
          vec3 stepUV = mat3(uSunMap) * ray * min(d, 32.) / 16.;
          float jitter = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
          vec3 p = origin + stepUV * jitter;
          float lit = 0.;
          for(int i=0; i<16; i++) {
            vec2 border = min(p.xy,1.-p.xy);
            float inside = smoothstep(.001,.08,min(border.x,border.y));
            lit += mix(.44, texture(uShadow, p), inside);
            p += stepUV;
          }
          float mu = max(0.,dot(ray,uSunDir));
          float forward = .088 + .16 * mu + .55 * pow(mu,8.) + .2 * pow(mu,64.);
          gl_FragColor = vec4(lit / 16. * forward,0.,0.,1.);
        }`,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  light(sun: THREE.DirectionalLight, density: number) {
    this.source = sun;
    this.radiance.copy(sun.color).multiplyScalar(density * sun.intensity * 0.105);
  }

  override setSize(width: number, height: number) {
    this.target.setSize(Math.max(1, Math.ceil(width / 3)), Math.max(1, Math.ceil(height / 3)));
  }

  override render(renderer: THREE.WebGLRenderer) {
    const light = this.source,
      map = light?.shadow.map?.depthTexture;
    if (!light || !map || map.compareFunction == null) {
      this.radiance.setRGB(0, 0, 0);
      return;
    }
    const u = this.material.uniforms;
    u.uShadow!.value = map;
    u.uSunMap!.value = light.shadow.matrix;
    u.uSunDir!.value.subVectors(light.position, light.target.position).normalize();
    renderer.setRenderTarget(this.target);
    this.quad.render(renderer);
  }

  override dispose() {
    this.target.dispose();
    this.material.dispose();
    this.quad.dispose();
  }
}
