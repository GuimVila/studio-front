<script setup lang="ts">
import type { ChatLine } from "~/composables/game/useGameNetwork";
const props = defineProps<{
  lines: ChatLine[];
  submit: (text: string) => Promise<void>;
  me: number;
}>();
const open = defineModel<boolean>({ required: true });
const muted = ref(false),
  draft = ref(""),
  sending = ref(false),
  failed = ref(false);
const input = ref<HTMLInputElement>(),
  history = ref<HTMLDivElement>();
const toast = ref<ChatLine>();
let timer: ReturnType<typeof setTimeout>;
function bottom() {
  nextTick(() => {
    if (history.value) history.value.scrollTop = history.value.scrollHeight;
  });
}
watch(open, (on) => {
  toast.value = undefined;
  if (on) {
    nextTick(() => input.value?.focus());
    bottom();
  }
});
watch(
  () => props.lines.at(-1),
  (line) => {
    bottom();
    if (!line || open.value || muted.value || line.from === props.me) return;
    toast.value = line;
    clearTimeout(timer);
    timer = setTimeout(() => {
      toast.value = undefined;
    }, 8000);
  },
);
onBeforeUnmount(() => clearTimeout(timer));
async function send() {
  const text = draft.value.trim();
  if (!text || sending.value) return;
  sending.value = true;
  failed.value = false;
  try {
    await props.submit(text);
    draft.value = "";
  } catch {
    failed.value = true;
  } finally {
    sending.value = false;
    nextTick(() => input.value?.focus());
  }
}
</script>
<template>
  <aside
    class="talk"
    aria-label="Xat de la sala"
    @pointerdown.stop
    @keydown.stop
    @keyup.stop
    @keydown.esc.prevent="open = false"
  >
    <template v-if="!open">
      <button v-if="toast" class="toast" @click="open = true">
        <b>{{ toast.name }}</b> {{ toast.text }}
      </button>
      <button @click="open = true">
        Xat <small>{{ muted ? "Silenciat" : "↵" }}</small>
      </button>
    </template>
    <div v-else class="sheet">
      <header>
        <strong>Sala</strong
        ><button :aria-pressed="muted" @click="muted = !muted">
          {{ muted ? "Activa avisos" : "Silencia" }}
        </button>
        <button aria-label="Tanca el xat" @click="open = false">×</button>
      </header>
      <div
        ref="history"
        class="log"
        role="log"
        :aria-live="muted ? 'off' : 'polite'"
      >
        <p v-if="!lines.length">Només et llegeixen els qui són a la sala.</p>
        <p v-for="line in lines" :key="line.id">
          <b :class="{ me: line.from === me }">{{
            line.from === me ? "Tu" : line.name
          }}</b>
          {{ line.text }}
        </p>
      </div>
      <form @submit.prevent="send">
        <input
          ref="input"
          v-model="draft"
          :readonly="sending"
          aria-label="Missatge"
          maxlength="220"
          placeholder="Escriu a la sala…"
          autocomplete="off"
        />
        <button
          class="send"
          :disabled="sending || !draft.trim()"
          aria-label="Envia"
        >
          ↑
        </button>
      </form>
      <small v-if="failed" role="alert"
        >No s’ha enviat. Torna-ho a provar.</small
      >
    </div>
  </aside>
</template>
<style scoped>
.talk {
  position: absolute;
  z-index: 23;
  inset: auto auto max(13%, env(safe-area-inset-bottom)) 2%;
  display: grid;
  gap: 8px;
  justify-items: start;
  width: min(365px, 94%);
  color: #fffaf0;
  pointer-events: none;
}
.talk > * {
  pointer-events: auto;
}
.sheet,
.toast,
button,
input {
  background: #101d18f2;
  border: 1px solid #fff3;
  border-radius: 16px;
  color: inherit;
  padding: 0.6rem 0.9rem;
  font: inherit;
  overflow-wrap: anywhere;
}
button {
  cursor: pointer;
  min-height: 42px;
}
button:hover,
input:focus {
  border-color: #f6cb84;
}
header,
form {
  display: flex;
  align-items: center;
  gap: 8px;
}
strong {
  margin-right: auto;
}
.sheet {
  width: 100%;
  padding: 12px;
  box-shadow: 0 6px 24px #0005;
}
.log {
  max-height: min(28dvh, 230px);
  overflow: auto;
  overscroll-behavior: contain;
  margin: 0.7rem 0;
}
.log p {
  margin: 0.35rem 0;
}
b {
  color: #ffd78d;
  margin-right: 5px;
}
b.me {
  color: #9fe2bb;
}
input {
  min-width: 0;
  flex: 1;
  background: #ffffff0b;
}
.send {
  background: #f6cb84;
  color: #142319;
  font-weight: bold;
}
.toast {
  text-align: left;
}
small {
  opacity: 0.8;
}
@media (max-width: 700px) {
  .talk:has(.sheet) {
    bottom: 3%;
    left: 3%;
  }
  .talk {
    bottom: 42%;
  }
  .log {
    max-height: 23dvh;
  }
}
</style>
