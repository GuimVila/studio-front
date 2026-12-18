import { hourLightVars, studioHour } from "~/utils/hourLight";

// Paints the light of the studio's hour on the whole site and keeps it in step with the clock.
export default defineNuxtPlugin(() => {
  const root = document.documentElement;
  const apply = () => {
    for (const [name, value] of Object.entries(hourLightVars(studioHour()))) root.style.setProperty(name, value);
  };
  apply();
  setInterval(apply, 60_000);
});
