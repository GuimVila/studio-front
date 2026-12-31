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
  hour?: number; // only the creator sends the shared game clock
  look: Look;
};
export type Friend = { id: number; name: string; state: FriendState | null; seen: number; away?: boolean };

// Compare with the deadline directly. Subtracting fractional performance
// timestamps can round an exact eight-second gap down by one ulp.
export function friendPresent(friend: Friend, now: number) {
  return !friend.away && now < friend.seen + 8000;
}

type Channel = {
  here: (f: (u: { id: number; name: string }[]) => void) => Channel;
  joining: (f: (u: { id: number; name: string }) => void) => Channel;
  leaving: (f: (u: { id: number; name: string }) => void) => Channel;
  error: (f: (e: unknown) => void) => Channel;
  listenForWhisper: (ev: string, f: (d: unknown) => void) => Channel;
  whisper: (ev: string, d: unknown) => Channel;
};
type EchoLite = { join: (c: string) => Channel; leave: (c: string) => void; disconnect: () => void };

export type ChatLine = { id:string; from:number; name:string; text:string };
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
  // A slow join, reconnect or module import can finish after the player
  // has moved to another room. Only the current session can publish events.
  let session = 0;
  let owner: number | null = null;
  let closeLocal: (() => void) | null = null;
  let echo: EchoLite | null = null;
  let channel: Channel | null = null;
  // other events between players (shared buildings, work on a friend's building…), plus local ones:
  // "joined" (someone is here, or I just came in: time to tell them my things) "left" (a player id) and "reset" (leaving the room)
  const handlers = new Map<string, ((d: unknown) => void)[]>();
  function on(ev: string, f: (d: unknown) => void) { (handlers.get(ev) || handlers.set(ev, []).get(ev)!).push(f); }
  const fire = (ev: string, d: unknown) => handlers.get(ev)?.forEach((f) => f(d));
  function emit(ev: string, d: unknown) { if (channel && state.value === "inside") channel.whisper(ev, d); }

  const messages = ref<ChatLine[]>([]);
  function receive(line: ChatLine) {
    if (!line || typeof line.id !== "string" || typeof line.text !== "string" || !line.text.trim() ||
        line.text.length>440 || typeof line.name !== "string" || !Number.isSafeInteger(line.from) ||
        messages.value.some(m => m.id === line.id)) return;
    messages.value = [...messages.value.slice(-29), line];
  }
  async function sendChat(text:string) {
    if (state.value!=="inside" || !code.value || !text.trim() || text.length>220) throw Error("offline");
    const current=session;
    if (closeLocal) {
      const line={id:crypto.randomUUID(),name:localName,from:myId,text};
      emit("roomChat", line); receive(line); return;
    }
    const result = await $fetch<{data:ChatLine}>(`/game/rooms/${code.value}/chat`, {
      baseURL:apiBase, method:"POST", headers:{Accept:"application/json",Authorization:`Bearer ${token.value}`},body:{text},
    });
    if (current===session) receive(result.data);
  }
  let localName="";
  const loggedIn = () => !!token.value;

  async function request(path: string) {
    return await $fetch<{ data: { code: string; owner_id?: number } }>(path, {
      baseURL: apiBase, method: "POST",
      headers: { Accept: "application/json", Authorization: `Bearer ${token.value}` },
    });
  }

  function touch() { version.value++; friends.value = new Map(friends.value); }

  const enter = (newCode: string) => openRoom(`/game/rooms/${encodeURIComponent(newCode.trim().toUpperCase())}/join`);
  const create = () => openRoom("/game/rooms");
  async function openRoom(path: string) {
    leave();
    if (!loggedIn()) { state.value = "error"; error.value = "login_required"; return; }
    const current = session;
    state.value = "connecting";
    error.value = "";
    try {
      const room = await request(path);
      if (current !== session) return;
      code.value = room.data.code;
      const id = room.data.owner_id;
      owner = typeof id === "number" && Number.isSafeInteger(id) && id > 0 ? id : null;
      await connect(current);
    } catch (e: unknown) {
      if (current !== session) return;
      state.value = "error";
      error.value = (e as { status?: number })?.status === 404 ? "not_found" : "no_server";
    }
  }

  async function connect(current: number) {
    const [{ default: Echo }, { default: Pusher }] = await Promise.all([import("laravel-echo"), import("pusher-js")]);
    if (current !== session) return;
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
        authorize: (socketId, cb) => {
          $fetch<{ auth: string; channel_data?: string }>(`${apiBase}/broadcasting/auth`, {
            method: "POST",
            headers: { Accept: "application/json", Authorization: `Bearer ${token.value}` },
            body: { socket_id: socketId, channel_name: ch.name },
          }).then((d) => cb(null, d)).catch((e) => cb(e as Error, null));
        },
      }),
    }) as unknown as EchoLite;
    // if the real-time server doesn't respond, say so instead of waiting forever
    const conn = (echo as unknown as { connector: { pusher: { connection: { bind: (e: string, f: () => void) => void } } } }).connector.pusher.connection;
    const failed = () => {
      if (current !== session) return;
      state.value = "error";
      error.value = "no_server";
    };
    conn.bind("unavailable", failed);
    conn.bind("failed", failed);
    channel = echo.join(`game.${code.value}`)
      .here((us) => {
        if (current !== session) return;
        error.value = "";
        state.value = "inside";
        localStorage.setItem(ROOM_KEY, code.value!);
        const m = new Map<number, Friend>();
        for (const u of us) if (u.id !== player()) m.set(u.id, { id: u.id, name: u.name, state: null, seen: 0 });
        // Reverb may send a replacement roster without a leaving event
        // for people who disconnected while we had no network.
        for (const id of friends.value.keys()) if (!m.has(id)) fire("left", id);
        friends.value = m; touch();
        fire("joined", null);
      })
      .joining((u) => { if (current !== session) return; friends.value.set(u.id, { id: u.id, name: u.name, state: null, seen: 0 }); touch(); fire("joined", u.id); })
      .leaving((u) => { if (current !== session) return; friends.value.delete(u.id); touch(); fire("left", u.id); })
      .error(failed);
    (channel as Channel & {listen(event:string, fn:(line:ChatLine)=>void):unknown}).listen(".room.message", line=>{
      if(current===session) receive(line);
    });
    listen(channel);
  }
  function listen(channel: Pick<Channel, "listenForWhisper">) {
    const current = session;
    for (const ev of handlers.keys()) if (ev !== "joined" && ev !== "left" && ev !== "reset" && ev !== "away") channel.listenForWhisper(ev, (d) => {
      if (current === session && state.value === "inside") fire(ev, d);
    });
    channel.listenForWhisper("pos", (d) => {
        if (current !== session || state.value !== "inside") return;
        const { id, s } = d as { id: number; s: FriendState };
        const a = friends.value.get(id);
        if (!a) { friends.value.set(id, { id, name: s.look?.name || "", state: s, seen: performance.now() }); touch(); return; }
        const lookChanged = !a.state || a.away || JSON.stringify(a.state?.look) !== JSON.stringify(s.look);
        a.state = s; a.seen = performance.now(); a.away = false;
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

  // Absence is local, not a room departure. Keep the name and buildings.
  function checkPresence(now: number) {
    let changed = false;
    for (const a of friends.value.values()) {
      if (!a.state || a.away || friendPresent(a, now)) continue;
      a.away = true;
      fire("away", a.id);
      changed = true;
    }
    if (changed) touch();
  }

  function hostHour(now: number) {
    if (owner === null || state.value !== "inside" || owner === myId) return null;
    const host = friends.value.get(owner);
    const hour = host?.state?.hour;
    if (!host || !friendPresent(host, now) || typeof hour !== "number" || !(hour >= 0 && hour < 24)) return null;
    // Run locally between packets, including while the host's tab is paused.
    return { hour, seen: host.seen };
  }

  let last = 0;
  function send(s: FriendState, tNow: number) {
    if (!channel || state.value !== "inside" || tNow - last < 90) return;
    checkPresence(tNow);
    last = tNow;
    channel.whisper("pos", { id: myId, s });
  }

  function leave() {
    session++;
    messages.value = [];
    owner = null;
    fire("reset", null);
    closeLocal?.();
    closeLocal = null;
    for (const id of friends.value.keys()) fire("left", id);
    if (echo && code.value) echo.leave(`game.${code.value}`);
    echo?.disconnect();
    echo = null; channel = null;
    friends.value = new Map(); touch();
    state.value = "outside";
  }
  function forget() { leave(); code.value = null; localStorage.removeItem(ROOM_KEY); }

  async function resumeLast() {
    const current = session;
    await loadMe();
    if (current !== session) return;
    const c = localStorage.getItem(ROOM_KEY);
    if (c && loggedIn()) await enter(c);
  }

  // Development only: a room between tabs of the same browser, with no server and no account, to try the games
  // between players. It carries the same events through the same handlers; it does not test the real server.
  function connectLocal(room: string, id: number, name: string, ownerId?: number) {
    leave();
    owner = ownerId ?? null;
    localName=name;
    myId = id; code.value = room;
    const bc = new BroadcastChannel(`game-room-${room}`);
    const current = session;
    const goodbye = () => bc.postMessage({ ev: "__bye", from: id });
    window.addEventListener("pagehide", goodbye);
    closeLocal = () => {
      window.removeEventListener("pagehide", goodbye);
      goodbye();
      bc.close();
    };
    const heard = new Map<string, (d: unknown) => void>();
    const local = {
      whisper(ev: string, d: unknown) { bc.postMessage({ ev, d, from: id }); return local; },
      listenForWhisper(ev: string, f: (d: unknown) => void) { heard.set(ev, f); return local; },
    };
    channel = local as unknown as Channel;
    bc.onmessage = (m) => {
      if (current !== session) return;
      const { ev, d, from } = m.data as { ev: string; d: { name: string }; from: number };
      if (ev === "__bye") {
        if (friends.value.delete(from)) { touch(); fire("left", from); }
        return;
      }
      if (ev === "__hello") {
        const known = friends.value.get(from);
        if (known?.name) return;
        if (known) known.name = d.name; else friends.value.set(from, { id: from, name: d.name, state: null, seen: 0 });
        touch(); fire("joined", from); bc.postMessage({ ev: "__hello", d: { name }, from: id });
        return;
      }
      if(ev==="roomChat") { receive({ ...d, from } as unknown as ChatLine); return; }
      heard.get(ev)?.(d);
    };
    state.value = "inside";
    listen(local as unknown as Channel);
    fire("joined", null);
    bc.postMessage({ ev: "__hello", d: { name }, from: id });
  }
  if (import.meta.dev) { (globalThis as Record<string, unknown>).__networkEcho = () => echo; (globalThis as Record<string, unknown>).__localRoom = connectLocal; }
  return { code, state, error, friends, version, messages, sendChat, loggedIn, create, enter, leave, forget, send, checkPresence, hostHour, owner: () => owner, resumeLast, loadMe, on, emit, me: player };
}
