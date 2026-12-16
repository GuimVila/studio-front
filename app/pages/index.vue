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
import HomeHero from "~/components/home/HomeHero.vue";
import HomeTestimonial from "~/components/home/HomeTestimonial.vue";
import HomeProcess from "~/components/home/HomeProcess.vue";
import HomeServices from "~/components/home/HomeServices.vue";
import HomeResources from "~/components/home/HomeResources.vue";
import HomeClosing from "~/components/home/HomeClosing.vue";

const { t } = useI18n();

useSeoMeta({
  title: () => t("home.seo.title"),
  description: () => t("home.seo.description"),
});
</script>
