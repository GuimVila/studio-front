const CATEGORY_SLUG_BY_LABEL: Record<string, string> = {
  "Fonaments transversals": "fonaments",
  "Llenguatge Musical": "llenguatge-musical",
  "Llenguatge musical": "llenguatge-musical",
  Harmonia: "harmonia",
  "Producció": "produccio",
  "Gravació": "gravacio",
  "Edició": "edicio",
  Mescla: "mescla",
  "Disseny de so": "disseny-de-so",
};

const LOCALIZED_CATEGORY_SLUGS: Record<string, Record<string, string>> = {
  ca: {
    fonaments: "fonaments",
    "llenguatge-musical": "llenguatge-musical",
    harmonia: "harmonia",
    produccio: "produccio",
    gravacio: "gravacio",
    edicio: "edicio",
    mescla: "mescla",
    "disseny-de-so": "disseny-de-so",
  },
  es: {
    fonaments: "fundamentos",
    "llenguatge-musical": "lenguaje-musical",
    harmonia: "armonia",
    produccio: "produccion",
    gravacio: "grabacion",
    edicio: "edicion",
    mescla: "mezcla",
    "disseny-de-so": "diseno-de-sonido",
  },
  en: {
    fonaments: "fundamentals",
    "llenguatge-musical": "musical-language",
    harmonia: "harmony",
    produccio: "production",
    gravacio: "recording",
    edicio: "editing",
    mescla: "mixing",
    "disseny-de-so": "sound-design",
  },
};

const CATEGORY_ALIASES = Object.values(LOCALIZED_CATEGORY_SLUGS).reduce<
  Record<string, string>
>((aliases, localizedSlugs) => {
  for (const [canonicalSlug, localizedSlug] of Object.entries(localizedSlugs)) {
    aliases[localizedSlug] = canonicalSlug;
  }

  return aliases;
}, {});

function slugifyCategory(input: string) {
  return input
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "")
    .replace(/-+/g, "-");
}

function titleCaseCategory(slug: string) {
  const stop = new Set(["de", "i", "a", "per", "del", "dels", "la", "el", "les", "els"]);

  return slug
    .trim()
    .toLowerCase()
    .replace(/[-_]+/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((word, index) => {
      if (index > 0 && stop.has(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

export function resourceCategorySlug(value: string | null | undefined) {
  const raw = String(value || "").trim();
  if (!raw) return "";

  const slug = CATEGORY_SLUG_BY_LABEL[raw] || slugifyCategory(raw);
  return CATEGORY_ALIASES[slug] || slug;
}

export function localizedResourceCategorySlug(
  value: string | null | undefined,
  locale: string | null | undefined
) {
  const canonicalSlug = resourceCategorySlug(value);
  if (!canonicalSlug) return "";

  const localeCode = String(locale || "ca").trim().toLowerCase();
  return LOCALIZED_CATEGORY_SLUGS[localeCode]?.[canonicalSlug] || canonicalSlug;
}

export function localizedResourcePath(
  value: string | null | undefined,
  locale: string | null | undefined
) {
  const raw = String(value || "").trim();
  if (!raw.startsWith("/resources/")) return raw || "/resources";

  const parts = raw.split("/");
  const canonicalSlug = resourceCategorySlug(parts[2]);
  const localizedSlug = localizedResourceCategorySlug(canonicalSlug, locale);

  if (localizedSlug) parts[2] = localizedSlug;

  return parts.join("/");
}

export function resourceCategoryLabel(
  value: string | null | undefined,
  t: (key: string) => string
) {
  const slug = resourceCategorySlug(value);
  if (!slug) return "";

  const key = `resourcesHub.categories.${slug}`;
  const translated = t(key);
  if (translated !== key) return translated;

  return titleCaseCategory(slug);
}
