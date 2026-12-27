import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { defineNuxtModule } from "@nuxt/kit";

// The CLI clears buildDir after loading the modules. During prepare only, Content
// skips indexing, so its empty templates would wipe the running dev server's index.
// Preserve a complete set in memory until the CLI writes the generated files.
// Normal dev and production builds always regenerate them from Markdown.
export default defineNuxtModule({
  meta: { name: "preserve-content-index" },
  setup(_, nuxt) {
    if (!nuxt.options._prepare) return;
    const saved = new Map<string, string>();
    for (const name of ["content/database.compressed.mjs", "content/sql_dump.txt", "content/manifest.ts", "content/components.ts"]) {
      const file = join(nuxt.options.buildDir, name);
      if (!existsSync(file)) return;
      const text = readFileSync(file, "utf8");
      if (!text) return;
      saved.set(name, text);
    }
    nuxt.hook("app:templates", (app) => {
      for (const template of app.templates) {
        if (typeof template === "string" || !template.filename) continue;
        const text = saved.get(template.filename);
        if (text) template.getContents = () => text;
      }
    });
  },
});
