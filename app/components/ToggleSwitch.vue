<template>
  <button
    class="icon-button"
    type="button"
    :aria-pressed="isDark"
    :aria-label="$t('a11y.themeToggle')"
    @click="toggle"
  >
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <!-- La icona mostra el que passarà en clicar: lluna en tema clar, sol en tema fosc -->
      <path v-if="!isDark" d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
      <g v-else>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </g>
    </svg>
  </button>
</template>

<script setup>
// El tema inicial l'aplica l'script "theme-init" de nuxt.config abans del primer pintat.
const isDark = ref(true);

function apply(dark) {
  const theme = dark ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("theme", theme);
}

function toggle() {
  isDark.value = !isDark.value;
  apply(isDark.value);
}

onMounted(() => {
  isDark.value = document.documentElement.getAttribute("data-theme") !== "light";
});
</script>
