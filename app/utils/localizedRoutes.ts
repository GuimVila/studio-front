import {
  localizedResourceCategorySlug,
  resourceCategorySlug,
} from "~/utils/resourceCategories";
import { localizedResourceDocumentPathFromPath } from "~/utils/resourceLocales";

const SUPPORTED_LOCALES = new Set(["ca", "es", "en"]);

function parsePath(value: string | null | undefined) {
  const raw = String(value || "/").trim() || "/";
  const parsed = new URL(raw, "https://local.invalid");
  return {
    pathname: parsed.pathname || "/",
    suffix: `${parsed.search || ""}${parsed.hash || ""}`,
  };
}

function stripLocalePrefix(pathname: string) {
  const parts = pathname.split("/").filter(Boolean);
  const first = parts[0];

  if (first && SUPPORTED_LOCALES.has(first)) {
    parts.shift();
  }

  return `/${parts.join("/")}`.replace(/\/+$/g, "") || "/";
}

function addLocalePrefix(pathname: string, locale: string) {
  const cleanPath = pathname.startsWith("/") ? pathname : `/${pathname}`;
  if (locale === "ca") return cleanPath;
  return `/${locale}${cleanPath === "/" ? "" : cleanPath}`;
}

function localizeResourcePath(pathname: string, targetLocale: string) {
  const localizedDocumentPath = localizedResourceDocumentPathFromPath(
    pathname,
    targetLocale
  );

  if (localizedDocumentPath) return localizedDocumentPath;

  const parts = pathname.split("/");
  if (parts[1] !== "resources" || !parts[2]) return pathname;

  const canonicalCategory = resourceCategorySlug(parts[2]);
  const localizedCategory = localizedResourceCategorySlug(
    canonicalCategory,
    targetLocale
  );

  if (localizedCategory) {
    parts[2] = localizedCategory;
  }

  return parts.join("/") || "/";
}

export function localizedSwitchRoutePath(
  currentFullPath: string | null | undefined,
  targetLocale: string | null | undefined
) {
  const locale = String(targetLocale || "ca").trim().toLowerCase();
  if (!SUPPORTED_LOCALES.has(locale)) return "";

  const { pathname, suffix } = parsePath(currentFullPath);
  const unprefixedPath = stripLocalePrefix(pathname);

  if (!unprefixedPath.startsWith("/resources")) return "";

  const localizedPath = localizeResourcePath(unprefixedPath, locale);
  return `${addLocalePrefix(localizedPath, locale)}${suffix}`;
}
