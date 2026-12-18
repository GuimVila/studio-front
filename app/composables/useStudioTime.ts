import { onBeforeUnmount, onMounted, ref } from "vue";

// The studio's own clock (Europe/Madrid), shared by the home's door and every page header.
export function useStudioTime() {
  const time = ref("");
  let timer: ReturnType<typeof setInterval> | undefined;
  const tick = () => {
    time.value = new Date().toLocaleTimeString("ca-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" });
  };
  onMounted(() => {
    tick();
    timer = setInterval(tick, 10000);
  });
  onBeforeUnmount(() => clearInterval(timer));
  return time;
}
