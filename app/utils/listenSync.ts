// Maps a playback position in one recording to the same musical moment in another.
// Each list holds the seconds at which the same moments happen in its own file,
// in order; first and last are the start and end of the excerpt.
export function matchPosition(seconds: number, from: readonly number[], to: readonly number[]): number {
  const last = Math.min(from.length, to.length) - 1;
  if (last < 1) return seconds;
  if (seconds <= from[0]!) return to[0]!;
  if (seconds >= from[last]!) return to[last]!;
  let i = 0;
  while (i < last - 1 && seconds > from[i + 1]!) i++;
  const span = from[i + 1]! - from[i]!;
  const progress = span > 0 ? (seconds - from[i]!) / span : 0;
  return to[i]! + progress * (to[i + 1]! - to[i]!);
}
