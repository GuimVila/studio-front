// Authored short sections of a fictional network. Alignments follow a
// contour, leaving the stream beds, the paths to buildings and the villages
// intact. Heading is measured in 7.5-degree steps from south.
const sites: [string,number,number,number][] = [
  ["fonaments",-26,238,13],
  ["llenguatge-musical",-42,353,10],
  ["harmonia",-215,311,8],
  ["produccio",87,151,1],
  ["gravacio",95,-34,23],
  ["edicio",293,-6,4],
  ["mescla",114,-214,22],
  ["disseny-de-so",-327,-1,1],
  ["outer-0",1037,367,2],
  ["outer-1",-255,686,6],
  ["outer-2",-960,47,18],
  ["outer-3",194,-805,10],
];
export const lines = sites.map(([zone,x,z,k])=>{
  const dir=k*Math.PI/24, sx=Math.sin(dir), sz=Math.cos(dir);
  return {zone,x,z,dir,sx,sz,
    across:(px:number,pz:number)=>(px-x)*sz-(pz-z)*sx,
    along:(px:number,pz:number)=>(px-x)*sx+(pz-z)*sz,
    point:(u:number,v:number):[number,number]=>[x+u*sz+v*sx,z-u*sx+v*sz],
  };
});
export type Line = typeof lines[number];
const sector = (x:number,z:number)=>Math.floor(x/32)*256+Math.floor(z/32);
const nearby = new Map<number,Line[]>();
for (const line of lines) {
  for(let i=-3;i<=3;i++) for(let j=-3;j<=3;j++) {
    const key=sector(line.x+i*32,line.z+j*32);
    if(!nearby.has(key)) nearby.set(key,[]);
    nearby.get(key)!.push(line);
  }
}
function blend(a:number,b:number,x:number) {
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
}
export function lineAt(x:number,z:number) {
  const list=nearby.get(sector(x,z));
  if(!list) return;
  for(const l of list) if(Math.abs(l.across(x,z)-.6)<13 && Math.abs(l.along(x,z))<68) return l;
}
export function railGrade(l:Line,x:number,z:number,ground:number,level:number) {
  const u=l.across(x,z),v=Math.abs(l.along(x,z));
  const across=Math.abs(u-.6);
  const apron = Math.max(0,1-blend(11,17,v));
  const halfWidth=4.2+(u<0?2.45*apron:0);
  const bed=1-blend(halfWidth,halfWidth+5.25,across);
  const cut = ground+(level-ground)*bed*(1-blend(53,63,v));
  // Gather the ground around and over the stone vaults. Keep their mouths
  // open, with a shallower slope on the back of the cut.
  if (v<=37) return cut;
  const depth=blend(37+12*(1-blend(2.4,4.9,across)),54,v);
  const crest=7.65+.38*Math.sin(x*.61+z*.14)+.39*Math.cos(x*.17-z*.27);
  const mound=depth*(1-blend(3.35,12.8,across))*(1-blend(58,67.9,v));
  return cut+mound*(crest+.14+Math.max(0,level-cut));
}
export function railwayClearing(x:number,z:number) {
  const l=lineAt(x,z);
  if (!l) return false;
  const u=l.across(x,z), v=Math.abs(l.along(x,z));
  return v<58 && (Math.abs(u-.6)<(v>40?3.4:2.08) || (v<9 && u>-4 && u<0));
}
export function platformFloor(x:number,z:number,level:(x:number,z:number)=>number) {
  const l=lineAt(x,z);
  if(!l) return -Infinity;
  const u=l.across(x,z),v=Math.abs(l.along(x,z));
  if(u< -3.72 || u>-.77 || v>8.85) return -Infinity;
  return level(l.x,l.z)+(v<=8?.5:v<=8.4?.338:.166);
}

// Keep the train's swept volume clear, including the raised passenger
// platform. Move existing trees instead of removing instances from saves.
export function besideRail(l:Line,x:number,z:number,margin:number) {
  const u = l.across(x,z)-.6, v = l.along(x,z);
  const platform= Math.abs(v)<14 && u<0;
  const edge = (platform ? 9.18 : Math.abs(v)>39 ? 4.6 : 2.45)+margin;
  if (Math.abs(u)>=edge || Math.abs(v)>59+margin) return;
  return l.point(.6+Math.sign(u||1)*(edge+.23+Math.abs(u)*.7),v);
}

// The sculpted mound only covers the far end of each gallery. The stone
// arch itself also supports a walker, including over the open approach.
// Train carriages use their own level below this surface.
export const vault = { start: 42, length: 16, centre: .6, spring: 3.33, radius: 3.26 };
export function vaultFloor(x:number,z:number,level:(x:number,z:number)=>number) {
  const l = lineAt(x,z);
  if (!l) return -Infinity;
  const v = Math.abs(l.along(x,z)), u = Math.abs(l.across(x,z)-vault.centre);
  if (v < vault.start || v > vault.start+vault.length || u > vault.radius) return -Infinity;
  return level(l.x,l.z) + Math.max(4.19, vault.spring + Math.sqrt(vault.radius**2-u*u));
}
