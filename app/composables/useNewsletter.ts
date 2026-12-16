import { ref } from "vue";
import { useNewsletterStore } from "../stores/newsletter";

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function useNewsletter() {
  const { t } = useI18n();
  const email = ref("");
  const honeypot = ref("");

  const isSubmitting = ref(false);
  const submitSuccess = ref(false);
  const submitMessage = ref("");

  function validateEmail(): string | null {
    const cleanEmail = email.value.trim().toLowerCase();

    if (!cleanEmail) {
      return t("subscribe.messages.empty");
    }

    if (!emailRegex.test(cleanEmail)) {
      return t("subscribe.messages.invalid");
    }

    return null;
  }

  async function subscribe() {
    if (isSubmitting.value) return;

    if (honeypot.value) {
      submitSuccess.value = true;
      submitMessage.value = t("subscribe.messages.sent");
      return;
    }

    const validationError = validateEmail();

    if (validationError) {
      submitSuccess.value = false;
      submitMessage.value = validationError;
      return;
    }

    isSubmitting.value = true;
    submitMessage.value = "";

    const newsletterStore = useNewsletterStore();

    try {
      await newsletterStore.subscribe(email.value.trim().toLowerCase(), honeypot.value);

      submitSuccess.value = true;
      submitMessage.value = t("subscribe.messages.sent");

      email.value = "";
      honeypot.value = "";
    } catch (err) {
      console.error(err);

      submitSuccess.value = false;
      submitMessage.value = t("subscribe.messages.error");
    } finally {
      isSubmitting.value = false;
    }
  }

  return {
    email,
    honeypot,
    isSubmitting,
    success: submitSuccess,
    message: submitMessage,
    submitSuccess,
    submitMessage,
    subscribe,
  };
}
