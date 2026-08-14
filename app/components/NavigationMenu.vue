<template>
  <header class="header">
    <nav class="nav-container">
      <!-- 1) Brand -->
      <div class="logo">
        <img
          src="/images/logo-web_blanc.png"
          alt="Logo dark"
          class="logo-image logo-dark"
        />
        <img
          src="/images/logo-web-negre2.png"
          alt="Logo light"
          class="logo-image logo-light"
        >
        <LocaleLink to="/" class="brand-name-link">
          <p class="brand-name">Guillem Vila</p>
        </LocaleLink>
      </div>

      <!-- 2) Links -->
      <ul class="nav-menu" :class="{ active: menuOpen }">
        <li>
          <LocaleLink to="/" class="nav-link" @click="closeMenu">
            {{ $t("nav.home") }}
          </LocaleLink>
        </li>
        <li>
          <LocaleLink to="/gallery" class="nav-link" @click="closeMenu">
            {{ $t("nav.gallery") }}
          </LocaleLink>
        </li>
        <li>
          <LocaleLink to="/services" class="nav-link" @click="closeMenu">
            {{ $t("nav.services") }}
          </LocaleLink>
        </li>
        <li>
          <LocaleLink to="/about" class="nav-link" @click="closeMenu">
            {{ $t("nav.about") }}
          </LocaleLink>
        </li>
        <li>
          <LocaleLink to="/resources" class="nav-link" @click="closeMenu">
            {{ $t("nav.resources") }}
          </LocaleLink>
        </li>
        <li>
          <LocaleLink to="/subscribe" class="nav-link" @click="closeMenu">
            {{ $t("nav.subscribe") }}
          </LocaleLink>
        </li>
        <li>
          <LocaleLink to="/contact" class="nav-link" @click="closeMenu">
            {{ $t("nav.contact") }}
          </LocaleLink>
        </li>
        <li v-if="!userStore.isLoggedIn" class="nav-auth-mobile">
          <LocaleLink to="/login" class="nav-link" @click="closeMenu">
            {{ $t("nav.login") }}
          </LocaleLink>
        </li>
        <li v-else class="nav-auth-mobile">
          <button class="nav-link nav-button" type="button" @click="logout">
            {{ $t("nav.logout") }}
          </button>
        </li>

        <!-- Mobile-only language selector inside the hamburger menu -->
        <li class="nav-sep" />
        <li class="nav-lang">
          <p class="nav-lang-title">{{ $t("nav.language") }}</p>

          <div class="nav-lang-actions">
            <button
              v-for="l in locales"
              :key="l.code"
              type="button"
              class="nav-lang-btn"
              :class="{ active: currentLocale === l.code }"
              @click="changeLocale(l.code)"
            >
              {{ l.short }}
            </button>
          </div>
        </li>
      </ul>

      <!-- 3) User actions + burger (burger només visible en mòbil) -->
      <div class="right">
        <div class="user-actions">
          <!-- Desktop-only language selector -->
          <div class="lang-desktop">
            <LanguageSelector />
          </div>

          <ToggleSwitch />

          <LocaleLink
            v-if="!userStore.isLoggedIn"
            to="/login"
            class="auth-link"
          >
            {{ $t("nav.login") }}
          </LocaleLink>

          <button
            v-else
            class="auth-link auth-button"
            type="button"
            @click="logout"
          >
            {{ $t("nav.logout") }}
          </button>
        </div>

        <button
          class="mobile-toggle"
          aria-label="Open menu"
          @click="toggleMenu"
        >
          ☰
        </button>
      </div>
    </nav>
  </header>
</template>

<script setup>
import ToggleSwitch from "~/components/ToggleSwitch.vue";
import LanguageSelector from "~/components/LanguageSelector.vue";
import { localizedSwitchRoutePath } from "~/utils/localizedRoutes";

const menuOpen = ref(false);
const userStore = useUserStore();
const localePath = useLocalePath();

function toggleMenu() {
  menuOpen.value = !menuOpen.value;
  if (import.meta.client) {
    document.documentElement.classList.toggle("nav-open", menuOpen.value);
  }
}

function closeMenu() {
  menuOpen.value = false;
  if (import.meta.client) {
    document.documentElement.classList.remove("nav-open");
  }
}

async function logout() {
  await userStore.logout();
  closeMenu();
  await navigateTo(localePath("/"));
}

// i18n for the mobile language buttons
const route = useRoute();
const { locale, setLocale } = useI18n();
const switchLocalePath = useSwitchLocalePath();

const locales = [
  { code: "ca", short: "CA" },
  { code: "es", short: "ES" },
  { code: "en", short: "EN" },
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
  if (path) {
    await navigateTo(path);
  } else {
    await setLocale(code);
  }
  closeMenu(); // close menu after changing language
}
</script>

<style scoped>
/* Logos tema */
.logo-light {
  display: none;
}
.logo-dark {
  display: block;
}

:root[data-theme="light"] .logo-dark {
  display: none;
}
:root[data-theme="light"] .logo-light {
  display: block;
}

/* Layout base: Brand | Links | Actions */
.nav-container {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

/* Brand */
.logo {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 0 1 auto;
}

.logo-image {
  height: 28px;
  width: auto;
  flex: 0 0 auto;
}

.brand-name {
  margin: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 220px;
  line-height: 1;
}

/* Links (desktop) */
.nav-menu {
  display: flex;
  align-items: center;
  gap: 18px;
  list-style: none;
  margin: 0;
  padding: 0;
  flex: 1 1 auto;
  justify-content: center;
  min-width: 0;
}

/* Actions (dreta) */
.right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 0 0 auto;
}

.user-actions {
  display: flex;
  align-items: center;
  gap: 1.5rem;
}

.nav-button {
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.nav-auth-mobile {
  display: none;
}

.auth-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 38px;
  padding: 0 0.9rem;
  border: 1px solid var(--border);
  border-radius: 999px;
  color: var(--text);
  font-size: 0.9rem;
  font-weight: 700;
  white-space: nowrap;
  transition:
    border-color 0.2s ease,
    color 0.2s ease,
    transform 0.2s ease;
}

.auth-link:hover {
  border-color: var(--accent);
  color: var(--accent-light);
  transform: translateY(-1px);
}

.auth-button {
  background: transparent;
  cursor: pointer;
}

/* Desktop-only language selector wrapper */
.lang-desktop {
  display: inline-flex;
}

/* Burger */
.mobile-toggle {
  display: none;
  align-items: center;
  justify-content: center;
  height: 38px;
  width: 42px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: transparent;
  color: inherit;
  cursor: pointer;
}

:root[data-theme="light"] .mobile-toggle {
  border-color: rgba(0, 0, 0, 0.18);
}

/* Mobile language block (hidden by default; shown in mobile menu) */
.nav-sep,
.nav-lang {
  display: none;
}

/* MÒBIL */
@media (max-width: 899px) {
  .mobile-toggle {
    display: inline-flex;
  }

  /* Hide desktop language selector on mobile */
  .lang-desktop {
    display: none;
  }

  .auth-link {
    display: none;
  }

  .nav-auth-mobile {
    display: block;
  }

  /* Links become hamburger panel */
  .nav-menu {
    display: none;
    position: absolute;
    top: 64px;
    left: 0;
    right: 0;
    padding: 14px 16px;
    flex-direction: column;
    justify-content: flex-start;
    background: rgba(0, 0, 0, 0.9);
    backdrop-filter: blur(10px);
    z-index: 50;
  }

  :root[data-theme="light"] .nav-menu {
    background: rgba(255, 255, 255, 0.92);
  }

  .nav-menu.active {
    display: block;
  }

  /* Mobile language selector inside menu */
  .nav-sep {
    display: block;
    height: 1px;
    background: var(--border);
    margin: 0.75rem 0;
  }

  .nav-lang {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .nav-lang-title {
    font-size: 0.85rem;
    margin: 0;
    color: var(--text);
    opacity: 0.9;
    text-align: center;
  }

  .nav-lang-actions {
    display: flex;
    gap: 0.75rem;
  }

  .nav-link {
    font-size: 1.2rem;
    display: block;
    text-align: center;
    padding: 0.5rem 0;
  }
  
  .nav-lang-btn {
    flex: 1;
    padding: 0.5rem;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: transparent;
    color: var(--text-secondary);
    cursor: pointer;
    letter-spacing: 0.02em;
    line-height: 1;
    transition: all 0.2s ease;
  }

  .nav-lang-btn:hover {
    color: var(--text);
    border-color: var(--border-strong);
  }

  .nav-lang-btn.active {
    color: #fff;
    border: none;
    background: linear-gradient(135deg, var(--accent-dark), var(--accent));
    box-shadow: var(--accent-shadow-1);
  }

}

/* Evita que el nom rebenti en pantalles molt petites */
@media (max-width: 380px) {
  .brand-name {
    display: none;
  }
}
</style>
