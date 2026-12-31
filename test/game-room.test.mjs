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
  listen(ev,fn) { this.serverMessage=fn; return this; }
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

test("a silent friend is absent once, keeps their slot and returns with the same look",async()=>{
  globalThis.$fetch=ok;
  const net=useGameNetwork(), events=[];
  net.on("away", id=>events.push(id));
  net.on("left", ()=>events.push("left"));
  await net.enter("NEW");
  const room=rooms.at(-1);
  assert.equal(room.whispers.has("away"),false);
  room.roster([user,{id:20,name:"Jan"}]);
  const pos=room.whispers.get("pos");
  pos({id:20,s:{look:{name:"Jan"}}});
  const seen=net.friends.value.get(20).seen;
  net.checkPresence(seen+7999);
  assert.deepEqual(events,[]);
  net.checkPresence(seen+8000);
  net.checkPresence(seen+18000);
  assert.deepEqual(events,[20]);
  assert.equal(net.friends.value.get(20).away,true);
  const old=net.version.value;
  pos({id:20,s:{look:{name:"Jan"}}});
  assert.equal(net.friends.value.get(20).away,false);
  assert.ok(net.version.value>old);
  assert.deepEqual(events,[20]);
});

test("clock follows the creator only and cannot leak across sessions",async()=>{
  globalThis.$fetch=async()=>({data:{code:"NEW",owner_id:20}});
  const net=useGameNetwork();
  await net.enter("NEW");
  const room=rooms.at(-1);
  room.roster([user,{id:20,name:"Jan"}]);
  const pos=room.whispers.get("pos");
  pos({id:11,s:{hour:7}});
  assert.equal(net.hostHour(performance.now()),null);
  for (const hour of [24,-1,NaN,null,"4"]) {
    pos({id:20,s:{hour}});
    assert.equal(net.hostHour(performance.now()),null);
  }
  pos({id:20,s:{hour:0}});
  const seen=net.friends.value.get(20).seen;
  assert.equal(net.hostHour(seen).hour,0);
  assert.equal(net.hostHour(seen+8000),null);
  const host=net.friends.value.get(20);
  // Subtracting these timestamps gives 7999.999999999999 in JS.
  host.seen=882.219167;
  const deadline=host.seen+8000;
  net.checkPresence(deadline-.001);
  assert.equal(net.hostHour(deadline-.001).hour,0);
  assert.equal(net.hostHour(deadline),null);
  net.checkPresence(deadline);
  assert.equal(host.away,true);
  room.depart({id:20});
  assert.equal(net.hostHour(seen),null);
  globalThis.$fetch=ok;
  await net.enter("OLD");
  assert.equal(net.owner(),null);
  pos({id:20,s:{hour:22}});
  assert.equal(net.hostHour(performance.now()),null);
});
