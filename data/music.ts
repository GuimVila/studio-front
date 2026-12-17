// The music page's data. The owner fills it in: the latest song, every release and the videos.
// While a list is empty, the page shows the approved placeholders.
export type Release = { year: number; title: string; kind: string; audio?: string };
export type Latest = { title: string; meta: string; cover: string; audio: string; duration: string; spotify?: string; appleMusic?: string; youtube?: string };
export type Video = { title: string; youtubeId: string };

export const latest: Latest | null = null;
export const releases: Release[] = [];
export const videos: Video[] = [];
