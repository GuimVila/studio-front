import type { gameCalendar } from "../../scripts/game-calendar";
import { editorialDay, publishedPaths } from "../../shared/utils/valley";

export default defineEventHandler((event) => {
  // Evaluate the date at request time so a scheduled article unlocks at
  // local midnight even if the build was published several days earlier.
  const day = editorialDay(new Date());
  return { day, articles: publishedPaths(useRuntimeConfig(event).gameCalendar as ReturnType<typeof gameCalendar>, day) };
});
