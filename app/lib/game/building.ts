import { clothMap, flagCloth, paintCloth } from "./festivalCloth";
import { watchFire } from "./signalFire";
import { breadOven } from "./ovenModel";
import { icebox } from "./icebox";
import { boardwalkHalf } from "./boardwalk";
import { lanternParts } from "./lantern";
// Building, Medieval Dynasty style: you pick a blueprint, a ghost of it appears on the ground and it
// fills up piece by piece with the materials you carry. Each piece costs real materials.
// Sizes are real: the character is about 1.6 m tall and 1.5 m wide, so doors are 1.8 m wide.
import * as THREE from "three";
import { catches } from "./challenges";
import { riverFish } from "./fishModel";
import { makeBed, CABIN_HOME, STONE_HOME, type HomePlan, CABIN_FLOOR, cabinBase, entranceSteps, doorFrame, windowFrame, roofPanel, countryFurniture } from "./homestead";
import { drawHive } from "./hiveModel";
import { releaseField } from "./fieldBatch";
import { drawField } from "./fieldModel";
import type { Field } from "./field";
import { drawWell } from "./drawWell";
import { strawberryRows } from "./strawberries";
import { mergeStatic } from "./performance";
import { BRIDGE_WOOD, BRIDGE_STONE, bridgeRise } from "./bridge";
import buildCosts from "./buildCosts.json";
import { lumpyGeometry } from "~/lib/game/world3d";

export type Material = "branch" | "stone" | "log";
export const SHELTER_R = 3.4;
export const SHELTER_FIRE = SHELTER_R + 1.6;
export type BlueprintId = "oven" | "watchFire" | "icebox" | "hive" | "field" | "tileCabin" | "woodshed" | "barrel" | "stool" | "fishStand" | "loom" | "standard" | "campfire" | "shelter" | "wall" | "porch" | "cabin" | "house" | "pen" | "ramp" | "jetty" | "startGate" | "finishGate" | "midGate" | "chute" | "waterRamp" | "bed" | "table" | "bench" | "shelf" | "hearth" | "fenceBranch" | "fencePlank" | "fenceTurned" | "wallMortar" | "wallCapped" | "porchAttached" | "boardwalk" | "pathDirt" | "pathGravel" | "pathCobble" | "gateWood" | "gateStone" | "stepsLog" | "stepsStone" | "bridgeWood" | "bridgeStone" | "torch" | "lanternPost" | "trough" | "well" | "fountain" | "pot" | "planter" | "gardenBed";
export type Blueprint = {
  id: BlueprintId;
  name: string; // visible to the player
  what: string; // visible to the player: what it is for
  radius: number; // footprint, for placement and collisions
  shelters: boolean; // when complete, you can sleep inside
  furniture?: boolean; // goes inside a finished cabin or house
  move?: boolean; // a piece to move around with: ramps, gates, jetties
  overWater?: boolean; // reaches out over a river: it must be placed on the bank
  inWater?: "must" | "may"; // stands in a river, lined up with its flow
  home?: HomePlan;
  plinth?: boolean; // sits at the highest ground point, on a stone base that reaches down the slope
  wallHalf?: [number, number]; // a home's outer walls, half width and half depth: where a porch leans
  bridge?: typeof BRIDGE_WOOD; // spans a river from bank to bank; you walk over its humped deck
  steps?: boolean; // a flight that climbs whichever way the ground rises: each tread sits level, at the height of the ground under it
  drape?: boolean; // lies on the ground and takes its shape, point by point
  flat?: boolean; // a floor to walk on: other pieces may stand on it or cross it
  clears?: [number, number]; // half length and half width of the floor no grass grows through
  attaches?: boolean; // only stands against the wall of a home
  half?: [number, number]; // half length and half depth for snapping, when it is not the outline (fence runs share their end posts)
};
export const PORCH = { w: 5.6, d: 3.1 }; // the porch that leans on a wall
export const PATH = { l: 4.8, w: 1.8 };
export const STEPS = { l: 2.4, n: 6 };
const GATE_WOOD = 2.5, GATE_STONE = 3.42, GATE_OPEN = 2.1; // length of each gateway piece, and the opening you walk through
const FENCE_L = 4.8; // every fence and wall run has this length, so they line up with each other
export const BLUEPRINTS: Blueprint[] = [
  { id: "campfire", clears: [1.32, 1.32], name: "Foguera", what: "Un foc a l'aire lliure, on vulguis, per escalfar-te i torrar castanyes. La pluja forta l'apaga.", radius: 1.8, shelters: false },
  { id: "shelter", clears: [SHELTER_R, SHELTER_R], name: "Refugi de branques", what: "Un recer amb foc on hi caps dret.", radius: 3.7, shelters: true },
  { id: "wall", name: "Mur de pedra seca", what: "Un tram de marge de pedra, com els dels camps.", radius: 2.5, shelters: false, half: [FENCE_L / 2, 0.3] },
  { id: "fenceBranch", name: "Tanca de branques", what: "Un tram de 4,8 metres de pals amb branques teixides.", radius: 2.5, shelters: false, half: [FENCE_L / 2, 0.2] },
  { id: "fencePlank", name: "Tanca de taulons", what: "Un tram de 4,8 metres de taulons drets entre pals.", radius: 2.5, shelters: false, half: [FENCE_L / 2, 0.2] },
  { id: "fenceTurned", name: "Tanca de balustres", what: "Un tram de 4,8 metres amb balustres tornejats i pilars amb capçal.", radius: 2.5, shelters: false, half: [FENCE_L / 2, 0.2] },
  { id: "wallMortar", name: "Mur de pedra amb morter", what: "Un tram de 4,8 metres de mur de pedra lligada, d'un metre vint d'alt.", radius: 2.5, shelters: false, half: [FENCE_L / 2, 0.3] },
  { id: "wallCapped", name: "Mur amb coronament i pilars", what: "Un tram de 4,8 metres de mur alt amb lloses a dalt i un pilar a cada extrem.", radius: 2.5, shelters: false, half: [FENCE_L / 2, 0.35] },
  { id: "gateWood", name: "Portal de fusta", what: "Dos pals alts amb una biga i una porta de taulons. Va entre dos trams de tanca o de mur.", radius: 1.6, shelters: false, half: [GATE_WOOD / 2, 0.2] },
  { id: "gateStone", name: "Portal de pedra", what: "Dos pilars amb un arc de pedra i una porta de dues fulles. Va entre dos trams de tanca o de mur.", radius: 2, shelters: false, half: [GATE_STONE / 2, 0.35] },
  { id: "torch", name: "Torxa de peu", what: "Un pal clavat a terra amb una torxa encesa a dalt. Fa llum de nit.", radius: 0.5, shelters: false },
  { id: "watchFire", name: "Foc de guaita", what: "Retroba el poblat pel fum que s’alça entre els arbres de dia i per les espurnes de nit. El pots encendre i apagar.", radius: .79, plinth: true, clears: [.87,.87], shelters: false },
  { id: "lanternPost", name: "Fanal de fusta", what: "S’encén al capvespre i s’apaga amb la claror del dia.", radius: 0.6, shelters: false },
  { id: "trough", name: "Abeurador", what: "Un tronc buidat ple d'aigua, sobre dos peus.", radius: 1.1, shelters: false },
  { id: "well", name: "Pou", what: "Treu aigua per regar els bancals sense haver d’anar al riu.", clears: [1.01,1.1], radius: 1.3, shelters: false },
  { id: "fountain", name: "Font de pedra", what: "Un pilar de pedra amb un broc i una pica plena d'aigua.", radius: 0.9, shelters: false },
  { id: "pot", name: "Test", what: "Un test de terrissa amb una planta amb flors.", radius: 0.35, shelters: false },
  { id: "planter", name: "Jardinera", what: "Un caixó de taulons ple de terra, amb plantes i flors.", radius: 0.9, shelters: false },
  { id:"oven", name:"Forn de pa", what:"Amb dues mesures de blat, cou dos pans. Treu-los quan siguin daurats per guanyar-ne un tercer.",plinth:true,clears:[1,.99],radius:1.28,shelters:false },
  { id:"icebox",name:"Gelera",what:"Amb dues maduixes i un pot de mel, fes un sorbet per endur-te a la motxilla.",plinth:true,clears:[1,.57], radius:1.04,shelters:false },
  { id:"hive",name:"Rusc",what:"Les abelles fan un pot de mel cada tres minuts. Busca la bresca del castanyer buit per aprendre a pol·linitzar les maduixeres.",plinth:true,radius:.9,half:[.72,.75],clears:[.81,.85],shelters:false },
  { id: "field", name: "Camp de cultiu", what: "Tria la mida i combina un conreu diferent a cada rengle.", radius: 2, shelters: false },
  { id: "gardenBed", name: "Bancal d'hort", what: "Maduixeres en tres rengles. Cull dues maduixes cada tres minuts. Regar amb aigua del pou o del riu redueix a la meitat el temps que queda.", radius: 1.5, clears: [1.38,.8], shelters: false },
  { id: "bridgeWood", name: "Pont de fusta", what: "Un pont de taulons de 13 a 16 metres amb baranes, sobre dos cavallets de troncs clavats al riu.", radius: 6.8, shelters: false, inWater: "must", bridge: BRIDGE_WOOD, half: [BRIDGE_WOOD.l / 2, BRIDGE_WOOD.w / 2], clears: [BRIDGE_WOOD.l / 2, BRIDGE_WOOD.w / 2], flat: true },
  { id: "bridgeStone", name: "Pont de pedra", what: "Un pont de pedra de 15 a 18 metres amb un arc i ampits.", radius: 7.8, shelters: false, inWater: "must", bridge: BRIDGE_STONE, half: [BRIDGE_STONE.l / 2, BRIDGE_STONE.w / 2], clears: [BRIDGE_STONE.l / 2, BRIDGE_STONE.w / 2], flat: true },
  { id: "stepsLog", name: "Graons de troncs", what: "Sis graons de terra, cadascun aguantat per un tronc travesser. Per pujar un marge.", radius: 1.6, shelters: false, half: [STEPS.l / 2, PATH.w / 2], clears: [STEPS.l / 2, PATH.w / 2], drape: true, steps: true, flat: true },
  { id: "stepsStone", name: "Graons de pedra", what: "Sis graons de lloses sobre obra de pedra. Per pujar un marge.", radius: 1.6, shelters: false, half: [STEPS.l / 2, PATH.w / 2], clears: [STEPS.l / 2, PATH.w / 2], drape: true, steps: true, flat: true },
  { id: "boardwalk", name: "Camí de taulons", what: "Vint taulons clavats que segueixen el pendent. Cada tram fa 4,8 m per 1,8 m.", radius: 2.5, shelters: false, half: [PATH.l / 2, PATH.w / 2], clears: [PATH.l / 2, PATH.w / 2], drape: true, flat: true },
  { id: "pathDirt", name: "Camí de terra", what: "Un tram de 4,8 metres de terra trepitjada, d'1,8 d'ample.", radius: 2.5, shelters: false, half: [PATH.l / 2, PATH.w / 2], clears: [PATH.l / 2, PATH.w / 2], drape: true, flat: true },
  { id: "pathGravel", name: "Camí de grava", what: "Un tram de 4,8 metres de grava amb una vora de pedres.", radius: 2.5, shelters: false, half: [PATH.l / 2, PATH.w / 2], clears: [PATH.l / 2, PATH.w / 2], drape: true, flat: true },
  { id: "pathCobble", name: "Camí empedrat", what: "Un tram de 4,8 metres de pedres planes encaixades.", radius: 2.5, shelters: false, half: [PATH.l / 2, PATH.w / 2], clears: [PATH.l / 2, PATH.w / 2], drape: true, flat: true },
  { id: "porch", name: "Cobert de fusta", what: "Una teulada sobre sis pals, oberta pels quatre costats, per guardar-hi llenya o seure a l'ombra.", radius: 4.3, shelters: false },
  { id: "porchAttached", attaches: true, clears: [PORCH.w / 2, PORCH.d / 2], name: "Porxo", what: "Una teulada inclinada amb terra de taulons, adossada a la paret d'una cabana o d'una casa.", radius: 3.4, shelters: false },
  { id: "cabin", plinth: true, wallHalf: [3.545, 4.22], clears: [3.4, 4.1], name: "Cabana de troncs", what: "Cabana amb sòcol de pedra, terra de fusta i porticons.", radius: 5.5, shelters: true, home: CABIN_HOME },
  { id:"tileCabin",plinth:true,wallHalf:[3.545,4.22],clears:[3.4,4.1],name:"Cabana de teula",what:"Sòcol de pedra, fusta i teula corba. Fes servir pedra per a les peces de coberta.",radius:5.5,shelters:true,home:CABIN_HOME },
  { id:"woodshed",plinth:true,clears:[1.36,.71],name:"Llenyer",what:"Apila llenya a cobert. Hi pots recollir branques després d’una nova descoberta.",radius:1.55,shelters:false },
  { id:"standard",name:"Pal de festa",what:"Tria el teixit de les excursions. Al mirador del salt aprendràs a fer-hi volar un estel.",radius:.56,shelters:false },
  { id:"barrel",name:"Bóta de roure",what:"Bóta amb dogues i cèrcols de ferro per al rebost.",radius:.54,shelters:false,furniture:true },
  { id:"stool",name:"Tamboret",what:"Seient de tres potes per descansar a casa.",radius:.55,shelters:false,furniture:true },
  { id:"fishStand",name:"Mostrari de peixos",what:"Les talles de fusta agafen color quan pesques cada espècie.",radius:1,shelters:false,furniture:true },
  { id:"loom",name:"Teler",what:"Hi pots veure els colors de les excursions en una peça de llana.",radius:1,shelters:false,furniture:true },
  { id: "house", plinth: true, wallHalf: [4.975, 5.65], name: "Casa de pedra", what: "Una casa gran de 9,5 per 11 metres, amb finestres i terra de fusta.", radius: 7.4, shelters: true, home: STONE_HOME },
  { id: "pen", name: "Tancat", what: "Acull les cabres i els teus companys. A l’entrada pots triar quin animal t’acompanya o deixar sortir el ramat.", radius: 4.2, shelters: false },
  { id: "ramp", move: true, name: "Rampa de salt", what: "Una rampa de fusta de 3 per 7 metres. Puja-hi rodolant o corrent per l'extrem baix i surts volant per l'alt.", radius: 4, shelters: false },
  { id: "jetty", move: true, overWater: true, name: "Passera", what: "Una passera de fusta de 7 metres que surt de la riba per sobre de l'aigua. Per pescar, saltar al riu o pujar a la taula.", radius: 3.6, shelters: false },
  { id: "startGate", move: true, name: "Porta de sortida", what: "La sortida d'una cursa teva. Amb una porta d'arribada a menys de 500 metres, el rellotge compta el temps entre l'una i l'altra. Els amics de la partida també la poden córrer.", radius: 2.4, shelters: false },
  { id: "finishGate", move: true, name: "Porta d'arribada", what: "L'arribada d'una cursa teva. Va amb la porta de sortida més propera.", radius: 2.4, shelters: false },
  { id: "midGate", move: true, inWater: "may", name: "Porta de pas", what: "Una porta intermèdia per a una cursa teva: si és entre la sortida i l'arribada, s'hi ha de passar. També es pot plantar dins d'un riu, per passar-hi amb la taula.", radius: 2.4, shelters: false },
  { id: "chute", move: true, clears: [1.42, 4.1], name: "Canal per a la bola", what: "Un canal de fusta de 2 per 8 metres amb baranes als costats, estès sobre el pendent. La bola hi baixa sense sortir-se'n. Se'n poden posar uns quants de seguits.", radius: 4.4, shelters: false },
  { id: "waterRamp", move: true, inWater: "must", name: "Rampa d'aigua", what: "Una rampa de fusta que flota dins del riu, encarada riu avall. Passa-hi per sobre amb la taula i surts volant.", radius: 3, shelters: false },
  { id: "bed", name: "Llit", what: "Per dormir a casa teva.", radius: 1.5, shelters: false, furniture: true },
  { id: "table", name: "Taula", what: "Una taula de fusta.", radius: 1.2, shelters: false, furniture: true },
  { id: "bench", name: "Banc", what: "Per seure.", radius: 1.05, shelters: false, furniture: true },
  { id: "shelf", name: "Prestatge", what: "S’omple amb els articles que trobes pel Montseny.", radius: 1.05, shelters: false, furniture: true },
  { id: "hearth", name: "Foc a terra", what: "Un rotlle de pedres amb foc per escalfar-te i torrar castanyes.", radius: 0.8, shelters: false, furniture: true },
];
export const blueprintById = Object.fromEntries(BLUEPRINTS.map((b) => [b.id, b])) as Record<BlueprintId, Blueprint>;

export const MATERIAL_NAME: Record<Material, [string, string]> = { branch: ["branca", "branques"], stone: ["pedra", "pedres"], log: ["tronc", "troncs"] };

export type BuildMaterials = { roof: THREE.Material; wood: THREE.Material; rock: THREE.Material; leaf: THREE.Material; masonry: THREE.Material; planks: THREE.Material; joinery?: THREE.Material; ashlar?: THREE.Material; earth: THREE.Material; gravel: THREE.Material; paving: THREE.Material };
export function defaultBuildMaterials(): BuildMaterials {
  return {
    roof: new THREE.MeshStandardMaterial({color:"#a95c3f",roughness:.89}),
    wood: new THREE.MeshStandardMaterial({ color: "#7d5b3e", roughness: 0.95 }),
    rock: new THREE.MeshStandardMaterial({ color: "#8a847a", roughness: 0.95 }),
    leaf: new THREE.MeshStandardMaterial({ color: "#56703f", roughness: 1, side: THREE.DoubleSide }),
    masonry: new THREE.MeshStandardMaterial({ color: "#9c9286", roughness: 0.95 }),
    planks: new THREE.MeshStandardMaterial({ color: "#8a6a4a", roughness: 0.9 }),
    earth: new THREE.MeshStandardMaterial({ color: "#9a7d5c", roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    gravel: new THREE.MeshStandardMaterial({ color: "#b9b2a6", roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    paving: new THREE.MeshStandardMaterial({ color: "#a39c90", roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }),
  };
}

// materials of the small pieces that no texture set covers
const CLAY = new THREE.MeshStandardMaterial({ color: "#b0653c", roughness: 0.85 });
const POND = new THREE.MeshStandardMaterial({ color: "#3f6f7d", roughness: 0.15, metalness: 0.1 });
const IRON = new THREE.MeshStandardMaterial({ color: "#2e2c2a", roughness: 0.6, metalness: 0.6 });
// Build a small plant as one coloured mesh. Each strip has a central vein,
// a cupped cross section and a changing pitch from petiole to tip.
const BOTANICAL = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.84, side:THREE.DoubleSide });
function plant(radius: number, x: number, y: number, z: number, seed: number, flowers: number) {
  const pos: number[] = [], rgb: number[] = [], idx: number[] = [];
  const palette = ["#344725","#536931","#73813d","#486037","#879453"];
  const blossom = ["#ba3530","#f1cf82","#bf4544","#f1ede0","#ab81b2","#ad3334"][seed%6]!;
  const vertex = (a:number,b:number,c:number,tint:THREE.Color,light:number) => {
    pos.push(a,b,c); rgb.push(tint.r*light,tint.g*light,tint.b*light);
  };
  function blade(bx:number,by:number,bz:number, angle:number,length:number,lift:number,bow:number,width:number,colour:string,steps=6) {
    const start = pos.length / 3, cs = Math.cos(angle), sn = Math.sin(angle), tint = new THREE.Color(colour);
    for(let i=0; i<=steps; i++) {
      const t=i/steps, spread = .025 + Math.sin(t*Math.PI)**.72;
      for(let j=-1;j<=1;j++){
        const w = width*spread*j, along=length*t;
        vertex(bx+cs*along-sn*w, by+t*lift+bow*t*(1-t)*4 + Math.abs(w)*.28 + w*t*.25,
          bz+sn*along+cs*w,tint,(.42+.59*t)*(j===0?1.18:j===1?.96:.81));
        if (i && j>-1) {
          const b=start+i*3+j+1;
          idx.push(b-4,b-1,b,b-4,b,b-3);
        }
      }
    }
  }
  const vegetable = flowers < 0;
  for(let k=0;k<(vegetable?14:27);k++) {
    const a=seed+k*2.39996, t=.5+.5*Math.sin(k*17+seed);
    blade(0,0,0,a,.54+.78*t,1.28-.95*t,.22+.18*t,vegetable?.32:.227,palette[(k+seed)%5]!);
  }
  for(let k=0;k<flowers;k++) {
    const a=k*2.4+seed, dist=k===0?.08:.51+.29*Math.sin(a*4.4);
    const px=dist*Math.cos(a), pz=dist*Math.sin(a), h=1.38+.35*Math.sin(a*2.9);
    for(const angle of [a,a+Math.PI]) blade(0,0,0,angle,k===0?0:dist*(angle===a?1:-1),h,0,.033,"#415224",3);
    for(let j=0;j<7;j++) blade(px,h,pz,j*.897+a,.32+.04*Math.sin(j+a),.075+.09*Math.sin(j*4),.065,.149,blossom,4);
    for(let j=0;j<5;j++) blade(px,h+.06,pz,j*1.257,.117,.041,.046,.09,"#ce8317",3);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute("color",new THREE.Float32BufferAttribute(rgb,3));
  geo.setIndex(idx); geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo,BOTANICAL);
  mesh.position.set(x,y,z); mesh.scale.setScalar(radius);
  return mesh;
}

// solid: a wall segment in local coordinates [x1, z1, x2, z2] (or several, for a curved wall) that blocks walking once this piece is built
export type Segment = [number, number, number, number];
export type Piece = { obj: THREE.Object3D; needs: Material; qty: number; solid?: Segment | Segment[] };
export type Structure = { group: THREE.Group; pieces: Piece[]; plan?: THREE.MeshStandardMaterial; dispose: () => void };

// Fit the supports when placing or moving a bridge. Its group matrix
// already includes the shear and span. The deck and the arch stay intact.
export function seatPiers(group: THREE.Group, ground: (x:number,z:number)=>number) {
  const pos = new THREE.Vector3();
  function bottom(u:number,v:number) {
    pos.set(u,0,v).applyMatrix4(group.matrix);
    return ground(pos.x,pos.z) - pos.y - .35;
  }
  group.traverse(o=>{
    if (!(o instanceof THREE.Mesh)) return;
    if (o.userData.pier) {
      const {top,z} = o.userData.pier;
      // Use a fixed splay. Both tips stay at their intended XZ positions
      // even when one side of the channel is considerably deeper.
      const spread = Math.sign(z)*.32;
      const drop = Math.max(.45,top-bottom(o.position.x,z+spread));
      o.rotation.x = Math.atan2(-spread,drop);
      o.scale.y = Math.hypot(drop,spread) / o.geometry.parameters.height;
      o.position.set(o.position.x,top-drop/2,z+spread/2);
    } else if (o.userData.pierBase !== undefined) {
      const points = o.geometry.getAttribute("position");
      // Cache the original vertices so a second placement can shorten the base.
      const edge:number[] = o.userData.edge ??= Array.from({length:points.count},(_,i)=>i)
        .filter(i=>Math.abs(points.getY(i)-o.userData.pierBase)<1e-4);
      let base=o.userData.pierBase;
      for(const i of edge) base=Math.min(base,bottom(points.getX(i),points.getZ(i)),bottom(points.getX(i),0));
      for(const i of edge) points.setY(i,base);
      points.needsUpdate=true;
      o.geometry.computeBoundingSphere();
      o.geometry.computeBoundingBox();
    }
  });
}

// a log lying along X, centred on (x, y, z)
function log(m: BuildMaterials, len: number, r: number, x: number, y: number, z: number, alongZ = false) {
  const g = new THREE.CylinderGeometry(r * 0.94, r, len, 10, 1);
  g.rotateZ(Math.PI / 2);
  if (alongZ) g.rotateY(Math.PI / 2);
  const mesh = new THREE.Mesh(g, m.wood);
  mesh.position.set(x, y, z);
  return mesh;
}
function post(m: BuildMaterials, h: number, r: number, x: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r, h, 10), m.wood);
  mesh.position.set(x, h / 2, z);
  return mesh;
}
function stone(m: BuildMaterials, r: number, x: number, y: number, z: number, seed: number) {
  const mesh = new THREE.Mesh(lumpyGeometry(r, 0.22, 2, 0.7, seed), m.rock);
  mesh.position.set(x, y, z);
  mesh.rotation.y = seed;
  return mesh;
}
function box(mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  return mesh;
}
// a triangle prism closing a gable, in the plane z = zz
function gableStone(mat: THREE.Material, half: number, h: number, base: number, zz: number, t: number) {
  const sh = new THREE.Shape();
  sh.moveTo(-half, 0); sh.lineTo(half, 0); sh.lineTo(0, h); sh.lineTo(-half, 0);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false });
  geo.translate(0, base, zz - t / 2);
  return new THREE.Mesh(geo, mat);
}

// ---------- pieces to move around with ----------
// The jump ramp: low end towards +Z (where you stand when you place it), lip at −Z. The deck curves up, so the
// lip throws you into the air instead of just dropping you.
export const RAMP = { w: 3, l: 7, h: 2.4 };
export const JETTY = { w: 2, l: 7, top: 0.14 };
export const GATE_HALF = 2;
export const CHUTE = { w: 2.4, l: 8 };
export const WATER_RAMP = { w: 2.4, l: 5, h: 1.1 };
/** How high the deck of a water ramp is above the water at this point of its floor plan (0 off it). */
export function waterRampTop(lx: number, lz: number) {
  if (Math.abs(lx) > WATER_RAMP.w / 2 || Math.abs(lz) > WATER_RAMP.l / 2) return 0;
  const t = (WATER_RAMP.l / 2 - lz) / WATER_RAMP.l;
  return 0.1 + WATER_RAMP.h * t * t;
}
export const PEN_R = 3.6;
const PEN_GAP = .28, PEN_BAYS = 16, PEN_STEP = (Math.PI*2 - 2*PEN_GAP)/PEN_BAYS;
const penPosts = Array.from({length:PEN_BAYS+1},(_,i) => {
  const a = PEN_GAP + i*PEN_STEP;
  return new THREE.Vector3(-Math.sin(a)*PEN_R, 0, Math.cos(a)*PEN_R);
});
const penVertices = new WeakMap<THREE.BufferGeometry,{post:Uint8Array; y:Float32Array}>();

// Rails have vertices only at their ends. Bind each ring, tie and upright
// to one stake, then sample the terrain once per stake when moving the plan.
export function seatPen(group: THREE.Group, x: number, z: number, rot: number, height: (x:number,z:number)=>number) {
  if (group.userData.seated && group.position.x===x && group.position.z===z && group.rotation.y===rot) return;
  const c=Math.cos(rot), s=Math.sin(rot), base=height(x,z);
  const levels=penPosts.map(p=>height(x+c*p.x+s*p.z,z-s*p.x+c*p.z)-base);
  group.position.set(x,base,z);
  group.rotation.set(0,rot,0,"YXZ");
  group.userData.seated=true;
  group.traverse(o=>{
    if (!(o instanceof THREE.Mesh)) return;
    const geometry=o.geometry, pos=geometry.getAttribute("position");
    let binding=penVertices.get(geometry);
    if (!binding) {
      binding={post:new Uint8Array(pos.count),y:new Float32Array(pos.count)};
      for(let i=0;i<pos.count;i++) {
        const a=Math.atan2(-pos.getX(i),pos.getZ(i));
        binding.post[i]=Math.round(((a<0 ? a+Math.PI*2 : a)-PEN_GAP)/PEN_STEP);
        binding.y[i]=pos.getY(i);
      }
      penVertices.set(geometry,binding);
    }
    for (let i=0;i<pos.count;i++) pos.setY(i,binding.y[i]!+levels[binding.post[i]!]!);
    pos.needsUpdate=true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    geometry.boundingBox=null;
  });
}

/** How high you stand on a finished piece at this point of its own floor plan, or −Infinity off it. */
export const SURFACES: Partial<Record<BlueprintId, (lx: number, lz: number) => number>> = {
  porchAttached: (lx, lz) => (Math.abs(lx) < PORCH.w / 2 && Math.abs(lz) < PORCH.d / 2 ? 0.13 : -Infinity), // its plank deck
  ramp: (lx, lz) => {
    if (Math.abs(lx) > RAMP.w / 2 || Math.abs(lz) > RAMP.l / 2) return -Infinity;
    const t = (RAMP.l / 2 - lz) / RAMP.l;
    return 0.06 + RAMP.h * t * t;
  },
  jetty: (lx, lz) => (Math.abs(lx) > JETTY.w / 2 || Math.abs(lz) > JETTY.l / 2 ? -Infinity : JETTY.top),
};
function chequer() {
  const c = document.createElement("canvas");
  c.width = 128; c.height = 16;
  const x = c.getContext("2d")!;
  for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? "#111" : "#f4f4f4"; x.fillRect(i * 8, j * 8, 8, 8); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// what you build is sized to the body (a ball 1.22 m wide), as a person's house and furniture are to a person:
// floor plans and doors are 1.35 times those of a person, tables and seats 0.8 times as high

// The ring is outside the tent. Its elevation can differ considerably
// from that of the centre, especially when the entrance faces downhill.
export function seatShelterFire(group: THREE.Group, height: (x: number, z: number) => number) {
  const { x, y, z } = group.position;
  const c = Math.cos(group.rotation.y), s = Math.sin(group.rotation.y);
  const localHeight = (u: number, v: number) => height(x + c*u + s*v, z - s*u + c*v) - y;
  for (const ring of group.children) {
    if (!ring.userData.hearthStones) continue;
    for (const rock of ring.children) rock.position.y = localHeight(rock.position.x, rock.position.z) + .075;
  }
  group.userData.fireY = localHeight(0, SHELTER_FIRE) + .08;
}

// One CPU template. Each block needs its own deformed positions, but
// welding the same unit mesh for every stone would stall the build menu.
let stoneTemplate: THREE.BufferGeometry | undefined;

// A battered dry-stone wall. The two leaves taper together, with smaller
// stones in the gap. A shared course boundary keeps the seams staggered
// even where the builder paid for one half before the other.
function dryCourse(m: BuildMaterials, row: number, side: number) {
  const part = new THREE.Group();
  const bottom = row === 0 ? -.095 : .26 + (row - 1) * .225;
  const top = .26 + row * .225;
  const depth = .34 - row * .029;
  const seam = row === 0 ? 0 : row % 2 ? -.125 : .105;
  const left = side < 0 ? -FENCE_L / 2 : seam;
  const right = side < 0 ? seam : FENCE_L / 2;
  const mid = (right + left) * .5;
  // Recessed hearting also prevents daylight showing through the joints.
  part.add(box(m.rock, right - left, top - bottom, depth * 1.15,
      mid, (top + bottom) * .5 - .018, 0));
  const stoneBlock = (x0: number, x1: number, lo: number, hi: number, face: number, seed: number) => {
    const geo = (stoneTemplate ??= lumpyGeometry(1, 0, 2, 1, 0)).clone();
    const pos = geo.getAttribute("position");
    const a = (x1 - x0) * .5, b = (hi - lo) * .5;
    const d = face ? depth * .415 : depth + .018;
    // Rounded, split faces with distinct fracture planes. Keep the two
    // bedding surfaces flatter than the exposed edge of the stone.
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k);
      const r = (x ** 6 + y ** 6 + z ** 6) ** (-1 / 6);
      const chip = .057 * Math.sin(seed + x*4 + y*3) * Math.cos(seed*.7 + z*6);
      pos.setXYZ(k, a * (x*r*(1+chip) + .09*y*Math.sin(seed)),
        b * (y*r*(1+.55*chip) + .07*x*Math.cos(seed)),
        d * z * r * (1 + chip + .067 * Math.sin(x*5 + seed)));
    }
    geo.computeVertexNormals();
    const st = new THREE.Mesh(geo, m.rock);
    st.position.set(x0+a, lo+b, face * (depth*.58 + .015*Math.sin(seed)));
    part.add(st);
  };
  // Large footings, more joints above, then flat coping stones spanning
  // both faces. Distinct seeds keep both halves from mirroring each other.
  for (const face of [-1, 1]) {
    const count = 5 + row + (face > 0 ? 1 : 0);
    let u = left;
    for (let i=0; i<count; i++) {
      const seed = row*57 + side*29 + face*12 + i*7;
      const v = i === count-1 ? right : left + (right-left)*(i+1+.21*Math.sin(seed))/count;
      if (row > 0 && (i + row + face + side) % 4 === 0) {
        const joint = bottom + .11 + .023*Math.sin(seed);
        stoneBlock(u,v,bottom-.006,joint,face,seed);
        stoneBlock(u,v,joint,top+.006,face,seed+3);
      } else stoneBlock(u,v,bottom-.006,top+.006,face,seed);
      u = v;
    }
  }
  if (row === 3) {
    let u = left;
    for (let i=1; i<=6; i++) {
      const v = i === 6 ? right : left+(right-left)*(i+.16*Math.cos(i*3+side))/6;
      stoneBlock(u,v,top-.015,top+.098+.013*Math.cos(i+side),0,side*11+i*5);
      u = v;
    }
  }
  return part;
}

// Only the posts are solid until the rails connect them.
function postFootprints(): Segment[] {
  return [-FENCE_L / 2, 0, FENCE_L / 2].map(x => [x, 0, x, 0]);
}

export function buildStructure(id: BlueprintId, m: BuildMaterials, field?: Field): Structure {
  const g = new THREE.Group();
  const pieces: Piece[] = [];
  const owned = new Set<{ dispose(): void }>();
  const add = (obj: THREE.Object3D, needs: Material, qty = 1, solid?: Piece["solid"]) => { g.add(obj); pieces.push({ obj, needs, qty, solid }); };

  if(id==="watchFire") {
    const {base,basket}=watchFire(m);
    add(base,"stone",4,[[-.38,0,.38,0],[0,-.38,0,.38]]);
    add(basket,"log",2);
  }
  if(id==="oven"){
    const {base,chamber,wood}=breadOven(m);
    add(base,"stone",3,[[-.62,-.54,.62,-.54],[-.62,.52,.62,.52],[-.62,-.54,-.62,.52],[.62,-.54,.62,.52]]);
    add(chamber,"stone",3);
    add(wood,"log",2);
  }
  if(id==="icebox"){
    const {base,chest}=icebox(m);
    add(base,"stone",3,[-.67,0,.67,0]);
    add(chest,"log",2);
  }
  if(id==="woodshed"){
    const frame=new THREE.Group(), pile=new THREE.Group(), roof=new THREE.Group();
    for(const side of [-1,1]){
      for(const depth of [-1,1]){
        // Fixed sill at the high point. Footings cover the full permitted fall.
        frame.add(box(m.masonry,.28,1.03,.28,side*1.14,-.495,depth*.47));
        frame.add(post(m,1.56+.12*depth,.072,side*1.14,depth*.47));
      }
      frame.add(box(m.planks,.12,.15,1.1,side*.95,.086,0));
      for(let j=0;j<4;j++)frame.add(box(m.planks,.07,.131,.97,side*1.14,.36+j*.29,0));
    }
    for(let i=0;i<4;i++)frame.add(box(m.planks,2.38,.085,.23,0,.2,(i-1.5)*.242));
    for(let j=0;j<5;j++)for(let i=0;i<10-j;i++)
      pile.add(log(m,.88+.09*Math.sin(i+3*j),.103,(i-(9-j)*.5)*.211,.355+j*.185,.018*Math.cos(2*i+j),true));
    for(let j=0;j<7;j++){
      const board=box(m.planks,2.65,.08,.23,0,1.63+(j-3)*.045,(j-3)*.195);
      board.rotation.x=-.19;roof.add(board);
    }
    mergeStatic(frame,Infinity);mergeStatic(pile,Infinity);mergeStatic(roof,Infinity);
    add(frame,"log",2,[[-1.13,0,1.13,0]]);add(pile,"branch",6);add(roof,"log",1);
  }
  if(id==="barrel"){
    const staves=new THREE.Group(), hoops=new THREE.Group();
    for(let i=0;i<18;i++){
      const stave=new THREE.Mesh(new THREE.LatheGeometry(
        [[.348,.04],[.389,.25],[.41,.56],[.393,.81],[.35,1.05]].map(([x,y])=>new THREE.Vector2(x,y)),3,i*Math.PI/9,.343),m.planks);
      staves.add(stave);
    }
    staves.add(new THREE.Mesh(new THREE.CylinderGeometry(.343,.342,1,24),m.wood).translateY(.515));
    for(const [h,r] of [[.13,.37],[.36,.407],[.76,.404],[.97,.372]] as const)
      hoops.add(new THREE.Mesh(new THREE.CylinderGeometry(r+.01,r+.01,.046,36,1,true),IRON).translateY(h));
    hoops.add(new THREE.Mesh(new THREE.CylinderGeometry(.05,.05,.024,12),m.wood).translateY(1.026).translateX(.18));
    mergeStatic(staves,Infinity);mergeStatic(hoops,Infinity);add(staves,"log");add(hoops,"branch",2);
  }
  if(id==="stool"){
    const frame=new THREE.Group();
    for(let i=0;i<3;i++){
      const angle=i*Math.PI*2/3,leg=post(m,.52,.056,.24*Math.sin(angle),.24*Math.cos(angle));
      leg.rotation.set(-.18,angle,0,"YXZ");frame.add(leg);
    }
    const seat=new THREE.LatheGeometry([[0,.47],[.35,.47],[.383,.49],[.383,.55],[.35,.57],[0,.557]].map(([x,y])=>new THREE.Vector2(x,y)),32);
    frame.add(new THREE.Mesh(seat,m.planks));mergeStatic(frame,Infinity);add(frame,"log");
  }
  if (id === "fishStand") {
    const frame=new THREE.Group(), reliefs=new THREE.Group();
    for(const side of [-1,1]){
      const x=side*.685;
      frame.add(box(m.planks,.092,1.67,.105,x,.84,0), box(m.planks,.132,.11,.62,x,.056,0));
      for(const end of [-1,1]){
        const brace=box(m.wood,.078,.37,.067,x,.22,end*.12);
        brace.rotation.x=-end*.63;
        frame.add(brace);
      }
    }
    for(const h of [.304,1.62])frame.add(box(m.wood,1.57,.097,.14,0,h,0));
    for(let i=0;i<10;i++)frame.add(box(m.planks,.126,1.25,.04,(i-4.5)*.128,.96,-.042));
    for(let i=0;i<3;i++){
      const y=1.38-i*.42;
      frame.add(box(IRON,1.29,.018,.036,0,y-.205,.006));
      for(const side of [-1,1]){
        const pin=new THREE.Mesh(new THREE.CylinderGeometry(.026,.026,.03,12).rotateX(Math.PI/2),IRON);
        pin.position.set(side*.682,y,.058);
        frame.add(pin);
      }
      const kind=catches[i]!, replica=riverFish(kind);
      replica.rotation.y=i===1?-Math.PI/2:Math.PI/2;
      replica.scale.set(1,2.1,2.15);
      replica.position.set(i===1?.074:-.074,y,.043);
      reliefs.add(replica);
    }
    mergeStatic(frame,Infinity);
    add(frame,"log",2,[[-.68,0,.68,0]]);
    add(reliefs,"branch",3);
  }
  if(id==="loom"){
    const frame=new THREE.Group(), wool=new THREE.Group();
    for(const side of [-1,1]){
      frame.add(box(m.planks,.1,1.63,.105,side*.674,.817,0), box(m.planks,.11,.115,.72,side*.674,.06,0));
    }
    for(const h of [.21,1.52])frame.add(log(m,1.52,.077,0,h,0));
    for(let i=0;i<31;i++)wool.add(box(m.planks,.008,1.3,.012,(i-15)*.038,.866,.02));
    // The warp never moves relative to its frame. Batch it separately
    // because it appears only when the second stage is paid for.
    mergeStatic(wool,Infinity);
    const map=clothMap();
    paintCloth(map,[],true);
    const cloth=new THREE.MeshStandardMaterial({map,roughness:.98});
    owned.add(cloth);owned.add(map);
    const panel=box(cloth,1.18,.88,.043,0,.694,.039);
    panel.name="Excursion weave";
    wool.add(panel);
    mergeStatic(frame,Infinity);add(frame,"log",2);add(wool,"branch",4);
  }
  if(id==="standard"){
    const frame=new THREE.Group();
    frame.add(post(m,3.8,.069,0,0),log(m,1.4,.046,0,3.52,0),stone(m,.32,0,.1,0,7));
    const banner=new THREE.PlaneGeometry(1.12,1.78,18,14),a=banner.attributes.position!;
    for(let i=0;i<a.count;i++){
      const x=a.getX(i), y=a.getY(i);
      a.setXYZ(i,x,y+2.6+Math.max(0,-y-.51)*(1-Math.abs(x)*1.8),.12+.05*Math.sin(16*x+y));
    }
    banner.computeVertexNormals();
    const linen=flagCloth();
    owned.add(linen.map!);
    owned.add(linen);mergeStatic(frame,Infinity);
    add(frame,"log",1,[[0,0,.04,0]]);add(new THREE.Mesh(banner,linen),"branch",3);
  }

  if (id === "ramp") {
    const { w, l, h } = RAMP, y = (t: number) => h * t * t;
    // three pairs of legs, taller towards the lip, each with its crossbar
    for (const t of [0.55, 0.78, 1]) {
      const legs = new THREE.Group(), z = l / 2 - l * t + (t === 1 ? 0.12 : 0), top = y(t);
      for (const s of [-1, 1]) legs.add(post(m, top + 0.3, 0.09, s * (w / 2 - 0.12), z).translateY(-0.3));
      legs.add(log(m, w, 0.07, 0, top - 0.12, z));
      add(legs, "log");
    }
    // the deck: eight boards across, laid along the curve, in four pieces
    for (let k = 0; k < 4; k++) {
      const part = new THREE.Group();
      for (let j = 0; j < 2; j++) {
        const t0 = (k * 2 + j) / 8, t1 = (k * 2 + j + 1) / 8, dy = y(t1) - y(t0), dz = l / 8;
        const board = box(m.planks, w, 0.09, Math.hypot(dy, dz) + 0.02, 0, (y(t0) + y(t1)) / 2, l / 2 - l * (t0 + t1) / 2);
        board.rotation.x = Math.atan2(dy, dz);
        part.add(board);
      }
      add(part, "branch", 3);
    }
  }
  else if (id === "jetty") {
    const { w, l, top } = JETTY;
    // four pairs of piles driven into the bed, then the boards
    for (const z of [l / 2 - 0.4, l / 6, -l / 6, -l / 2 + 0.3]) {
      const piles = new THREE.Group();
      for (const s of [-1, 1]) {
        const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.6, 8), m.wood);
        pile.position.set(s * (w / 2 - 0.1), top + 0.25 - 1.8, z);
        piles.add(pile);
      }
      piles.add(log(m, w, 0.07, 0, top - 0.14, z));
      add(piles, "log");
    }
    for (let k = 0; k < 3; k++) {
      const part = new THREE.Group();
      for (let j = 0; j < 5; j++) {
        const z = l / 2 - (k * 5 + j + 0.5) * (l / 15);
        part.add(box(m.planks, w, 0.08, l / 15 - 0.03, 0, top - 0.04, z));
      }
      add(part, "branch", 3);
    }
  }
  else if (id === "chute") {
    const { w, l } = CHUTE;
    // sleepers on the ground, the boards on top, and a rail of two logs on each side, held by stakes
    for (let k = 0; k < 4; k++) {
      const part = new THREE.Group(), z0 = l / 2 - (k + 0.5) * (l / 4);
      part.add(log(m, w + 0.5, 0.06, 0, 0.0, z0));
      for (let j = 0; j < 6; j++) part.add(box(m.planks, w / 6 - 0.02, 0.05, l / 4 - 0.02, -w / 2 + (j + 0.5) * (w / 6), 0.08, z0));
      add(part, "branch", 3);
    }
    for (const s of [-1, 1]) {
      const rail = new THREE.Group(), x = s * (w / 2 + 0.12);
      rail.add(log(m, l, 0.1, x, 0.2, 0, true), log(m, l, 0.09, x, 0.4, 0, true));
      for (const z of [-l / 2 + 0.5, -l / 6, l / 6, l / 2 - 0.5]) rail.add(post(m, 0.9, 0.05, x + s * 0.13, z).translateY(-0.3));
      add(rail, "log", 2, [x, -l / 2, x, l / 2]);
    }
  }
  else if (id === "waterRamp") {
    const { w, l, h } = WATER_RAMP, y = (t: number) => 0.1 + h * t * t;
    // two floats along the sides, half under water, with the cross logs that hold the deck
    for (const s of [-1, 1]) {
      const float = new THREE.Group();
      float.add(log(m, l + 0.3, 0.2, s * (w / 2 - 0.1), -0.02, 0, true));
      for (const t of [0.6, 0.82, 1]) float.add(post(m, y(t) + 0.1, 0.07, s * (w / 2 - 0.14), l / 2 - l * t + (t === 1 ? 0.1 : 0)));
      add(float, "log", 2);
    }
    for (let k = 0; k < 3; k++) {
      const part = new THREE.Group();
      for (let j = 0; j < 2; j++) {
        const t0 = (k * 2 + j) / 6, t1 = (k * 2 + j + 1) / 6, dy = y(t1) - y(t0), dz = l / 6;
        const board = box(m.planks, w, 0.08, Math.hypot(dy, dz) + 0.02, 0, (y(t0) + y(t1)) / 2 - 0.04, l / 2 - l * (t0 + t1) / 2);
        board.rotation.x = Math.atan2(dy, dz);
        part.add(board);
      }
      add(part, "branch", 3);
    }
  }
  else if (id === "midGate") {
    // taller posts than the other gates: in a river they stand on the bed
    for (const s of [-1, 1]) {
      const p = new THREE.Group();
      p.add(post(m, 5, 0.11, s * GATE_HALF, 0).translateY(-2));
      add(p, "log", 1, [s * GATE_HALF, 0, s * GATE_HALF, 0]);
    }
    const band = new THREE.Mesh(new THREE.PlaneGeometry(GATE_HALF * 2, 0.4), new THREE.MeshStandardMaterial({ color: "#dcb84c", roughness: 0.9, side: THREE.DoubleSide }));
    owned.add(band.material);
    if (band.material.map) owned.add(band.material.map);
    band.position.y = 2.75;
    add(band, "branch", 2);
  }
  else if (id === "startGate" || id === "finishGate") {
    for (const s of [-1, 1]) {
      const p = new THREE.Group();
      p.add(post(m, 3.4, 0.12, s * GATE_HALF, 0).translateY(-0.4));
      add(p, "log", 1, [s * GATE_HALF, 0, s * GATE_HALF, 0]);
    }
    const finish = id === "finishGate";
    const band = new THREE.Mesh(new THREE.PlaneGeometry(GATE_HALF * 2, 0.5), new THREE.MeshStandardMaterial({ color: finish ? "#ffffff" : "#b8322c", map: finish ? chequer() : null, roughness: 0.9, side: THREE.DoubleSide }));
    owned.add(band.material);
    if (band.material.map) owned.add(band.material.map);
    band.position.y = 2.75;
    add(band, "branch", 2);
  }
  else if (id === "pen") {
    // Keep an open gateway at +Z. The two thicker jambs leave the same
    // usable width as before. Collision follows the actual sixteen bays.
    const up = new THREE.Vector3(0, 1, 0);
    const cord = new THREE.MeshStandardMaterial({ color: "#b28c56", roughness: .97 });
    owned.add(cord);
    const railWood = m.joinery ?? m.planks;
    for (let q = 0; q < 4; q++) {
      const part = new THREE.Group(), segs: Segment[] = [];
      // The end grain is buried in the posts. Open cylinders avoid drawing
      // dozens of concealed caps at every construction stage.
      function rail(a: THREE.Vector3, b: THREE.Vector3, r: number) {
        const axis = b.clone().sub(a);
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r*.87,r,axis.length(),7,1,true),railWood);
        mesh.quaternion.setFromUnitVectors(up,axis.normalize());
        mesh.position.lerpVectors(a,b,.5);
        part.add(mesh);
      }
      for (let k = q * 4; k <= q * 4 + 4; k++) {
        const a = penPosts[k]!, gate = k === 0 || k === PEN_BAYS;
        if (k === q * 4 + 4 && !gate) break;
        const h = gate ? 1.57 : 1.24 + .078*Math.cos(k*4.1);
        const r = gate ? .14 : .091 + .013*Math.sin(k*7.6);
        const stake = post(m,h+.28,r,a.x,a.z).translateY(-.28);
        // Uneven bevels and a buried heel, with doubled hemp bindings.
        const pos = stake.geometry.getAttribute("position");
        for (let i=0; i<pos.count; i++) if (pos.getY(i)>0)
          pos.setY(i,pos.getY(i)+pos.getX(i)*.45*Math.cos(k*2));
        stake.geometry.computeVertexNormals();
        stake.rotation.y = k*2.7;
        part.add(stake);
        for (const y of gate ? [.48,1,1.31,1.37] : [.48,1]) {
          const tie = new THREE.Mesh(new THREE.CylinderGeometry(r*.98,r*1.03,.052,10,1,true),cord);
          tie.position.set(a.x,y,a.z);
          tie.rotation.z = Math.cos(k+y*5)*.11;
          part.add(tie);
        }
        if (k === PEN_BAYS) break;
        const b = penPosts[k+1]!;
        const end = (p: THREE.Vector3, j: number, y: number) => p.clone().setY(y+.035*Math.sin(j*3.9+y));
        for (const y of [.42,.94]) rail(end(a,k,y),end(b,k+1,y),.066);
        if (k%4===0 || k%4===3) {
          const descending = k%4===0;
          rail(a.clone().setY(descending ? .92 : .44),b.clone().setY(descending ? .44 : .92),.041);
        }
        segs.push([a.x,a.z,b.x,b.z]);
      }
      mergeStatic(part,Infinity);
      add(part, "branch", 4, segs);
    }
  }

  if (id === "shelter") {
    // sized to the body (1.22 m wide): 4 m at the top, 6.8 m across, a door 2.7 m wide; fire ring outside the door
    const R = SHELTER_R, H = 4.2, gap = 0.82; // the opening faces +Z
    for (let k = 0; k < 3; k++) {
      const ring = new THREE.Group();
      ring.userData.hearthStones = true;
      for (let j = 0; j < 3; j++) {
        const a = ((k * 3 + j) / 9) * Math.PI * 2;
        ring.add(stone(m, 0.17, Math.cos(a) * 0.5, 0.09, SHELTER_FIRE + Math.sin(a) * 0.5, k * 3 + j));
      }
      add(ring, "stone");
    }
    const poles: number[] = [];
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < gap * 0.5) continue; // leave the door free
      poles.push(a);
    }
    for (let k = 0; k < poles.length; k += 2) {
      const pair = new THREE.Group();
      for (const a of poles.slice(k, k + 2)) {
        const len = Math.hypot(R, H) + 0.5;
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, len, 12), m.wood);
        b.position.set(Math.cos(a) * R * 0.5, H * 0.5, Math.sin(a) * R * 0.5);
        b.lookAt(0, H + 0.4, 0);
        b.rotateX(Math.PI / 2);
        pair.add(b);
      }
      add(pair, "branch");
    }
    // cover in three parts, leaving the door open (the cone's seam is turned to the front)
    for (let k = 0; k < 3; k++) {
      const span = (Math.PI * 2 - gap * 1.3) / 3;
      // ConeGeometry starts on +Z, on the same side as the fire and
      // the missing poles. Use that exact gap for the collision chords.
      const from = gap * 0.65 + k * span;
      const cover = new THREE.Mesh(new THREE.ConeGeometry(R + 0.1, H, 36, 4, true, from, span), m.leaf);
      cover.position.y = H / 2;
      // once covered, that stretch of the base is a wall: you go in and out only through the door
      // (the cone puts angle θ at x = r·sin θ, z = r·cos θ; short chords follow the curve)
      const wall: Segment[] = [];
      const steps = Math.ceil(span / 0.3);
      for (let j = 0; j < steps; j++) {
        const a1 = from + (span * j) / steps, a2 = from + (span * (j + 1)) / steps, r = R - 0.05;
        wall.push([Math.sin(a1) * r, Math.cos(a1) * r, Math.sin(a2) * r, Math.cos(a2) * r]);
      }
      add(cover, "branch", 2, wall);
    }
  }

  if (id === "wall") {
    for (let row = 0; row < 4; row++) {
      for (const side of [-1, 1]) {
        add(dryCourse(m, row, side), "stone", 3, row === 0 ? [0, 0, side * FENCE_L / 2, 0] : undefined);
      }
    }
  }

  if (id === "boardwalk") {
    for (const side of [-1, 1]) add(boardwalkHalf(m.planks, PATH.l, PATH.w, side), "log", 1);
  }
  if (id === "pathDirt" || id === "pathGravel" || id === "pathCobble") {
    // a strip lying on the ground, in two halves. Every mesh is marked `drape`: when it is seated, each point
    // takes the height of the ground under it. The long sides are a little ragged; the ends are straight, to join
    const L = PATH.l, W = PATH.w, cobble = id === "pathCobble";
    const jag = (x: number, side: number) => (Math.sin(x * 3.7 + side * 1.3) * 0.5 + Math.sin(x * 9.1 + side) * 0.5) * (cobble ? 0.03 : 0.1);
    const strip = (mat: THREE.Material, x0: number, x1: number, w: number, y: number, uvSize = 1.6) => {
      const nx = 8, nz = 4, P: number[] = [], UV: number[] = [], I: number[] = [];
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
        const x = x0 + (x1 - x0) * (i / nx), t = j / nz - 0.5;
        const z = t * w + (j === 0 || j === nz ? jag(x, j) : 0);
        P.push(x, y, z); UV.push(x / uvSize, z / uvSize);
      }
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = i * (nz + 1) + j, b2 = a + nz + 1; I.push(a, a + 1, b2, a + 1, b2 + 1, b2); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2));
      geo.setIndex(I); geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.drape = true;
      return mesh;
    };
    // flat stones as one mesh: each a low dome of a few triangles
    const stones = (mat: THREE.Material, list: [number, number, number, number, number][]) => {
      const P: number[] = [], UV: number[] = [];
      for (const [cx, cz, rx, rz, turn] of list) {
        const n = 7, ring = (k: number, f: number, y: number) => { const a = turn + (k / n) * Math.PI * 2, wob = 1 + Math.sin(k * 2.3 + cx * 5 + cz * 3) * 0.12; return [cx + Math.cos(a) * rx * f * wob, y, cz + Math.sin(a) * rz * f * wob] as const; };
        for (let k = 0; k < n; k++) {
          const a0 = ring(k, 1, 0.005), a1 = ring(k + 1, 1, 0.005), b0 = ring(k, 0.86, 0.045), b1 = ring(k + 1, 0.86, 0.045), top = [cx, 0.05, cz] as const;
          for (const v of [a0, b0, a1, a1, b0, b1, b0, top, b1]) { P.push(v[0], v[1], v[2]); UV.push(v[0] / 0.9 + cx, v[2] / 0.9 + cz); }
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2));
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.drape = true;
      return mesh;
    };
    for (const side of [-1, 1]) {
      const x0 = side < 0 ? -L / 2 : 0, x1 = x0 + L / 2;
      if (id === "pathDirt") add(strip(m.earth, x0, x1, W, 0.03, 5), "stone", 1);
      else if (id === "pathGravel") {
        const part = new THREE.Group(), kerb: [number, number, number, number, number][] = [];
        part.add(strip(m.gravel, x0, x1, W - 0.25, 0.035));
        for (let k = 0; k < 8; k++) for (const e of [-1, 1]) kerb.push([x0 + (k + 0.5) * 0.3, e * (W / 2 - 0.06) + Math.sin(k * 2.1 + e) * 0.03, 0.17, 0.11, k * 1.3 + e]);
        const edge = stones(m.paving, kerb);
        edge.scale.y = 1.6; // kerb stones stand a little higher
        part.add(edge);
        add(part, "stone", 4);
      } else {
        const part = new THREE.Group(), list: [number, number, number, number, number][] = [];
        part.add(strip(m.gravel, x0, x1, W, 0.02, 2.4));
        const rows = 6, cols = 8;
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          const sx = (L / 2) / cols, sz = (W - 0.1) / rows, seed = r * 13 + c * 7 + (side > 0 ? 5 : 0);
          list.push([x0 + (c + 0.5 + (r % 2 ? 0.25 : -0.25) * 0.9) * sx, -W / 2 + 0.05 + (r + 0.5) * sz + Math.sin(seed) * 0.02, sx * 0.5 * (0.9 + (seed % 3) * 0.06), sz * 0.52, seed * 0.7]);
        }
        part.add(stones(m.paving, list.filter(([cx]) => cx > x0 + 0.02 && cx < x1 - 0.02)));
        add(part, "stone", 8);
      }
    }
  }
  if (id === "torch") {
    const stake = new THREE.Group();
    stake.add(post(m, 1.75, 0.05, 0, 0));
    for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.4; stake.add(stone(m, 0.13, Math.cos(a) * 0.14, 0.05, Math.sin(a) * 0.14, k + 3)); }
    add(stake, "branch", 2);
    // the head: a bundle of sticks bound with a strip
    const head = new THREE.Group();
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2, st = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.42, 6), m.wood);
      st.position.set(Math.cos(a) * 0.045, 1.72, Math.sin(a) * 0.045);
      st.rotation.set(Math.sin(a) * 0.18, 0, -Math.cos(a) * 0.18);
      head.add(st);
    }
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.07, 10), IRON);
    band.position.y = 1.62;
    head.add(band);
    add(head, "branch", 2);
  }
  if (id === "lanternPost") {
    const { stand, cage, pane } = lanternParts(m);
    owned.add(pane);
    add(stand, "log", 2, [[-0.1, 0, 0.1, 0]]);
    add(cage, "stone", 2);
  }
  if (id === "trough") {
    // a hollowed log on two cradles
    const feet = new THREE.Group();
    for (const x of [-0.6, 0.6]) feet.add(log(m, 0.7, 0.11, x, 0.11, 0, true));
    add(feet, "log", 1);
    const body = new THREE.Group(), L = 1.9;
    body.add(box(m.wood, L, 0.1, 0.5, 0, 0.27, 0));
    for (const z of [-0.25, 0.25]) body.add(box(m.wood, L, 0.34, 0.09, 0, 0.42, z));
    for (const x of [-L / 2 + 0.05, L / 2 - 0.05]) body.add(box(m.wood, 0.1, 0.34, 0.5, x, 0.42, 0));
    body.add(box(POND, L - 0.18, 0.02, 0.42, 0, 0.52, 0));
    add(body, "log", 2, [[-0.95, 0, 0.95, 0]]);
  }
  if (id === "hive") drawHive(m,add);
  if (id === "field") {
    const wet=m.earth.clone() as THREE.MeshStandardMaterial;
    wet.color.multiplyScalar(.47);
    wet.roughness=.62;
    owned.add(wet);
    g.userData.dry=m.earth;
    g.userData.wet=wet;
    drawField(g,field,m.earth,add);
  }
  if (id === "well") drawWell(m, IRON, POND, add);
  if (id === "fountain") {
    const basin = new THREE.Group(), W = 1.2, D = 0.8;
    basin.add(box(m.masonry, W, 0.14, D, 0, 0.07, 0.35));
    for (const z of [0.35 - D / 2 + 0.07, 0.35 + D / 2 - 0.07]) basin.add(box(m.masonry, W, 0.44, 0.14, 0, 0.3, z));
    for (const x of [-W / 2 + 0.07, W / 2 - 0.07]) basin.add(box(m.masonry, 0.14, 0.44, D, x, 0.3, 0.35));
    basin.add(box(POND, W - 0.26, 0.02, D - 0.26, 0, 0.42, 0.35));
    add(basin, "stone", 6, [[-0.6, 0.35, 0.6, 0.35]]);
    const pillar = new THREE.Group();
    pillar.add(box(m.masonry, 0.62, 1.45, 0.4, 0, 0.72, -0.2), box(m.rock, 0.76, 0.1, 0.52, 0, 1.5, -0.2));
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), m.rock);
    top.position.set(0, 1.66, -0.2);
    pillar.add(top);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 8), IRON);
    spout.rotation.x = Math.PI / 2; spout.position.set(0, 0.95, 0.12);
    pillar.add(spout);
    const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.02, 0.52, 6), POND); // the thread of water
    jet.position.set(0, 0.69, 0.27);
    pillar.add(jet);
    add(pillar, "stone", 6, [[-0.3, -0.2, 0.3, -0.2]]);
  }
  if (id === "pot") {
    const jar = new THREE.Group();
    const profile = [[.01,0],[.144,0],[.157,.016],[.157,.041],[.151,.05],[.21,.26],[.218,.268],
      [.218,.28],[.229,.286],[.231,.297],[.242,.306],[.242,.345],[.235,.356],[.208,.356],[.198,.341],[.197,.312]];
    const turned = new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),48);
    const body = new THREE.Mesh(turned, CLAY);
    const band = new THREE.Mesh(new THREE.TorusGeometry(.221,.005,6,48),new THREE.MeshStandardMaterial({color:"#e5b684", roughness:.84}));
    owned.add(band.material);
    band.rotation.x = Math.PI / 2; band.position.y = .28;
    const soil = new THREE.Mesh(new THREE.CircleGeometry(0.21, 14), m.earth);
    soil.rotation.x = -Math.PI / 2; soil.position.y = 0.325;
    jar.add(body, band, soil);
    add(jar, "stone", 1);
    add(plant(.27, 0, .318, 0, 5, 8), "branch", 1);
  }
  if (id === "planter") {
    const W = 1.5, D = 0.5, crate = new THREE.Group();
    for (const z of [-D / 2, D / 2]) for (const y of [0.13, 0.33]) crate.add(box(m.planks, W, 0.18, 0.045, 0, y, z));
    for (const x of [-W / 2, W / 2]) for (const y of [0.13, 0.33]) crate.add(box(m.planks, 0.045, 0.18, D, x, y, 0));
    for (const x of [-W / 2 + 0.03, W / 2 - 0.03]) for (const z of [-D / 2 + 0.03, D / 2 - 0.03]) crate.add(box(m.planks, 0.07, 0.46, 0.07, x, 0.23, z));
    for (const z of [-1,1]) {
      crate.add(box(m.wood,W+.12,.046,.08,0,.43,z*D/2));
      for(const x of [-.665,.665]) {
        crate.add(box(m.wood,.064,.43,.045,x,.218,z*(D/2+.039)));
        for(const y of [.11,.35]) crate.add(box(IRON,.023,.023,.017,x,y,z*(D/2+.063)));
      }
    }
    crate.add(box(m.earth, W - 0.08, 0.04, D - 0.08, 0, 0.38, 0));
    add(crate, "log", 1, [[-0.75, 0, 0.75, 0]]);
    const green = new THREE.Group();
    for (let k = 0; k < 4; k++) green.add(plant(.212 + (k % 2) * .056, -.52 + k * .35, .39, ((k * 5) % 3 - 1) * 0.04, k + 2, 4));
    add(green, "branch", 2);
  }
  if (id === "gardenBed") {
    // The sill telescopes down to the lowest corner on sloping plots.
    // Only the three original building stages animate independently.
    const edge = new THREE.Group(), soil = new THREE.Group();
    for (const sign of [-1,1]) {
      for (const y of [.065,.195]) {
        edge.add(box(m.planks,2.63,.124,.068,0,y,sign*.67));
        edge.add(box(m.planks,.068,.124,1.28,sign*1.262,y,0));
      }
      edge.add(box(m.wood,2.68,.041,.096,0,.27,sign*.67));
      edge.add(box(m.wood,.095,.041,1.25,sign*1.267,.27,0));
      for (const x of [-1.22,0,1.22]) {
        edge.add(post(m,.35,.048,x,sign*.724));
        for (const y of [.07,.19]) edge.add(box(IRON,.022,.022,.012,x,y,sign*.773));
      }
    }
    mergeStatic(edge,Infinity);
    const sill=box(m.wood,2.56,.075,1.32,0,-.035,0);
    sill.name="bedSill";
    edge.add(sill);
    add(edge,"log",2, [[-1.11,.36,1.11,.36],[-1.11,-.36,1.11,-.36]]);
    soil.add(box(m.earth,2.48,.204,1.31,0,.104,0));
    for (const z of [-.4,0,.4]) {
      const row = log(m,2.41,.148,0,.209,z);
      row.material = m.earth;
      row.scale.y = .38;
      soil.add(row);
    }
    mergeStatic(soil,Infinity);
    const wet = m.earth.clone() as THREE.MeshStandardMaterial;
    wet.color.multiplyScalar(.47);
    wet.roughness = .62;
    owned.add(wet);
    soil.name="bedSoil";
    soil.userData.dry=m.earth;
    soil.userData.wet=wet;
    add(soil,"branch");
    add(strawberryRows(),"branch",2);
  }
  if (id === "bridgeWood") {
    // two bowed beams from bank to bank, planks across them and a handrail each side; the ends rest on a sill log
    const B = BRIDGE_WOOD, h = B.l / 2, y = (x: number) => bridgeRise(B, x), n = 42;
    const bowed = (z: number, dy: number, th: number, tw: number, mat: THREE.Material) => {
      const grp = new THREE.Group();
      for (let k = 0; k < 16; k++) {
        const x0 = -h + (k / 16) * B.l, x1 = x0 + B.l / 16, seg = box(mat, Math.hypot(x1 - x0, y(x1) - y(x0)) + 0.02, th, tw, (x0 + x1) / 2, (y(x0) + y(x1)) / 2 + dy, z);
        seg.rotation.z = Math.atan2(y(x1) - y(x0), x1 - x0);
        grp.add(seg);
      }
      return grp;
    };
    const beams = new THREE.Group();
    beams.add(bowed(-B.w / 2 + 0.2, -0.16, 0.24, 0.18, m.planks), bowed(B.w / 2 - 0.2, -0.16, 0.24, 0.18, m.planks));
    for (const x of [-h + 0.15, h - 0.15]) beams.add(log(m, B.w + 0.4, 0.13, x, -0.2, 0, true));
    add(beams, "log", 6);
    // two trestles standing in the river: a pair of splayed posts under a cross beam, with a diagonal brace
    const trestles = new THREE.Group();
    for (const x of [-B.l / 6, B.l / 6]) {
      const top = y(x) - 0.3;
      for (const sz of [-1, 1]) {
        const leg = post(m, 3.6, 0.11, x, sz * (B.w / 2 - 0.05));
        leg.position.y = top - 1.8; leg.rotation.x = -sz * 0.09;
        leg.userData.pier = { top, z:sz*.8 };
        trestles.add(leg);
      }
      trestles.add(log(m, B.w + 0.5, 0.1, x, top, 0, true));
      const brace = box(m.planks, 0.07, 0.12, B.w + 0.9, x + 0.12, top - 0.9, 0);
      brace.rotation.x = 0.5;
      trestles.add(brace);
    }
    add(trestles, "log", 6);
    for (const half of [0, 1]) {
      const deck = new THREE.Group();
      for (let k = half * (n / 2); k < (half + 1) * (n / 2); k++) {
        const x = -h + (k + 0.5) * (B.l / n), plank = box(m.planks, B.l / n - 0.02, 0.07, B.w - 0.06 + ((k * 7) % 3) * 0.03, x, y(x) - 0.035, 0);
        plank.rotation.z = Math.atan2(y(x + 0.1) - y(x - 0.1), 0.2);
        deck.add(plank);
        for (const z of [-B.w/2+.2,B.w/2-.2]) {
          const peg = new THREE.Mesh(new THREE.CircleGeometry(.029,7),m.wood);
          peg.rotation.order="ZXY";
          peg.rotation.x=-Math.PI/2;
          peg.rotation.z=plank.rotation.z;
          peg.position.set(x,y(x)+.003,z);
          deck.add(peg);
        }
      }
      add(deck, "log", 3);
    }
    for (const sz of [-1, 1]) {
      const rail = new THREE.Group(), z = sz * (B.w / 2 - B.railInset);
      for (let k = 0; k <= 10; k++) { const x = -h + 0.2 + (k / 10) * (B.l - 0.4); rail.add(box(m.planks, 0.1, 1.05, 0.1, x, y(x) + 0.5, z)); }
      for (let k=0;k<10;k+=2) {
        const a = -h + .2 + k*(B.l-.4)/10, b = a + (B.l-.4)/10;
        const dy = y(b) - y(a) + .47;
        const brace = box(m.planks,Math.hypot(b-a,dy),.067,.06,(a+b)/2,(y(a)+y(b))/2+.29,z);
        brace.rotation.z=Math.atan2(dy,b-a);
        rail.add(brace);
      }
      rail.add(bowed(z, 1.0, 0.08, 0.1, m.planks), bowed(z, 0.55, 0.06, 0.06, m.planks));
      add(rail, "log", 2);
    }
  }
  if (id === "bridgeStone") {
    // one arch from bank to bank: the body is a slab of masonry with the arch cut out, a parapet each side and paving on top
    const B = BRIDGE_STONE, h = B.l / 2, y = (x: number) => bridgeRise(B, x), n = 30, ar = 5.3, ah = 2.4, base = -2.6;
    const side = new THREE.Shape();
    side.moveTo(-h, base);
    side.lineTo(-ar, base);
    for (let k = 0; k <= 20; k++) { const a = Math.PI - (k / 20) * Math.PI; side.lineTo(Math.cos(a) * ar, base + 1.1 + Math.sin(a) * ah); }
    side.lineTo(ar, base); side.lineTo(h, base);
    for (let k = 0; k <= n; k++) { const x = h - (k / n) * B.l; side.lineTo(x, y(x) - 0.08); }
    side.closePath();
    const bodyGeo = new THREE.ExtrudeGeometry(side, { depth: B.w, bevelEnabled: false });
    bodyGeo.translate(0, 0, -B.w / 2);
    const body = new THREE.Mesh(bodyGeo, m.masonry);
    body.userData.pierBase = base;
    add(body, "stone", 30);
    // the ring of wedge stones round the arch, on both faces
    const ring = new THREE.Group();
    const cutStone = m.ashlar ?? m.rock;
    // The voussoirs follow the ellipse on both edges. A wider keystone
    // projects above the rest of the course.
    for (let k=0; k<21; k++) {
      const a=Math.PI*(k+.012)/21, b=Math.PI*(k+.988)/21;
      const key = k === 10, width = key ? .42 : .335+.026*Math.sin(k*17);
      const outline = new THREE.Shape();
      for (const [t,r] of [[a,0],[a,width],[b,width],[b,0]] as const) {
        const X=Math.cos(t)*(ar+r), Y=base+1.1+Math.sin(t)*(ah+r);
        if(t===a && !r) outline.moveTo(X,Y); else outline.lineTo(X,Y);
      }
      outline.closePath();
      const depth = key ? .17 : .104;
      const block = new THREE.ExtrudeGeometry(outline,{depth,bevelEnabled:false});
      for(const sz of [-1,1]) {
        const st = new THREE.Mesh(block,cutStone);
        st.position.z=sz*(B.w/2+depth/2-.02)-depth/2;
        ring.add(st);
      }
    }
    add(ring, "stone", 8);
    const paving = new THREE.Group();
    // Stagger the joints, and catch the light on the worn edges. Each
    // corner follows the curved walking surface even on a sloping span.
    const points:number[]=[], uv:number[]=[];
    const width=B.w-.6;
    for (let row=0; row<5; row++) {
      const z0=-width/2+row*width/5+.006, z1=z0+width/5-.012;
      let start=-h;
      for(let k=0; start<h; k++) {
        const seed=row*37+k*13;
        const end=start+.72+.17*Math.sin(seed)+(k===0 && row%2 ? -.28:0);
        const stop=h-end<.33?h:end;
        const x0=start+.008, x1=stop-.008;
        const lift=.002+.005*Math.cos(seed*13);
        const corners=[[x0,z0],[x0,z1],[x1,z1],[x1,z0]] as const;
        const vertex=(i:number,raised:boolean)=>{
          const [a,b]=corners[i%4]!;
          const bevel = raised ? .025+.012*Math.sin(seed+i%4) : 0;
          const x=a+(a===x0?bevel:-bevel), z=b+(b===z0?bevel:-bevel);
          points.push(x,y(x)+(raised?lift:-.041),z);
          uv.push(x*.56,z*.56);
        };
        for(const i of [0,1,2,0,2,3]) vertex(i,true);
        for(let i=0;i<4;i++){
          vertex(i,false); vertex(i+1,false); vertex(i,true);
          vertex(i,true); vertex(i+1,false); vertex(i+1,true);
        }
        start=stop;
      }
    }
    const path = new THREE.BufferGeometry();
    path.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
    path.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
    path.computeVertexNormals();
    paving.add(new THREE.Mesh(path,cutStone));
    add(paving, "stone", 8);
    for (const sz of [-1, 1]) {
      const wall = new THREE.Shape();
      wall.moveTo(-h, y(-h) - 0.1);
      for (let k = 0; k <= n; k++) { const x = -h + (k / n) * B.l; wall.lineTo(x, y(x) + 0.72); }
      for (let k = 0; k <= n; k++) { const x = h - (k / n) * B.l; wall.lineTo(x, y(x) - 0.1); }
      // Set the facing just proud of the arch to avoid overlapping coplanar faces.
      const geo = new THREE.ExtrudeGeometry(wall, { depth: 0.32, bevelEnabled: false });
      geo.translate(0, 0, sz * (B.w / 2 - B.railInset) - 0.16);
      const parapet = new THREE.Group();
      parapet.add(new THREE.Mesh(geo, m.masonry));
      for (let k = 0; k < n; k++) {
        const x = -h + (k + 0.5) * (B.l / n), cope = box(cutStone, B.l / n - 0.015, 0.08, B.thickness, x, y(x) + B.height - 0.04, sz * (B.w / 2 - B.railInset));
        cope.rotation.z = Math.atan2(y(x + 0.1) - y(x - 0.1), 0.2);
        parapet.add(cope);
      }
      add(parapet, "stone", 8);
    }
  }
  if (id === "stepsLog" || id === "stepsStone") {
    // six treads climbing towards +X (the piece is mirrored when the ground rises the other way). Each tread is
    // marked `sitX`: seated, it goes to the height of the ground at its uphill edge, so it lies level, cut into the slope
    const W = PATH.w, d = STEPS.l / STEPS.n;
    for (const range of [[0, 3], [3, 6]] as [number, number][]) {
      const part = new THREE.Group();
      for (let k = range[0]; k < range[1]; k++) {
        const x0 = -STEPS.l / 2 + k * d, step = new THREE.Group();
        if (id === "stepsLog") {
          step.add(box(m.earth, d, 0.7, W - 0.1, x0 + d / 2, -0.35, 0)); // packed earth behind the log
          const riser = log(m, W + 0.15, 0.085, x0 + 0.05, -0.07, 0, true);
          riser.rotation.y = Math.sin(k * 2.1) * 0.03;
          step.add(riser);
          for (const z of [-W / 2 + 0.12, W / 2 - 0.12]) { const stake = post(m, 0.5, 0.035, x0 - 0.05, z); stake.position.y = -0.2; step.add(stake); }
        } else {
          step.add(box(m.masonry, d, 0.8, W, x0 + d / 2, -0.47, 0));
          for (let j = 0; j < 3; j++) step.add(box(m.paving, d + 0.05, 0.075, W / 3 - 0.015 + 0.03, x0 + d / 2 - 0.025 + ((k + j) % 2) * 0.012, -0.035, -W / 2 + (j + 0.5) * (W / 3)));
        }
        step.userData.sitX = x0 + d; // the uphill edge
        part.add(step);
      }
      add(part, id === "stepsLog" ? "log" : "stone", id === "stepsLog" ? 2 : 6);
    }
  }
  if (id === "gateWood") {
    // two tall posts, a beam across and a plank leaf hung on the left post, standing open
    const half = GATE_WOOD / 2, px = GATE_OPEN / 2 + 0.1, posts = new THREE.Group(), beam = new THREE.Group(), leaf = new THREE.Group();
    for (const x of [-px, px]) posts.add(box(m.planks, 0.2, 2.75, 0.2, x, 1.375, 0));
    add(posts, "log", 2, [[-half, 0, -GATE_OPEN / 2, 0], [GATE_OPEN / 2, 0, half, 0]]);
    beam.add(box(m.planks, GATE_WOOD + 0.5, 0.18, 0.22, 0, 2.66, 0));
    for (const sx of [-1, 1]) { const brace = box(m.planks, 0.62, 0.1, 0.1, sx * (px - 0.3), 2.36, 0); brace.rotation.z = -sx * Math.PI / 4; beam.add(brace); }
    add(beam, "log", 1);
    const w = GATE_OPEN - 0.1;
    for (let k = 0; k < 9; k++) leaf.add(box(m.planks, w / 9 - 0.015, 1.25 + Math.sin((k / 8) * Math.PI) * 0.18, 0.035, (k + 0.5) * (w / 9), 0.72 + Math.sin((k / 8) * Math.PI) * 0.09, 0));
    for (const y of [0.35, 1.1]) leaf.add(box(m.planks, w, 0.1, 0.05, w / 2, y, 0.04));
    const diag = box(m.planks, Math.hypot(w, 0.75), 0.09, 0.05, w / 2, 0.725, 0.04);
    diag.rotation.z = Math.atan2(0.75, w);
    leaf.add(diag);
    leaf.position.set(-GATE_OPEN / 2 + 0.02, 0.06, 0.02);
    leaf.rotation.y = -1.05; // open towards +Z
    leaf.userData.leaf = true;
    add(leaf, "log", 2);
  }
  if (id === "gateStone") {
    // two pillars like the capped wall's, a round arch of wedge stones between them and two plank leaves, open
    const half = GATE_STONE / 2, r = GATE_OPEN / 2, px = r + 0.33, spring = 1.65, pillars = new THREE.Group(), arch = new THREE.Group();
    for (const x of [-px, px]) {
      pillars.add(box(m.masonry, 0.66, spring + 0.5, 0.66, x, (spring + 0.5) / 2, 0), box(m.rock, 0.8, 0.1, 0.8, x, spring + 0.02, 0));
    }
    add(pillars, "stone", 8, [[-half, 0, -r, 0], [r, 0, half, 0]]);
    const n = 11;
    for (let k = 0; k < n; k++) {
      const a = Math.PI * ((k + 0.5) / n), stone = box(m.rock, (Math.PI * (r + 0.24)) / n - 0.025, 0.48 + (k === (n - 1) / 2 ? 0.12 : 0), 0.62, Math.cos(a) * (r + 0.24), spring + 0.07 + Math.sin(a) * (r + 0.24), 0);
      stone.rotation.z = a - Math.PI / 2;
      arch.add(stone);
    }
    // the wall above the arch, up to a flat top with slabs
    const topY = spring + r + 0.75;
    for (const sx of [-1, 1]) {
      const sh = new THREE.Shape();
      sh.moveTo(sx * (px + 0.33), spring + 0.07); sh.lineTo(sx * (px + 0.33), topY); sh.lineTo(0, topY); sh.lineTo(0, spring + 0.07 + r + 0.4);
      for (let k = 1; k <= 8; k++) { const a = Math.PI / 2 - (k / 8) * (Math.PI / 2); sh.lineTo(sx * Math.cos(a) * (r + 0.4), spring + 0.07 + Math.sin(a) * (r + 0.4)); }
      sh.closePath();
      const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: false });
      geo.translate(0, 0, -0.25);
      arch.add(new THREE.Mesh(geo, m.masonry));
    }
    for (let k = 0; k < 6; k++) arch.add(box(m.rock, (GATE_STONE + 0.1) / 6 - 0.015, 0.09, 0.66, -(GATE_STONE + 0.1) / 2 + (k + 0.5) * ((GATE_STONE + 0.1) / 6), topY + 0.045, 0));
    add(arch, "stone", 10);
    for (const sx of [-1, 1]) {
      const leaf = new THREE.Group(), w = r - 0.04;
      for (let k = 0; k < 5; k++) {
        const x = (k + 0.5) * (w / 5), h = spring + 0.02 + Math.sqrt(Math.max(0, r * r - (r - x) * (r - x))) - 0.12;
        leaf.add(box(m.planks, w / 5 - 0.012, h, 0.05, sx * x, h / 2, 0));
      }
      for (const y of [0.4, 1.3]) leaf.add(box(m.rock, w, 0.07, 0.02, sx * w / 2, y, 0.035)); // iron straps
      leaf.position.set(-sx * (r - 0.02), 0.06, 0.2);
      leaf.rotation.y = -sx * 1.05;
      leaf.userData.leaf = true;
      add(leaf, "log", 2);
    }
  }
  if (id === "fenceBranch") {
    // wattle: posts every 60 cm and thin branches woven in front of one and behind the next
    const L = FENCE_L, N = 8, posts = new THREE.Group();
    for (let k = 0; k <= N; k++) { const pst = post(m, 1.05 + (k % 3) * 0.05, 0.045, -L / 2 + (k / N) * L, 0); pst.rotation.z = ((k * 7) % 5 - 2) * 0.012; posts.add(pst); }
    add(posts, "branch", 3, [-L / 2, 0, L / 2, 0]);
    for (const [from, to] of [[0, 5], [5, 10]] as [number, number][]) {
      const weave = new THREE.Group();
      for (let row = from; row < to; row++) {
        const pts: THREE.Vector3[] = [];
        for (let k = 0; k <= N * 2; k++) {
          const x = -L / 2 + (k / (N * 2)) * L, atPost = k % 2 === 0;
          pts.push(new THREE.Vector3(x, 0.14 + row * 0.085 + Math.sin(k * 1.7 + row) * 0.008, atPost ? ((k / 2 + row) % 2 ? 0.06 : -0.06) : 0));
        }
        weave.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.024 + (row % 3) * 0.004, 5), m.wood));
      }
      add(weave, "branch", 4);
    }
  }
  if (id === "fencePlank") {
    // square posts at the ends and the middle, two rails, and upright boards with a pointed top
    const L = FENCE_L, posts = new THREE.Group(), rails = new THREE.Group();
    for (const x of [-L / 2, 0, L / 2]) posts.add(box(m.planks, 0.13, 1.25, 0.13, x, 0.625, 0));
    add(posts, "log", 1, postFootprints());
    for (const y of [0.38, 0.92]) rails.add(box(m.planks, L, 0.1, 0.045, 0, y, -0.05));
    add(rails, "log", 1, [-L / 2, 0, L / 2, 0]);
    const shape = new THREE.Shape();
    shape.moveTo(-0.055, 0); shape.lineTo(0.055, 0); shape.lineTo(0.055, 1.02); shape.lineTo(0, 1.1); shape.lineTo(-0.055, 1.02); shape.closePath();
    const board = new THREE.ExtrudeGeometry(shape, { depth: 0.028, bevelEnabled: false });
    for (const side of [-1, 1]) {
      const run = new THREE.Group();
      for (let k = 0; k < 14; k++) {
        const b = new THREE.Mesh(board, m.planks);
        b.position.set(side * (0.13 + k * 0.165), 0.06 + ((k * 5) % 3) * 0.008, -0.022);
        run.add(b);
      }
      add(run, "log", 1);
    }
  }
  if (id === "fenceTurned") {
    // posts with a cap and a ball, moulded rails and lathe-turned balusters
    const L = FENCE_L, posts = new THREE.Group(), rails = new THREE.Group();
    for (const x of [-L / 2, 0, L / 2]) {
      posts.add(box(m.planks, 0.17, 1.28, 0.17, x, 0.64, 0));
      posts.add(box(m.planks, 0.23, 0.05, 0.23, x, 1.3, 0));
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), m.planks);
      ball.position.set(x, 1.4, 0);
      posts.add(ball);
    }
    add(posts, "log", 2, postFootprints());
    rails.add(box(m.planks, L, 0.07, 0.13, 0, 1.08, 0), box(m.planks, L, 0.035, 0.17, 0, 1.13, 0), box(m.planks, L, 0.09, 0.11, 0, 0.2, 0));
    add(rails, "log", 2, [-L / 2, 0, L / 2, 0]);
    const prof = [[0.03, 0], [0.045, 0.03], [0.03, 0.08], [0.055, 0.2], [0.06, 0.3], [0.035, 0.42], [0.028, 0.5], [0.04, 0.56], [0.03, 0.62], [0.045, 0.72], [0.03, 0.8]].map(([r, y]) => new THREE.Vector2(r!, y!));
    const baluster = new THREE.LatheGeometry(prof, 12);
    for (const side of [-1, 1]) {
      const run = new THREE.Group();
      for (let k = 0; k < 11; k++) {
        const b = new THREE.Mesh(baluster, m.planks);
        b.position.set(side * (0.2 + k * 0.2), 0.245, 0);
        run.add(b);
      }
      add(run, "log", 2);
    }
  }
  if (id === "wallMortar" || id === "wallCapped") {
    // stone set in mortar: a solid body with stones standing a little proud of both faces
    const L = FENCE_L, tall = id === "wallCapped", H = tall ? 1.45 : 1.2, T = tall ? 0.5 : 0.44;
    for (const side of [-1, 1]) {
      const half = new THREE.Group();
      half.add(box(m.masonry, L / 2, H, T, side * L / 4, H / 2, 0));
      for (let row = 0; row < Math.floor(H / 0.24); row++) for (let k = 0; k < 7; k++) for (const face of [-1, 1]) {
        const seed = row * 70 + k * 6 + (side > 0 ? 3 : 0) + (face > 0 ? 1 : 0);
        const x = side * (0.2 + k * 0.33 + (row % 2) * 0.15);
        if (Math.abs(x) > L / 2 - 0.12 || seed % 4 === 0) continue;
        const st = stone(m, 0.17, x, 0.14 + row * 0.24, face * (T / 2 - 0.04), seed);
        st.scale.set(1.0 + (seed % 3) * 0.15, 0.6, 0.4);
        half.add(st);
      }
      add(half, "stone", tall ? 6 : 5, [0, 0, side * L / 2, 0]);
    }
    if (tall) {
      // flat slabs on top, a little wider than the wall, and a pillar with a cap at each end
      const coping = new THREE.Group(), pillars = new THREE.Group();
      for (let k = 0; k < 8; k++) coping.add(box(m.rock, L / 8 - 0.015, 0.09, T + 0.16, -L / 2 + (k + 0.5) * (L / 8), H + 0.045 + (k % 2) * 0.006, 0));
      add(coping, "stone", 4);
      for (const x of [-L / 2, L / 2]) {
        pillars.add(box(m.masonry, 0.66, 1.8, 0.66, x, 0.9, 0), box(m.rock, 0.8, 0.1, 0.8, x, 1.85, 0));
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.26, 4), m.rock);
        cap.rotation.y = Math.PI / 4; cap.position.set(x, 2.03, 0);
        pillars.add(cap);
      }
      add(pillars, "stone", 6);
    }
  }

  if (id === "porch") {
    // open shed: six posts, two beams and a lean-to roof, 6.75 by 4.9 m, 3.3 m high at the front and 2.1 m at the back
    const W = 6.75, D = 4.9, lo = 2.1, hi = 3.3;
    for (const [x, z] of [[-W / 2, -D / 2], [0, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [0, D / 2], [W / 2, D / 2]] as [number, number][]) {
      add(post(m, z < 0 ? lo : hi, 0.14, x, z), "log");
    }
    add(log(m, W + 0.6, 0.13, 0, lo, -D / 2), "log");
    add(log(m, W + 0.6, 0.13, 0, hi, D / 2), "log");
    const rise = (hi - lo) * (D + 0.8) / D, slope = Math.hypot(D + 0.8, rise), ang = Math.atan2(rise, D + 0.8);
    for (let s = 0; s < 3; s++) {
      const len = (W + 0.8) / 3, x = -(W + 0.8) / 2 + len * (s + 0.5);
      const strip = new THREE.Group();
      const pivot = new THREE.Group();
      pivot.position.set(x, hi + 0.15 + (hi - lo) * 0.4 / D, D / 2 + 0.4);
      pivot.rotation.x = -ang;
      const thatch = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, 0.12, slope), m.leaf);
      thatch.position.z = -slope / 2;
      pivot.add(thatch);
      for (let k = 0; k < 4; k++) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, slope + 0.2, 6), m.wood);
        b.rotation.x = Math.PI / 2;
        b.position.set(-len / 2 + (k + 0.5) * (len / 4), -0.1, -slope / 2);
        pivot.add(b);
      }
      strip.add(pivot);
      add(strip, "branch", 2);
    }
  }

  if (id === "porchAttached") {
    // a porch against a wall: the wall is at −Z. A ledger on the wall at 3 m, three posts at the front at 2.05 m,
    // a lean-to roof between them, a plank deck and a rail on each side; the front stays open
    const W = PORCH.w, D = PORCH.d, hi = 3.0, lo = 2.05, front = D / 2 - 0.2;
    const deck = new THREE.Group();
    for (let k = 0; k < 8; k++) deck.add(box(m.planks, W / 8 - 0.02, 0.08, D, -W / 2 + (k + 0.5) * (W / 8), 0.09 + (k % 2) * 0.004, 0));
    for (const z of [-D / 2 + 0.15, 0, front]) deck.add(log(m, W, 0.07, 0, 0.0, z)); // joists
    add(deck, "log", 3);
    const posts = new THREE.Group();
    for (const x of [-W / 2 + 0.12, 0, W / 2 - 0.12]) {
      if (x !== 0) posts.add(box(m.planks, 0.16, lo + 1.6, 0.16, x, (lo - 1.6) / 2, front)); // they reach down a slope
      if (x !== 0) posts.add(box(m.planks, 0.16, hi + 1.6, 0.16, x, (hi - 1.6) / 2, -D / 2 + 0.1));
    }
    add(posts, "log", 2);
    const beams = new THREE.Group();
    beams.add(box(m.planks, W + 0.3, 0.16, 0.14, 0, hi, -D / 2 + 0.1), box(m.planks, W + 0.3, 0.16, 0.14, 0, lo, front));
    for (const x of [-W / 2 + 0.12, W / 2 - 0.12]) {
      // a brace from each front post up to the beam
      const brace = box(m.planks, 0.6, 0.09, 0.09, x - Math.sign(x) * 0.26, lo - 0.3, front);
      brace.rotation.z = Math.sign(x) * Math.PI / 4;
      beams.add(brace);
    }
    add(beams, "log", 2);
    const run = Math.hypot(D + 0.35, hi - lo + 0.1), ang = Math.atan2(hi - lo, D);
    for (let sct = 0; sct < 2; sct++) {
      const len = (W + 0.5) / 2, x = -(W + 0.5) / 2 + len * (sct + 0.5);
      const strip = new THREE.Group(), pivot = new THREE.Group();
      pivot.position.set(x, hi + 0.16, -D / 2 + 0.05);
      pivot.rotation.x = ang;
      const thatch = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, 0.12, run), m.leaf);
      thatch.position.set(0, 0.07, run / 2);
      pivot.add(thatch);
      for (let k = 0; k < 4; k++) {
        const rafter = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, run, 6), m.wood);
        rafter.rotation.x = Math.PI / 2;
        rafter.position.set(-len / 2 + (k + 0.5) * (len / 4), -0.03, run / 2);
        pivot.add(rafter);
      }
      strip.add(pivot);
      strip.userData.roof = true;
      add(strip, "branch", 3);
    }
    const rails = new THREE.Group(), segs: Segment[] = [];
    for (const x of [-W / 2 + 0.12, W / 2 - 0.12]) {
      rails.add(box(m.planks, 0.07, 0.07, D - 0.4, x, 0.95, -0.05), box(m.planks, 0.06, 0.06, D - 0.4, x, 0.5, -0.05));
      for (let k = 1; k < 6; k++) rails.add(box(m.planks, 0.045, 0.82, 0.045, x, 0.54, -D / 2 + 0.1 + k * ((D - 0.3) / 6)));
      segs.push([x, -D / 2, x, front]);
    }
    add(rails, "log", 1, segs);
  }

  if (id === "cabin" || id==="tileCabin") {
    // log cabin, 6.75 by 8.1 m, door (2.4 m wide, 2.3 m high) towards +Z; four levels of two logs, gables and split shakes
    const { w: W, d: D } = CABIN_HOME, r = 0.17, step = r * 2, door = 2.4;
    for (const segment of cabinBase(m,W,D)) add(segment,"stone");
    const side = (W + 0.6 - door) / 2, edge = door / 2 + side;
    for (let level = 0; level < 4; level++) {
      const back = new THREE.Group(), left = new THREE.Group(), right = new THREE.Group(), frontL = new THREE.Group(), frontR = new THREE.Group();
      // logs along Z sit half a log higher, so the corners interlock
      for (const k of [0, 1]) {
        const row=level*2+k;
        const y=CABIN_FLOOR+r+row*step;
        // Leave real openings through three log courses, including the rear wall.
        if (row>=2 && row<=4) {
          const bw=(W+.6-1.42)/2, sw=(D+.6-1.42)/2;
          for(const sign of [-1,1]){
            back.add(log(m,bw,r,sign*(.71+bw/2),y,-D/2));
            left.add(log(m,sw,r,-W/2,y+r,sign*(.71+sw/2),true));
            right.add(log(m,sw,r,W/2,y+r,sign*(.71+sw/2),true));
          }
          if(row===4){
            back.add(windowFrame(m,0,y-step,-D/2));
            left.add(windowFrame(m,-W/2,y-step+r,0,true));
            right.add(windowFrame(m,W/2,y-step+r,0,true));
          }
        } else {
          back.add(log(m, W + .6, r, 0, y, -D / 2));
          left.add(log(m, D + .6, r, -W / 2, y + r, 0, true));
          right.add(log(m, D + .6, r, W / 2, y + r, 0, true));
        }
        if(row===6) frontL.add(doorFrame(m,D/2,CABIN_FLOOR));
        if (level < 3) {
          frontL.add(log(m, side, r, -(door / 2 + side / 2), y, D / 2));
          frontR.add(log(m, side, r, door / 2 + side / 2, y, D / 2));
        } else frontL.add(log(m, W + 0.6, r, 0, y, D / 2)); // the top level runs over the door
      }
      const first = level === 0;
      // In the room editor the entrance wall is cut down to its base.
      if (!first) frontL.userData.frontWall = frontR.userData.frontWall = true;
      add(back, "log", 1, first ? [-W / 2, -D / 2, W / 2, -D / 2] : undefined);
      add(left, "log", 1, first ? [-W / 2, -D / 2, -W / 2, D / 2] : undefined);
      add(right, "log", 1, first ? [W / 2, -D / 2, W / 2, D / 2] : undefined);
      add(frontL, "log", 1, first ? [-edge, D / 2, -door / 2 - 0.05, D / 2] : undefined);
      if (level < 3) add(frontR, "log", 1, first ? [door / 2 + 0.05, D / 2, edge, D / 2] : undefined);
    }
    const top = CABIN_FLOOR + r + 8 * step, ridge = 2.5, half = W / 2 + 0.55;
    for (const zz of [-D / 2, D / 2]) {
      const gable = new THREE.Group();
      for (let k = 0; ; k++) {
        const y = top + r + k * step;
        const hl = half * (1 - (y + r - top) / ridge) - 0.05;
        if (hl < 0.25) break;
        gable.add(log(m, hl * 2, r, 0, y, zz));
      }
      gable.userData.roof = true;
      add(gable, "log", 2);
    }
    const slope = Math.hypot(half, ridge), ang = Math.atan2(ridge, half);
    for (const sd of [-1, 1]) for (let s = 0; s < 4; s++) {
      const len = (D + 1) / 4;
      add(roofPanel(m, sd, top + ridge, slope, ang, -(D + 1) / 2 + len * (s + 0.5), len, id==="tileCabin"), id==="tileCabin"?"stone":"branch", 2);
    }
  }

  if (id === "house") {
    // stone house, 9.45 by 10.8 m inside walls half a metre thick, 3.2 m high, two windows a side, plank floor
    const { w: W, d: D, lipX, lipZ, depth } = STONE_HOME, t = 0.5, ch = 0.8, door = 2.4, win = 1.75;
    const wall = m.masonry;
    // Retain the four original build stages and their order.
    for (const side of [false, true]) for (const sign of [-1, 1]) {
      const footing = box(wall, side ? 2*lipZ : W + 2*lipX, depth + .1, side ? D : 2*lipZ,
        side ? sign*W/2 : 0, (.1-depth)/2, side ? 0 : sign*D/2);
      footing.name = "Buried footing";
      add(footing, "stone", 2);
    }
    const floor = new THREE.Group();
    floor.add(box(m.planks, W - 0.1, 0.1, D - 0.1, 0, 0.12, 0));
    floor.add(entranceSteps(wall, STONE_HOME));
    add(floor, "log", 4);
    const sideW = (W + t - door) / 2, edge = door / 2 + sideW;
    for (let c = 0; c < 4; c++) {
      const y = ch * c + ch / 2 + 0.15;
      const first = c === 0;
      add(box(wall, W + t * 2, ch, t, 0, y, -D / 2), "stone", 2, first ? [-W / 2, -D / 2, W / 2, -D / 2] : undefined);
      for (const sx of [-1, 1]) {
        // windows on the side walls, on the second and third courses
        if (c === 1 || c === 2) {
          const seg = new THREE.Group();
          const a = (D - win * 2) / 3;
          for (const [z0, len] of [[-D / 2, a], [-D / 2 + a + win, a], [D / 2 - a, a]] as [number, number][]) seg.add(box(wall, t, ch, len, sx * W / 2, y, z0 + len / 2));
          if (c === 2) for(const offset of [-1,1]){
            const winFrame=windowFrame(m,sx*W/2,1.75,offset*(a+win)/2,true);
            winFrame.scale.set(1.23,1.56,1.52);
            seg.add(winFrame);
          }
          add(seg, "stone", 2);
        } else add(box(wall, t, ch, D, sx * W / 2, y, 0), "stone", 2, first ? [sx * W / 2, -D / 2, sx * W / 2, D / 2] : undefined);
      }
      if (c < 3) {
        const left = box(wall, sideW, ch, t, -(door / 2 + sideW / 2), y, D / 2);
        const right = box(wall, sideW, ch, t, door / 2 + sideW / 2, y, D / 2);
        if (!first) left.userData.frontWall = right.userData.frontWall = true;
        add(left, "stone", 2, first ? [-edge, D / 2, -door / 2 - 0.05, D / 2] : undefined);
        add(right, "stone", 2, first ? [door / 2 + 0.05, D / 2, edge, D / 2] : undefined);
      } else {
        const over = new THREE.Group();
        over.userData.frontWall = true;
        over.add(box(wall, W + t * 2, ch, t, 0, y, D / 2));
        over.add(log(m, door + 0.6, 0.14, 0, y - ch / 2 - 0.05, D / 2 + t / 2)); // timber lintel
        const trim=doorFrame(m,D/2,.17);
        trim.scale.set(1,1.15,1.44);
        over.add(trim);
        add(over, "stone", 2);
      }
    }
    const top = ch * 4 + 0.15, ridge = 3.2, half = W / 2 + t + 0.6;
    for (const zz of [-D / 2, D / 2]) {
      const gs = gableStone(wall, W / 2 + t, ridge - 0.15, top, zz, t);
      gs.userData.roof = true;
      add(gs, "stone", 3);
    }
    const beams = new THREE.Group();
    beams.add(log(m, D + 1.6, 0.16, 0, top + ridge - 0.12, 0, true));
    for (const sx of [-1, 1]) beams.add(log(m, D + 1.6, 0.13, sx * (W / 4 + 0.2), top + ridge / 2 - 0.1, 0, true));
    beams.userData.roof = true;
    add(beams, "log", 3);
    const slope = Math.hypot(half, ridge), ang = Math.atan2(ridge, half);
    for (const sd of [-1, 1]) for (let s = 0; s < 4; s++) {
      const len = (D + 1.4) / 4;
      add(roofPanel(m, sd, top + ridge, slope, ang, -(D + 1.4) / 2 + len * (s + 0.5), len, true), "branch", 3);
    }
  }

  /* furniture: built in one or two pieces inside a finished home */
  if (id === "bed") {
    const { frame, bedding } = makeBed(m);
    add(frame, "log", 2);
    add(bedding, "branch", 3);
  }
  if (id === "table" || id === "bench" || id === "shelf") {
    add(countryFurniture(m,id), "log", id==="bench" ? 1 : 2);
  }
  if (id === "campfire") {
    // a wide ring of field stones, a teepee of branches and two logs to sit on
    const ring = new THREE.Group();
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * Math.PI * 2;
      ring.add(stone(m, 0.25, Math.cos(a) * 0.66, 0.15, Math.sin(a) * 0.66, k + 11));
    }
    add(ring, "stone", 6);
    const wood = new THREE.Group();
    for (let k = 0; k < 6; k++) {
      const l2 = log(m, 0.85, 0.05, 0, 0.22, 0);
      l2.rotation.set(0, (k / 6) * Math.PI * 2, 0.75);
      wood.add(l2);
    }
    add(wood, "branch", 4);
    const seats = new THREE.Group();
    seats.add(log(m, 1.5, 0.17, 0, 0.17, 1.55));
    const s3 = log(m, 1.5, 0.17, -1.5, 0.17, 0, true);
    seats.add(s3);
    add(seats, "log", 2);
  }
  if (id === "hearth") {
    const ring = new THREE.Group();
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      ring.add(stone(m, 0.16, Math.cos(a) * 0.45, 0.08, Math.sin(a) * 0.45, k + 3));
    }
    add(ring, "stone", 4);
    const wood = new THREE.Group();
    for (let k = 0; k < 4; k++) {
      const l2 = log(m, 0.6, 0.05, 0, 0.12, 0);
      l2.rotation.set(0, (k / 4) * Math.PI * 2, 0.5);
      wood.add(l2);
    }
    add(wood, "branch", 2);
  }

  if (id === "bridgeWood" || id === "bridgeStone" || id === "wall" || id === "wallMortar" || id === "wallCapped" ||
      id === "fencePlank" || id === "fenceTurned" || id === "fenceBranch") {
    // Each group remains a separate construction/animation step. Keep
    // the adjustable trestles and the masonry foundations independent.
    for (const {obj} of pieces) {
      if (!(obj instanceof THREE.Group) || obj.children.some(o=>o.userData.pier)) continue;
      mergeStatic(obj, Infinity);
    }
  }
  // Snapshot ownership before the site receives shared books, fire or a
  // different staircase. Several pieces may also use the same local buffer.
  g.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.real = mesh.material;
    if (mesh instanceof THREE.InstancedMesh) owned.add(mesh);
    if (!mesh.userData.sharedGeometry) owned.add(mesh.geometry);
  });
  const structure: Structure = { group: g, pieces, dispose() {
    if(id==="field")releaseField(g);
    structure.plan?.dispose();
    delete structure.plan;
    for (const resource of owned) resource.dispose();
    owned.clear();
  } };
  return structure;
}

export function costOf(id: BlueprintId): Record<Material, number> {
  // Generated alongside the menu images by scripts/game-previews.mjs.
  // Tests reconcile every entry with its actual construction pieces.
  return { ...buildCosts[id] };
}

// ghost look: the pieces still to build show as a pale outline; the next one a bit stronger
const ghostMats = {
  ok: new THREE.MeshStandardMaterial({ color: "#cfe8ff", transparent: true, opacity: 0.12, depthWrite: false, roughness: 1 }),
  next: new THREE.MeshStandardMaterial({ color: "#ffe3a3", emissive: "#5a4210", transparent: true, opacity: 0.5, depthWrite: false, roughness: 1 }),
  bad: new THREE.MeshStandardMaterial({ color: "#ff8f7f", transparent: true, opacity: 0.3, depthWrite: false, roughness: 1 }),
};
// Only the unbuilt translucent shell changes colour. Two simultaneous sites
// can stand on very different ground, including when a friend is building.
const snowInk = new THREE.Color("#24638a");
export function shadePlan(s: Structure, snow: number, sun: number) {
  if (!s.plan) return;
  const white = THREE.MathUtils.smoothstep(snow, .25, .84);
  const contrast = white * THREE.MathUtils.smoothstep(sun, .05, .6);
  s.plan.color.lerpColors(ghostMats.ok.color, snowInk, contrast);
  s.plan.opacity = ghostMats.ok.opacity + .11 * contrast;
  // At dusk the snow and the unlit ghost otherwise share the same blue.
  s.plan.emissive.copy(ghostMats.ok.color).multiplyScalar(.20 * (white - contrast));
}

export function showPieces(s: Structure, built: number, look: "site" | "valid" | "invalid", visibleBuilt = built) {
  s.pieces.forEach((p, i) => {
    const isBuilt = i < Math.min(built, visibleBuilt);
    const mat = look === "invalid" ? ghostMats.bad : isBuilt ? null : i === built && look === "site" ? ghostMats.next : (s.plan ??= ghostMats.ok.clone());
    p.obj.traverse((o) => {
      if (o instanceof THREE.PointLight) o.visible = look === "site" && isBuilt;
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.material = mat || (mesh.userData.real as THREE.Material);
      mesh.castShadow = !mat;
      mesh.userData.noAO = !!mat;
    });
  });
}

// Only the current roof borrows translucent materials. Neighbouring
// houses share the original timber and tile materials, never their fade.
export function roofCutaway(s: Structure) {
  const roots = s.pieces.filter(p => p.obj.userData.roof).map(p => p.obj);
  const copies = new Map<THREE.Material, THREE.Material>();
  const panels: { mesh: THREE.Mesh; solid: THREE.Material | THREE.Material[]; fade: THREE.Material | THREE.Material[] }[] = [];
  function copy(m: THREE.Material) {
    let fading = copies.get(m);
    if (!fading) {
      fading = m.clone();
      fading.transparent = true;
      fading.depthWrite = false;
      copies.set(m, fading);
    }
    return fading;
  }
  let previous = -1;
  function set(amount: number) {
    if (previous === amount) return;
    const transition = amount > 0 && amount < 1;
    if (transition && !panels.length) {
      for (const root of roots) root.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return;
        const solid = o.material as THREE.Material | THREE.Material[];
        panels.push({ mesh: o, solid, fade: Array.isArray(solid) ? solid.map(copy) : copy(solid) });
      });
    }
    for (const root of roots) root.visible = amount < 1;
    if (transition) for (const [solid, fade] of copies) fade.opacity = solid.opacity * (1-amount);
    if (transition !== (previous > 0 && previous < 1)) {
      for (const p of panels) p.mesh.material = transition ? p.fade : p.solid;
    }
    previous = amount;
  }
  return { set, dispose() {
    set(0);
    for (const m of copies.values()) m.dispose();
    copies.clear();
    panels.length = 0;
  }};
}
