import { editorialDay } from "../../shared/utils/valley";
import { valleyFeed } from "../../shared/utils/valleyFeed";
import type { gameCalendar } from "../../scripts/game-calendar";
export default defineEventHandler((event) => {
  setHeader(event, "Content-Type", "application/rss+xml; charset=utf-8");
  setHeader(event, "Cache-Control", "public, max-age=300");
  return valleyFeed(
    useRuntimeConfig(event).gameCalendar as ReturnType<typeof gameCalendar>,
    editorialDay(new Date()),
  );
});
