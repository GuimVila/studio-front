export const crops = ["wheat", "carrot", "flax", "sunflower"] as const;
export type Crop = (typeof crops)[number];
export type Field = { width: number; rows: Crop[] };
export const cropNames = {
  wheat: "Blat",
  carrot: "Pastanaga",
  flax: "Lli",
  sunflower: "Gira-sol",
};
export const defaultField: Field = {
  width: 3,
  rows: ["wheat", "carrot", "wheat"],
};

// A plot is bounded even when it comes from another player's save.
export function readField(input: unknown): Field {
  const f = input as Partial<Field> | null;
  if (
    f &&
    Number.isInteger(f.width) &&
    f.width! >= 1 &&
    f.width! <= 5 &&
    Array.isArray(f.rows) &&
    f.rows.length >= 1 &&
    f.rows.length <= 4 &&
    f.rows.every((k) => crops.includes(k))
  ) {
    return { width: f.width!, rows: f.rows.slice() };
  }
  return { width: defaultField.width, rows: [...defaultField.rows] };
}
export function dimensions(a: number, b: number) {
  const x = a % 5,
    y = Math.floor(a / 5),
    u = b % 5,
    v = Math.floor(b / 5);
  return {
    left: Math.min(x, u),
    top: Math.min(y, v),
    width: 1 + Math.abs(x - u),
    height: 1 + Math.abs(y - v),
  };
}
export function fieldHalf(f: Field): [number, number] {
  return [f.width / 2, f.rows.length / 2];
}
export const rowCost = (width: number) => Math.ceil(width / 2);
export function produce(f: Field) {
  const stock = { wheat: 0, carrot: 0, flax: 0, sunflower: 0 };
  for (const k of f.rows) stock[k] += f.width;
  return stock;
}
export function newGranary() {
  return {
    wheat: 0,
    carrot: 0,
    flax: 0,
    oven: false,
    sunSeed: false,
    seed: false,
    linen: false,
  };
}
export function readGranary(input?: Partial<ReturnType<typeof newGranary>>) {
  const stock = newGranary();
  for (const k of ["wheat", "carrot", "flax"] as const) {
    const n = input?.[k];
    if (typeof n === "number" && Number.isSafeInteger(n) && n > 0) stock[k] = n;
  }
  stock.oven = input?.oven === true;
  stock.sunSeed = input?.sunSeed === true;
  stock.seed = input?.seed === true;
  stock.linen = input?.linen === true;
  return stock;
}
export function fieldDistance(f: Field, x: number, z: number, rot: number) {
  const c = Math.cos(rot),
    s = Math.sin(rot);
  return Math.hypot(
    Math.max(0, Math.abs(x * c - z * s) - f.width / 2),
    Math.max(0, Math.abs(x * s + z * c) - f.rows.length / 2),
  );
}

// Reuse the last patch of terrain, but always check movable obstacles and
// the player's position in the ordinary placement pass.
export function fieldSurvey(
  height: (x: number, z: number) => number,
  water: (x: number, z: number) => number | null,
) {
  const column = new Float64Array(9);
  let prevX = NaN,
    prevZ = NaN,
    angle = 0,
    width = 0,
    depth = 0,
    answer = "";
  return (plan: Field, x: number, z: number, rot: number) => {
    if (
      prevX === x &&
      prevZ === z &&
      angle === rot &&
      width === plan.width &&
      depth === plan.rows.length
    )
      return answer;
    prevX = x;
    prevZ = z;
    angle = rot;
    width = plan.width;
    depth = plan.rows.length;
    const c = Math.cos(rot),
      s = Math.sin(rot);
    for (let i = 0; i <= 2 * width; i++)
      for (let j = 0; j <= 2 * depth; j++) {
        const tx = (i - width) * 0.5,
          tz = (j - depth) * 0.5;
        const u = x + tx * c + tz * s,
          v = z - tx * s + tz * c;
        if (water(u, v) !== null)
          return (answer = "El camp ha de quedar fora de l’aigua.");
        const h = height(u, v);
        if (
          (i > 0 && Math.abs(h - column[j]!) > 0.22) ||
          (j > 0 && Math.abs(h - column[j - 1]!) > 0.22)
        )
          return (answer = "Aquí fa massa pendent.");
        column[j] = h;
      }
    return (answer = "");
  };
}
