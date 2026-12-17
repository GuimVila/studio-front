// The weather where the player lives: the browser's location (only with their permission), rounded to
// about 10 km before it leaves the browser, and the current weather from Open-Meteo (free, no key).
import * as THREE from "three";

export type Weather = {
  code: number; // WMO weather code
  cloud: number; // 0..1
  rain: number; // 0..1 how hard it rains
  snow: number; // 0..1 how hard it snows
  fog: boolean;
  storm: boolean;
  temp: number; // °C
  wind: number; // km/h
};
export type Place = { lat: number; lon: number };

const round = (v: number) => Math.round(v * 10) / 10;

export function locate(): Promise<Place> {
  return new Promise((ok, fail) => {
    if (!navigator.geolocation) { fail(new Error("no_geolocation")); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: round(p.coords.latitude), lon: round(p.coords.longitude) }),
      (e) => fail(e),
      { enableHighAccuracy: false, maximumAge: 6 * 3600e3, timeout: 15000 },
    );
  });
}

export async function fetchWeather(p: Place): Promise<Weather> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&current=weather_code,cloud_cover,precipitation,rain,showers,snowfall,temperature_2m,wind_speed_10m`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`weather ${r.status}`);
  const c = (await r.json()).current as Record<string, number>;
  const code = c.weather_code ?? 0;
  const snowing = (c.snowfall ?? 0) > 0 || (code >= 71 && code <= 77) || code === 85 || code === 86;
  const wet = (c.rain ?? 0) + (c.showers ?? 0) + (snowing ? 0 : c.precipitation ?? 0) * 0.5;
  const rainy = !snowing && (wet > 0 || (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95);
  return {
    code,
    cloud: THREE.MathUtils.clamp((c.cloud_cover ?? 0) / 100, 0, 1),
    rain: rainy ? THREE.MathUtils.clamp(0.25 + wet / 4, 0.25, 1) : 0,
    snow: snowing ? THREE.MathUtils.clamp(0.3 + (c.snowfall ?? 0) / 2, 0.3, 1) : 0,
    fog: code === 45 || code === 48,
    storm: code >= 95,
    temp: c.temperature_2m ?? 0,
    wind: c.wind_speed_10m ?? 0,
  };
}

// a few words for the player
export function describe(w: Weather) {
  const sky = w.storm ? "hi ha tempesta" : w.snow ? "neva" : w.rain > 0.6 ? "plou fort" : w.rain ? "plou" : w.fog ? "hi ha boira"
    : w.cloud > 0.8 ? "està tapat" : w.cloud > 0.35 ? "hi ha núvols" : "fa sol o està serè";
  return `${sky}, ${Math.round(w.temp)} °C`;
}

// rain or snow falling around the camera
export function buildPrecipitation() {
  const n = 4000;
  const pos = new Float32Array(n * 6);
  const seed = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) seed.set([(Math.random() - 0.5) * 60, Math.random() * 30, (Math.random() - 0.5) * 60], i * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: "#dfe7ee", transparent: true, opacity: 0.6, depthWrite: false });
  const lines = new THREE.LineSegments(geo, rainMat);
  lines.frustumCulled = false;
  const sgeo = new THREE.BufferGeometry();
  // snow falls in a smaller, denser box than rain: flakes are slow and must fill the view
  const sn = 12000;
  const spos = new Float32Array(sn * 3);
  const sseed = new Float32Array(sn * 3);
  for (let i = 0; i < sn; i++) sseed.set([(Math.random() - 0.5) * 40, Math.random() * 20, (Math.random() - 0.5) * 40], i * 3);
  sgeo.setAttribute("position", new THREE.BufferAttribute(spos, 3));
  // soft round flake, so near flakes are not squares
  const dot = document.createElement("canvas");
  dot.width = dot.height = 32;
  const dc = dot.getContext("2d")!;
  const grad = dc.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.45, "rgba(255,255,255,0.85)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  dc.fillStyle = grad;
  dc.fillRect(0, 0, 32, 32);
  const snowMat = new THREE.PointsMaterial({ color: "#ffffff", size: 0.17, map: new THREE.CanvasTexture(dot), transparent: true, opacity: 0.95, depthWrite: false });
  const flakes = new THREE.Points(sgeo, snowMat);
  flakes.frustumCulled = false;
  let t = 0;
  // moves every drop; `rain` and `snow` 0..1 decide how many are shown
  function update(dt: number, cx: number, cy: number, cz: number, rain: number, snow: number, windX: number, windZ: number) {
    t += dt;
    lines.visible = rain > 0; flakes.visible = snow > 0;
    const nr = Math.floor(n * rain), ns = Math.floor(sn * snow);
    if (rain > 0) {
      for (let i = 0; i < nr; i++) {
        const sx = seed[i * 3]!, sy = seed[i * 3 + 1]!, sz = seed[i * 3 + 2]!;
        const y = 30 - ((sy + t * 22) % 30);
        const x = cx + wrap(sx + windX * (30 - y) * 0.05 - cx), z = cz + wrap(sz + windZ * (30 - y) * 0.05 - cz);
        const by = cy - 8 + y;
        pos.set([x, by, z, x - windX * 0.03, by - 1.1, z - windZ * 0.03], i * 6);
      }
      geo.setDrawRange(0, nr * 2);
      geo.attributes.position!.needsUpdate = true;
    }
    if (snow > 0) {
      for (let i = 0; i < ns; i++) {
        const sx = sseed[i * 3]!, sy = sseed[i * 3 + 1]!, sz = sseed[i * 3 + 2]!;
        const y = 20 - ((sy + t * 1.6) % 20);
        const sway = Math.sin(t * 0.9 + i) * 0.6;
        spos.set([cx + wrapNear(sx + sway + windX * t * 0.1 - cx), cy - 10 + y, cz + wrapNear(sz + Math.cos(t * 0.7 + i) * 0.6 + windZ * t * 0.1 - cz)], i * 3);
      }
      sgeo.setDrawRange(0, ns);
      sgeo.attributes.position!.needsUpdate = true;
    }
  }
  return { lines, flakes, update };
}
// keeps a coordinate within ±30 of the camera, so the drops always surround you
const wrap = (v: number) => ((((v + 30) % 60) + 60) % 60) - 30;
const wrapNear = (v: number) => ((((v + 20) % 40) + 40) % 40) - 20;
