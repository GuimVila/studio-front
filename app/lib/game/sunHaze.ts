import * as THREE from "three";
import { Pass, FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";

// Integrate sunlight through the air up to the nearest surface. The light's
// actual depth texture knows about branches, rooflines and the back of a hill.
// A third-resolution pass shares the surface reconstruction between the
// indirect diffuse colour (RGB) and the fraction in sunlight (alpha).
export class SunHaze extends Pass {
  private readonly target = new THREE.WebGLRenderTarget(1, 1, {
    format: THREE.RGBAFormat,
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
        uColour: { value: null },
        uShadow: { value: null },
        uInverse: { value: camera.projectionMatrixInverse },
        uToWorld: { value: camera.matrixWorld },
        uSunMap: { value: new THREE.Matrix4() },
        uShafts: { value: false },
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
        uniform sampler2D uScene, uColour;
        uniform bool uShafts;
        vec3 surfacePoint(vec2 uv) {
          vec4 p = uInverse * vec4(uv*2.-1., textureLod(uScene,uv,0.).r*2.-1., 1.);
          return p.xyz / p.w;
        }
        // A short, diffuse bounce from the HDR scene before bloom. Only
        // samples above the receiver and within the same metre or two count.
        vec3 irradiance(vec3 p) {
          vec3 n = cross(dFdx(p),dFdy(p));
          n *= inversesqrt(max(dot(n,n),1.e-10));
          if (-p.z>35. || dot(n,p)>0.) return vec3(0.);
          vec2 dir=vec2(.83147,.55557);
          vec3 sum=vec3(0.);
          vec2 scale=.5 / (max(-p.z,2.)*vec2(uInverse[0][0],uInverse[1][1]));
          for(int i=0;i<10;i++){
            vec2 uv=vUv+dir*(.14+.112*float(i))*scale;
            vec3 delta=surfacePoint(uv)-p;
            float d2=dot(delta,delta);
            float cosine=max(0.,dot(n,delta)*inversesqrt(d2+.001)-.08);
            float weight=cosine*(1.-smoothstep(.15,3.8,d2));
            vec2 edge=min(uv,1.-uv);
            weight*=smoothstep(0.,.04,min(edge.x,edge.y));
            // This HDR target has only level zero. Explicit LOD keeps
            // sampling well-defined across divergent foreground edges.
            if (weight>0.) sum+=min(vec3(1.7),textureLod(uColour,uv,0.).rgb)*weight;
            dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
          }
          return min(vec3(.94),sum*.245)*(1.-smoothstep(18.,35.,-p.z));
        }
        uniform vec3 uSunDir;
        void main() {
          float depth = texture2D(uScene, vUv).r;
          vec4 pos = uInverse * vec4(vUv * 2. - 1., depth * 2. - 1., 1.);
          vec3 bounce = irradiance(pos.xyz/pos.w);
          if (!uShafts) { gl_FragColor = vec4(bounce, 0.); return; }
          vec3 ray = mat3(uToWorld) * pos.xyz / pos.w;
          float d = length(ray);
          ray /= max(d, .001);
          // The sun's projection is orthographic. A ray is linear in shadow UVs.
          vec3 origin = (uSunMap * uToWorld[3]).xyz;
          vec3 stepUV = mat3(uSunMap) * ray * min(d, 32.) / 16.;
          float jitter = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
          vec3 p = origin + stepUV * jitter;
          float lit = 0.;
          // All 16 taps lie between these endpoints. In the interior
          // the border weight is exactly one, even for an oblique ray.
          // Leave a margin for the rounding of the 15 additions.
          vec2 last = p.xy + 15. * stepUV.xy;
          vec2 edge = min(min(p.xy, last), 1. - max(p.xy, last));
          if (min(edge.x, edge.y) > .0801) {
            for(int i=0; i<16; i++) {
              lit += textureLod(uShadow, p, 0.);
              p += stepUV;
            }
          } else {
            for(int i=0; i<16; i++) {
              vec2 border = min(p.xy,1.-p.xy);
              float inside = smoothstep(.001,.08,min(border.x,border.y));
              lit += inside > 0. ? mix(.44, textureLod(uShadow, p, 0.), inside) : .44;
              p += stepUV;
            }
          }
          float mu = max(0.,dot(ray,uSunDir));
          float forward = .088 + .16 * mu + .55 * pow(mu,8.) + .2 * pow(mu,64.);
          gl_FragColor = vec4(bounce, lit / 16. * forward);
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

  override render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    const light = this.source,
      map = light?.shadow.map?.depthTexture;
    if (!light || !map || map.compareFunction == null) {
      this.radiance.setRGB(0, 0, 0);
      return;
    }
    const u = this.material.uniforms;
    u.uShafts!.value = this.radiance.r > 0 || this.radiance.g > 0 || this.radiance.b > 0;
    u.uColour!.value = read.texture;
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
