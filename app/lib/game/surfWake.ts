import * as THREE from "three";

type WaterLevel = (x: number, z: number) => number | null;
const spacing = 0.22,
  lifetime = 0.56,
  reach = 8.8;
const rows = Math.ceil(reach / spacing) + 4;
const sample = () => ({ x: 0, y: 0, z: 0, fx: 0, fz: 0, speed: 0, t: 0, run: 0, strip: 0 });

// The tail leaves foam on the river. Each side spreads from the heading
// at the time of contact, not the board's current orientation.
export function createWake(map: THREE.Texture, level: WaterLevel) {
  const geo = new THREE.BufferGeometry();
  const attr = (size: number) =>
    new THREE.BufferAttribute(new Float32Array(rows * 4 * size), size).setUsage(THREE.DynamicDrawUsage);
  const pos = attr(3),
    uv = attr(2),
    tint = attr(4);
  const index = new THREE.BufferAttribute(new Uint16Array(rows * 12), 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("position", pos);
  geo.setAttribute("uv", uv);
  geo.setAttribute("color", tint);
  geo.setIndex(index);
  const mat = new THREE.MeshBasicMaterial({
    map,
    color: "#e1f3f5",
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  mat.forceSinglePass = true;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "Surf wake";
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;

  // Newest contact first. Keep a live row at the tail and resample the
  // path at fixed distances, even when a frame covers several metres.
  const trail = Array.from({ length: rows }, sample);
  const head = sample();
  let count = 0,
    touching = false,
    strip = 0;

  function clear() {
    count = 0;
    head.run = 0;
    touching = mesh.visible = false;
    geo.setDrawRange(0, 0);
  }
  clear();

  function push() {
    const row = trail.pop()!;
    trail.unshift(row);
    count = Math.min(rows - 1, count + 1);
    return row;
  }

  // At a fork both edges can be wet but on opposite sides of the bank.
  // Never connect a pair through dry ground or between different levels.
  function triangle(used: number, a: number, b: number, c: number) {
    const x = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
    const z = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    const water = level(x, z);
    if (water === null) return used;
    const gap = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3 - water;
    if (gap <= 0 || gap > 0.02) return used;
    index.array[used] = a;
    index.array[used + 1] = b;
    index.array[used + 2] = c;
    return used + 3;
  }

  function draw(now: number) {
    while (count && (now - trail[count - 1]!.t >= lifetime || head.run - trail[count - 1]!.run >= reach)) count--;
    let used = 0,
      previousWet = 0;
    for (let i = 0; i <= count; i++) {
      const row = i ? trail[i - 1]! : head;
      const age = Math.max(0, now - row.t);
      const distance = head.run - row.run;
      const fade = Math.max(0, 1 - age / lifetime) * (1 - THREE.MathUtils.smoothstep(distance, reach * 0.62, reach));
      const alpha = Math.min(0.84, row.speed * 0.048) * fade * fade;
      let wet = 0;
      for (let side = 0; side < 2; side++) {
        const sign = side ? 1 : -1;
        const phase = row.run * 3.1 + side * 4.7;
        const ripple = Math.sin(phase + age * 4) + 0.43 * Math.sin(phase * 2.7 - age * 6);
        const offset = 0.27 + age * (1.45 + 0.075 * row.speed) + (0.014 + age * 0.17) * ripple;
        const width = 0.155 + age * (0.71 + 0.14 * ripple);
        const k = i * 4 + side * 2;
        let valid = true;
        for (let j = 0; j < 2; j++) {
          const across = sign * (offset + (j ? width : -width));
          const x = row.x + row.fz * across,
            z = row.z - row.fx * across;
          const y = level(x, z);
          if (y === null || Math.abs(y - row.y) > 1.2) {
            valid = false;
            break;
          }
          pos.setXYZ(k + j, x, y + 0.011, z);
          uv.setXY(k + j, j, row.run * 0.37 - now * 0.48 + side * 0.41);
          tint.setXYZW(k + j, 1, 1, 1, alpha);
        }
        if (!valid) continue;
        wet |= 1 << side;
        if (!(previousWet & (1 << side))) continue;
        const next = i === 1 ? head : trail[i - 2]!;
        if (row.strip !== next.strip || next.run - row.run < 0.0001) continue;
        used = triangle(used, k - 4, k - 3, k);
        used = triangle(used, k, k - 3, k + 1);
      }
      previousWet = wet;
    }
    mesh.visible = used > 0;
    geo.setDrawRange(0, used);
    if (used) pos.needsUpdate = uv.needsUpdate = tint.needsUpdate = index.needsUpdate = true;
  }

  function step(now: number, x: number, y: number, z: number, fx: number, fz: number, speed: number) {
    const travel = Math.hypot(x - head.x, z - head.z);
    // Never draw a chord through a jump, a ramp, a restart or a teleport.
    if (touching && (travel > 4 || now - head.t > 0.16 || now < head.t)) clear();
    if (!touching) {
      strip++;
      touching = true;
      Object.assign(head, { x, y, z, fx, fz, speed, t: now, strip });
      Object.assign(push(), head);
    } else {
      const run = head.run + travel;
      for (let at = trail[0]!.run + spacing; at <= run; at += spacing) {
        const k = (at - head.run) / travel;
        const a = THREE.MathUtils.lerp(head.fx, fx, k),
          b = THREE.MathUtils.lerp(head.fz, fz, k);
        const norm = Math.hypot(a, b) || 1;
        const row = push();
        row.x = THREE.MathUtils.lerp(head.x, x, k);
        row.z = THREE.MathUtils.lerp(head.z, z, k);
        row.y = THREE.MathUtils.lerp(head.y, y, k);
        row.fx = a / norm;
        row.fz = b / norm;
        row.t = THREE.MathUtils.lerp(head.t, now, k);
        row.speed = THREE.MathUtils.lerp(head.speed, speed, k);
        row.run = at;
        row.strip = strip;
      }
      head.run = run;
      head.x = x;
      head.y = y;
      head.z = z;
      head.fx = fx;
      head.fz = fz;
      head.t = now;
      head.speed = speed;
    }
    draw(now);
  }

  function drift(now: number) {
    touching = false;
    if (count) draw(now);
  }

  return { mesh, step, drift, clear };
}

// Tile along the flow. Taper each strand at the sides, leaving pockets of
// water between clusters. A local seed keeps the game's random stream intact.
export function wakeTexture() {
  const c = document.createElement("canvas");
  c.width = 96;
  c.height = 256;
  const g = c.getContext("2d")!;
  let seed = 43;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 170; i++) {
    const y = rand() * c.height;
    const t = (y * Math.PI * 2) / c.height;
    const x = 46 + 10 * Math.sin(3 * t) + 6 * Math.sin(7 * t) + (rand() - 0.5) * 40;
    const strength = 0.28 + rand() * 0.62;
    for (let j = 0; j < 13; j++) {
      const px = x + (rand() - 0.5) * 17,
        py = y + (rand() - 0.5) * 24;
      const size = 0.55 + rand() ** 2 * 3.1;
      g.fillStyle = "rgba(255,255,255," + strength * (0.18 + rand() * 0.63) + ")";
      for (let k = -1; k <= 1; k++) {
        const cy = py + k * c.height;
        if (cy < -6 || cy > c.height + 6) continue;
        g.beginPath();
        g.ellipse(px, cy, size, size * 1.52, 0.23, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}
