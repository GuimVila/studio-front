import { rim } from "./windTerrace";
import { sils, tenes } from "./hydrography";
// Optional field trips, one per topic. Locations are independent of article
// release dates and of the settlement anchors used by saved games.
export const excursions = [
  { zone:"fonaments", name:"El revolt del riu", x:170, z:231, story:"Segueix la riba des del molí i busca el revolt del riu.", kit:[6,0,0] },
  { zone:"disseny-de-so", name:"El mirador del salt", x:-547, z:232, story:"Puja pel sender del nord del salt. A peu també pots grimpar per la roca.", kit:[0,6,2] },
  { zone:"mescla", name:"La fageda de la boira", x:480, z:-360, story:"Endinsa’t a la fageda fins que la boira envolti el sender.", kit:[0,0,4] },
  { zone:"edicio", name:"L’arc de pedra", x:470, z:360, story:"Busca el pas entre les agulles de roca que s’alcen a llevant.", kit:[0,10,0] },
  { zone:"llenguatge-musical", name:"La clariana de les cuques de llum", x:-470, z:400, story:"Ves a la clariana del sud. De nit hi veuràs les cuques de llum.", kit:[8,3,0] },
  { zone:"harmonia", name:"El gorg de ponent", x:tenes[0]+25, z:tenes[1]-5, story:"Ressegueix el torrent fins al gorg.", kit:[0,5,3] },
  { zone:"gravacio", name:"El torrent del nord-est", x:sils[0]+26, z:sils[1]-28, story:"Busca el punt on el torrent surt del bosc i alimenta l’estany.", kit:[6,0,3] },
  { zone:"produccio", name:"La via del nord", x:220, z:-760, story:"Explora les carenes del nord fins a la parada del tren.", kit:[4,4,2] },
] as const;
export type Excursion = typeof excursions[number];
export function supplies({kit}: Excursion) {
  return kit.map((count,i)=>count ? count + " " + ["branques","pedres","troncs"][i] : "").filter(Boolean).join(" · ");
}
export function explored(value: unknown) {
  return new Set(excursions.filter(t=>Array.isArray(value) && value.includes(t.zone)).map(t=>t.zone));
}
export function arrive(seen: ReturnType<typeof explored>, x:number, z:number, y?:number) {
  // The actual rail is beyond the original approach circle. A player
  // reaching it from the east earns the same reward, just once.
  return excursions.find(t=>!seen.has(t.zone) && (
    (t.x-x)**2 + (t.z-z)**2 <= 15**2 ||
    (t.zone==="disseny-de-so" && y!==undefined && Math.abs(y-rim.y)<1.8 &&
      Math.abs(x-rim.x)<4 && Math.abs(z-rim.z)<2.5)
  ));
}
