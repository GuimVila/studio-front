<template>
  <div>
    <NuxtRouteAnnouncer />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </div>
</template>

<script setup>
const { t } = useI18n();
const i18nHead = useLocaleHead({ seo: true });

useHead(() => ({
  htmlAttrs: { lang: i18nHead.value.htmlAttrs?.lang || "ca" },
  link: i18nHead.value.link || [],
  meta: i18nHead.value.meta || [],
  titleTemplate: (title) =>
    title && !title.includes("Guillem Vila")
      ? `${title} | Guillem Vila`
      : title || t("home.seo.title"),
}));
</script>

<style>
.page-enter-active,
.page-leave-active {
  transition: opacity var(--motion-normal) ease;
}
.page-enter-from,
.page-leave-to {
  opacity: 0;
}
</style>
