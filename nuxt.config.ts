import { fileURLToPath } from "node:url";
import { gameCalendar } from "./scripts/game-calendar";
import { readFileSync } from "node:fs";

const roadmap: { nodes: { categorySlug: string; path: string }[] } = JSON.parse(
  readFileSync(new URL("./data/roadmap.json", import.meta.url), "utf8")
);

const localizedCategorySlugs = {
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
} as const;

function localizedResourceRoute(route: string, locale: keyof typeof localizedCategorySlugs) {
  if (!route.startsWith("/resources/")) return route;

  const parts = route.split("/");
  const localizedSlug =
    localizedCategorySlugs[locale][
      parts[2] as keyof (typeof localizedCategorySlugs)["ca"]
    ];

  if (localizedSlug) parts[2] = localizedSlug;

  return parts.join("/");
}

const resourceRoutes = Array.from(
  new Set([
    "/resources",
    "/resources/roadmap",
    ...(roadmap.nodes || []).map((node) => `/resources/${node.categorySlug}`),
    ...(roadmap.nodes || []).map((node) => node.path).filter(Boolean),
  ])
);

const localizedPrerenderRoutes = [
  { code: "ca" as const, prefix: "" },
  { code: "es" as const, prefix: "/es" },
  { code: "en" as const, prefix: "/en" },
].flatMap(({ code, prefix }) =>
  resourceRoutes.flatMap((route) => {
    const localizedRoute = localizedResourceRoute(route, code);
    return localizedRoute === route
      ? [`${prefix}${route}`]
      : [`${prefix}${localizedRoute}`, `${prefix}${route}`];
  })
);

const translatedResourceRoutes = [
  "/es/resources/fundamentos/ft-01-el-sonido-propagacion-frecuencia-y-representacion",
  "/en/resources/fundamentals/ft-01-sound-propagation-frequency-representation",
];

const prerenderRoutes = Array.from(
  new Set([...localizedPrerenderRoutes, ...translatedResourceRoutes])
);

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  app: {
    pageTransition: { name: "page", mode: "out-in" },
    head: {
      script: [
        {
          // Aplica el tema abans del primer pintat (evita el parpelleig fosc→clar)
          key: "theme-init",
          innerHTML:
            "(function(){try{var t=localStorage.getItem('theme');if(t!=='dark'&&t!=='light'){t=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.setAttribute('data-theme',t)}catch(e){}})()",
          tagPosition: "head",
        },
      ],
    },
  },

  compatibilityDate: "2025-07-15",
  devtools: { enabled: true },
  experimental: {
    payloadExtraction: false,
  },
  ssr: true,
  nitro: {
    preset: process.env.NITRO_PRESET || "vercel",
    // the game's models and textures: the browser keeps them instead of asking for 28 MB again on every visit
    routeRules: {
      "/api/game-articles": { headers: { "cache-control": "no-store" } },
      "/game/**": { headers: { "cache-control": "public, max-age=604800, stale-while-revalidate=2592000" } },
    },
    prerender: {
      // The single-host build can serve articles on request. Avoid rendering
      // every translation and alias of the entire roadmap on a small VPS.
      routes: process.env.NITRO_PRESET === "node-server" ? ["/resources", "/es/resources", "/en/resources"] : prerenderRoutes,
    },
  },

  runtimeConfig: {
    gameCalendar: gameCalendar(fileURLToPath(new URL("./content/resources/", import.meta.url))),
    public: {
      apiBase: process.env.NUXT_PUBLIC_API_BASE || "https://api.guillemvila.com/api",
      // temps real del joc (Laravel Reverb); es poden canviar amb NUXT_PUBLIC_REVERB_*
      reverbKey: "",
      reverbHost: "",
      reverbPort: 443,
      reverbScheme: "https",
    },
  },

  // Both variable families are bundled below. Do not query remote font
  // providers for these names or the system fallbacks during the build.
  ui: { fonts: false },

  css: [
    "~/assets/css/layers.css",
    "@fontsource-variable/schibsted-grotesk/wght.css",
    "@fontsource-variable/source-serif-4/wght.css",
    "@fontsource-variable/source-serif-4/wght-italic.css",
    "~/assets/css/tokens.css",
    "~/assets/css/base.css",
    "~/assets/css/main.css",
    "~/assets/css/components.css",
  ],

  modules: [
    "@nuxt/hints",
    "@nuxt/eslint",
    "@nuxt/content",
    "@nuxt/image",
    "@nuxt/scripts",
    "@nuxt/ui",
    "@nuxt/test-utils",
    "motion-v/nuxt",
    "@pinia/nuxt",
    "@nuxtjs/sitemap",
    "@nuxtjs/i18n",
  ],

  mdc: {
    headings: {
      anchorLinks: false,
    },
  },

  image: {
    format: ["avif", "webp", "jpeg"],
    quality: 70,
    screens: {
      xs: 480,
      sm: 640,
      md: 768,
      lg: 1024,
      xl: 1280,
      xxl: 1536,
    },
  },

  site: {
    url: "https://guillemvila.com",
    name: "Guillem Vila",
  },

  sitemap: {
    exclude: [
      "/subscribe/error",
      "/subscribe/confirmed",
      "/gallery",
      "/**/gallery",
      "/music",
      "/portfolio",
      "/login",
      "/register",
      "/verify-email",
      "/**/music",
      "/**/portfolio",
      "/**/login",
      "/**/register",
      "/**/verify-email",
    ],
  },
  // graphics test pages: only while developing, never on the public site
  ignore: process.env.NODE_ENV === "production" ? ["pages/mockups/**"] : [],
  i18n: {
    strategy: "prefix_except_default",
    defaultLocale: "ca",
    detectBrowserLanguage: false,
    locales: [
      { code: "ca", language: "ca-ES", name: "Català", file: "ca.json" },
      { code: "es", language: "es-ES", name: "Castellano", file: "es.json" },
      { code: "en", language: "en-US", name: "English", file: "en.json" },
    ],
  },
});
