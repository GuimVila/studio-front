// Coordinates are CSS pixels. A thumb can land anywhere in the control
// without starting to walk, even on a small landscape screen.
export function thumbAxes(out: { x: number; y: number }, dx: number, dy: number, radius: number) {
  const d = Math.hypot(dx, dy);
  const rest = 5;
  if (d <= rest) {
    out.x = out.y = 0;
    return;
  }
  const fraction = Math.min(1, (d - rest) / (radius - rest));
  const scale = (fraction * (0.75 + 0.25 * fraction)) / d;
  out.x = dx * scale;
  out.y = dy * scale;
}

// Keep one world-space heading reference for a continuous gesture. Using
// the following camera itself as the reference would steer a held thumb in
// circles. Returning the thumb to neutral takes a fresh bearing.
export function touchHeading() {
  let bearing: number | undefined;
  let resumeAt = 0;
  return {
    reset() {
      bearing = undefined;
    },
    reference(yaw: number) {
      return (bearing ??= yaw);
    },
    manual(now: number) {
      resumeAt = now + 1200;
    },
    follow(yaw: number, facing: number, now: number, dt: number, reduced: boolean) {
      if (bearing === undefined || now < resumeAt) return yaw;
      const delta = facing + Math.PI - yaw;
      const angle = Math.atan2(Math.sin(delta), Math.cos(delta));
      if (Math.abs(angle) < 0.035) return yaw;
      // Take the short arc and limit the speed of a full reversal.
      const speed = reduced ? 1.65 : 3.2;
      const limit = speed * dt;
      return yaw + Math.max(-limit, Math.min(limit, angle * -Math.expm1(-4.4 * dt)));
    },
  };
}
