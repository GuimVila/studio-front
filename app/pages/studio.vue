<template>
  <div>
    <HomeHero />
    <HomeTestimonial />
    <HomeProcess />
    <HomeServices />
    <HomeResources />
    <HomeClosing />
  </div>
</template>

<script setup>
// The studio page is today's home, moved (approved 2026-12-17). Until the new home is approved, "/" shows
// the same content; the canonical address of this content is /studio.
import HomeHero from "~/components/home/HomeHero.vue";
import HomeTestimonial from "~/components/home/HomeTestimonial.vue";
import HomeProcess from "~/components/home/HomeProcess.vue";
import HomeServices from "~/components/home/HomeServices.vue";
import HomeResources from "~/components/home/HomeResources.vue";
import HomeClosing from "~/components/home/HomeClosing.vue";

const { t } = useI18n();

useSeoMeta({
  title: () => t("nav.studio"),
  description: () => t("home.seo.description"),
});
</script>
