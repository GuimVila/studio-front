<template>
  <footer class="site-footer">
    <div class="container">
      <!-- Proposta B aprovada: la newsletter al davant (ja no és al navbar) -->
      <section class="footer-newsletter" aria-labelledby="footer-newsletter-title">
        <div class="footer-newsletter__intro">
          <h2 id="footer-newsletter-title" class="footer-newsletter__title">
            {{ $t("footer.sections.newsletter") }}
          </h2>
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
              @focus="consentOpen = true"
              :placeholder="$t('footer.newsletter.placeholderEmail')"
              :aria-invalid="message && !success ? 'true' : undefined"
              aria-describedby="footer-newsletter-message"
              required
            >
            <button
              type="submit"
              class="button button--secondary"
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

          <!-- The consent line appears when the person starts to subscribe, and then stays -->
          <label v-show="consentOpen" class="checkbox-label">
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

      <!-- Approved (maqueta 44): one line, like the page line: the drawn name, where and how to reach me, the socials -->
      <div class="site-footer__line">
        <div class="site-footer__who">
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
            <svg class="footer-brand__name" viewBox="-12 -38 698 190" fill="none" stroke="currentColor" stroke-width="15" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Guillem Vila"><path d="M60,70 A30,30 0 1,1 60,69.9 M60,40 V112 A28,28 0 0,1 32,140 H14 M84,40 V70 A30,30 0 0,0 144,70 M144,40 V100 M168,40 V100 M168,12 V22 M192,-14 V100 M216,2 V100 M240,70 H300 A30,30 0 1,0 291.2,91.2 M324,40 V100 M324,65 A25,25 0 0,1 374,65 V100 M374,65 A25,25 0 0,1 424,65 V100 M482,40 L512,100 L542,40 M566,40 V100 M566,4 V22 M590,-26 V100 M674,70 A30,30 0 1,1 674,69.9 M674,40 V100"/></svg>
          </LocaleLink>
          <ul class="footer-contact" role="list" :aria-label="$t('footer.sections.contact')">
            <li>
              <a
                href="https://www.google.com/maps/search/?api=1&query=Riells+i+Viabrea"
                target="_blank"
                rel="noopener noreferrer"
              >{{ $t("footer.contact.location") }}</a>
            </li>
            <li><a href="mailto:info@guillemvila.com">info@guillemvila.com</a></li>
            <li><a href="tel:+34682463081">+34 682 463 081</a></li>
          </ul>
        </div>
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
const consentOpen = ref(false);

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

async function handleNewsletterSubmit() {
  consentOpen.value = true;
  if (!newsletterPrivacyAccepted.value) {
    success.value = false;
    message.value = t("footer.newsletter.privacyError");
    return;
  }
  await subscribe();
}
</script>

<style scoped>
/* One quiet footer for every page: same surface as the page, a single rule above it */
.site-footer {
  margin-top: var(--section-gap);
  padding-block: var(--space-400) 0;
  border-top: 1px solid var(--border-default);
}

/* Newsletter: what arrives on the left, the form on the right. No headline. */
.footer-newsletter {
  display: grid;
  grid-template-columns: 1fr 1.3fr;
  gap: var(--space-300) var(--space-600);
  align-items: start;
  padding-bottom: var(--space-400);
  border-bottom: 1px solid var(--border-default);
}

.footer-newsletter__title {
  margin-bottom: 0;
  /* the label sits on the field's line */
  line-height: 2.75rem;
  font-size: 1rem;
  font-weight: var(--font-weight-semibold);
  letter-spacing: 0;
}

.site-footer__line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-200) var(--space-400);
  padding-block: var(--space-300);
}

.site-footer__who {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-100) var(--space-300);
}

.footer-brand__name {
  display: block;
  height: 22px;
  width: auto;
}

.footer-contact {
  display: flex;
  flex-wrap: wrap;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 0.95rem;
}

.footer-contact li {
  white-space: nowrap;
}

.footer-contact li + li::before {
  content: "·";
  padding-inline: 0.5rem;
  color: var(--content-secondary);
}

.footer-contact a {
  /* at least 24 px tall, so each contact link is a fair pointer target on desktop too */
  display: inline-flex;
  align-items: center;
  min-height: 1.75rem;
  color: var(--content-secondary);
  text-decoration: none;
}

.footer-contact a:hover {
  color: var(--content-primary);
  text-decoration: underline;
  text-underline-offset: 0.2em;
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

.socials {
  display: flex;
  flex-wrap: wrap;
  /* the icons carry their own padding: pull both edges so they align left when the row wraps and right when it does not */
  margin: 0 calc(-1 * var(--space-150));
  padding: 0;
  list-style: none;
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
  min-height: 2.75rem;
  background: transparent;
}

.newsletter__row .button {
  min-height: 2.75rem;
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

/* the footer only stacks on phones; tablets keep the desktop rows */
@media (max-width: 699px) {
  .footer-newsletter {
    grid-template-columns: 1fr;
    gap: 0;
  }

  .footer-newsletter__title {
    line-height: 2.25rem;
  }

  .site-footer__line,
  .site-footer__who {
    flex-direction: column;
    align-items: flex-start;
  }

  .footer-contact {
    flex-direction: column;
  }

  .footer-contact li + li::before {
    content: none;
  }

  /* each contact line is easy to tap */
  .footer-contact a {
    display: inline-flex;
    align-items: center;
    min-height: 2.75rem;
  }

  .socials {
    margin: 0 0 0 calc(-1 * var(--space-150));
  }
}

/* only the narrowest phones stack the field and the button */
@media (max-width: 359px) {
  .newsletter__row {
    flex-direction: column;
  }
}
</style>
