<template>
  <footer class="site-footer">
    <div class="container">
      <!-- Proposta B aprovada: la newsletter al davant (ja no és al navbar) -->
      <section class="footer-newsletter" aria-labelledby="footer-newsletter-title">
        <div>
          <h2 id="footer-newsletter-title" class="footer-newsletter__title">
            {{ $t("footer.sections.newsletter") }}
          </h2>
          <p class="footer-text">{{ $t("footer.newsletter.text") }}</p>
        </div>

        <form class="newsletter" novalidate @submit.prevent="handleNewsletterSubmit">

          <div class="newsletter__row">
            <label class="visually-hidden" for="footer-newsletter-email">
              {{ $t("footer.newsletter.placeholderEmail") }}
            </label>
            <input
              id="footer-newsletter-email"
              v-model="email"
              type="email"
              autocomplete="email"
              :placeholder="$t('footer.newsletter.placeholderEmail')"
              :aria-invalid="message && !success ? 'true' : undefined"
              aria-describedby="footer-newsletter-message"
              required
            >
            <button
              type="submit"
              class="button button--primary"
              :disabled="isSubmitting"
            >
              {{
                isSubmitting
                  ? $t("footer.newsletter.sending")
                  : $t("footer.newsletter.button")
              }}
            </button>
          </div>

          <!-- Camp parany per a robots: invisible i fora del tabulador -->
          <div class="visually-hidden" aria-hidden="true">
            <label for="footer-newsletter-website">Website</label>
            <input
              id="footer-newsletter-website"
              v-model="honeypot"
              type="text"
              tabindex="-1"
              autocomplete="off"
            >
          </div>

          <label class="checkbox-label">
            <input v-model="newsletterPrivacyAccepted" type="checkbox">
            <span>
              {{ $t("footer.newsletter.privacyPrefix") }}
              <LocaleLink to="/privacy" class="link">
                {{ $t("footer.newsletter.privacyLink") }}</LocaleLink>
            </span>
          </label>

          <p
            id="footer-newsletter-message"
            class="footer-message"
            :class="success ? 'footer-message--success' : 'footer-message--error'"
            role="status"
            aria-live="polite"
          >
            {{ message }}
          </p>
        </form>
      </section>

      <div class="site-footer__grid">
        <div>
          <LocaleLink to="/" class="footer-brand">
            <img
              src="/images/logo-web_blanc.png"
              alt=""
              class="footer-brand__logo footer-brand__logo--dark"
              width="28"
              height="28"
            >
            <img
              src="/images/logo-web-negre2.png"
              alt=""
              class="footer-brand__logo footer-brand__logo--light"
              width="28"
              height="28"
            >
            <span>Guillem Vila</span>
          </LocaleLink>
          <p class="footer-text">{{ $t("footer.brandDescription") }}</p>

          <ul class="socials" role="list">
            <li v-for="social in socialLinks" :key="social.name">
              <a
                :href="social.href"
                target="_blank"
                rel="noopener noreferrer"
                class="icon-button"
                :aria-label="social.name"
              >
                <component :is="social.icon" aria-hidden="true" />
              </a>
            </li>
          </ul>
        </div>

        <div>
          <h2 class="footer-title">{{ $t("footer.sections.services") }}</h2>
          <ul class="footer-links" role="list">
            <li v-for="service in services" :key="service.label">
              <LocaleLink :to="service.to">{{ service.label }}</LocaleLink>
            </li>
          </ul>
        </div>

        <div>
          <h2 class="footer-title">{{ $t("footer.sections.contact") }}</h2>
          <ul class="footer-links" role="list">
            <li>
              <a
                href="https://www.google.com/maps/search/?api=1&query=Riells+i+Viabrea"
                target="_blank"
                rel="noopener noreferrer"
              >
                {{ $t("footer.contact.location") }}
              </a>
            </li>
            <li><a href="tel:+34682463081">+34 682 463 081</a></li>
            <li>
              <a href="mailto:info@guillemvila.com">info@guillemvila.com</a>
            </li>
          </ul>
        </div>

      </div>

      <div class="site-footer__bottom">
        <p>{{ $t("footer.legal.copyright", { year }) }} {{ $t("footer.legal.credit") }}</p>
        <nav class="footer-legal" :aria-label="$t('a11y.legalNav')">
          <LocaleLink to="/privacy">{{ $t("footer.legal.privacy") }}</LocaleLink>
          <LocaleLink to="/cookies">{{ $t("footer.legal.cookies") }}</LocaleLink>
          <LocaleLink to="/terms">{{ $t("footer.legal.terms") }}</LocaleLink>
        </nav>
      </div>
    </div>
  </footer>
</template>

<script setup>
import { useNewsletter } from "~/composables/useNewsletter";
import {
  InstagramIcon,
  YoutubeIcon,
  TikTokIcon,
  FacebookIcon,
  WhatsAppIcon,
} from "~/components/icons";

const { t } = useI18n();
const { email, honeypot, isSubmitting, message, success, subscribe } =
  useNewsletter();
const year = new Date().getFullYear();
const newsletterPrivacyAccepted = ref(false);

const socialLinks = [
  { name: "Instagram", href: "https://instagram.com/guim.vila", icon: InstagramIcon },
  { name: "YouTube", href: "https://youtube.com/@guillemvila", icon: YoutubeIcon },
  { name: "TikTok", href: "https://tiktok.com/@guim_vila", icon: TikTokIcon },
  {
    name: "Facebook",
    href: "https://facebook.com/people/Guillem-Vila/pfbid027xnU2TyCpKQp5khQA9cBnoj9hVmSSbFSnW1iYyzLJQWmRUhQq1CryT12Sv4gVVeCl/",
    icon: FacebookIcon,
  },
  { name: "WhatsApp", href: "https://wa.me/34682463081", icon: WhatsAppIcon },
];

const services = computed(() => [
  { label: t("footer.servicesList.musicProduction"), to: "/services#produccio" },
  { label: t("footer.servicesList.editing"), to: "/services#edicio" },
  { label: t("footer.servicesList.recording"), to: "/services#gravacio" },
  { label: t("footer.servicesList.mixing"), to: "/services#mescla" },
  { label: t("footer.servicesList.soundDesign"), to: "/services#produccio" },
]);

async function handleNewsletterSubmit() {
  if (!newsletterPrivacyAccepted.value) {
    success.value = false;
    message.value = t("footer.newsletter.privacyError");
    return;
  }
  await subscribe();
}
</script>

<style scoped>
.site-footer {
  margin-top: var(--section-gap);
  padding-block: var(--space-800) 0;
  background: var(--surface-footer);
  border-top: 1px solid var(--border-default);
}

/* Banda de la newsletter: títol gran a l'esquerra, formulari ample a la dreta */
.footer-newsletter {
  display: grid;
  grid-template-columns: 1fr 1.3fr;
  gap: var(--space-600);
  align-items: start;
  padding-bottom: var(--space-600);
  border-bottom: 1px solid var(--border-default);
}

.footer-newsletter__title {
  margin-bottom: var(--space-150);
  font-size: clamp(1.75rem, 3vw, 2.4rem);
  letter-spacing: -0.02em;
}

.site-footer__grid {
  display: grid;
  grid-template-columns: 1.3fr 1fr 1fr;
  gap: var(--space-600);
  padding-block: var(--space-500);
}

.footer-brand {
  display: inline-flex;
  align-items: center;
  gap: var(--space-150);
  min-height: var(--control-height);
  font-size: 1.05rem;
  font-weight: var(--font-weight-semibold);
  letter-spacing: var(--tracking-title);
}

.footer-brand__logo {
  height: 28px;
  width: auto;
}

.footer-brand__logo--light {
  display: none;
}

:root[data-theme="light"] .footer-brand__logo--dark {
  display: none;
}

:root[data-theme="light"] .footer-brand__logo--light {
  display: block;
}

.footer-title {
  font-size: var(--font-size-base);
  letter-spacing: var(--tracking-normal);
  margin-bottom: var(--space-100);
}

.footer-text {
  max-width: 36ch;
  font-size: var(--font-size-sm);
  color: var(--content-secondary);
}

.socials {
  display: flex;
  flex-wrap: wrap;
  margin-top: var(--space-200);
  margin-left: calc(-1 * var(--space-150));
}

.footer-links a {
  display: inline-flex;
  align-items: center;
  min-height: var(--control-height);
  color: var(--content-secondary);
}

.footer-links a:hover {
  color: var(--content-primary);
  text-decoration: underline;
  text-underline-offset: 0.2em;
}

.newsletter {
  display: grid;
  gap: var(--space-150);
}

.newsletter__row {
  display: flex;
  gap: var(--space-100);
  width: 100%;
}

.newsletter__row input {
  flex: 1;
  min-width: 0;
  min-height: 3rem;
  background: var(--surface-page);
}

.newsletter__row .button {
  min-height: 3rem;
}

.newsletter__row .button {
  white-space: nowrap;
}

.footer-message {
  font-size: var(--font-size-sm);
}

.footer-message:empty {
  display: none;
}

.footer-message--success {
  color: var(--status-success-text);
}

.footer-message--error {
  color: var(--status-danger-text);
}

.site-footer__bottom {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-200);
  padding-block: var(--space-150);
  border-top: 1px solid var(--border-default);
  font-size: var(--font-size-sm);
  color: var(--content-tertiary);
}

.footer-legal {
  display: flex;
  flex-wrap: wrap;
  margin-inline: calc(-1 * var(--space-100));
}

.footer-legal a {
  display: inline-flex;
  align-items: center;
  min-height: var(--control-height);
  padding-inline: var(--space-100);
  color: var(--content-tertiary);
}

.footer-legal a:hover {
  color: var(--content-primary);
}

@media (max-width: 899px) {
  .footer-newsletter,
  .site-footer__grid {
    grid-template-columns: 1fr;
    gap: var(--space-400);
  }
}

@media (max-width: 599px) {
  .site-footer__grid {
    grid-template-columns: 1fr;
    gap: var(--space-400);
  }

  .newsletter__row {
    flex-direction: column;
  }
}
</style>
