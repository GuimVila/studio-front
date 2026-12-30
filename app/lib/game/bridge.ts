// The deck follows the shear between the two banks, plus a parabolic rise.
// railInset is measured from the outside edge to the centre of the rail.
export const BRIDGE_WOOD = {
  l: 13,
  w: 2,
  rise: 0.75,
  railInset: 0.08,
  thickness: 0.1,
  height: 1.05,
};
export const BRIDGE_STONE = {
  l: 15,
  w: 2.8,
  rise: 1.4,
  railInset: 0.15,
  thickness: 0.4,
  height: 0.8,
};
type Span = typeof BRIDGE_WOOD;
type Point = { x: number; z: number; y: number };
export const bridgeRise = (b: Span, u: number) =>
  b.rise * Math.max(0, 1 - (u / (b.l / 2)) ** 2);

// Local coordinates, before the same stretch and shear as the real deck.
// A fine line along each rail and a wider return at each end make both
// landings visible even when the water reflects a bright sky.
export function bridgeMarks(span: Span, outline = false) {
  const half = span.l / 2, edge = span.w / 2, pad = outline ? .037 : 0;
  const points: number[] = [];
  function strip(a: number, b: number, z: number, end: number) {
    const y0 = bridgeRise(span,a), y1 = bridgeRise(span,b);
    points.push(a,y0,z, b,y1,z, b,y1,end, a,y0,z, b,y1,end, a,y0,end);
  }
  for (const sign of [-1,1]) {
    for (let i=0; i<32; i++) {
      const a = -half + span.l*i/32;
      const w = i < 2 || i >= 30 ? .10 : .038;
      strip(a,a+span.l/32,sign*(edge+w+pad),sign*(edge-w-pad));
    }
    for (const side of [-1,1]) {
      strip(side*(half-.13-pad),side*(half+pad),sign*(edge+pad),sign*(edge-.63-pad));
    }
  }
  return points;
}

export function bridgeDeck(
  span: Span,
  centre: Point,
  angle: number,
  slope: number,
  rails: number,
) {
  return {
    span,
    x: centre.x,
    y: centre.y,
    z: centre.z,
    c: Math.cos(angle),
    s: Math.sin(angle),
    slope,
    rails,
  };
}
type Deck = ReturnType<typeof bridgeDeck>;
const top = (d: Deck, u: number) => d.y + u * d.slope + bridgeRise(d.span, u);

export function bridgeFloor(d: Deck, x: number, z: number, feet: number) {
  const dx = x - d.x,
    dz = z - d.z,
    u = dx * d.c - dz * d.s;
  if (
    // Rotating or subtracting world coordinates can put an exact edge
    // a few ulps outside the deck (e.g. 215.4 - 214).
    Math.abs(u) > d.span.l / 2 + 1e-8 ||
    Math.abs(dx * d.s + dz * d.c) > d.span.w / 2 + 1e-8
  )
    return -Infinity;
  const y = top(d, u);
  return feet > y - 0.7 ? y : -Infinity;
}

// In local coordinates slide along a rail instead of letting the centre
// cross it in one step. The last two construction pieces are -Z, then +Z.
export function bridgeContact(
  d: Deck,
  prev: Point,
  x: number,
  z: number,
  radius: number,
): [number, number] | null {
  const { span: b, c, s } = d;
  const dx = x - d.x,
    dz = z - d.z,
    u = dx * c - dz * s,
    v = dx * s + dz * c;
  const h = b.l / 2;
  if (!d.rails || Math.abs(u) > h + radius) return null;
  const prevU = (prev.x - d.x) * c - (prev.z - d.z) * s;
  const prevV = (prev.x - d.x) * s + (prev.z - d.z) * c;
  const feet = prev.y - top(d, Math.max(-h, Math.min(h, prevU)));
  if (feet <= -0.7 || feet > b.height) return null;
  const end = Math.max(0, Math.abs(u) - h);
  const reach =
    b.thickness / 2 + Math.sqrt(Math.max(0, radius * radius - end * end));
  const centre = b.w / 2 - b.railInset;
  for (let i = 0; i < d.rails; i++) {
    const sign = i === 0 ? -1 : 1;
    const before = prevV * sign - centre,
      after = v * sign - centre;
    const side = before > 0 ? 1 : -1;
    if (
      after * side >= reach ||
      (Math.abs(before) < reach && after * side > Math.abs(before))
    )
      continue;
    // Allow walking past the end without being pulled sideways.
    if (end > 0 && Math.abs(prevU) > h && Math.abs(after) > reach) continue;
    const slide = sign * (side * reach - after);
    return [x + s * slide, z + c * slide];
  }
  return null;
}

// A bridge may meet the edge of a steep channel rather than a walkable
// bank. Select the shortest span with a short, traversable landing at
// both ends. The same length drives the mesh, contacts and preview.
export function fitBanks(
  b: Span,
  x: number,
  z: number,
  angle: number,
  ground: (x: number, z: number) => number,
) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const height = (u: number) => ground(x + u * c, z - u * s);
  const approach = (u: number, dir: number, base: number) => {
    for (let i = 1; i <= 4; i++) {
      const next = height(u + dir * i * 0.25);
      if (Math.abs(next - base) > 0.28) return false;
      base = next;
    }
    return true;
  };
  for (let i = 0; ; i++) {
    const half = b.l / 2 + i * 0.25,
      a = height(half),
      other = height(-half);
    const ok = approach(half, 1, a) && approach(-half, -1, other);
    if (ok || i === 6)
      return {
        l: 2 * half,
        y: (a + other) / 2,
        slope: (a - other) / (2 * half),
        lower: Math.min(a, other),
        ok,
      };
  }
}
