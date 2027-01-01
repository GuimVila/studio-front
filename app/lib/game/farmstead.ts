import { lightPost } from "./lantern";
import * as THREE from "three";
import { buildCharacter, heightAt, MASIA } from "./world3d";
import { buildStructure } from "./building";
import { bellTrim, castBronze, cutTimber, farmTools } from "./craft";
import { fitPorch } from "./porch";
import { dressFarm } from "./farmDetails";
import { mergeStatic } from "./performance";
import type { Valley } from "./valley";

// These props belong to the starting farmhouse, outside the static terrain batching.
// Only the two large parts of the bell and the visitor need a per-frame animation.
export function makeFarmstead(origin: [number, number], materials: Parameters<typeof buildStructure>[1]) {
  const [x, z] = origin;
  const root = new THREE.Group(), yard = new THREE.Group(), swinging = new THREE.Group();
  const floor = heightAt(x, z), front = MASIA.frontZ;
  // Keep the outdoor light count stable when the farm leaves view.
  // Removing a lamp recompiles the entire landscape with one fewer light.
  const anchor = new THREE.Group();
  anchor.position.set(x, floor, z);
  anchor.add(root);
  root.add(yard, swinging);
  const bronze = castBronze();
  const iron = new THREE.MeshStandardMaterial({ color: "#312b26", metalness: 0.7, roughness: 0.6 });
  const oak = materials.planks;
  function put(parent: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, a: number, b: number, c: number) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.set(a, b, c);
    parent.add(mesh);
    return mesh;
  }
  // The casting is hollow, with a rolled lip, two raised bands and a separate clapper.
  const profile = [[0, 0], [.23, -.05], [.28, -.16], [.31, -.38], [.38, -.57], [.52, -.68],
    [.53, -.73], [.47, -.75], [.34, -.62], [.26, -.4], [.2, -.15], [0, -.09]];
  swinging.position.set(-2.39, 3.28, front + 1.03);
  put(swinging, new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), 48), bronze, 0, 0, 0);
  for (const [r, h] of [[.285, -.18], [.367, -.52]]) {
    put(swinging, new THREE.TorusGeometry(r, .018, 6, 40), bronze, 0, h!, 0).rotation.x = Math.PI / 2;
  }
  put(swinging, new THREE.CylinderGeometry(.035, .035, .82, 8), iron, 0, -.41, 0);
  put(swinging, new THREE.SphereGeometry(.1, 16, 10), iron, 0, -.8, 0);
  put(swinging, new THREE.TorusGeometry(.11, .04, 8, 16), bronze, 0, .08, 0);
  put(yard, new THREE.BoxGeometry(.21, .19, 1.52), oak, -2.39, 3.49, front + .7);
  put(yard, new THREE.BoxGeometry(.15, .16, 1.03), oak, -2.39, 3.1, front + .29).rotation.x = -.87;
  for (const dz of [.12, 1.26]) put(yard, new THREE.BoxGeometry(.23, .21, .06), iron, -2.39, 3.49, front + dz);

  // The woodpile and herb pots leave a clear route to the door.
  bellTrim(swinging);
  const end = cutTimber();
  for (let row = 0; row < 4; row++) for (let i = 0; i < 7 - row; i++) {
    const offset = -5.38 + row * .155 + i * .31;
    const h = .14 + row * .26 + .012 * Math.cos(i * 3 + row), depth = .68 + .14 * Math.sin(i * 5 + row);
    put(yard, new THREE.CylinderGeometry(.144, .152, depth, 10), materials.wood, offset, h, front + .4).rotation.x = Math.PI / 2;
    put(yard, end.face(i + row * 4), end.material, offset, h, front + .403 + depth / 2).rotation.z = i * 2.4 + row;
  }
  dressFarm(yard, materials, origin);
  const porch = fitPorch(root, yard, oak, front);
  mergeStatic(yard, 60);
  farmTools(root);

  const lamp = buildStructure("lanternPost", materials).group;
  const lampRig = new THREE.Group();
  anchor.add(porch.spill, lampRig);
  lampRig.add(lamp);
  const light = lamp.getObjectByProperty("isPointLight", true) as THREE.PointLight | undefined;
  const glass = lamp.getObjectByName("Lantern glass") as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  if (light) lampRig.attach(light);
  const flags = new THREE.Group();
  root.add(flags);
  const dyes = ["#993626", "#db9c42", "#4d7163", "#dcc7a5"].map(color => new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide }));
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: 19 }, (_, i) =>
    new THREE.Vector3(-6 + i * 2 / 3, 5.2 - Math.sin(Math.PI * i / 18) * 1.19, front + .48)));
  put(flags, new THREE.TubeGeometry(curve, 36, .018, 4), oak, 0, 0, 0);
  for (let i = 0; i < 18; i++) {
    const c = curve.getPoint((i + .5) / 18);
    const shape = new THREE.Shape();
    shape.moveTo(-.24, 0); shape.lineTo(.24, 0); shape.lineTo(.04, -.6); shape.closePath();
    const flag = put(flags, new THREE.ShapeGeometry(shape), dyes[i % 4]!, c.x, c.y, c.z);
    flag.rotation.z = -.3 * Math.cos(Math.PI * i / 18);
    flag.rotation.x = -.32 + .22 * Math.sin(i * 7);
  }
  mergeStatic(flags);

  const bruna = buildCharacter({ name: "Bruna", color: "#89aaa1", shape: "round", eyes: "round", antenna: "one", complement: "hat" });
  bruna.group.scale.setScalar(.62);
  root.add(bruna.group);
  let strikeTime = -10;
  return {
    root: anchor,
    yard,
    strike(time: number) { strikeTime = time; },
    update(state: Valley, time: number, quiet: boolean, px: number, pz: number, sun = 1) {
      root.visible = Math.hypot(px - x, pz - z) < 110;
      lampRig.visible = !!state.lantern;
      lamp.visible = root.visible;
      if (!root.visible) {
        porch.spill.intensity = 0;
        if (light) light.intensity = 0;
        return;
      }
      const elapsed = time - strikeTime;
      swinging.rotation.z = quiet ? 0 : elapsed < 3 ? .61 * Math.sin(elapsed * 8) * Math.exp(-elapsed) : .016 * Math.sin(time);
      porch.update(sun, time, quiet, state.repaired);
      if (light) lightPost(light, glass.material, sun, false);
      flags.visible = state.festival;
      const door = state.lantern === "door";
      lampRig.position.set(door ? 2.45 : -4.5, 0, door ? 6.8 : 9.5);
      lampRig.rotation.y = door ? 0 : Math.PI;
      bruna.group.visible = !!state.lantern && Math.hypot(px - x, pz - z) < 34;
      if (!bruna.group.visible) return;
      const a = quiet ? 0 : time * .48;
      const bx = (door ? 3.7 : -3.4) + .6 * Math.sin(a);
      bruna.group.position.set(bx, heightAt(x + bx, z + 8.2) - floor, 8.2);
      bruna.group.rotation.y = Math.atan2(px - x - bx, pz - z - 8.2);
      const beat = (time + 1.6) % 8;
      bruna.wave.on = !quiet && Math.hypot(px - x - bx, pz - z - 8.2) < 6 && beat < 3.6;
      bruna.wave.k = bruna.wave.on ? THREE.MathUtils.smoothstep(Math.min(beat, 3.6 - beat), 0, .6) : 0;
      bruna.animate(time, false, 100, "normal");
    },
  };
}
