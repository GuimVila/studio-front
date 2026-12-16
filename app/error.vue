<template>
  <NuxtLayout>
    <section class="container page-header error-page">
      <p class="meta">{{ is404 ? $t("errorPage.code404") : $t("errorPage.codeOther", { code: statusCode }) }}</p>
      <h1 class="page-header__title">
        {{ is404 ? $t("errorPage.title404") : $t("errorPage.titleOther") }}
      </h1>
      <p class="page-header__lead">
        {{ is404 ? $t("errorPage.lead404") : $t("errorPage.leadOther") }}
      </p>
      <div class="button-row error-page__actions">
        <button class="button button--primary" type="button" @click="goHome">
          {{ $t("errorPage.home") }}
        </button>
        <NuxtLink class="button button--secondary" :to="localePath('/resources')" @click="clear">
          {{ $t("errorPage.resources") }}
        </NuxtLink>
        <NuxtLink class="button button--tertiary" :to="localePath('/contact')" @click="clear">
          {{ $t("errorPage.contact") }}
        </NuxtLink>
      </div>
    </section>
  </NuxtLayout>
</template>

<script setup>
const props = defineProps({ error: { type: Object, required: true } });
const { t } = useI18n();
const localePath = useLocalePath();
const i18nHead = useLocaleHead();

const statusCode = computed(() => props.error?.statusCode || 500);
const is404 = computed(() => statusCode.value === 404);

useHead(() => ({
  htmlAttrs: { lang: i18nHead.value.htmlAttrs?.lang || "ca" },
  title: is404.value ? t("errorPage.title404") : t("errorPage.titleOther"),
  meta: [{ name: "robots", content: "noindex" }],
}));

function clear() {
  clearError();
}

function goHome() {
  clearError({ redirect: localePath("/") });
}
</script>

<style scoped>
.error-page {
  min-height: 60vh;
}

.error-page__actions {
  margin-top: var(--space-400);
}
</style>
