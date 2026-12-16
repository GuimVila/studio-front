// Comparador abans/després de la Home.
// Quan tinguis els àudios, posa'ls a public/audio/ i omple aquests camins.
// Han de ser el mateix fragment (mateix inici i final) i amb el volum igualat (LUFS).
export const homeListen = {
  before: null as string | null, // p. ex. "/audio/canco-abans.mp3"
  after: null as string | null, // p. ex. "/audio/canco-despres.mp3"
  durationSeconds: 30,
};
