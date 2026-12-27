import { queryCollection } from "@nuxt/content/server";
import { editorialDay, publishedPaths } from "../../shared/utils/valley";

export default defineEventHandler(async (event) => {
  const day = editorialDay(new Date());
  // Strip article bodies before sending the index to the game.
  const entries = await queryCollection(event, "resources")
    .select("path", "canonicalPath", "body", "publishedAt")
    .where("publishedAt", "<=", day).all();
  return { day, articles: publishedPaths(entries, day) };
});
