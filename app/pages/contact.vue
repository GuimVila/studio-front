<template>
  <div>
    <header class="page-header container">
      <h1 class="page-header__title">{{ t("contact.title") }}</h1>
      <p class="page-header__lead">{{ t("contact.subtitle") }}</p>
    </header>

    <div class="container contact">
      <section
        v-if="submitSuccess"
        ref="successRef"
        class="notice notice--success success"
        role="status"
        tabindex="-1"
        aria-labelledby="contact-success-title"
      >
        <h2 id="contact-success-title" class="success__title">{{ t("contact.success.title") }}</h2>
        <p>{{ t("contact.success.body") }}</p>
        <div class="button-row success__actions">
          <LocaleLink to="/services" class="button button--secondary">
            {{ t("contact.success.services") }}
          </LocaleLink>
          <LocaleLink to="/resources" class="button button--tertiary">
            {{ t("contact.success.resources") }}
          </LocaleLink>
        </div>
      </section>

      <form v-else class="form-stack" novalidate @submit.prevent="handleSubmit">
        <p class="field__hint">{{ t("contact.form.requiredNote") }}</p>

        <div class="contact__row">
          <div class="field">
            <label class="field__label" for="contact-name">{{ t("contact.form.nameLabel") }}</label>
            <input
              id="contact-name"
              v-model="formData.name"
              type="text"
              autocomplete="name"
              required
              :aria-invalid="errors.name ? 'true' : undefined"
              :aria-describedby="errors.name ? 'contact-name-error' : undefined"
            >
            <p v-if="errors.name" id="contact-name-error" class="field__error">{{ errors.name }}</p>
          </div>

          <div class="field">
            <label class="field__label" for="contact-email">{{ t("contact.form.emailLabel") }}</label>
            <input
              id="contact-email"
              v-model="formData.email"
              type="email"
              autocomplete="email"
              required
              :aria-invalid="errors.email ? 'true' : undefined"
              :aria-describedby="errors.email ? 'contact-email-error' : undefined"
            >
            <p v-if="errors.email" id="contact-email-error" class="field__error">{{ errors.email }}</p>
          </div>
        </div>

        <div class="contact__row">
          <div class="field">
            <label class="field__label" for="contact-phone">{{ t("contact.form.phoneLabel") }}</label>
            <input id="contact-phone" v-model="formData.phone" type="tel" autocomplete="tel">
          </div>

          <div class="field">
            <label class="field__label" for="contact-service">{{ t("contact.form.serviceLabel") }}</label>
            <select
              id="contact-service"
              v-model="formData.service"
              required
              :aria-invalid="errors.service ? 'true' : undefined"
              :aria-describedby="serviceDescribedBy"
            >
              <option value="">{{ t("contact.form.servicePlaceholder") }}</option>
              <option v-for="option in serviceOptions" :key="option.value" :value="option.value">
                {{ t(`contact.form.services.${option.key}`) }}
              </option>
            </select>
            <p v-if="errors.service" id="contact-service-error" class="field__error">{{ errors.service }}</p>
            <p v-if="formData.service === 'collaboracio'" id="contact-service-hint" class="field__hint">
              {{ t("contact.form.collaborationHint") }}
            </p>
          </div>
        </div>

        <div class="field">
          <label class="field__label" for="contact-message">{{ t("contact.form.messageLabel") }}</label>
          <textarea
            id="contact-message"
            v-model="formData.message"
            class="contact__message"
            required
            :aria-invalid="errors.message ? 'true' : undefined"
            :aria-describedby="errors.message ? 'contact-message-error contact-message-hint' : 'contact-message-hint'"
          />
          <p v-if="errors.message" id="contact-message-error" class="field__error">{{ errors.message }}</p>
          <p id="contact-message-hint" class="field__hint">{{ t("contact.form.messageHint") }}</p>
        </div>

        <div class="visually-hidden" aria-hidden="true">
          <label for="contact-website">{{ t("contact.form.honeypotLabel") }}</label>
          <input id="contact-website" v-model="honeypot" type="text" tabindex="-1" autocomplete="off">
        </div>

        <div class="field">
          <label class="checkbox-label">
            <input
              id="contact-privacy"
              v-model="privacyAccepted"
              type="checkbox"
              :aria-invalid="errors.privacy ? 'true' : undefined"
              :aria-describedby="errors.privacy ? 'contact-privacy-error' : undefined"
            >
            <span>
              {{ t("contact.form.privacyPrefix") }}
              <LocaleLink to="/privacy" class="link">{{ t("contact.form.privacyLink") }}</LocaleLink>.
            </span>
          </label>
          <p v-if="errors.privacy" id="contact-privacy-error" class="field__error">{{ errors.privacy }}</p>
        </div>

        <p v-if="sendError" class="notice notice--error" role="alert">{{ sendError }}</p>

        <div>
          <button type="submit" class="button button--primary" :disabled="isSubmitting">
            {{ isSubmitting ? t("contact.form.sending") : t("contact.form.submit") }}
          </button>
        </div>
      </form>

      <aside class="channels" aria-labelledby="contact-channels-title">
        <h2 id="contact-channels-title" class="channels__title">{{ t("contact.channelsTitle") }}</h2>
        <dl class="channels__list">
          <div>
            <dt>{{ t("contact.cards.email") }}</dt>
            <dd><a class="link" href="mailto:info@guillemvila.com">info@guillemvila.com</a></dd>
          </div>
          <div>
            <dt>{{ t("contact.cards.phone") }}</dt>
            <dd><a class="link" href="tel:+34682463081">+34 682 463 081</a></dd>
            <dd>
              <a class="link" href="https://wa.me/34682463081" target="_blank" rel="noopener noreferrer">WhatsApp</a>
            </dd>
          </div>
          <div>
            <dt>{{ t("contact.cards.location") }}</dt>
            <dd>{{ t("contact.cards.locationText") }}</dd>
          </div>
        </dl>
      </aside>
    </div>
  </div>
</template>

<script setup>
import { useContactForm } from "~/composables/useContactForm";

const route = useRoute();
const { t } = useI18n();

const {
  formData,
  privacyAccepted,
  honeypot,
  isSubmitting,
  submitSuccess,
  sendError,
  errors,
  submitForm,
} = useContactForm();

const successRef = ref(null);

const serviceOptions = [
  { value: "mescla", key: "mixing" },
  { value: "gravacio", key: "recording" },
  { value: "produccio", key: "production" },
  { value: "edicio", key: "editing" },
  { value: "collaboracio", key: "collaboration" },
  { value: "altre", key: "other" },
];
const serviceValues = new Set(serviceOptions.map((o) => o.value));

const serviceDescribedBy = computed(() => {
  const ids = [];
  if (errors.value.service) ids.push("contact-service-error");
  if (formData.value.service === "collaboracio") ids.push("contact-service-hint");
  return ids.length ? ids.join(" ") : undefined;
});

const fieldIds = {
  name: "contact-name",
  email: "contact-email",
  service: "contact-service",
  message: "contact-message",
  privacy: "contact-privacy",
};

async function handleSubmit() {
  const firstInvalid = await submitForm();
  await nextTick();
  if (firstInvalid) {
    document.getElementById(fieldIds[firstInvalid])?.focus();
  } else if (submitSuccess.value) {
    successRef.value?.focus();
  }
}

watch(
  () => route.query.service,
  (value) => {
    const service = Array.isArray(value) ? String(value[0] || "") : String(value || "");
    if (serviceValues.has(service)) formData.value.service = service;
  },
  { immediate: true }
);

useSeoMeta({
  title: () => t("contact.seo.title"),
  description: () => t("contact.seo.description"),
});
</script>

<style scoped>
.contact {
  display: grid;
  grid-template-columns: 7fr 4fr;
  gap: var(--space-800);
  align-items: start;
}

.contact__row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-300);
  align-items: start;
}

.contact__message {
  min-height: 10rem;
}

.success {
  display: grid;
  gap: var(--space-150);
}

.success__title {
  font-size: var(--font-size-xl);
}

.success__actions {
  margin-top: var(--space-150);
}

.channels__title {
  margin-bottom: var(--space-200);
  font-size: var(--font-size-base);
  letter-spacing: var(--tracking-normal);
}

.channels__list {
  display: grid;
  gap: var(--space-300);
}

.channels__list dt {
  font-size: var(--font-size-sm);
  color: var(--content-secondary);
}

.channels__list dd {
  font-weight: var(--font-weight-semibold);
}

.channels__list .link {
  display: inline-flex;
  align-items: center;
  min-height: var(--control-height);
}

@media (max-width: 899px) {
  .contact,
  .contact__row {
    grid-template-columns: 1fr;
  }
}
</style>
