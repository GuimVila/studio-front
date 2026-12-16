import { ref } from "vue";
import { useContactStore } from "../stores/contact";

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

interface FormData {
  name: string;
  email: string;
  phone?: string;
  service: string;
  message: string;
}

export type ContactField = "name" | "email" | "service" | "message" | "privacy";
export type ContactErrors = Partial<Record<ContactField, string>>;

function emptyForm(): FormData {
  return { name: "", email: "", phone: "", service: "", message: "" };
}

export function useContactForm() {
  const { t } = useI18n();

  const formData = ref<FormData>(emptyForm());
  const privacyAccepted = ref(false);
  const honeypot = ref("");

  const isSubmitting = ref(false);
  const submitSuccess = ref(false);
  const sendError = ref("");
  const errors = ref<ContactErrors>({});

  function validate(): ContactErrors {
    const found: ContactErrors = {};
    const f = formData.value;
    if (f.name.trim().length < 2) found.name = t("contact.form.errors.name");
    if (!emailRegex.test(f.email.trim().toLowerCase())) found.email = t("contact.form.errors.email");
    if (!f.service) found.service = t("contact.form.errors.service");
    if (f.message.trim().length < 20) found.message = t("contact.form.errors.message");
    if (!privacyAccepted.value) found.privacy = t("contact.form.errors.privacy");
    return found;
  }

  /** Retorna el primer camp amb error perquè la pàgina hi pugui moure el focus. */
  async function submitForm(): Promise<ContactField | null> {
    if (isSubmitting.value) return null;
    sendError.value = "";

    // Honeypot: resposta silenciosa
    if (honeypot.value) {
      submitSuccess.value = true;
      return null;
    }

    errors.value = validate();
    const first = Object.keys(errors.value)[0] as ContactField | undefined;
    if (first) return first;

    isSubmitting.value = true;
    const contactStore = useContactStore();

    try {
      await contactStore.submitContact({
        name: formData.value.name.trim(),
        email: formData.value.email.trim().toLowerCase(),
        phone: formData.value.phone?.trim() || null,
        service: formData.value.service,
        message: formData.value.message.trim(),
      });
      submitSuccess.value = true;
      formData.value = emptyForm();
      privacyAccepted.value = false;
    } catch (err) {
      console.error(err);
      sendError.value = t("contact.form.errors.send");
    } finally {
      isSubmitting.value = false;
    }
    return null;
  }

  return {
    formData,
    privacyAccepted,
    honeypot,
    isSubmitting,
    submitSuccess,
    sendError,
    errors,
    submitForm,
  };
}
