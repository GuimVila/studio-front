<template>
  <div class="language-selector">
    <label class="visually-hidden" for="lang">{{ $t("nav.language") }}</label>

    <select
      id="lang"
      class="lang-select"
      :value="current"
      :data-pointer="pointer ? '' : undefined"
      @pointerdown="pointer = true"
      @keydown="pointer = false"
      @blur="pointer = false"
      @change="onChange"
    >
      <option value="ca" :selected="current === 'ca'">CA</option>
      <option value="es" :selected="current === 'es'">ES</option>
      <option value="en" :selected="current === 'en'">EN</option>
    </select>
    <svg class="lang-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
  </div>
</template>

<script setup>
import { localizedSwitchRoutePath } from "~/utils/localizedRoutes";

const route = useRoute();
const { locale, setLocale } = useI18n();
const switchLocalePath = useSwitchLocalePath();
// Si s'ha obert amb el ratolí o el dit, no es mostra la línia de focus (només amb teclat)
const pointer = ref(false);

const supportedLocales = ["ca", "es", "en"];

const routeLocale = computed(() => {
  const firstSegment = String(route.path || "").split("/").filter(Boolean)[0];
  return supportedLocales.includes(firstSegment) ? firstSegment : null;
});

const current = computed(() => routeLocale.value || String(locale.value || "ca"));

async function onChange(e) {
  const value = String(e?.target?.value || "ca");
  if (value === current.value) return;

  const localeCookie = useCookie("i18n_redirected", {
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  localeCookie.value = value;

  const path = localizedSwitchRoutePath(route.fullPath, value) || switchLocalePath(value);
  if (path) {
    await navigateTo(path);
    return;
  }

  await setLocale(value);
}
</script>

<style scoped>
/* Selector discret: el codi i una fletxa, sense caixa */
.language-selector {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.lang-select {
  appearance: none;
  width: auto;
  min-height: var(--control-height);
  padding: 0 1.6rem 0 0.6rem;
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--content-secondary);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
  cursor: pointer;
}

.lang-select:hover:not(:disabled) {
  color: var(--content-primary);
  background: var(--surface-muted);
}

/* Chrome marca el desplegable com a enfocat també amb el ratolí:
   una línia a sota en lloc del marc coure; amb el teclat continua sent visible */
.lang-select:focus {
  outline: none;
}

.lang-select:focus-visible:not([data-pointer]) {
  color: var(--content-primary);
  border-radius: 0;
  box-shadow: inset 0 -2px 0 var(--content-primary);
}

.lang-chevron {
  position: absolute;
  right: 0.45rem;
  pointer-events: none;
  color: var(--content-secondary);
}
</style>
