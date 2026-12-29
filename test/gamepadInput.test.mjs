import test from "node:test";
import assert from "node:assert/strict";
import { gamepadInput } from "../app/lib/game/gamepadInput.ts";

function input(events = true) {
  const host = new EventTarget();
  if (events) host.ongamepadconnected = null;
  let polls = 0;
  const slots = [null, null];
  host.navigator = { getGamepads() { polls++; return slots; } };
  return { host, slots, polls: () => polls, ...gamepadInput(host) };
}

test("keyboard play sleeps until a controller connects, and cleans up on exit", () => {
  const pad = input();
  for (let t = 0; t < 30000; t += 16) assert.equal(pad.read(t), undefined);
  assert.equal(pad.polls(), 1);
  pad.slots[1] = { connected:true, axes:[0] };
  pad.host.dispatchEvent(new Event("gamepadconnected"));
  assert.equal(pad.read(30000), pad.slots[1]);
  pad.slots[1] = { connected:true, axes:[1] };
  assert.equal(pad.read(30016).axes[0], 1);
  pad.slots[1].connected = false;
  pad.host.dispatchEvent(new Event("gamepaddisconnected"));
  assert.equal(pad.read(30032), undefined);
  pad.dispose();
  for (const name of ["focus","gamepadconnected","gamepaddisconnected"]) {
    pad.host.dispatchEvent(new Event(name));
    pad.read(40000);
  }
  assert.equal(pad.polls(), 4);
});

test("a controller already present, focus restoration and eventless browsers", () => {
  const pad = input();
  pad.slots[0] = { connected:true };
  assert.equal(pad.read(1), pad.slots[0]);
  pad.slots[0] = null;
  assert.equal(pad.read(2), undefined);
  pad.slots[1] = { connected:true };
  pad.host.dispatchEvent(new Event("focus"));
  assert.equal(pad.read(3), pad.slots[1]);
  pad.dispose();
  const fallback = input(false);
  fallback.read(10);
  fallback.slots[0] = { connected:true };
  assert.equal(fallback.read(509), undefined);
  assert.equal(fallback.read(510), fallback.slots[0]);
  assert.equal(fallback.read(526), fallback.slots[0]);
  fallback.dispose();
});

test("a gamepad permissions policy must not stop keyboard play", () => {
  const pad = input();
  pad.host.navigator.getGamepads = () => { throw new DOMException("blocked","SecurityError"); };
  assert.equal(pad.read(3), undefined);
  pad.dispose();
});
