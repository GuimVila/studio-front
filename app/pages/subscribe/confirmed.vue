<template>
  <div class="container">
    <header class="page-header form-column">
      <h1 class="page-header__title">{{ t("confirmSubscribe.title") }}</h1>
      <p
        class="notice confirm-status"
        :class="statusClass"
        :role="status === 'loading' || status === 'success' ? 'status' : 'alert'"
      >
        {{ t(`confirmSubscribe.status.${status}`) }}
      </p>
    </header>

    <section v-if="status !== 'success' && status !== 'loading'" class="form-column" aria-labelledby="resend-title">
      <h2 id="resend-title" class="resend-title">{{ t("confirmSubscribe.resend.title") }}</h2>
      <p class="resend-subtitle">{{ t("confirmSubscribe.resend.subtitle") }}</p>

      <form class="form-stack resend-form" @submit.prevent="resend">
        <div class="field">
          <label class="field__label" for="resend-email">{{ t("subscribe.emailLabel") }}</label>
          <input id="resend-email" v-model="email" type="email" autocomplete="email" required>
        </div>

        <div class="visually-hidden" aria-hidden="true">
          <label for="resend-website">{{ t("subscribe.honeypotLabel") }}</label>
          <input id="resend-website" v-model="honeypot" type="text" tabindex="-1" autocomplete="off">
        </div>

        <p v-if="resendMessage" class="notice" role="status">{{ resendMessage }}</p>

        <div>
          <button class="button button--primary" type="submit" :disabled="isSending">
            {{ isSending ? t("confirmSubscribe.resend.sending") : t("confirmSubscribe.resend.button") }}
          </button>
        </div>
      </form>
    </section>

    <div class="back-home">
      <LocaleLink class="button button--secondary" to="/">{{ t("confirmSubscribe.backHome") }}</LocaleLink>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from "vue";
import { useRoute, useHead } from "#imports";
import { useI18n } from "vue-i18n";
import { useNewsletterStore } from "../../stores/newsletter";

const { t } = useI18n();

useSeoMeta({
  title: () => t("confirmSubscribe.seo.title"),
  description: () => t("confirmSubscribe.seo.description"),
  robots: "noindex, follow",
});

const statusClass = computed(() => {
  if (status.value === "success") return "notice--success";
  if (status.value === "loading") return "";
  return "notice--error";
});

const route = useRoute();
const newsletterStore = useNewsletterStore();

const status = ref("loading");

const email = ref("");
const honeypot = ref("");
const isSending = ref(false);
const resendMessage = ref("");

const token = computed(() => {
  return typeof route.query.token === "string" ? route.query.token : "";
});

onMounted(async () => {
  if (!token.value) {
    status.value = "missing";
    return;
  }

  try {
    await newsletterStore.confirm(token.value);
    status.value = "success";
  } catch (error) {
    console.error("Newsletter confirmation failed:", error);

    const statusCode = error?.response?.status || error?.statusCode;

    if (statusCode === 410) {
      status.value = "expired";
    } else if (statusCode === 404) {
      status.value = "invalid";
    } else {
      status.value = "error";
    }
  }
});

async function resend() {
  if (isSending.value) return;

  if (honeypot.value) {
    resendMessage.value = t("confirmSubscribe.resend.silentMessage");
    return;
  }

  isSending.value = true;
  resendMessage.value = "";

  try {
    await newsletterStore.subscribe(
      email.value.trim().toLowerCase(),
      honeypot.value,
    );

    resendMessage.value = t("confirmSubscribe.resend.silentMessage");
    email.value = "";
    honeypot.value = "";
  } catch (error) {
    console.error("Newsletter resend failed:", error);
    resendMessage.value = t("confirmSubscribe.resend.error");
  } finally {
    isSending.value = false;
  }
}
</script>

<style scoped>
.confirm-status {
  margin-top: var(--space-400);
}

.resend-title {
  font-size: var(--font-size-xl);
}

.resend-subtitle {
  margin-top: var(--space-100);
  color: var(--content-secondary);
}

.resend-form {
  margin-top: var(--space-300);
}

.back-home {
  margin-top: var(--space-600);
}
</style>
