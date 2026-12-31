import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";

// Vercel functions do not need a writable content database to serve this
// calendar. Only paths, Catalan titles and dates enter Nitro's private runtime configuration.
export function calendarEntry(markdown: string, fallbackPath: string) {
  const block = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(markdown);
  if (!block || !/^publishedAt:/m.test(block[1]!)) return;
  const body = markdown.slice(block[0].length).replace(/<!--[\s\S]*?-->/g, "").trim();
  if (!body) return;
  const fields = parse(block[1]!);
  const path = fields.canonicalPath || fields.path || fallbackPath;
  if (typeof path !== "string" || !path.startsWith("/resources/") || typeof fields.publishedAt !== "string") return;
  const title=typeof fields.title==="string" && !fields.canonicalPath ? fields.title : undefined;
  return { path, publishedAt: fields.publishedAt as string, ...(title ? {title} : {}) };
}

export function gameCalendar(root: string) {
  return readdirSync(root, { recursive: true, encoding: "utf8" }).flatMap((file) => {
    if (!file.endsWith(".md") || /(^|[/\\])[._]/.test(file)) return [];
    const fallback = "/resources/" + file.replaceAll("\\", "/").slice(0, -3);
    const entry = calendarEntry(readFileSync(join(root, file), "utf8"), fallback);
    return entry ? [entry] : [];
  });
}
