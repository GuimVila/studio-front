import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { BuildMaterials } from "./building";

const tau = Math.PI * 2;
const iron = new T.MeshStandardMaterial({
  vertexColors: true,
  metalness: 0.39,
  roughness: 0.67,
});
const wool = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 1,
  side: T.DoubleSide,
});
const V = T.Vector3;

export function readSignals(mask: unknown) {
  return typeof mask === "number" &&
    Number.isInteger(mask) &&
    mask >= 0 &&
    mask <= 3
    ? mask
    : 0;
}

type Point = { x: number; y: number; z: number };
export function bySignal(a: Point, b: Point) {
  return (
    Math.abs(a.y - b.y) < 1.17 && (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < 2.6 ** 2
  );
}

// The same two assemblies are used at the charcoal camp, in the building
// preview and for the finished brazier. Group pieces by material.
export function watchFire(m: BuildMaterials) {
  const base = new T.Group(),
    basket = new T.Group();
  base.name = "Signal footing";
  basket.name = "Signal brazier";
  const stone: T.BufferGeometry[] = [],
    timber: T.BufferGeometry[] = [],
    metal: T.BufferGeometry[] = [],
    cloth: T.BufferGeometry[] = [];
  function paint(g: T.BufferGeometry, hex: number) {
    const c = new T.Color(hex);
    const colors = new Float32Array(g.attributes.position!.count * 3);
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
    return g;
  }
  function rod(
    a: T.Vector3,
    b: T.Vector3,
    r: number,
    end: number = r,
    hex?: number,
  ) {
    const g = new T.CylinderGeometry(end, r, a.distanceTo(b), 9);
    const q = new T.Quaternion().setFromUnitVectors(
      new V(0, 1, 0),
      b.clone().sub(a).normalize(),
    );
    const p = a.clone().lerp(b, 0.5);
    g.applyQuaternion(q).translate(p.x, p.y, p.z);
    if (hex === undefined) timber.push(g);
    else metal.push(paint(g, hex));
  }
  function ring(a: number, r: number, y: number) {
    return new V(r * Math.cos(a), y, r * Math.sin(a));
  }
  // Interlocked courses around a buried footing, not a row of floating rocks.
  stone.push(
    new T.CylinderGeometry(0.56, 0.65, 1.1, 12).translate(0, -0.17, 0),
  );
  for (let row = 0; row < 3; row++) {
    const n = 10 - row,
      rad = 0.535 - 0.048 * row;
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n + row * 0.34;
      const p = ring(a, rad, 0.032 + row * 0.185);
      stone.push(
        new T.BoxGeometry(
          0.257,
          0.197 + 0.013 * Math.cos(3 * a),
          ((rad * tau) / n) * 1.04,
          2,
          2,
          2,
        )
          .rotateZ(0.038 * Math.sin(i + row))
          .rotateY(-a)
          .translate(p.x, p.y, p.z),
      );
    }
  }
  const dark = 0x443832,
    brass = 0xc28648;
  for (let i = 0; i < 3; i++) {
    const a = (i * tau) / 3 + 0.21;
    rod(ring(a, 0.397, 0.38), ring(a, 0.208, 1.61), 0.106, 0.084);
    rod(ring(a, 0.351, 0.69), ring(a + tau / 3, 0.25, 1.31), 0.042);
    rod(ring(a, 0.378, 0.43), ring(a, 0.362, 0.59), 0.111, 0.108, dark);
  }
  for (const [y, r, h] of [
    [1.38, 0.36, 0.065],
    [1.53, 0.39, 0.105],
    [1.92, 0.561, 0.069],
    [2.12, 0.62, 0.082],
  ] as const) {
    metal.push(
      paint(
        new T.CylinderGeometry(
          r + 0.01,
          r,
          h,
          28,
          y > 1.55 ? 1 : 2,
          y > 1.55,
        ).translate(0, y, 0),
        dark,
      ),
    );
    metal.push(
      paint(
        new T.TorusGeometry(r + 0.007, 0.012, 5, 28)
          .rotateX(Math.PI / 2)
          .translate(0, y + h * 0.47, 0),
        brass,
      ),
    );
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16;
    rod(
      ring(a, 0.338, 1.49),
      ring(a, 0.614, 2.2 + (i % 2) * 0.08),
      0.035,
      0.028,
      dark,
    );
    const v = ring(a, 0.63, 2.117);
    metal.push(
      paint(new T.IcosahedronGeometry(0.036).translate(v.x, v.y, v.z), brass),
    );
    rod(
      ring(a, 0.28, 1.55),
      ring(a + 1.3, 0.25, 2.08 + 0.122 * Math.sin(11 * a)),
      0.103,
      0.076,
      0x33231b,
    );
  }
  // Opposite faces of the same ochre-and-red forked pennant are readable
  // both from the trail and on the way back from the hearth.
  for (const sign of [-1, 1]) {
    rod(
      new V(-0.32, 1.3, sign * 0.31),
      new V(0.32, 1.3, sign * 0.31),
      0.027,
      0.027,
      brass,
    );
    const at = (u: number, v: number) => [
      u * 0.22,
      1.29 - 0.61 * v + Math.max(0, v - 0.77) * 0.51 * (1 - Math.abs(u)),
      sign * (0.32 + v * 0.094 + 0.025 * Math.cos(4 * u + 2 * v)),
    ];
    for (let j = 0; j < 8; j++) {
      const u = j / 4 - 1;
      for (let k = 0; k < 4; k++) {
        const edge = (x: number) =>
          [
            0,
            0.25 + 0.18 * (1 - Math.abs(x)),
            0.36 + 0.18 * (1 - Math.abs(x)),
            0.77,
            1,
          ][k]!;
        const next = (x: number) =>
          [
            0.25 + 0.18 * (1 - Math.abs(x)),
            0.36 + 0.18 * (1 - Math.abs(x)),
            0.77,
            1,
          ][k]!;
        const a = at(u, edge(u)),
          b = at(u + 0.25, edge(u + 0.25)),
          c = at(u, next(u)),
          d = at(u + 0.25, next(u + 0.25));
        const g = new T.BufferGeometry();
        g.setAttribute(
          "position",
          new T.Float32BufferAttribute([...a, ...b, ...c, ...c, ...b, ...d], 3),
        );
        g.computeVertexNormals();
        cloth.push(paint(g, k === 1 ? 0xffdd89 : 0xaa3119));
      }
    }
  }
  function join(parent: T.Group, list: T.BufferGeometry[], mat: T.Material) {
    const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
    const mesh = new T.Mesh(mergeGeometries(parts), mat);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    for (const g of new Set([...parts, ...list])) g.dispose();
  }
  join(base, stone, m.rock);
  join(basket, timber, m.wood);
  join(basket, metal, iron);
  join(basket, cloth, wool);
  return { base, basket };
}

// Smoke, the glow in the basket and rising sparks
// share one draw per lit signal. The depth test keeps the plume behind ridges.
export function signalPlume(puff: T.Texture) {
  const clock = { value: 0 },
    night = { value: 0 };
  const geometry = new T.BufferGeometry();
  const attrs: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  // Tufts first, bright parts last, as the whole batch uses alpha blending.
  for (const [kind, count] of [
    [0, 34],
    [2, 13],
    [3, 36],
  ] as const) {
    for (let i = 0; i < count; i++) {
      const k = attrs.length / 3;
      for (let j = 0; j < 4; j++) {
        attrs.push(kind, (i * 0.618034) % 1, i / count);
        uv.push(j % 2, j >> 1);
      }
      indices.push(k, k + 1, k + 3, k, k + 3, k + 2);
    }
  }
  geometry.setAttribute("position", new T.Float32BufferAttribute(attrs, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.boundingSphere = new T.Sphere(new V(3, 14, 0), 22);
  const material = new T.ShaderMaterial({
    uniforms: { uNight: night, uTime: clock, uPuff: { value: puff } },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      uniform float uNight, uTime;
      varying vec4 tint;
      varying vec2 coords;
      void main(){
        float kind=position.x, s=position.y, ph=position.z;
        float a=s*6.283185;
        vec2 st=uv-.5;
        coords=uv;
        vec3 p=vec3(0.,2.05,0.);
        vec2 span;
        if(kind<.5) {
          float age=fract(uTime*.065+ph);
          float theta=a+age*5.;
          float r=(.62+age*4.5)*(.8+.55*s);
          p.y+=age*26.;
          p.xz+=vec2(age*(3.7+4.*age),0.)+vec2(cos(theta),sin(theta))*.51*r;
          p.x+=.12*p.y*sin(uTime*.44-2.6*age);
          span=vec2(2.6,2.25)*r;
          vec3 ash=mix(vec3(.74,.67,.55),vec3(.17,.18,.23),uNight);
          tint=vec4(ash*(.77+.3*uv.y),smoothstep(.0,.062,age)*(1.-smoothstep(.36,1.,age))*.59);
        } else if(kind<2.5) {
          float t=uTime*4.6+s*16.;
          float y=.15+.32*sin(t*.71)*s;
          p.y+=y;
          p.xz+=vec2(cos(a),sin(a))*.29;
          p.x+=sin(t)*.12;
          span=vec2(.65,1.42+.45*cos(t));
          tint=vec4(1.7,.18+.66*(1.-s),.028,.93);
          if(ph==0.) {
            span=vec2(2.6+uNight*1.7);
            tint=vec4(1.2,.29,.032,.16+.15*uNight);
          }
        } else {
          float age=fract(uTime*.22+ph);
          p.y+=age*(5.+7.*uNight);
          p.xz+=vec2(sin(a+age*5.),cos(a+age*2.))*(.36+1.6*age);
          p.x+=age*age*2.;
          span=vec2(.097,.255)*(.74+s);
          tint=vec4(2.,.74,.19,(1.-age)*(.44+.54*uNight));
        }
        vec4 mv=modelViewMatrix*vec4(p,1.);
        mv.xy+=st*span;
        tint.a*=smoothstep(.12,1.3,-mv.z);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      uniform sampler2D uPuff;
      varying vec4 tint;
      varying vec2 coords;
      void main(){
        gl_FragColor=vec4(tint.rgb,tint.a*texture2D(uPuff,coords).a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = "Signal plume";
  mesh.userData.noAO = true;
  // A world-space light follows the terrain. A flat translucent quad
  // would cut a rectangular patch into sloping ground.
  const light = new T.PointLight(0xff933d, 0, 9, 1.8);
  light.position.y = 2.26;
  mesh.add(light);
  const phase = Math.random() * 16;
  return {
    mesh,
    light,
    update(t: number, dark: number) {
      clock.value = t + phase;
      night.value = dark;
      light.intensity = (2 + 12 * dark) * (1 + .094 * Math.sin(9 * clock.value) + .048 * Math.sin(19 * clock.value));
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
