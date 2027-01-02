import * as T from "three";
import { fabric, linen, weaveWidth, weaveHeight, textiles, type Textile } from "./weaves";

// The wardrobe, the flag and the kite read the same stitch chart. Empty
// means the original striped scarf. Never turn a network key into a URL.
export function flagPattern(value: unknown) {
  if (typeof value !== "string") return "";
  return value === linen.id || Object.hasOwn(textiles, value) ? value : "";
}

export const windPattern = "disseny-de-so";
export const clothTime = { value: 0 };

export function clothMap() {
  const map = new T.DataTexture(new Uint8Array(144 * 192 * 4), 144, 192);
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = true;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  return map;
}

// One small image per piece, repainted only on a change of motif.
// The loom fills upwards, one band for every place already visited.
export function paintCloth(map: T.DataTexture, designs: Textile[], loom = false) {
  const key = (loom ? "loom/" : "flag/") + designs.map((chart) => chart.id).join("/");
  if (map.name === key) return;
  map.name = key;
  const { width: w, height: h } = map.image;
  const data = map.image.data!;
  const inks = designs.map((chart) => chart.palette.map((hex) => parseInt(hex.slice(1), 16)));
  for (let y = 0; y < h; y++) {
    const band = loom ? Math.floor((y * 8) / h) : 0;
    // Centre three complete chart repeats between the two hems. On
    // the loom, reserve one repeat per excursion above the divider.
    const v = loom
      ? Math.floor((((y % 24) - 2) * weaveHeight) / 22)
      : Math.floor(((y - 9) * (3 * weaveHeight)) / (h - 18)) % weaveHeight;
    const design = designs[band],
      palette = inks[band];
    for (let x = 0; x < w; x++) {
      const side = Math.min(x, w - 1 - x),
        hem = Math.min(y, h - 1 - y);
      const u = Math.floor(((x - 8) * weaveWidth) / (w - 16));
      const stitch = design?.rows[weaveHeight - 1 - v]?.[u];
      let color = palette?.[Number(stitch)] ?? 0xd8bc8d;
      if (side < 5 || hem < 5 || (loom && y % 24 < 2)) color = 0x613326;
      else if (side < 8 || hem < 9) color = 0xf5c775;
      const index = (y * w + x) * 4;
      const yarn = 0.8 + 0.13 * ((x + y) % 2) + 0.07 * Math.sin(x * 11 + y * 7);
      data[index] = ((color >> 16) & 255) * yarn;
      data[index + 1] = ((color >> 8) & 255) * yarn;
      data[index + 2] = (color & 255) * yarn;
      data[index + 3] = 255;
    }
  }
  map.needsUpdate = true;
}

export function flagCloth() {
  const map = clothMap();
  paintCloth(map, [fabric()]);
  const cloth = new T.MeshStandardMaterial({ map, roughness: 0.96, side: T.DoubleSide });
  cloth.customProgramCacheKey = () => "valley-woven-banner";
  cloth.onBeforeCompile = (shader) => {
    shader.uniforms.uWeftTime = clothTime;
    shader.vertexShader =
      "uniform float uWeftTime;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
      float freeEnd=1.-uv.y;
      float wave=sin(uv.x*5.2+uv.y*6.-uWeftTime*2.7);
      float breeze=.55+.3*sin(uWeftTime*.93+modelMatrix[3].x);
      transformed.z+=freeEnd*breeze*(.26+.14*wave);
      transformed.x+=freeEnd*.085*wave;
      transformed.y+=freeEnd*breeze*(.041+.029*wave);`,
      );
  };
  return cloth;
}
