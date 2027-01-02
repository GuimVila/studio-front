<template>
  <header class="site-header">
    <div class="site-header__inner">
      <LocaleLink to="/" class="brand" @click="closeMenu">
        <img
          src="/images/logo-web_blanc.png"
          alt=""
          class="brand__logo brand__logo--dark"
          width="28"
          height="28"
        >
        <img
          src="/images/logo-web-negre2.png"
          alt=""
          class="brand__logo brand__logo--light"
          width="28"
          height="28"
        >
        <!-- Approved (maqueta 41): the same drawn name as the home -->
        <svg class="brand__name" viewBox="-12 -38 698 190" fill="none" stroke="currentColor" stroke-width="15" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Guillem Vila"><path d="M60,70 A30,30 0 1,1 60,69.9 M60,40 V112 A28,28 0 0,1 32,140 H14 M84,40 V70 A30,30 0 0,0 144,70 M144,40 V100 M168,40 V100 M168,12 V22 M192,-14 V100 M216,2 V100 M240,70 H300 A30,30 0 1,0 291.2,91.2 M324,40 V100 M324,65 A25,25 0 0,1 374,65 V100 M374,65 A25,25 0 0,1 424,65 V100 M482,40 L512,100 L542,40 M566,40 V100 M566,4 V22 M590,-26 V100 M674,70 A30,30 0 1,1 674,69.9 M674,40 V100"/></svg>
      </LocaleLink>

      <nav class="site-nav" :aria-label="$t('a11y.mainNav')">
        <LocaleLink
          v-for="item in links"
          :key="item.to"
          :to="item.to"
          class="site-nav__link"
        >
          {{ item.label }}
        </LocaleLink>
      </nav>

      <div class="site-tools">
        <div class="site-tools__util">
          <LanguageSelector class="site-tools__desktop" />
          <ToggleSwitch />
          <span class="site-tools__sep site-tools__desktop" aria-hidden="true" />
          <LocaleLink
            v-if="!userStore.isLoggedIn"
            to="/login"
            class="site-tools__login site-tools__desktop"
          >
            {{ $t("nav.login") }}
          </LocaleLink>
          <button
            v-else
            class="site-tools__login site-tools__desktop"
            type="button"
            @click="logout"
          >
            {{ $t("nav.logout") }}
          </button>
        </div>
        <LocaleLink
          to="/contact"
          class="button button--primary site-tools__desktop site-tools__contact"
        >
          {{ $t("nav.contact") }}
        </LocaleLink>

        <button
          class="icon-button site-tools__burger"
          type="button"
          :aria-expanded="menuOpen"
          aria-controls="menu-mobil"
          :aria-label="menuOpen ? $t('a11y.menuClose') : $t('a11y.menuOpen')"
          @click="toggleMenu"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path v-if="!menuOpen" d="M4 7h16M4 12h16M4 17h16" />
            <path v-else d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
    </div>

    <div
      v-show="menuOpen"
      id="menu-mobil"
      class="mobile-menu"
      @keydown.esc="closeMenu(true)"
    >
      <nav class="container mobile-menu__nav" :aria-label="$t('a11y.mainNav')">
        <LocaleLink
          v-for="item in mobileLinks"
          :key="item.to"
          :to="item.to"
          class="mobile-menu__link"
          @click="closeMenu()"
        >
          {{ item.label }}
        </LocaleLink>
        <button
          v-if="userStore.isLoggedIn"
          class="mobile-menu__link"
          type="button"
          @click="logout"
        >
          {{ $t("nav.logout") }}
        </button>
        <LocaleLink
          to="/contact"
          class="button button--primary mobile-menu__contact"
          @click="closeMenu()"
        >
          {{ $t("nav.contact") }}
        </LocaleLink>

        <div class="mobile-menu__lang" role="group" :aria-label="$t('nav.language')">
          <button
            v-for="l in locales"
            :key="l.code"
            type="button"
            class="button button--secondary"
            :aria-pressed="currentLocale === l.code"
            @click="changeLocale(l.code)"
          >
            {{ l.label }}
          </button>
        </div>
      </nav>
    </div>
  </header>
</template>

<script setup>
import ToggleSwitch from "~/components/ToggleSwitch.vue";
import LanguageSelector from "~/components/LanguageSelector.vue";
import { localizedSwitchRoutePath } from "~/utils/localizedRoutes";

const { t, locale, setLocale } = useI18n();
const menuOpen = ref(false);
const userStore = useUserStore();
const localePath = useLocalePath();
const route = useRoute();
const switchLocalePath = useSwitchLocalePath();

// Proposta B aprovada: Inici el fa el logo i Subscriu-te és al peu; Contacte va a part, com a botó
// menu: Música, Estudi, Serveis, Recursos, Sobre mi (Serveis back on 2026-12-18, at the owner's request)
const links = computed(() => [
  { to: "/music", label: t("nav.music") },
  { to: "/poetry", label: t("nav.poetry") },
  { to: "/studio", label: t("nav.studio") },
  { to: "/services", label: t("nav.services") },
  { to: "/resources", label: t("nav.resources") },
  { to: "/hall", label: t("nav.hall") },
  { to: "/about", label: t("nav.about") },
]);

const mobileLinks = computed(() => [
  ...links.value,
  ...(userStore.isLoggedIn ? [] : [{ to: "/login", label: t("nav.login") }]),
]);

function toggleMenu() {
  menuOpen.value = !menuOpen.value;
}

function closeMenu(returnFocus = false) {
  if (!menuOpen.value) return;
  menuOpen.value = false;
  if (returnFocus && import.meta.client) {
    document.querySelector(".site-tools__burger")?.focus();
  }
}

watch(() => route.fullPath, () => closeMenu());

watch(menuOpen, (open) => {
  if (import.meta.client) document.documentElement.classList.toggle("nav-open", open);
});

async function logout() {
  await userStore.logout();
  closeMenu();
  await navigateTo(localePath("/"));
}

const locales = [
  { code: "ca", label: "Català" },
  { code: "es", label: "Castellano" },
  { code: "en", label: "English" },
];

const currentLocale = computed(() => {
  const firstSegment = String(route.path || "").split("/").filter(Boolean)[0];
  return locales.some((l) => l.code === firstSegment)
    ? firstSegment
    : String(locale.value || "ca");
});

async function changeLocale(code) {
  if (code === currentLocale.value) return;
  const localeCookie = useCookie("i18n_redirected", {
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  localeCookie.value = code;
  const path = localizedSwitchRoutePath(route.fullPath, code) || switchLocalePath(code);
  if (path) await navigateTo(path);
  else await setLocale(code);
  closeMenu();
}
</script>

<style scoped>
.site-header {
  position: fixed;
  inset: 0 0 auto;
  z-index: var(--layer-header);
  background: var(--surface-header);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--border-default);
}

/* Tres grups a tota l'amplada: marca, menú centrat, eines + Contacte */
.site-header__inner {
  height: var(--header-height);
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: var(--space-300);
  padding-inline: clamp(1.25rem, 3vw, 3rem);
}

.brand {
  justify-self: start;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: var(--space-150);
  min-height: var(--control-height);
  font-size: 1.05rem;
  font-weight: var(--font-weight-semibold);
  letter-spacing: var(--tracking-title);
  white-space: nowrap;
}

.brand__name {
  display: block;
  height: 24px;
  width: auto;
}

.brand__logo {
  height: 28px;
  width: auto;
}

.brand__logo--light {
  display: none;
}

:root[data-theme="light"] .brand__logo--dark {
  display: none;
}

:root[data-theme="light"] .brand__logo--light {
  display: block;
}

.site-nav {
  display: flex;
  gap: var(--space-050);
}

.site-nav__link {
  display: inline-flex;
  align-items: center;
  min-height: var(--control-height);
  padding-inline: 0.95rem;
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-medium);
  color: var(--content-secondary);
  transition: color var(--motion-fast) ease;
}

.site-nav__link:hover {
  color: var(--content-primary);
}

.site-nav__link.router-link-active {
  color: var(--content-primary);
  box-shadow: inset 0 -2px 0 var(--content-primary);
}

.site-tools {
  justify-self: end;
  display: flex;
  align-items: center;
  gap: var(--space-250);
}

/* Eines en gris, petites: no competeixen amb Contacte */
.site-tools__util {
  display: flex;
  align-items: center;
  gap: 0.1rem;
}

.site-tools__util :deep(.icon-button) {
  color: var(--content-secondary);
}

.site-tools__sep {
  width: 1px;
  height: 1.25rem;
  margin-inline: var(--space-100);
  background: var(--border-strong);
}

.site-tools__login {
  display: inline-flex;
  align-items: center;
  min-height: var(--control-height);
  padding-inline: var(--space-100);
  color: var(--content-secondary);
  font-weight: var(--font-weight-medium);
}

.site-tools__login:hover {
  color: var(--content-primary);
}

.site-tools__contact {
  min-height: 2.5rem;
  padding-inline: var(--space-200);
  font-size: 0.95rem;
}

.site-tools__burger {
  display: none;
}

.mobile-menu {
  border-top: 1px solid var(--border-default);
  background: var(--surface-page);
  box-shadow: var(--shadow-lg);
  max-height: calc(100dvh - var(--header-height));
  overflow-y: auto;
}

.mobile-menu__nav {
  display: grid;
  padding-block: var(--space-200) var(--space-400);
}

.mobile-menu__link {
  display: flex;
  align-items: center;
  min-height: 3.25rem;
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-semibold);
  letter-spacing: var(--tracking-title);
  border-bottom: 1px solid var(--border-default);
  text-align: left;
}

.mobile-menu__link.router-link-active {
  box-shadow: inset 3px 0 0 var(--content-primary);
  padding-left: var(--space-150);
}

.mobile-menu__contact {
  margin-top: var(--space-250);
  min-height: 3rem;
}



.mobile-menu__lang {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--space-100);
  margin-top: var(--space-300);
}

.mobile-menu__lang [aria-pressed="true"] {
  background: var(--content-primary);
  border-color: var(--content-primary);
  color: var(--surface-page);
}

@media (max-width: 1199px) {
  .site-nav,
  .site-tools__desktop {
    display: none;
  }

  .site-header__inner {
    grid-template-columns: 1fr auto;
  }

  .site-tools__burger {
    display: inline-grid;
  }
}

@media (min-width: 1200px) {
  .mobile-menu {
    display: none;
  }
}
</style>
