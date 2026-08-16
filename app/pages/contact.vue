<template>
  <div class="page-wrapper">
    <section class="section">
      <h1 class="section-title heading-accent">{{ $t("contact.title") }}</h1>

      <p class="section-subtitle">
        {{ $t("contact.subtitle") }}
      </p>

      <div class="contact-container">
        <!-- FORM -->
        <div v-if="submitSuccess" class="success-panel" role="status" aria-live="polite">
          <p class="success-kicker">{{ $t("contact.success.kicker") }}</p>
          <h2>{{ $t("contact.success.title") }}</h2>
          <p>{{ $t("contact.success.body") }}</p>
          <div class="success-actions">
            <LocaleLink to="/services" class="btn btn-primary">
              {{ $t("contact.success.services") }}
            </LocaleLink>
            <LocaleLink to="/resources" class="btn btn-secondary">
              {{ $t("contact.success.resources") }}
            </LocaleLink>
          </div>
        </div>

        <form v-else class="contact-form" @submit.prevent="handleSubmit">
          <div class="form-group">
            <label for="name">{{ $t("contact.form.nameLabel") }}</label>
            <input
              id="name"
              v-model="formData.name"
              type="text"
              required
              :placeholder="$t('contact.form.namePlaceholder')"
            >
          </div>

          <div class="form-group">
            <label for="email">{{ $t("contact.form.emailLabel") }}</label>
            <input
              id="email"
              v-model="formData.email"
              type="email"
              required
              :placeholder="`${$t('contact.form.emailPlaceholderUser')}@${$t('contact.form.emailPlaceholderDomain')}`"
            >
          </div>

          <div class="form-group">
            <label for="phone">{{ $t("contact.form.phoneLabel") }}</label>
            <input
              id="phone"
              v-model="formData.phone"
              type="tel"
              :placeholder="$t('contact.form.phonePlaceholder')"
            >
          </div>

          <input
            v-model="honeypot"
            type="text"
            tabindex="-1"
            autocomplete="off"
            class="hp-field"
          >

          <div class="form-group">
            <label for="service">{{ $t("contact.form.serviceLabel") }}</label>
            <select id="service" v-model="formData.service" required>
              <option value="">
                {{ $t("contact.form.servicePlaceholder") }}
              </option>
              <option value="mescla">
                {{ $t("contact.form.services.mixing") }}
              </option>
              <option value="gravacio">
                {{ $t("contact.form.services.recording") }}
              </option>
              <option value="produccio">
                {{ $t("contact.form.services.production") }}
              </option>
              <option value="edicio">
                {{ $t("contact.form.services.editing") }}
              </option>
              <option value="collaboracio">
                {{ $t("contact.form.services.collaboration") }}
              </option>
              <option value="altre">
                {{ $t("contact.form.services.other") }}
              </option>
            </select>
            <p v-if="formData.service === 'collaboracio'" class="form-hint">
              {{ $t("contact.form.collaborationHint") }}
            </p>
          </div>

          <div class="form-group">
            <label for="message">{{ $t("contact.form.messageLabel") }}</label>
            <textarea
              id="message"
              v-model="formData.message"
              required
              :placeholder="$t('contact.form.messagePlaceholder')"
            />
          </div>

          <label class="privacy-check">
            <input v-model="privacyAccepted" type="checkbox">
            <span>
              {{ $t("contact.form.privacyPrefix") }}
              <LocaleLink to="/privacy">
                {{ $t("contact.form.privacyLink") }}
              </LocaleLink>
            </span>
          </label>

          <button
            type="submit"
            class="btn btn-primary submit-btn"
            :disabled="isSubmitting"
          >
            {{
              isSubmitting
                ? $t("contact.form.sending")
                : $t("contact.form.submit")
            }}
          </button>

          <p
            v-if="submitMessage"
            class="submit-message"
            :class="submitSuccess ? 'success' : 'error'"
          >
            {{ submitMessage }}
          </p>
        </form>

        <!-- CONTACT CARDS -->
        <div class="contact-cards">
          <a href="mailto:info@guillemvila.com" class="contact-card">
            <div class="card-icon">
              <EmailIcon aria-hidden="true" />
              <h3>{{ $t("contact.cards.email") }}</h3>
            </div>
            <p>info@guillemvila.com</p>
          </a>

          <a href="tel:+34682463081" class="contact-card">
            <div class="card-icon">
              <PhoneIcon aria-hidden="true" />
              <h3>{{ $t("contact.cards.phone") }}</h3>
            </div>
            <p>+34 682 463 081</p>
          </a>

          <a
            href="https://wa.me/34682463081"
            target="_blank"
            rel="noopener noreferrer"
            class="contact-card"
          >
            <div class="card-icon">
              <WhatsAppIcon aria-hidden="true" />
              <h3>{{ $t("contact.cards.whatsapp") }}</h3>
            </div>
            <p>+34 682 463 081</p>
          </a>

          <a
            href="https://www.google.com/maps/place/Riells+i+Viabrea,+El+Baix+Montseny"
            target="_blank"
            class="contact-card"
          >
            <div class="card-icon">
              <LocationIcon aria-hidden="true" />
              <h3>{{ $t("contact.cards.location") }}</h3>
            </div>
            <p>Riells i Viabrea, el Baix Montseny</p>
          </a>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useContactForm } from "~/composables/useContactForm";
import {
  EmailIcon,
  LocationIcon,
  PhoneIcon,
  WhatsAppIcon,
} from "~/components/icons";

const route = useRoute();
const { t } = useI18n();

const {
  formData,
  isSubmitting,
  submitMessage,
  submitSuccess,
  submitForm,
  honeypot,
} = useContactForm();

const privacyAccepted = ref(false);

const serviceValues = new Set([
  "mescla",
  "gravacio",
  "produccio",
  "edicio",
  "collaboracio",
  "altre",
]);

function serviceQueryValue() {
  const value = route.query.service;
  return Array.isArray(value) ? String(value[0] || "") : String(value || "");
}

async function handleSubmit() {
  if (!privacyAccepted.value) {
    submitSuccess.value = false;
    submitMessage.value = t("contact.form.privacyError");
    return;
  }

  await submitForm();
}

watch(
  () => route.query.service,
  () => {
    const service = serviceQueryValue();
    if (serviceValues.has(service)) {
      formData.value.service = service;
    }
  },
  { immediate: true }
);

useHead(() => ({
  title: t("contact.seo.title"),
  meta: [{ name: "description", content: t("contact.seo.description") }],
}));
</script>

<style scoped>
.section {
  text-align: center;
}

.contact-container {
  max-width: 900px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 4rem;
}

/* FORM */
.contact-form {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  text-align: left;
}

.success-panel {
  max-width: 760px;
  margin: 0 auto;
  padding: clamp(2rem, 5vw, 3rem);
  border: 1px solid rgba(74, 222, 128, 0.28);
  border-radius: 8px;
  background:
    linear-gradient(135deg, rgba(74, 222, 128, 0.1), transparent 54%),
    var(--surface);
  box-shadow: var(--shadow-1);
  text-align: left;
}

.success-kicker {
  margin: 0 0 0.7rem;
  color: #86efac;
  font-size: 0.78rem;
  font-weight: 900;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.success-panel h2 {
  margin: 0;
  color: var(--text);
  font-size: clamp(2rem, 5vw, 3rem);
  line-height: 1.05;
}

.success-panel p:not(.success-kicker) {
  max-width: 62ch;
  margin: 1rem 0 0;
  color: var(--text-secondary);
  font-size: 1.05rem;
  line-height: 1.65;
}

.success-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.8rem;
  margin-top: 1.6rem;
}

.form-group label {
  display: block;
  margin-bottom: 0.5rem;
  font-weight: 600;
}

.form-hint {
  margin: 0.55rem 0 0;
  color: var(--text-secondary);
  font-size: 0.92rem;
  line-height: 1.5;
}

.form-group input,
.form-group select,
.form-group textarea {
  width: 100%;
  padding: 1rem;
  background: var(--secondary);
  border: 1px solid var(--border);
  border-radius: 10px;
  color: var(--text);
  font-size: 1rem;
  font-family: inherit;
  transition:
    border-color 0.3s,
    box-shadow 0.3s;
}

.form-group select {
  appearance: none;
  padding-right: 3rem;
  background-color: var(--secondary);
  background-image:
    linear-gradient(45deg, transparent 50%, var(--text-secondary) 50%),
    linear-gradient(135deg, var(--text-secondary) 50%, transparent 50%);
  background-position:
    calc(100% - 1.15rem) 50%,
    calc(100% - 0.78rem) 50%;
  background-repeat: no-repeat;
  background-size: 0.38rem 0.38rem, 0.38rem 0.38rem;
}

.privacy-check {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 0.7rem;
  align-items: start;
  color: var(--text-secondary);
  font-size: 0.94rem;
  line-height: 1.5;
}

.privacy-check input {
  width: 1rem;
  height: 1rem;
  margin-top: 0.18rem;
  accent-color: var(--accent);
}

.privacy-check :deep(a) {
  color: var(--accent);
  font-weight: 800;
  text-decoration: none;
}

.privacy-check :deep(a:hover) {
  text-decoration: underline;
}

.form-group input:focus,
.form-group select:focus,
.form-group textarea:focus {
  outline: none;
  border-color: var(--accent);
  box-shadow: 0 0 0 3px rgba(208, 138, 63, 0.18);
}

textarea {
  min-height: 140px;
  resize: vertical;
}

.submit-btn {
  margin-top: 1rem;
}

.submit-message {
  margin-top: 1rem;
  text-align: center;
  font-size: 0.95rem;
}

.submit-message.success {
  color: #4ade80;
}

.submit-message.error {
  color: #ef4444;
}

/* CONTACT CARDS */
.contact-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 2rem;
}

.contact-card {
  background: var(--surface);
  padding: 2rem;
  border-radius: 20px;
  text-align: center;
  border: 1px solid var(--border);
  transition:
    transform 0.3s ease,
    box-shadow 0.3s ease;
}

.contact-card:hover {
  transform: translateY(-6px);
  box-shadow: var(--shadow-1);
}

.card-icon {
  display: flex;
  align-items: center;
  gap: .5rem;
  justify-content: center;
  margin: 0 auto;
  color: var(--accent);
  font-size: 1rem;
}

.card-icon :deep(svg) {
  width: 1.45rem;
  height: 1.45rem;
  flex: 0 0 auto;
}

.contact-card p {
  color: var(--text-secondary);
}

/* Honeypot */
.hp-field {
  position: absolute;
  left: -9999px;
  opacity: 0;
  pointer-events: none;
}
</style>
