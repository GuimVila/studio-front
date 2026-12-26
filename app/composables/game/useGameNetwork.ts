// Game multiplayer: rooms with a code and real time with Laravel Reverb (the same system as Hall).
// The server only says who is in the room; each player's position goes straight from one browser
// to the others (client events, "whispers"), without touching the database.
import { ref, shallowRef } from "vue";
import type { Look } from "./useCharacter";

export type FriendState = {
  x: number; y: number; z: number; dir: number;
  walking: boolean; running: boolean;
  inside: string; // id of the place whose house they are in, "" when outside
  bed?: string; // the bed they are asleep in, "" when awake
  nest?: number; // asleep next to someone: which way they lean (-1 or 1), 0 when alone
  look: Look;
};
export type Friend = { id: number; name: string; state: FriendState | null; seen: number };

type Channel = {
  here: (f: (u: { id: number; name: string }[]) => void) => Channel;
  joining: (f: (u: { id: number; name: string }) => void) => Channel;
  leaving: (f: (u: { id: number; name: string }) => void) => Channel;
  error: (f: (e: unknown) => void) => Channel;
  listenForWhisper: (ev: string, f: (d: unknown) => void) => Channel;
  whisper: (ev: string, d: unknown) => Channel;
};
type EchoLite = { join: (c: string) => Channel; leave: (c: string) => void; disconnect: () => void };

const ROOM_KEY = "game-room-v1";

export function useGameNetwork() {
  const config = useRuntimeConfig();
  const token = useCookie<string | null>("auth_token");
  const apiBase = String(config.public.apiBase || "https://api.guillemvila.com/api");

  const code = ref<string | null>(null);
  const state = ref<"outside" | "connecting" | "inside" | "error">("outside");
  const error = ref("");
  const friends = shallowRef<Map<number, Friend>>(new Map());
  const version = ref(0); // to refresh the list in the UI
  let echo: EchoLite | null = null;
  let channel: Channel | null = null;
  // other events between players (shared buildings, work on a friend's building…), plus two local ones:
  // "joined" (someone is here, or I just came in: time to tell them my things) and "left" (a player id)
  const handlers = new Map<string, ((d: unknown) => void)[]>();
  function on(ev: string, f: (d: unknown) => void) { (handlers.get(ev) || handlers.set(ev, []).get(ev)!).push(f); }
  const fire = (ev: string, d: unknown) => handlers.get(ev)?.forEach((f) => f(d));
  function emit(ev: string, d: unknown) { if (channel && state.value === "inside") channel.whisper(ev, d); }

  const loggedIn = () => !!token.value;

  async function request(path: string) {
    return await $fetch<{ data: { code: string } }>(path, {
      baseURL: apiBase, method: "POST",
      headers: { Accept: "application/json", Authorization: `Bearer ${token.value}` },
    });
  }

  function touch() { version.value++; friends.value = new Map(friends.value); }

  async function enter(newCode: string) {
    if (!loggedIn()) { state.value = "error"; error.value = "login_required"; return; }
    leave();
    state.value = "connecting";
    error.value = "";
    try {
      const r = await request(`/game/rooms/${encodeURIComponent(newCode.trim().toUpperCase())}/join`);
      code.value = r.data.code;
    } catch (e: unknown) {
      state.value = "error";
      error.value = (e as { status?: number })?.status === 404 ? "not_found" : "no_server";
      return;
    }
    await connect();
  }

  async function create() {
    if (!loggedIn()) { state.value = "error"; error.value = "login_required"; return; }
    leave();
    state.value = "connecting";
    error.value = "";
    try {
      code.value = (await request("/game/rooms")).data.code;
    } catch {
      state.value = "error"; error.value = "no_server"; return;
    }
    await connect();
  }

  async function connect() {
    const [{ default: Echo }, { default: Pusher }] = await Promise.all([import("laravel-echo"), import("pusher-js")]);
    (window as unknown as { Pusher: unknown }).Pusher = Pusher;
    const p = config.public as Record<string, string | number | undefined>;
    const scheme = String(p.reverbScheme || "https");
    echo = new Echo({
      broadcaster: "reverb",
      key: String(p.reverbKey || ""),
      wsHost: String(p.reverbHost || ""),
      wsPort: Number(p.reverbPort || 80),
      wssPort: Number(p.reverbPort || 443),
      forceTLS: scheme === "https",
      enabledTransports: ["ws", "wss"],
      authorizer: (ch: { name: string }) => ({
        authorize: (socketId: string, cb: (err: Error | null, data: unknown) => void) => {
          $fetch(`${apiBase}/broadcasting/auth`, {
            method: "POST",
            headers: { Accept: "application/json", Authorization: `Bearer ${token.value}` },
            body: { socket_id: socketId, channel_name: ch.name },
          }).then((d) => cb(null, d)).catch((e) => cb(e as Error, null));
        },
      }),
    }) as unknown as EchoLite;
    // if the real-time server doesn't respond, say so instead of waiting forever
    const conn = (echo as unknown as { connector: { pusher: { connection: { bind: (e: string, f: () => void) => void } } } }).connector.pusher.connection;
    conn.bind("unavailable", () => { state.value = "error"; error.value = "no_server"; });
    conn.bind("failed", () => { state.value = "error"; error.value = "no_server"; });
    channel = echo.join(`game.${code.value}`)
      .here((us) => {
        state.value = "inside";
        localStorage.setItem(ROOM_KEY, code.value!);
        const m = new Map<number, Friend>();
        for (const u of us) if (u.id !== player()) m.set(u.id, { id: u.id, name: u.name, state: null, seen: 0 });
        friends.value = m; touch();
        fire("joined", null);
      })
      .joining((u) => { friends.value.set(u.id, { id: u.id, name: u.name, state: null, seen: 0 }); touch(); fire("joined", u.id); })
      .leaving((u) => { friends.value.delete(u.id); touch(); fire("left", u.id); })
      .error(() => { state.value = "error"; error.value = "no_server"; })
    listen(channel);
  }
  function listen(channel: Pick<Channel, "listenForWhisper">) {
    for (const ev of handlers.keys()) if (ev !== "joined" && ev !== "left") channel.listenForWhisper(ev, (d) => fire(ev, d));
    channel.listenForWhisper("pos", (d) => {
        const { id, s } = d as { id: number; s: FriendState };
        const a = friends.value.get(id);
        if (!a) { friends.value.set(id, { id, name: s.look?.name || "", state: s, seen: performance.now() }); touch(); return; }
        const lookChanged = JSON.stringify(a.state?.look) !== JSON.stringify(s.look);
        a.state = s; a.seen = performance.now();
        if (lookChanged) touch();
      });
  }

  // my user id, so I don't see myself: the server puts it in the channel; we don't read it from the token,
  // we ask /me once
  let myId = -1;
  const player = () => myId;
  async function loadMe() {
    if (!loggedIn()) return;
    try {
      const r = await $fetch<{ user?: { id: number }; id?: number }>("/me", { baseURL: apiBase, headers: { Accept: "application/json", Authorization: `Bearer ${token.value}` } });
      myId = r.user?.id ?? r.id ?? -1;
    } catch { /* no session */ }
  }

  let last = 0;
  function send(s: FriendState, tNow: number) {
    if (!channel || state.value !== "inside" || tNow - last < 90) return;
    last = tNow;
    channel.whisper("pos", { id: myId, s });
  }

  function leave() {
    for (const id of friends.value.keys()) fire("left", id);
    if (echo && code.value) echo.leave(`game.${code.value}`);
    echo?.disconnect();
    echo = null; channel = null;
    friends.value = new Map(); touch();
    state.value = "outside";
  }
  function forget() { leave(); code.value = null; localStorage.removeItem(ROOM_KEY); }

  async function resumeLast() {
    await loadMe();
    const c = localStorage.getItem(ROOM_KEY);
    if (c && loggedIn()) await enter(c);
  }

  // Development only: a room between tabs of the same browser, with no server and no account, to try the games
  // between players. It carries the same events through the same handlers; it does not test the real server.
  function connectLocal(room: string, id: number, name: string) {
    leave();
    myId = id; code.value = room;
    const bc = new BroadcastChannel(`game-room-${room}`);
    const heard = new Map<string, (d: unknown) => void>();
    const local = {
      whisper(ev: string, d: unknown) { bc.postMessage({ ev, d, from: id }); return local; },
      listenForWhisper(ev: string, f: (d: unknown) => void) { heard.set(ev, f); return local; },
    };
    channel = local as unknown as Channel;
    bc.onmessage = (m) => {
      const { ev, d, from } = m.data as { ev: string; d: { name: string }; from: number };
      if (ev === "__hello") {
        const known = friends.value.get(from);
        if (known?.name) return;
        if (known) known.name = d.name; else friends.value.set(from, { id: from, name: d.name, state: null, seen: 0 });
        touch(); fire("joined", from); bc.postMessage({ ev: "__hello", d: { name }, from: id });
        return;
      }
      heard.get(ev)?.(d);
    };
    state.value = "inside";
    listen(local as unknown as Channel);
    fire("joined", null);
    bc.postMessage({ ev: "__hello", d: { name }, from: id });
  }
  if (import.meta.dev) { (globalThis as Record<string, unknown>).__networkEcho = () => echo; (globalThis as Record<string, unknown>).__localRoom = connectLocal; }
  return { code, state, error, friends, version, loggedIn, create, enter, leave, forget, send, resumeLast, loadMe, on, emit, me: player };
}
