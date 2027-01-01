import type { Excursion } from "./excursions";

type Zone = Excursion["zone"];
type Palette = readonly [string,string,string,string];
export type Textile = { id: string; label: string; palette: Palette; rows: string[]; sample: string };
export const weaveWidth = 24, weaveHeight = 12;

// One repeat. The same stitch chart is used for the knitted mesh and
// the little swatch in the wardrobe. Neither triggers a network request.
function textile(id:string, label:string, palette:Palette, stitch:(x:number,y:number)=>number): Textile {
  const paths=["","","",""];
  const rows=Array.from({ length:weaveHeight },(_,y)=>{
    let row="";
    for(let x=0;x<weaveWidth;x++) {
      const c=stitch(x,y);
      row+=c;
      if (c) paths[c]+="M"+x+" "+y+"h1v1h-1Z";
    }
    return row;
  });
  const tile=paths.map((d,i)=>d?'<path fill="'+palette[i]+'" d="'+d+'"/>':'').join("");
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="72" height="36" viewBox="0 0 24 12" shape-rendering="crispEdges"><rect width="24" height="12" fill="'+palette[0]+'"/>'+tile+'</svg>';
  return {id,label,palette,rows,sample:"data:image/svg+xml,"+encodeURIComponent(svg)};
}

export const classic=textile("classic","Bufanda de ratlles",["#b53021","#ffebc9","#b53021","#ffebc9"],x=>x%8<2?1:0);
const hill=(x:number)=>Math.abs((x+120)%12-6);
const border=(y:number)=>Math.min(y,11-y);
const fleck=(x:number,y:number)=>((19*x+17*y+3*x*y)%37)<2;
export const textiles:Record<Zone,Textile>={
  fonaments:textile("river","Tordera",["#104d65","#42a6aa","#f5efd0","#d69244"],(x,y)=>{
    const z=y-3-Math.round(1.7*Math.sin(Math.PI*x/6));
    if(border(y)===0) return 3;
    return z===1||z===5 ? 2 : z===2||z===4||z===6 ? 1:0;
  }),
  "disseny-de-so":textile("wind","Rosa dels vents",["#163d3c","#e89a54","#ffe1a3","#438983"],(x,y)=>{
    const r=hill(x),v=6-y,d=r+Math.abs(v);
    if(border(y)===0)return 1;
    if(r===0 || v===0) return d<4 ? 2:3;
    return d===4 ? 1 : d<4 ? 3 : 0;
  }),
  mescla:textile("beech","Fulles de faig",["#521f25","#bd4733","#ffc675","#94a255"],(x,y)=>{
    const u=x%8, v=x%16<8 ? y : 11-y;
    if (border(y)===0) return 2;
    if (u===7 || v<2 || v>9 || (u-3)**2+(v-5)**2>13) return 0;
    return u===v-2 ? 2 : x%16<8 ? 1 : 3;
  }),
  edicio:textile("pass","Carenes",["#162944","#5e7b9b","#e3daca","#ec714b"],(x,y)=>{
    const d=y-hill(x);
    return y===11 ? 3 : d===1||d===4 ? 2 : d>4 ? 1 : d===0 ? 3 : 0;
  }),
  "llenguatge-musical":textile("glow","Cuques de llum",["#2b2144","#9d62a6","#fee86e","#fff1ca"],(x,y)=>{
    const d=Math.abs(y-(x<12?4:7))+hill(x);
    return !d ? 3 : d===1 ? 2 : border(y)===0 ? 1 : fleck(x,y) ? 2 : 0;
  }),
  harmonia:textile("pool","Gorg de ponent",["#272f5d","#40768e","#88dcc8","#f4e3ba"],(x,y)=>{
    const v=Math.floor(Math.sin(x*Math.PI/12)*1.5+y);
    return v>=3&&v<=8 ? [1,2,3,3,2,1][v-3]! : v===1 || v===10 ? 2 : 0;
  }),
  gravacio:textile("torrent","Tritó",["#203437","#92a768","#ef7d38","#f6d692"],(x,y)=>{
    if (border(y)===0) return 1;
    const d=Math.abs(y-6-Math.round(Math.sin(x*Math.PI/6)*2));
    return !d ? 2 : d===1 ? 3 : fleck(x,y) ? 1:0;
  }),
  produccio:textile("rail","Via del nord",["#601e25","#21343c","#c58452","#ffdfab"],(x,y)=>{
    const u=x%8;
    return u===1||border(y)===2 ? 3 : u===0||border(y)===3 ? 2 : u>4 || border(y)<2 ? 1 : 0;
  }),
};

export const linen=textile("linen","Lli de ribera",["#ede3c3","#427685","#233f59","#ba7926"],(x,y)=>{
  const d=Math.abs(x%12-6)+Math.abs(y-6);
  return y===1||y===11?2:d===4?1:d<=1?3:0;
});

export function fabric(zone?:string) {
  if(zone===linen.id) return linen;
  return typeof zone==="string" && Object.hasOwn(textiles,zone) ? textiles[zone as Zone] : classic;
}
