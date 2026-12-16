<template>
  <div class="container">
    <header class="page-header form-column">
      <h1 class="page-header__title">{{ title }}</h1>
      <p class="page-header__lead">{{ body }}</p>

      <div class="button-row verify-actions">
        <NuxtLink v-if="isVerifiedStatus" class="button button--primary" :to="continueLink">
          {{ t("auth.verify.continue") }}
        </NuxtLink>

        <button
          v-else-if="userStore.isLoggedIn && !userStore.isEmailVerified"
          class="button button--primary"
          type="button"
          :disabled="userStore.loading"
          @click="resend"
        >
          {{ userStore.loading ? t("auth.verify.resending") : t("auth.verify.resend") }}
        </button>

        <NuxtLink v-else class="button button--primary" :to="loginLink">
          {{ t("auth.verify.login") }}
        </NuxtLink>
      </div>

      <p v-if="message" class="notice verify-message" :class="hasError ? 'notice--error' : 'notice--success'" :role="hasError ? 'alert' : 'status'">
        {{ message }}
      </p>
    </header>
  </div>
</template>

<script setup>
import { normalizeResourcePath } from "~/utils/resourceRoutes";

const route = useRoute();
const userStore = useUserStore();
const localePath = useLocalePath();
const { t } = useI18n();

const message = ref("");
const hasError = ref(false);

const status = computed(() => String(route.query.status || ""));
const isVerifiedStatus = computed(() => status.value === "verified");
const isInvalidStatus = computed(() => status.value === "invalid");

const redirectTo = computed(() =>
  typeof route.query.redirect === "string" ? route.query.redirect : "/resources/roadmap"
);

function localizedPath(path) {
  const value = normalizeResourcePath(String(path || "/resources/roadmap"));
  const firstSegment = value.split("?")[0].split("/").filter(Boolean)[0];
  if (["ca", "es", "en"].includes(firstSegment)) return value;
  return localePath(value);
}

const continueLink = computed(() => localizedPath(redirectTo.value));
const loginLink = computed(() => ({
  path: localePath("/login"),
  query: { redirect: redirectTo.value },
}));

const title = computed(() => {
  if (isVerifiedStatus.value) return t("auth.verify.verifiedTitle");
  if (isInvalidStatus.value) return t("auth.verify.invalidTitle");
  return t("auth.verify.title");
});

const body = computed(() => {
  if (isVerifiedStatus.value) return t("auth.verify.verifiedBody");
  if (isInvalidStatus.value) return t("auth.verify.invalidBody");
  return t("auth.verify.body");
});

async function resend() {
  message.value = "";
  hasError.value = false;

  try {
    await userStore.resendVerificationEmail();
    message.value = t("auth.verify.resendSuccess");
  } catch {
    hasError.value = true;
    message.value = t("auth.verify.resendError");
  }
}

onMounted(async () => {
  if (isVerifiedStatus.value && userStore.isLoggedIn) {
    await userStore.fetchUser();
  }
});

useSeoMeta({
  title: () => t("auth.verify.seoTitle"),
  robots: "noindex, follow",
});
</script>

<style scoped>
.verify-actions,
.verify-message {
  margin-top: var(--space-400);
}
</style>
