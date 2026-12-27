// Animated flames with separate smoke and sparks.
import * as THREE from "three";

// Flame sheets curl around a hot core. Height, cross-section and sway
// vary along each plume so it stays rooted at the wick as the tip lifts.
function tongues(size: number) {
  const shape = new THREE.CylinderGeometry(1, 1, 1, 10, 16, true).translate(0, 0.5, 0);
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

type Particle = {
  life: number;
  hard: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
};

export type Fire = { group: THREE.Group; light: THREE.PointLight; update: (dt: number, t: number) => void };

export function createFire(size = 1): Fire {
  tex ||= particleTexture();
  const group = new THREE.Group();
  const layer = (n: number, blending: THREE.Blending, opacity: number) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute("size", new THREE.BufferAttribute(new Float32Array(n), 1));
    geo.setAttribute("alpha", new THREE.BufferAttribute(new Float32Array(n), 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, scale: { value: 340 * size }, opacity: { value: opacity } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float scale;
        void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; uniform float opacity; varying vec3 vC; varying float vA;
        void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC * t.rgb, t.a * vA * opacity); }`,
      transparent: true,
      depthWrite: false,
      blending,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    group.add(pts);
    return { geo, n, parts: [] as Particle[] };
  };
  const flames = tongues(size);
  group.add(flames.mesh);
  const sparks = layer(24, THREE.AdditiveBlending, 1);
  const smoke = layer(21, THREE.NormalBlending, 0.21);

  const light = new THREE.PointLight("#ff8a3a", 8 * size, 10 * size, 1.8);
  light.position.y = 0.4 * size;
  group.add(light);

  const spawn = (kind: "spark" | "smoke") => {
    const r = 0.22 * size;
    const a = Math.random() * Math.PI * 2,
      d = Math.random() * r;
    if (kind === "spark")
      return {
        life: 0,
        hard: 0.8 + Math.random() * 1.2,
        x: Math.cos(a) * d * 0.5,
        y: 0.2 * size,
        z: Math.sin(a) * d * 0.5,
        vx: (Math.random() - 0.5) * 0.6,
        vy: (1.4 + Math.random() * 1.6) * size,
        vz: (Math.random() - 0.5) * 0.6,
        size: 0.05 * size,
      };
    return {
      life: 0,
      hard: 2.2 + Math.random() * 1.5,
      x: Math.cos(a) * d * 0.4,
      y: 0.7 * size,
      z: Math.sin(a) * d * 0.4,
      vx: (Math.random() - 0.5) * 0.15,
      vy: 0.45 * size,
      vz: (Math.random() - 0.5) * 0.15,
      size: (0.4 + Math.random() * 0.3) * size,
    };
  };
  const paint = (c: ReturnType<typeof layer>, kind: "spark" | "smoke", dt: number) => {
    while (c.parts.length < c.n) c.parts.push({ ...spawn(kind), life: Math.random() * 1.5 });
    const pos = c.geo.attributes.position!.array as Float32Array,
      col = c.geo.attributes.color!.array as Float32Array;
    const sizes = c.geo.attributes.size!.array as Float32Array,
      al = c.geo.attributes.alpha!.array as Float32Array;
    c.parts.forEach((p, i) => {
      p.life += dt;
      if (p.life > p.hard) Object.assign(p, spawn(kind));
      const k = p.life / p.hard;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      pos[i * 3] = p.x;
      pos[i * 3 + 1] = p.y;
      pos[i * 3 + 2] = p.z;
      if (kind === "spark") {
        col[i * 3] = 1;
        col[i * 3 + 1] = 0.6;
        col[i * 3 + 2] = 0.2;
        sizes[i] = p.size;
        al[i] = (1 - k) * (Math.random() > 0.15 ? 1 : 0.2);
      } else {
        col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0.32;
        sizes[i] = p.size * (1 + k * 1.8);
        al[i] = Math.sin(k * Math.PI) * 0.6;
      }
    });
    for (const n of ["position", "color", "size", "alpha"]) c.geo.attributes[n]!.needsUpdate = true;
  };
  return {
    group,
    light,
    update: (dt, t) => {
      flames.clock.value = t;
      paint(sparks, "spark", dt);
      paint(smoke, "smoke", dt);
      light.intensity = (7 + Math.sin(t * 9) * 1.3 + Math.sin(t * 23) * 0.8 + Math.random() * 0.6) * size;
    },
  };
}
