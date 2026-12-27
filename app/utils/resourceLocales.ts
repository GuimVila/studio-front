import { localizedResourcePath } from "~/utils/resourceCategories";

type LocalizedMeta = {
  title: string;
  objective: string;
  path: string;
};

const RESOURCE_LOCALES: Record<string, Record<string, LocalizedMeta>> = {
  "FT-01": {
    es: {
      title: "El sonido: propagación, frecuencia y representación",
      objective:
        "Entender el sonido como una onda y qué implican frecuencia, fase, polaridad y representación.",
      path: "/resources/fundamentos/ft-01-el-sonido-propagacion-frecuencia-y-representacion",
    },
    en: {
      title: "Sound: propagation, frequency and representation",
      objective:
        "Understand sound as a wave and what frequency, phase, polarity and representation imply.",
      path: "/resources/fundamentals/ft-01-sound-propagation-frequency-representation",
    },
  },
};

const RESOURCE_CANONICAL_PATHS: Record<string, string> = {
  "FT-01": "/resources/fonaments/ft-01-que-es-el-so-ona-fase-pressio",
};

function resourceId(node: Record<string, unknown> | null | undefined) {
  return String(node?.id || "").trim().toUpperCase();
}

function normalizeResourcePath(value: string | null | undefined) {
  const raw = String(value || "").trim();
  if (!raw) return "";

  try {
    const parsed = new URL(raw, "https://local.invalid");
    return parsed.pathname.replace(/\/+$/g, "") || "/";
  } catch {
    return (raw.split(/[?#]/)[0] ?? "").replace(/\/+$/g, "") || "/";
  }
}

function resourceIdFromPath(value: string | null | undefined) {
  const path = normalizeResourcePath(value);
  if (!path) return "";

  for (const [id, canonicalPath] of Object.entries(RESOURCE_CANONICAL_PATHS)) {
    if (normalizeResourcePath(canonicalPath) === path) return id;

    const localizedPaths = Object.values(RESOURCE_LOCALES[id] || {}).map(
      (meta) => meta.path
    );

    if (localizedPaths.some((localizedPath) => normalizeResourcePath(localizedPath) === path)) {
      return id;
    }
  }

  return "";
}

export function localizedResourceTitle(
  node: Record<string, unknown> | null | undefined,
  locale: string | null | undefined
) {
  const localeCode = String(locale || "ca").trim().toLowerCase();
  return (
    RESOURCE_LOCALES[resourceId(node)]?.[localeCode]?.title ||
    String(node?.title || "")
  );
}

export function localizedResourceSummary(
  node: Record<string, unknown> | null | undefined,
  locale: string | null | undefined
) {
  const localeCode = String(locale || "ca").trim().toLowerCase();
  return (
    RESOURCE_LOCALES[resourceId(node)]?.[localeCode]?.objective ||
    String(node?.objective || node?.module || node?.resourceType || "").trim()
  );
}

export function localizedResourceDocumentPath(
  node: Record<string, unknown> | null | undefined,
  locale: string | null | undefined
) {
  const localeCode = String(locale || "ca").trim().toLowerCase();
  const localizedPath = RESOURCE_LOCALES[resourceId(node)]?.[localeCode]?.path;

  return localizedPath || localizedResourcePath(String(node?.path || "/resources"), locale);
}

export function localizedResourceDocumentPathFromPath(
  value: string | null | undefined,
  locale: string | null | undefined
) {
  const id = resourceIdFromPath(value);
  if (!id) return "";

  const localeCode = String(locale || "ca").trim().toLowerCase();
  return (
    RESOURCE_LOCALES[id]?.[localeCode]?.path ||
    RESOURCE_CANONICAL_PATHS[id] ||
    normalizeResourcePath(value)
  );
}
