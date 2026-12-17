<template>
  <HomeDoor />
</template>

<script setup>
import HomeDoor from "~/components/home/HomeDoor.vue";

const { t } = useI18n();

useSeoMeta({
  title: () => t("home.seo.title"),
  description: () => t("home.seo.description"),
});
</script>
