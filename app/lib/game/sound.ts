// Game sound with Tone.js: the silent world comes back layer by layer, plus the ear challenges.
// Everything starts at low volume and can be muted.
import * as Tone from "tone";
import { bellMix } from "./valley";

let started = false;
let reverb: Tone.Reverb;
let bus: Tone.Volume;
const layers: Record<string, { start: () => void; stop: () => void; on: boolean }> = {};

export async function startSound() {
  if (started) return;
  await Tone.start();
  started = true;
  Tone.getDestination().volume.value = -10;
  bus = new Tone.Volume(-6).toDestination();
  reverb = new Tone.Reverb({ decay: 5, wet: 0.35 }).connect(bus);
  Tone.getTransport().bpm.value = 72;

  // Foundations: a soft drone, like the air of the valley
  const drone = new Tone.PolySynth(Tone.Synth, { oscillator: { type: "sine" }, envelope: { attack: 3, decay: 1, sustain: 0.8, release: 4 } }).connect(reverb);
  drone.volume.value = -20;
  const lDrone = new Tone.Loop((t) => drone.triggerAttackRelease(["D2", "A2"], "2m", t), "2m");
  layers.fonaments = { start: () => lDrone.start(0), stop: () => lDrone.stop(), on: false };

  // Music theory: a pentatonic melody that comes and goes
  const melody = new Tone.Synth({ oscillator: { type: "triangle" }, envelope: { attack: 0.02, decay: 0.4, sustain: 0.2, release: 1.4 } }).connect(reverb);
  melody.volume.value = -22;
  const scale = ["D4", "E4", "F#4", "A4", "B4", "D5", "E5"];
  const lMel = new Tone.Loop((t) => { if (Math.random() < 0.55) melody.triggerAttackRelease(scale[Math.floor(Math.random() * scale.length)]!, "8n", t); }, "4n");
  layers["llenguatge-musical"] = { start: () => lMel.start(0), stop: () => lMel.stop(), on: false };

  // Harmony: soft chords
  const pad = new Tone.PolySynth(Tone.Synth, { oscillator: { type: "fatsawtooth", count: 3, spread: 18 }, envelope: { attack: 1.5, release: 3 } });
  const filterNode = new Tone.Filter(900, "lowpass").connect(reverb);
  pad.connect(filterNode);
  pad.volume.value = -30;
  const chords = [["D3", "F#3", "A3", "C#4"], ["B2", "D3", "F#3", "A3"], ["G2", "B2", "D3", "F#3"], ["A2", "C#3", "E3", "G3"]];
  let ai = 0;
  const lPad = new Tone.Loop((t) => { pad.triggerAttackRelease(chords[ai++ % 4]!, "1m", t); }, "1m");
  layers.harmonia = { start: () => lPad.start(0), stop: () => lPad.stop(), on: false };

  // Production: a background pulse
  const kick = new Tone.MembraneSynth({ envelope: { attack: 0.001, decay: 0.3, sustain: 0 } }).connect(bus);
  kick.volume.value = -26;
  const lKick = new Tone.Loop((t) => kick.triggerAttackRelease("D1", "8n", t), "2n");
  layers.produccio = { start: () => lKick.start(0), stop: () => lKick.stop(), on: false };

  Tone.getTransport().start();
}

export function setLayers(activeOnes: Record<string, boolean>) {
  if (!started) return;
  for (const [k, c] of Object.entries(layers)) {
    const v = !!activeOnes[k];
    if (v && !c.on) { c.start(); c.on = true; }
    if (!v && c.on) { c.stop(); c.on = false; }
  }
}

export function mute(muted: boolean) {
  if (!started) return;
  Tone.getDestination().mute = muted;
}

/* ---------- wind in the ears, for going fast ---------- */
let gale: { noise: Tone.Noise; filter: Tone.Filter; gain: Tone.Gain } | null = null;
/** How hard the wind blows past, 0..1 (0 fades it out). */
export function wind(level: number) {
  if (!started) return;
  if (!gale) {
    if (level <= 0) return;
    const gain = new Tone.Gain(0).toDestination();
    const filter = new Tone.Filter(500, "bandpass").connect(gain);
    filter.Q.value = 0.6;
    const noise = new Tone.Noise("pink").connect(filter).start();
    gale = { noise, filter, gain };
  }
  gale.gain.gain.rampTo(level * 0.5, 0.25);
  gale.filter.frequency.rampTo(400 + level * 1400, 0.25);
}

/* ---------- the ball rolling on the ground ---------- */
let roller: { filter: Tone.Filter; gain: Tone.Gain } | null = null;
/** How fast the ball turns on the ground, 0..1 (0 fades it out): louder and higher with the speed. */
export function rumble(level: number) {
  if (!started) return;
  if (!roller) {
    if (level <= 0) return;
    const gain = new Tone.Gain(0).toDestination();
    const filter = new Tone.Filter(120, "lowpass").connect(gain);
    new Tone.Noise("brown").connect(filter).start();
    roller = { filter, gain };
  }
  roller.gain.gain.rampTo(level <= 0 ? 0 : 0.25 + level * 0.45, 0.15);
  roller.filter.frequency.rampTo(110 + level * 520, 0.15);
}

/* ---------- one-off sounds ---------- */
export async function bell(freq = 660) {
  await startSound();
  const s = new Tone.Synth({ oscillator: { type: "sine" }, envelope: { attack: 0.005, decay: 0.6, sustain: 0, release: 0.8 } }).connect(reverb);
  s.volume.value = -14;
  s.triggerAttackRelease(freq, "8n");
  s.triggerAttackRelease(freq * 1.5, "8n", "+0.12");
  setTimeout(() => s.dispose(), 2500);
}

/* ---------- sounds for the challenges ---------- */
// Volumes in dBFS, low. Waves with more harmonics are compensated so they sound similar.
const COMPENSATE: Record<string, number> = { sine: 0, triangle: -1, square: -9, sawtooth: -7 };

export async function to(freq: number, kind: OscillatorType = "sine", db = -18, duration = 1) {
  await startSound();
  const o = new Tone.Oscillator(freq, kind as Tone.ToneOscillatorType);
  const env = new Tone.AmplitudeEnvelope({ attack: 0.02, decay: 0, sustain: 1, release: 0.08 }).toDestination();
  o.volume.value = db + (COMPENSATE[kind] ?? 0);
  o.connect(env).start();
  env.triggerAttackRelease(duration);
  setTimeout(() => { o.stop(); o.dispose(); env.dispose(); }, (duration + 0.3) * 1000);
}

export async function noise(db = -22, duration = 0.8) {
  await startSound();
  const n = new Tone.Noise("pink");
  const env = new Tone.AmplitudeEnvelope({ attack: 0.02, decay: 0, sustain: 1, release: 0.05 }).toDestination();
  n.volume.value = db;
  n.connect(env).start();
  env.triggerAttackRelease(duration);
  setTimeout(() => { n.stop(); n.dispose(); env.dispose(); }, (duration + 0.3) * 1000);
}


// A single damped test impulse. Its waveform matches the display on the repair panel.
export function previewBell(delayed: boolean) {
  if (!started) return;
  const ctx = Tone.getContext();
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    const t = i / ctx.sampleRate;
    samples[i] = 0.3 * bellMix(t, !delayed, delayed) * Math.min(1, t * 250) * Math.exp(-6 * t);
  }
  const player = new Tone.Player(buffer).toDestination();
  player.onstop = () => player.dispose();
  player.start();
}
