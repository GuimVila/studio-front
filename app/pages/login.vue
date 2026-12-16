<template>
  <div class="container">
    <header class="page-header form-column">
      <h1 class="page-header__title">{{ t("auth.login.title") }}</h1>
      <p class="page-header__lead">{{ t("auth.login.subtitle") }}</p>
    </header>

    <form class="form-stack form-column" @submit.prevent="submit">
      <div class="field">
        <label class="field__label" for="login-email">{{ t("auth.fields.email") }}</label>
        <input id="login-email" v-model="email" type="email" autocomplete="email" required :aria-invalid="hasError ? 'true' : undefined">
      </div>

      <div class="field">
        <label class="field__label" for="login-password">{{ t("auth.fields.password") }}</label>
        <input id="login-password" v-model="password" type="password" autocomplete="current-password" required :aria-invalid="hasError ? 'true' : undefined">
      </div>

      <p v-if="message" class="notice" :class="hasError ? 'notice--error' : 'notice--success'" :role="hasError ? 'alert' : 'status'">
        {{ message }}
      </p>

      <div>
        <button class="button button--primary button--block" type="submit" :disabled="userStore.loading">
          {{ userStore.loading ? t("auth.login.submitting") : t("auth.login.submit") }}
        </button>
      </div>

      <p class="switch-copy">
        {{ t("auth.login.switchPrompt") }}
        <NuxtLink class="link" :to="registerLink">{{ t("auth.login.switchLink") }}</NuxtLink>
      </p>
    </form>
  </div>
</template>

<script setup>
import { normalizeResourcePath } from "~/utils/resourceRoutes";

const route = useRoute();
const userStore = useUserStore();
const { t } = useI18n();
const localePath = useLocalePath();

const email = ref("");
const password = ref("");
const message = ref("");
const hasError = ref(false);

const redirectTo = computed(() =>
  typeof route.query.redirect === "string" ? route.query.redirect : "/resources/roadmap"
);

function localizedPath(path) {
  const value = normalizeResourcePath(String(path || "/resources/roadmap"));
  const firstSegment = value.split("?")[0].split("/").filter(Boolean)[0];
  if (["ca", "es", "en"].includes(firstSegment)) return value;
  return localePath(value);
}

const registerLink = computed(() => ({
  path: localePath("/register"),
  query: { redirect: redirectTo.value },
}));

async function submit() {
  message.value = "";
  hasError.value = false;

  try {
    await userStore.login(email.value.trim().toLowerCase(), password.value);

    if (!userStore.isEmailVerified) {
      await navigateTo({
        path: localePath("/verify-email"),
        query: { redirect: localizedPath(redirectTo.value) },
      });
      return;
    }

    await navigateTo(localizedPath(redirectTo.value));
  } catch {
    hasError.value = true;
    const error = String(userStore.error || "");
    message.value = error.includes("credencials")
      ? t("auth.login.errors.invalid")
      : error === "login_failed"
        ? t("auth.login.errors.default")
      : error || t("auth.login.errors.default");
  }
}

useSeoMeta({
  title: () => t("auth.login.seoTitle"),
  robots: "noindex, follow",
});
</script>

<style scoped>
.switch-copy {
  margin-top: var(--space-200);
  color: var(--content-secondary);
}
</style>
