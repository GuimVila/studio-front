// The music page's data. The owner fills it in: the latest song, every release and the videos.
// While a list is empty, the page shows the approved placeholders.
// `audio` is a file of ours. A recording we do not own is played from its label's YouTube upload instead
// (`youtubeId`), with who performs it (`by`), what the owner did in it (`credit`, per locale) and a Spotify link.
export type Release = { year: number; title: string; kind: string; audio?: string; by?: string; credit?: Record<string, string>; youtubeId?: string; spotify?: string };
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
export const releases: Release[] = [
  {
    year: 2021,
    title: "No me basta",
    kind: "Cançó",
    by: "Exceso · Niebla y Hollín (10 años y una pandemia)",
    credit: { ca: "Música i lletra: Guillem Vila", en: "Music and lyrics: Guillem Vila", es: "Música y letra: Guillem Vila" },
    youtubeId: "yFKxm7WDcNQ",
    spotify: "https://open.spotify.com/track/5J9ylYOrMEO3FAVsOtgbTk",
  },
];
export const videos: Video[] = [];
