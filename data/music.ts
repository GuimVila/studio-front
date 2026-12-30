// The music page's data. The owner fills it in: the latest song, every release and the videos.
// While a list is empty, the page shows the approved placeholders.
export type Release = { year: number; title: string; kind: string; audio?: string };
export type Latest = { title: string; meta: Record<string, string>; cover?: string; audio: string; duration: string; spotify?: string; appleMusic?: string; youtube?: string };
export type Video = { title: string; youtubeId: string };

export const latest: Latest | null = {
  title: "Sonen innocents",
  // per locale; the page falls back to Catalan
  meta: {
    ca: "2026 · Glòria Sánchez · Producció, arranjaments, gravació, mescla i màstering: Guillem Vila",
    en: "2026 · Glòria Sánchez · Production, arrangements, recording, mixing and mastering: Guillem Vila",
    es: "2026 · Glòria Sánchez · Producción, arreglos, grabación, mezcla y mastering: Guillem Vila",
  },
  audio: "/audio/sonen-innocents.m4a",
  duration: "1:37",
};
export const releases: Release[] = [];
export const videos: Video[] = [];
