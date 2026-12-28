// Day and night that follow the player's own clock and the date: where the sun is, how much light there is,
// a warm sky at dawn and dusk, and a dark night with moonlight and stars. By default only the device's clock is used:
// no location is needed. With the player's permission, their real latitude and longitude are used instead
// of the valley's latitude the world is drawn from.
import * as THREE from "three";

const LAT_VALLEY = 41.7;

export type Daylight = {
  dir: THREE.Vector3; // towards the sun (or the moon at night), y up, -z north, +x east
  sun: number; // 0 night … 1 full day
  dusk: number; // 0 … 1 how much dawn/dusk colour
  night: number; // 0 day … 1 deep night
};

// without a place: solar time from the local clock: the standard-time offset (without summer time) and solar noon near 12:30
function solarHour(d: Date) {
  const jan = new Date(d.getFullYear(), 0, 1).getTimezoneOffset();
  const jul = new Date(d.getFullYear(), 6, 1).getTimezoneOffset();
  const summer = d.getTimezoneOffset() < Math.max(jan, jul) ? 1 : 0;
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600 - summer - 0.5;
}

export function daylight(d: Date, hourOverride?: number, place?: { lat: number; lon: number } | null): Daylight {
  const LAT = ((place?.lat ?? LAT_VALLEY) * Math.PI) / 180;
  // with a known place, real solar time from its longitude; otherwise, from the clock
  const solar = place ? (d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600 + place.lon / 15 + 24) % 24 : solarHour(d);
  const start = new Date(d.getFullYear(), 0, 0);
  const doy = Math.floor((d.getTime() - start.getTime()) / 864e5);
  const decl = (-23.44 * Math.PI / 180) * Math.cos((2 * Math.PI * (doy + 10)) / 365);
  const h = hourOverride ?? solar;
  const H = ((h - 12) * 15 * Math.PI) / 180; // hour angle
  const sinE = Math.sin(LAT) * Math.sin(decl) + Math.cos(LAT) * Math.cos(decl) * Math.cos(H);
  const e = Math.asin(THREE.MathUtils.clamp(sinE, -1, 1));
  // azimuth from north, clockwise
  const cosA = (Math.sin(decl) - Math.sin(e) * Math.sin(LAT)) / (Math.cos(e) * Math.cos(LAT) || 1e-6);
  let A = Math.acos(THREE.MathUtils.clamp(cosA, -1, 1));
  if (H > 0) A = 2 * Math.PI - A;
  const sun = THREE.MathUtils.smoothstep(sinE, -0.06, 0.2);
  const dusk = Math.max(0, 1 - Math.abs(sinE - 0.03) / 0.16) * (sinE > -0.12 ? 1 : 0);
  const night = 1 - THREE.MathUtils.smoothstep(sinE, -0.2, -0.02);
  let dir: THREE.Vector3;
  if (sinE > -0.04) dir = new THREE.Vector3(Math.sin(A) * Math.cos(e), Math.max(0.05, sinE), -Math.cos(A) * Math.cos(e)).normalize();
  else dir = new THREE.Vector3(-Math.sin(A) * 0.6, 0.75, Math.cos(A) * 0.6).normalize(); // the moon, high on the other side
  return { dir, sun, dusk, night };
}

// the solar hour right now, from the clock or from the player's place
export function solarHourNow(d: Date, place?: { lat: number; lon: number } | null) {
  return place ? (d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600 + place.lon / 15 + 24) % 24 : (solarHour(d) + 24) % 24;
}

// between which hours of this date the sun gives no light: the night runs from `from` (evening) to `to` (morning)
export function nightBounds(d: Date, place?: { lat: number; lon: number } | null): { from: number; to: number; span: number } {
  const dark = (h: number) => daylight(d, h, place).sun < 0.02;
  let from = -1, to = -1;
  for (let h = 12; h < 24; h += 0.05) if (dark(h)) { from = h; break; }
  for (let h = 12; h > 0; h -= 0.05) if (dark(h)) { to = h; break; }
  if (from < 0 || to < 0) return { from: 24, to: 0, span: 0 }; // midnight sun
  return { from, to, span: 24 - from + to };
}

// a dome of stars that follows the camera and fades in at night
export function buildStars() {
  const n = 1800, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = Math.random(), v = Math.random() * 0.95 + 0.05; // upper sky only
    const th = 2 * Math.PI * u, y = v;
    const r = Math.sqrt(1 - y * y);
    pos.set([Math.cos(th) * r * 900, y * 900, Math.sin(th) * r * 900], i * 3);
    const b = 0.5 + Math.random() * 0.5, warm = Math.random() < 0.2;
    col.set(warm ? [b, b * 0.9, b * 0.75] : [b * 0.9, b * 0.95, b], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = -1;
  const word = buildConstellation();
  points.add(word.stars, word.lines);
  return { points, mat, wordMats: [word.starMat, word.lineMat] };
}

// constellations that spell words (the owner's wish; add more to the list): brighter stars on the letters'
// corners, joined by faint lines as on a star chart. Each has its own place in the sky (heading: 0 is +Z, π is −Z),
// drawn on a grid where capitals are about 4 high, and read from inside the dome.
type Stroke = [number, number][];
const ring = (cx: number, cy: number, r: number): Stroke =>
  Array.from({ length: 13 }, (_, k) => [cx + Math.cos((k / 12) * Math.PI * 2) * r, cy + Math.sin((k / 12) * Math.PI * 2) * r]);
export const CONSTELLATIONS: { heading: number; elev: number; strokes: Stroke[] }[] = [
  { // Study!
    heading: Math.PI, elev: 0.8,
    strokes: [
      [[2.2, 3.7], [1.1, 4.1], [0, 3.3], [0.3, 2.3], [1.8, 1.9], [2.2, 0.8], [1.2, 0], [0, 0.4]], // S
      [[3.4, 4.1], [3.4, 0.4], [3.9, 0]], [[2.8, 2.8], [4.1, 2.8]], // t
      [[4.9, 2.8], [4.9, 0.6], [5.6, 0], [6.4, 0.6]], [[6.4, 2.8], [6.4, 0]], // u
      [[8.7, 4.3], [8.7, 0]], [[8.7, 2.2], [7.9, 2.8], [7.2, 2.1], [7.2, 0.7], [7.9, 0], [8.7, 0.6]], // d
      [[9.4, 2.8], [10.2, 0.8]], [[11, 2.8], [10.2, 0.8], [9.6, -1.1], [9, -1.4]], // y
      [[12.1, 4.3], [12.1, 1.3]], [[12.1, 0]], // !
    ],
  },
  { // a good old smiley, apart from the word
    heading: Math.PI + 0.75, elev: 0.55,
    strokes: [ring(0, 0, 2.2), [[-0.8, 0.8]], [[0.8, 0.8]], [[-1.2, -0.3], [-0.7, -1.0], [0, -1.25], [0.7, -1.0], [1.2, -0.3]]],
  },
  { // Practice
    heading: 0, elev: 0.75,
    strokes: [
      [[0, 0], [0, 4.1], [1.4, 4.1], [2.1, 3.4], [2.1, 2.7], [1.4, 2.1], [0, 2.1]], // P
      [[2.9, 0], [2.9, 2.8]], [[2.9, 1.9], [3.6, 2.7], [4.4, 2.6]], // r
      [[5.1, 2.4], [5.8, 2.8], [6.6, 2.3], [6.6, 0]], [[6.6, 1.5], [5.5, 1.5], [5.0, 0.8], [5.5, 0], [6.6, 0.4]], // a
      [[9.0, 2.4], [8.2, 2.8], [7.4, 2.1], [7.4, 0.7], [8.2, 0], [9.0, 0.4]], // c
      [[10.2, 4.1], [10.2, 0.4], [10.7, 0]], [[9.6, 2.8], [10.9, 2.8]], // t
      [[11.7, 2.8], [11.7, 0]], [[11.7, 3.8]], // i
      [[14.0, 2.4], [13.2, 2.8], [12.4, 2.1], [12.4, 0.7], [13.2, 0], [14.0, 0.4]], // c
      [[14.9, 1.4], [16.6, 1.4], [16.4, 2.3], [15.7, 2.8], [14.9, 2.2], [14.9, 0.6], [15.7, 0], [16.5, 0.3]], // e
    ],
  },
];
function buildConstellation() {
  const unit = 0.036, R = 880;
  const starPos: number[] = [], linePos: number[] = [];
  for (const { heading, elev, strokes } of CONSTELLATIONS) {
    const C = new THREE.Vector3(Math.sin(heading) * Math.cos(elev), Math.sin(elev), Math.cos(heading) * Math.cos(elev));
    const E = new THREE.Vector3(-Math.cos(heading), 0, Math.sin(heading)); // the viewer's right when facing it
    const N = new THREE.Vector3(-Math.sin(heading) * Math.sin(elev), Math.cos(elev), -Math.cos(heading) * Math.sin(elev));
    const all = strokes.flat(), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const at = ([x, y]: [number, number]) => C.clone().addScaledVector(E, (x - cx) * unit).addScaledVector(N, (y - cy) * unit).normalize().multiplyScalar(R);
    const seen = new Set<string>();
    for (const stroke of strokes) {
      stroke.forEach((pt, i) => {
        const key = pt.map((v) => v.toFixed(2)).join(",");
        if (!seen.has(key)) { seen.add(key); starPos.push(...at(pt).toArray()); }
        if (i > 0) linePos.push(...at(stroke[i - 1]!).toArray(), ...at(pt).toArray());
      });
    }
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ size: 4.2, sizeAttenuation: false, color: "#fff6e4", transparent: true, opacity: 0, depthWrite: false, fog: false });
  const stars = new THREE.Points(sg, starMat);
  const lg = new THREE.BufferGeometry();
  lg.setAttribute("position", new THREE.Float32BufferAttribute(linePos, 3));
  const lineMat = new THREE.LineBasicMaterial({ color: "#9fb4e8", transparent: true, opacity: 0, depthWrite: false, fog: false });
  const lines = new THREE.LineSegments(lg, lineMat);
  for (const o of [stars, lines]) { o.frustumCulled = false; o.renderOrder = -1; }
  return { stars, lines, starMat, lineMat };
}

// a sky dome over the photographed daytime sky: it takes over at dusk (warm horizon around the sun)
// and at night (deep blue, the stars on top)
export function buildDome() {
  const uniforms = {
    zenith: { value: new THREE.Color("#2c3d66") },
    horizon: { value: new THREE.Color("#f09a5a") },
    glowColor: { value: new THREE.Color("#ffb070") },
    sunDir: { value: new THREE.Vector3(0, 0.1, 1) },
    glow: { value: 0 },
    solar: { value: 0 },
    lunar: { value: 0 },
    opacity: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 zenith, horizon, glowColor, sunDir;
      uniform float glow, opacity, solar, lunar;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir); // interpolated across a triangle it gets shorter: without this the dome shows its facets
        float h = max(d.y, 0.0);
        // Preserve the photographed clouds. Add only the visible disc,
        // forward scatter and the band of warm air above the horizon.
        float r = length(d - sunDir);
        float edge = max(fwidth(r),.0008);
        float dayDisc = 1. - smoothstep(.009 - edge,.009 + edge,r);
        float moonDisc = 1. - smoothstep(.014 - edge,.014 + edge,r);
        float band = .26 * glow * exp(-6. * h);
        float veil = opacity + (1.-opacity)*band;
        float alpha = min(1., veil + max(solar * dayDisc, lunar * moonDisc) + .42*solar*exp(-6.*r));
        if (alpha < .001) discard;
        // The coverage test needs the derivatives above, but none of the
        // radiance below. On a clear day only the solar halo contributes.
        vec3 c = vec3(0.);
        if (veil > 0.) {
          c = mix(horizon, zenith, pow(h, 0.45));
          if (d.y < 0.0) c = horizon * 0.6;
          if (glow > 0.) {
            float s = max(dot(d, normalize(sunDir)), 0.0);
            c += glowColor * (pow(s, 6.0) * 0.55 + pow(s, 90.0) * 1.2) * glow;
          }
        }
        vec3 radiance = vec3(0.);
        if (solar > 0.) radiance = glowColor * solar * (dayDisc * 5. + 1.3 * exp(-30. * r) + .38 * exp(-5. * r));
        if (lunar > 0.) radiance += vec3(.55,.74,1.) * lunar * (moonDisc * 2.6 + exp(-12. * r) * .22);
        gl_FragColor = vec4((c * veil + radiance) / alpha, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(940, 64, 32), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -2;
  return { mesh, uniforms };
}

const Z_DUSK = new THREE.Color("#2e3f6a"), H_DUSK = new THREE.Color("#ee9758");
const Z_NIGHT = new THREE.Color("#0f1937"), H_NIGHT = new THREE.Color("#2f4669");
const Z_GREY = new THREE.Color("#7f878f"), H_GREY = new THREE.Color("#aeb4b9");
// overcast 0..1: a grey, low sky that covers the photographed one by day and hides the stars at night
export function paintDome(d: ReturnType<typeof buildDome>, s: Daylight, overcast = 0) {
  const u = d.uniforms;
  u.zenith.value.copy(Z_DUSK).lerp(Z_NIGHT, s.night);
  u.horizon.value.copy(H_DUSK).lerp(H_NIGHT, s.night);
  const grey = overcast * s.sun;
  u.zenith.value.lerp(Z_GREY, grey);
  u.horizon.value.lerp(H_GREY, grey);
  if (overcast > 0 && s.night > 0) { u.zenith.value.lerp(H_NIGHT, overcast * 0.5); }
  u.sunDir.value.copy(s.dir);
  u.solar.value = s.sun * (1 - overcast) ** 2;
  u.lunar.value = s.night * (1 - overcast);
  u.glowColor.value.setRGB(1., .86 - .34 * s.dusk, .62 - .42 * s.dusk);
  u.glow.value = s.dusk * (1 - s.night) * (1 - overcast * 0.85);
  u.opacity.value = Math.min(1, Math.max((1 - s.sun) * 1.15, overcast * 0.9));
}
