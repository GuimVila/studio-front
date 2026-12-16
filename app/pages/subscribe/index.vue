<template>
  <div class="container">
    <header class="page-header form-column">
      <h1 class="page-header__title">{{ t("subscribe.title") }}</h1>
      <p class="page-header__lead">{{ t("subscribe.subtitle") }}</p>
    </header>

    <form class="form-stack form-column" novalidate @submit.prevent="handleSubscribe">
      <div class="field">
        <label class="field__label" for="subscribe-email">{{ t("subscribe.emailLabel") }}</label>
        <input
          id="subscribe-email"
          v-model="email"
          type="email"
          autocomplete="email"
          required
          :aria-invalid="emailInvalid ? 'true' : undefined"
        >
      </div>

      <div class="visually-hidden" aria-hidden="true">
        <label for="subscribe-website">{{ t("subscribe.honeypotLabel") }}</label>
        <input id="subscribe-website" v-model="honeypot" type="text" tabindex="-1" autocomplete="off">
      </div>

      <label class="checkbox-label">
        <input v-model="privacyAccepted" type="checkbox">
        <span>
          {{ t("subscribe.privacyPrefix") }}
          <LocaleLink to="/privacy" class="link">{{ t("subscribe.privacyLink") }}</LocaleLink>.
        </span>
      </label>

      <p
        v-if="submitMessage"
        class="notice"
        :class="submitSuccess ? 'notice--success' : 'notice--error'"
        :role="submitSuccess ? 'status' : 'alert'"
      >
        {{ submitMessage }}
      </p>

      <div>
        <button type="submit" class="button button--primary" :disabled="isSubmitting">
          {{ isSubmitting ? t("subscribe.sending") : t("subscribe.cta") }}
        </button>
      </div>
    </form>
  </div>
</template>

<script setup>
import { ref } from "vue";
import { useI18n } from "#i18n";
import { useNewsletter } from "~/composables/useNewsletter";

const { t } = useI18n();

const {
  email,
  honeypot,
  isSubmitting,
  message: submitMessage,
  success: submitSuccess,
  subscribe,
} = useNewsletter();

const privacyAccepted = ref(false);

const emailInvalid = computed(
  () => !submitSuccess.value && Boolean(submitMessage.value) && privacyAccepted.value
);

async function handleSubscribe() {
  if (!privacyAccepted.value) {
    submitSuccess.value = false;
    submitMessage.value = t("subscribe.privacyError");
    return;
  }

  await subscribe();
}

useSeoMeta({
  title: () => t("subscribe.seo.title"),
  description: () => t("subscribe.seo.description"),
});
</script>

