<template>
  <div class="layout">
    <a class="skip-link" href="#contingut">{{ $t("a11y.skipToContent") }}</a>
    <NavigationMenu />

    <main id="contingut" class="main" tabindex="-1">
      <slot />
    </main>

    <AppFooter />
    <ClientOnly>
      <CookieBanner />
    </ClientOnly>
    <AnalyticsLoader />
  </div>
</template>

<script setup>
import NavigationMenu from "~/components/NavigationMenu.vue";
import AppFooter from "~/components/AppFooter.vue";
import CookieBanner from "~/components/CookieBanner.vue";
import AnalyticsLoader from "~/components/AnalyticsLoader.vue";
</script>
