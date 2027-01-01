// Animated flames with separate smoke and sparks.
import * as THREE from "three";

// Flame sheets curl around a hot core. Height, cross-section and sway
// vary along each plume so it stays rooted at the wick as the tip lifts.
function tongues(size: number) {
  const shape = new THREE.CylinderGeometry(1, 1, 1, 10, 16, true).translate(
    0,
    0.5,
    0,
  );
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex(shape.index);
  geo.setAttribute("position", shape.attributes.position!);
  geo.instanceCount = 12;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.46, 0), 0.78);
  const clock = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: clock },
    depthWrite: false,
    transparent: true,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime;
      varying vec3 vFire;
      void main(){
        float n=float(gl_InstanceID);
        float h=position.y;
        float phase=2.4*n;
        float ring=sqrt(n/12.);
        float t=uTime*(6.1+.19*n)+phase;
        float rise=t-h*9.;
        float height=(.95-.42*ring)*(.97+.17*sin(t)+.1*cos(t*1.71+phase));
        float r=(.138-.05*ring)*pow(max(0.,1.-h),.68)*(.94+.26*sin(rise)+.14*sin(rise*1.72));
        vec2 axis=vec2(cos(phase),sin(phase))*ring*.246*(1.-h*.42);
        vec2 sway=h*vec2(.073*sin(rise)+.066*cos(uTime*3.1-h*5.),.057*sin(rise*1.1));
        vec3 p=vec3(axis+r*position.xz+sway,h*height).xzy;
        vFire=vec3(h,ring,rise+position.x*2.+position.z);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec3 vFire;
      void main(){
        float h=vFire.x;
        float heat=1.-smoothstep(.06,.9,h+vFire.y*.16+.055*sin(vFire.z*1.7));
        vec3 col=mix(vec3(1.8,.087,.009),vec3(3.2,1.64,.18),heat*heat);
        float alpha=(.28+.5*heat)*(1.-smoothstep(.42,.99,h))*smoothstep(0.,.09,h);
        gl_FragColor=vec4(col,alpha);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.setScalar(size);
  return { mesh, clock };
}

function particleTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(32, 36, 0, 32, 36, 30);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.55)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let tex: THREE.Texture | null = null;

// A spark and a wisp both travel in a straight line. Keep their emitter
// seeds on the GPU and start a fresh trajectory on each turn of the clock.
// Smoke still uses normal alpha blending, sparks still add light.
export function fireParticles(
  size: number,
  texture: THREE.Texture,
  clock: { value: number },
  spark: boolean,
) {
  const count = spark ? 24 : 21;
  const phase = Math.random();
  const geometry = new THREE.BufferGeometry();
  const seeds = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    seeds[i * 3] = i + phase;
    seeds[i * 3 + 1] = (i + Math.random()) / count;
    seeds[i * 3 + 2] = spark
      ? 0.8 + Math.random() * 1.2
      : 2.2 + Math.random() * 1.5;
  }
  geometry.setAttribute("position", new THREE.BufferAttribute(seeds, 3));
  // position is (seed, phase, lifetime). The renderer can't infer bounds.
  // Max height = (.2 + 3*2)*size for a spark, (.7 + .45*3.7)*size for smoke.
  geometry.boundingSphere = new THREE.Sphere(
    new THREE.Vector3(0, (spark ? 3.2 : 1.55) * size, 0),
    spark ? 3.3 * size + 1 : 2.9 * size + 0.55,
  );
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: texture }, uSize: { value: size }, uTime: clock },
    defines: spark ? { SPARK: 1 } : {},
    vertexShader: `
      uniform float uSize, uTime;
      varying float vAlpha;
      vec3 random3(vec3 p) {
        p = fract(p * vec3(.1031,.1030,.0973));
        p += dot(p,p.yxz+33.33);
        return fract((p.xxy+p.yxx)*p.zyx);
      }
      void main() {
        float cycle = uTime / position.z + position.y;
        float k = fract(cycle);
        float age = k * position.z;
        vec3 seed=vec3(position.x, floor(cycle),position.z);
        vec3 base=random3(seed);
        vec3 fly=random3(seed+17.52);
        float a=base.x*6.2831853;
        vec2 origin=vec2(cos(a),sin(a))*base.y*uSize;
        #ifdef SPARK
          vec2 offset=origin*.11 + (fly.xz-.5)*.6*age;
          float y=(.2+(1.4+1.6*fly.y)*age)*uSize;
          float diameter=.05*uSize;
          vAlpha=(1.-k)*(random3(vec3(position.x, floor(uTime*36.),position.y)).x<.15?.2:1.);
        #else
          vec2 offset=origin*.088 + (fly.xz-.5)*.15*age;
          float y=(.7+.45*age)*uSize;
          float diameter=(.4+base.z*.3)*uSize*(1.+k*1.8);
          vAlpha=.126*sin(k*3.14159265);
        #endif
        vec4 mv=modelViewMatrix*vec4(offset.x,y,offset.y,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=diameter*340.*uSize/max(.001,-mv.z);
      }`,
    fragmentShader: `
      uniform sampler2D map;
      varying float vAlpha;
      void main(){
        vec4 t=texture2D(map,gl_PointCoord);
        #ifdef SPARK
          vec3 tone=vec3(1.,.6,.2);
        #else
          vec3 tone=vec3(.32);
        #endif
        gl_FragColor=vec4(tone*t.rgb,t.a*vAlpha);
      }`,
    transparent: true,
    depthWrite: false,
    blending: spark ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.name = spark ? "Sparks" : "Smoke";
  points.userData.noAO = true;
  return points;
}

export type Fire = {
  group: THREE.Group;
  light: THREE.PointLight;
  update: (dt: number, t: number) => void;
};

export function createFire(size = 1): Fire {
  tex ||= particleTexture();
  const group = new THREE.Group();
  const flames = tongues(size);
  const elapsed = { value: 0 };
  const light = new THREE.PointLight("#ff8a3a", 8 * size, 10 * size, 1.8);
  light.position.y = 0.4 * size;
  group.add(
    flames.mesh,
    fireParticles(size, tex, elapsed, true),
    fireParticles(size, tex, elapsed, false),
    light,
  );
  return {
    group,
    light,
    update(dt, t) {
      flames.clock.value = t;
      elapsed.value += dt;
      light.intensity =
        (7 +
          Math.sin(t * 9) * 1.3 +
          Math.sin(t * 23) * 0.8 +
          Math.random() * 0.6) *
        size;
    },
  };
}
