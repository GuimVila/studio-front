<template>
  <div class="container">
    <header class="page-header form-column">
      <h1 class="page-header__title">{{ t("auth.register.title") }}</h1>
      <p class="page-header__lead">{{ t("auth.register.subtitle") }}</p>
    </header>

    <form class="form-stack form-column" @submit.prevent="submit">
      <div class="field">
        <label class="field__label" for="register-name">{{ t("auth.fields.name") }}</label>
        <input id="register-name" v-model="name" type="text" autocomplete="name" required>
      </div>

      <div class="field">
        <label class="field__label" for="register-email">{{ t("auth.fields.email") }}</label>
        <input id="register-email" v-model="email" type="email" autocomplete="email" required>
      </div>

      <div class="field">
        <label class="field__label" for="register-password">{{ t("auth.fields.password") }}</label>
        <input
          id="register-password"
          v-model="password"
          type="password"
          autocomplete="new-password"
          required
          minlength="8"
          aria-describedby="register-password-hint"
        >
        <p id="register-password-hint" class="field__hint">{{ t("auth.fields.newPasswordPlaceholder") }}</p>
      </div>

      <p v-if="message" class="notice notice--error" role="alert">{{ message }}</p>

      <div>
        <button class="button button--primary button--block" type="submit" :disabled="userStore.loading">
          {{ userStore.loading ? t("auth.register.submitting") : t("auth.register.submit") }}
        </button>
      </div>

      <p class="switch-copy">
        {{ t("auth.register.switchPrompt") }}
        <NuxtLink class="link" :to="loginLink">{{ t("auth.register.switchLink") }}</NuxtLink>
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

const name = ref("");
const email = ref("");
const password = ref("");
const message = ref("");

const redirectTo = computed(() =>
  typeof route.query.redirect === "string" ? route.query.redirect : "/resources/roadmap"
);

function localizedPath(path) {
  const value = normalizeResourcePath(String(path || "/resources/roadmap"));
  const firstSegment = value.split("?")[0].split("/").filter(Boolean)[0];
  if (["ca", "es", "en"].includes(firstSegment)) return value;
  return localePath(value);
}

const loginLink = computed(() => ({
  path: localePath("/login"),
  query: { redirect: redirectTo.value },
}));

async function submit() {
  message.value = "";

  try {
    await userStore.register(
      name.value.trim(),
      email.value.trim().toLowerCase(),
      password.value
    );
    await navigateTo({
      path: localePath("/verify-email"),
      query: { redirect: localizedPath(redirectTo.value) },
    });
  } catch {
    const error = String(userStore.error || "");
    message.value =
      error === "email_taken" || error.includes("taken")
        ? t("auth.register.errors.emailTaken")
        : error === "register_failed"
          ? t("auth.register.errors.default")
        : error || t("auth.register.errors.default");
  }
}

useSeoMeta({
  title: () => t("auth.register.seoTitle"),
  robots: "noindex, follow",
});
</script>

<style scoped>
.switch-copy {
  margin-top: var(--space-200);
  color: var(--content-secondary);
}
</style>
