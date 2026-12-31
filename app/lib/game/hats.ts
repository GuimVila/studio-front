import * as THREE from "three";
import type { Excursion } from "./excursions";

export const hats = [
  { id: "felt", label: "Feltre", zone: "", color: "#486659" },
  { id: "straw", label: "Palla", zone: "fonaments", color: "#ebbd69" },
  { id: "beret", label: "Boina", zone: "mescla", color: "#b75236" },
  { id: "wool", label: "Gorro de llana", zone: "produccio", color: "#46749a" },
  {id:"ranger",label:"Guarda de la vall",zone:"disseny-de-so",color:"#896037"},
  {id:"mariner",label:"Mariner",zone:"gravacio",color:"#287d83"},
] as const;
export type Hat = typeof hats[number]["id"];
export function earnedHats(seen: ReadonlySet<Excursion["zone"]>) {
  return hats.filter(hat => !hat.zone || seen.has(hat.zone));
}

// Radius and height above the character's head landmark. The first rim
// encloses the outer fur shell. The last ring is the antenna eyelet.
type Section = [number, number];
const profiles: Record<Hat, Section[]> = {
  ranger:[[.72,.13],[.94,.16],[1.16,.19],[1.18,.23],[1.12,.24],[.89,.23],[.81,.255],[.79,.335],[.73,.46],[.58,.63],[.37,.7],[.19,.67],[.08,.69]],
  mariner:[[.71,.13],[.813,.16],[.899,.205],[.909,.33],[.846,.38],[.815,.32],[.77,.43],[.674,.534],[.501,.61],[.255,.662],[.08,.67]],
  felt: [
    [.71,.13],[.93,.14],[1.04,.14],[1.06,.16],[1.05,.18],[.88,.18],[.79,.21],
    [.785,.23],[.799,.24],[.79,.27],[.749,.38],[.74,.395],[.728,.39],
    [.697,.47],[.64,.6],[.60,.66],[.55,.69],[.45,.69],[.32,.645],[.17,.65],[.08,.67],
  ],
  straw: [
    [.72,.16],[.88,.15],[1.10,.09],[1.2,.06],[1.22,.075],[1.21,.1],[1.10,.125],[.92,.17],[.8,.22],
    [.804,.24],[.796,.29],[.76,.36],[.736,.37],[.70,.47],[.65,.56],[.56,.64],[.42,.70],[.25,.737],[.08,.75],
  ],
  beret: [
    [.79,.115],[.87,.115],[.882,.134],[.86,.19],[.854,.21],[.91,.236],[.964,.29],
    [.967,.36],[.94,.438],[.86,.516],[.73,.585],[.50,.65],[.31,.68],[.14,.694],[.08,.70],
  ],
  wool: [
    [.80,.08],[.92,.08],[.961,.104],[.961,.14],[.905,.28],[.875,.323],[.845,.333],[.787,.32],
    [.76,.385],[.71,.465],[.65,.55],[.55,.64],[.45,.73],[.32,.798],[.21,.828],[.08,.84],
  ],
};
export function hatRise(kind: Hat) { return profiles[kind].at(-1)![1]; }

export function hatGeometry(kind: Hat) {
  const section = profiles[kind].concat([[.078,hatRise(kind)+.02],[.037,hatRise(kind)+.02],[.034,hatRise(kind)-.02]]);
  const geo = new THREE.LatheGeometry(section.map(([x,y]) => new THREE.Vector2(x,y)),64);
  const position = geo.getAttribute("position");
  const uv = geo.getAttribute("uv");
  for (let i=0;i<position.count;i++) {
    const ring=i%section.length, [r,y]=section[ring]!;
    const a=uv.getX(i)*Math.PI*2;
    const c=Math.cos(a), s=Math.sin(a);
    const brim = kind==="ranger" || kind==="felt" || kind==="straw";
    const lip = Math.max(0, r-.8);
    const offset = kind==="beret" ? .105*r*r : 0;
    const wave = brim ? lip*(.28*s*s - .105*c + .06*Math.sin(3*a)) :
      kind==="beret" ? .075*r*s + .012*r*Math.cos(3*a) : .014*r*Math.cos(a*4);
    // Two shallow pinches on the front of the felt crown.
    const tuck=kind==="felt" && ring>12 && ring<19 ? .082*Math.pow(Math.max(0,c),3)*Math.sin(4*a)**2 : 0;
    position.setXYZ(i, s*(r-tuck)+offset, y+wave, c*(r-tuck));
  }
  geo.computeVertexNormals();
  // Share the lighting normal across the texture seam.
  for(let i=0;i<section.length;i++){
    const n=geo.getAttribute("normal"), j=position.count-section.length+i;
    const v=new THREE.Vector3().fromBufferAttribute(n,i).add(new THREE.Vector3().fromBufferAttribute(n,j)).normalize();
    n.setXYZ(i,v.x,v.y,v.z);
    n.setXYZ(j,v.x,v.y,v.z);
  }
  return geo;
}

const cache = new Map<Hat, THREE.Mesh>();
function material(kind: Hat) {
  const width=512, height=256;
  const data = new Uint8Array(width*height*4);
  const palette = {
    ranger:[0x896037,0x293f2d,0xffcb69], mariner:[0x287d83,0x132e46,0xffedd2],
    felt:[0x486659,0x603322,0xe5b875], straw:[0xe6bc72,0x225661,0xf5db8a],
    beret:[0xb44a2e,0x5b2920,0xe89e61], wool:[0x325574,0x922f36,0xffe6be],
  }[kind];
  const last=profiles[kind].length-1;
  let seed=8;
  for(let y=0;y<height;y++) {
    const row=(y+.5)/height*(last+3);
    const ribbon=kind==="felt" ? row-7.5 : kind==="straw" ? row-8.8 : row-1;
    const band=kind==="beret" ? 3 : kind==="straw" ? 3.15 : 4;
    for(let x=0;x<width;x++) {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      let lum=.91+.18*seed/4294967296;
      let tint=0;
      if (kind==="wool") {
        const stitch=Math.abs((x%16)-8);
        const diamond=Math.abs((x%32)-16)+Math.abs(row-8.5)*7;
        lum+=.095*Math.cos(x*Math.PI/4)+.065*Math.cos((y+stitch)*Math.PI/4);
        if (row<6.2) {
          tint=1;
          lum-=.14*(stitch<2?1:0);
        } else if (row<6.55 || row>10.7 && row<11 || diamond<11 && diamond>6 || diamond<2) tint=2;
      } else if (ribbon>=0 && ribbon<band) {
        tint=1;
        if ((Math.abs(ribbon-.4)<.085 || Math.abs(ribbon-band+.4)<.085) && x%8<5) tint=2;
        if (kind==="felt" && x>43 && x<73 && (x<46 || x>69 || x===58 || Math.abs(ribbon-2)>1.64)) tint=2;
      } else if (kind==="straw") {
        lum+=.08*Math.sin(y*2.7)+.095*Math.cos(x*Math.PI/4+Math.floor(y/3)*Math.PI);
      } else if (row>2 && row<4) lum-=.16;
      if (row>last+.25) tint=2;
      const color=palette[tint]!;
      const index=(y*width+x)*4;
      for(let j=0;j<3;j++) data[index+j]=Math.min(255,((color>>(16-8*j))&255)*lum);
      data[index+3]=255;
    }
  }
  const map=new THREE.DataTexture(data,width,height);
  map.wrapS=THREE.RepeatWrapping;
  map.colorSpace=THREE.SRGBColorSpace;
  map.magFilter=THREE.LinearFilter;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return new THREE.MeshStandardMaterial({map, roughness:.92, side:THREE.DoubleSide});
}

// One draw per visible hat. The palette and mesh are shared with visitors.
export function trailHat(id?: string) {
  const kind=hats.find(hat=>hat.id===id)?.id ?? "felt";
  let model=cache.get(kind);
  if (!model) {
    model=new THREE.Mesh(hatGeometry(kind),material(kind));
    model.name="Trail hat "+kind;
    cache.set(kind,model);
  }
  return { mesh:model.clone(), rise:hatRise(kind) };
}
