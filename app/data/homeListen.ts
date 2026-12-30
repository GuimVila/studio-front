// Before/after comparison on the home page.
// Put the audio files in public/audio/ and fill in these paths.
// Both must hold the same musical excerpt, matched in loudness (LUFS).
// They may differ in tempo: `moments` lists the second at which the same
// points of the song happen in each file (first and last are start and end).
export const homeListen = {
  before: "/audio/sonen-innocents-before.m4a" as string | null,
  after: "/audio/sonen-innocents-after.m4a" as string | null,
  // Loudness of 64 equal slices of each file, as a percentage of the loudest slice of both.
  bars: {
    before: [71, 77, 80, 80, 84, 97, 91, 80, 79, 94, 83, 80, 84, 94, 91, 82, 80, 88, 84, 81, 81, 86, 85, 79, 78, 77, 77, 83, 82, 83, 100, 89, 87, 84, 87, 81, 84, 80, 88, 91, 93, 93, 92, 93, 90, 92, 92, 96, 83, 78, 86, 88, 84, 85, 87, 98, 82, 78, 78, 81, 87, 86, 87, 59],
    after: [50, 48, 52, 51, 53, 57, 51, 47, 54, 58, 54, 55, 56, 53, 55, 52, 52, 54, 50, 50, 53, 49, 49, 51, 50, 60, 49, 53, 52, 52, 52, 53, 51, 49, 54, 52, 52, 51, 56, 51, 50, 51, 55, 53, 52, 52, 53, 55, 52, 51, 58, 53, 52, 56, 51, 50, 52, 49, 52, 53, 53, 55, 52, 34],
  },
  moments: {
    before: [0.0, 3.0, 6.0, 9.0, 12.0, 15.0, 18.0, 21.0, 24.0, 27.0, 30.0],
    after: [0.0, 3.082, 6.171, 9.182, 12.274, 15.37, 18.47, 21.591, 24.742, 27.814, 30.906],
  },
};
