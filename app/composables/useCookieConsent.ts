import { ref, computed, onMounted } from "vue";

type ConsentStatus = "unset" | "accepted" | "rejected";

const STORAGE_KEY = "cookie_consent";

const consent = ref<ConsentStatus>("unset");

function removePlausibleScript() {
  if (!import.meta.client) return;

  document.getElementById("plausible-script")?.remove();
  delete (window as Window & { plausible?: unknown }).plausible;
}

export function useCookieConsent() {
  const loadConsent = () => {
    if (import.meta.client) {
      const stored = localStorage.getItem(STORAGE_KEY) as ConsentStatus | null;
      if (stored === "accepted" || stored === "rejected") {
        consent.value = stored;
      }
    }
  };

  const accept = () => {
    consent.value = "accepted";
    if (import.meta.client) {
      localStorage.setItem(STORAGE_KEY, "accepted");
    }
  };

  const reject = () => {
    consent.value = "rejected";
    if (import.meta.client) {
      localStorage.setItem(STORAGE_KEY, "rejected");
      removePlausibleScript();
    }
  };

  const reset = () => {
    consent.value = "unset";
    if (import.meta.client) {
      localStorage.removeItem(STORAGE_KEY);
      removePlausibleScript();
    }
  };

  const isUnset = computed(() => consent.value === "unset");
  const isAccepted = computed(() => consent.value === "accepted");

  onMounted(loadConsent);

  return {
    consent,
    isUnset,
    isAccepted,
    accept,
    reject,
    reset,
  };
}
