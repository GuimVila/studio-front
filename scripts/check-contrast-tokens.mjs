#!/usr/bin/env node
// Comprova que els parells de tokens de tokens.css compleixen WCAG 2.1 AA
// en tema fosc i clar. Surt amb codi 1 si algun parell falla.
// Ús: node scripts/check-contrast-tokens.mjs [--report]
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../app/assets/css/tokens.css", import.meta.url), "utf8");

function block(selectorRegex) {
  const m = css.match(selectorRegex);
  if (!m) throw new Error(`No s'ha trobat el bloc ${selectorRegex}`);
  const start = css.indexOf("{", m.index) + 1;
  let depth = 1, i = start;
  while (depth && i < css.length) { if (css[i] === "{") depth++; if (css[i] === "}") depth--; i++; }
  const body = css.slice(start, i - 1);
  return Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((x) => [x[1], x[2].trim()]));
}

const dark = block(/:root\s*\{/);
const light = { ...dark, ...block(/:root\[data-theme="light"\]\s*\{/) };

function resolve(vars, value, seen = new Set()) {
  const v = value.trim();
  const ref = v.match(/^var\((--[\w-]+)\)$/);
  if (ref) { if (seen.has(ref[1])) throw new Error("cicle " + ref[1]); seen.add(ref[1]); return resolve(vars, vars[ref[1]], seen); }
  return v;
}
function rgb(value) {
  let m = value.match(/^#([0-9a-f]{6})$/i);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)).concat(1);
  m = value.match(/^rgb\(\s*(\d+)\s+(\d+)\s+(\d+)\s*(?:\/\s*([\d.]+)%?)?\s*\)$/);
  if (m) return [+m[1], +m[2], +m[3], m[4] ? +m[4] / 100 : 1];
  throw new Error("Color no reconegut: " + value);
}
const over = (fg, bg) => fg.slice(0, 3).map((c, i) => c * fg[3] + bg[i] * (1 - fg[3]));
const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

const surfaces = ["--surface-page", "--surface-default", "--surface-raised"];
const pairs = [];
for (const fg of ["--content-primary", "--content-secondary", "--content-tertiary", "--accent-text", "--status-success-text", "--status-danger-text"])
  for (const bg of surfaces) pairs.push([fg, bg, 4.5]);
for (const fg of ["--content-primary", "--content-secondary"]) pairs.push([fg, "--surface-muted", 4.5]);
pairs.push(["--action-primary-text", "--action-primary-bg", 4.5], ["--action-primary-text", "--action-primary-bg-hover", 4.5]);
for (const bg of surfaces) pairs.push(["--control-border", bg, 3], ["--focus-ring", bg, 3]);
pairs.push(["--content-inverse", "--surface-inverse", 4.5]);
// Text blanc sobre foto amb la capa --overlay-photo (pitjor cas: foto blanca)
pairs.push(["#ffffff", "--overlay-photo@#ffffff", 4.5]);

let failures = 0;
const report = process.argv.includes("--report");
for (const [name, vars] of [["fosc", dark], ["clar", light]]) {
  for (const [fg, bg, min] of pairs) {
    const [bgName, base] = bg.split("@");
    let b = rgb(resolve(vars, bgName.startsWith("--") ? `var(${bgName})` : bgName));
    if (base) b = over(b, rgb(base)).concat(1);
    else if (b[3] < 1) b = over(b, rgb(resolve(vars, "var(--surface-page)"))).concat(1);
    let f = rgb(resolve(vars, fg.startsWith("--") ? `var(${fg})` : fg));
    if (f[3] < 1) f = over(f, b).concat(1);
    const r = ratio(f, b);
    const ok = r >= min;
    if (!ok) failures++;
    if (report || !ok) console.log(`${ok ? "✓" : "✗"} [${name}] ${fg} sobre ${bg}: ${r.toFixed(2)}:1 (mínim ${min})`);
  }
}
if (failures) { console.error(`\n${failures} parell(s) per sota del mínim WCAG AA.`); process.exit(1); }
console.log(`Contrast de tokens correcte (${pairs.length * 2} parells).`);
