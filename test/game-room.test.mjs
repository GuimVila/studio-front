import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { useGameNetwork } from "../app/composables/game/useGameNetwork.ts";

const rooms = [];
class FakeRoom {
  whispers = new Map();
  here(fn) { this.roster = fn; return this; }
  joining(fn) { this.arrive = fn; return this; }
  leaving(fn) { this.depart = fn; return this; }
  error(fn) { this.fail = fn; return this; }
  listenForWhisper(ev,fn) { this.whispers.set(ev,fn); return this; }
}
globalThis.TestEcho = class {
  connector = { pusher: { connection: { bind() {} } } };
  join() { const room = new FakeRoom(); rooms.push(room); return room; }
  leave() {}
  disconnect() {}
};
const hooks = registerHooks({
  resolve(id,context,next) {
    if (id==="laravel-echo" || id==="pusher-js")
      return { shortCircuit:true,url:"data:text/javascript,export default globalThis.TestEcho" };
    return next(id,context);
  },
});
test.after(()=>hooks.deregister());
globalThis.window={};
globalThis.useRuntimeConfig=()=>({ public:{} });
globalThis.useCookie=()=>({ value:"local-test" });
globalThis.localStorage={ setItem(){}, removeItem(){}, getItem:()=>"saved" };
const ok=async()=>({data:{code:"NEW"}});
const user={id:11,name:"Aina"};

test("leaving or changing rooms during a pending join ignores late responses",async()=>{
  for (const create of [false,true]) {
    const net=useGameNetwork();
    const response=Promise.withResolvers();
    globalThis.$fetch=()=>response.promise;
    const pending=create ? net.create() : net.enter("OLD");
    net.forget();
    const before=rooms.length;
    response.resolve({data:{code:"OLD"}});
    await pending;
    assert.equal(net.state.value,"outside");
    assert.equal(net.code.value,null);
    assert.equal(rooms.length,before);
  }
});
test("a late resume cannot replace the room the player just chose",async()=>{
  const net=useGameNetwork();
  const response=Promise.withResolvers();
  globalThis.$fetch=()=>response.promise;
  const pending=net.resumeLast();
  globalThis.$fetch=ok;
  await net.enter("NEW");
  const latest=rooms.at(-1);
  response.resolve({user:{id:5}});
  await pending;
  assert.equal(rooms.at(-1),latest);
});
test("an obsolete channel cannot leave a player or their building in a new room",async()=>{
  globalThis.$fetch=ok;
  const net=useGameNetwork(), visits=[];
  net.on("sites",d=>visits.push(d));
  await net.enter("NEW");
  const old=rooms.at(-1);
  old.roster([user]);
  old.whispers.get("sites")("here");
  await net.enter("OTHER");
  rooms.at(-1).roster([]);
  old.roster([user]);
  old.arrive(user);
  old.whispers.get("sites")("old");
  old.whispers.get("pos")({id:11,s:{look:{}}});
  old.fail();
  assert.equal(net.state.value,"inside");
  assert.equal(net.friends.value.size,0);
  assert.deepEqual(visits,["here"]);
});
test("a fresh roster after a reconnect clears structures belonging to absent friends",async()=>{
  globalThis.$fetch=ok;
  const net=useGameNetwork(), gone=[];
  net.on("left",id=>gone.push(id));
  await net.enter("NEW");
  const room=rooms.at(-1);
  room.roster([user,{id:20,name:"Jan"}]);
  room.roster([user]);
  assert.deepEqual(gone,[20]);
  assert.deepEqual([...net.friends.value.keys()],[11]);
});
test("room reset is local and happens before any peers are removed",async()=>{
  globalThis.$fetch=ok;
  const net=useGameNetwork(), events=[];
  net.on("reset",()=>events.push("reset"));
  net.on("left",()=>events.push("left"));
  await net.enter("NEW");
  const room=rooms.at(-1);
  assert.equal(room.whispers.has("reset"),false);
  room.roster([user]);
  events.length=0;
  net.leave();
  assert.deepEqual(events,["reset","left"]);
});
