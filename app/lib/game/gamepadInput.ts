// Chrome can block the main thread while polling, even with no controller.
// Check once for a pad already in use, then let connection events wake us.
// A connected pad still supplies fresh axes and buttons every frame.
export function gamepadInput(host: Window) {
  const events = "ongamepadconnected" in host;
  let nextCheck = 0;
  const wake = () => { nextCheck = 0; };
  host.addEventListener("gamepadconnected", wake);
  host.addEventListener("gamepaddisconnected", wake);
  host.addEventListener("focus", wake);
  return {
    read(now: number) {
      if (now < nextCheck) return;
      let pad;
      try {
        pad = host.navigator.getGamepads?.().find(g => g?.connected);
      } catch (error) {
        // A Permissions Policy may block gamepad access in an iframe.
        if (!(error instanceof DOMException && error.name === "SecurityError")) throw error;
      }
      if (!pad) nextCheck = events ? Infinity : now + 500;
      return pad;
    },
    dispose() {
      host.removeEventListener("gamepadconnected", wake);
      host.removeEventListener("gamepaddisconnected", wake);
      host.removeEventListener("focus", wake);
    },
  };
}
