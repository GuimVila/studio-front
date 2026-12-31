// Planimetric control points read from ICGC Mapa topogràfic 1:250 000
// (WMS, EPSG:4326, extent 2.1335,41.5534,2.8265,41.9516). Generalised
// for the game. Heights are gameplay grades, not a surveyed elevation model.
// Bigues pools and Fogars junction checked against Diba's heritage inventory.
// Sils wetland anchored at 41°48'08.8"N, 2°44'29"E (Fundació Catalunya La Pedrera).
export const geo = (lat: number, lon: number): [number, number] =>
  [Math.round((lon - 2.48) * 3752), Math.round((41.7525 - lat) * 5022)];

export type Fix = [number, number, number];
export const sils = geo(41.80244, 2.74139);
export const tenes = geo(41.70767, 2.18988);
export const fogars = geo(41.7415, 2.67587);

// East of Hostalric the river passes Fogars and turns south towards
// Tordera, Palafolls and the sea between Malgrat and Blanes.
export const lowerTordera: Fix[] = [
  [537,111,76],[575,95,67],[612,54,60],[673,51,54],[...fogars,49],
  [802,34,41],[834,57,36],[836,140,26],[869,218,19],[925,249,14],
  [912,331,11],[946,407,9],[1020,446,7.5],[1095,480,7],[1140,518,7],
];
export const arbucies: Fix[] = [
  [-60,-345,900],[35,-340,585],[120,-324,344],[203,-249,242],
  [280,-137,181],[367,-91,135],[436,-21,115],[514,27,90],[572,94,69],
];
export const santaColoma: Fix[] = [
  [220,-627,840],[313,-570,647],[430,-544,405],[531,-565,280],
  [616,-542,197],[695,-507,148],[725,-456,126],[803,-402,107],
  [848,-356,95],[893,-301,87],[871,-237,79],[807,-195,72],
  [727,-103,63],[707,-43,58],[...fogars,50],
];
export const silsDrain: Fix[] = [
  [1280,-458,152],[1202,-417,133],[1114,-331,102],[1033,-280,85],
  [...sils,85],[934,-240,85],[871,-237,80],
];
// The Tenes and Congost flow south, not west across the divide.
// Their downstream junctions are outside the playable rectangle.
export const upperTenes: Fix[] = [
  [-1217,-265,819],[-1249,-162,735],[-1196,-51,624],[-1142,110,475],
  [-1101,193,338],[...tenes,338],[-1075,258,338],[-1033,312,268],
  [-979,412,221],[-931,516,173],[-905,668,142],[-945,840,103],[-987,1012,78],
];
export const congost: Fix[] = [
  [-885,-595,720],[-926,-432,615],[-956,-225,495],[-883,-116,406],
  [-858,5,346],[-778,71,302],[-762,175,268],[-715,266,233],
  [-757,396,191],[-807,563,153],[-784,702,129],[-856,901,99],[-889,1012,81],
];
export const mogent: Fix[] = [
  [200,480,330],[120,600,250],[-20,700,200],[-200,760,170],
  [-420,800,150],[-543,825,139],[-620,904,122],[-733,1012,90],
];

// Positive offshore. The analytic shoreline is also used on both maps.
export const seaLevel = .02;
export function coast(x: number) {
  return 518 - .54*(x-1140) + 10*Math.sin((x-1140)/58) + 5*Math.sin((x-1140)/19);
}
export function coastalHeight(x:number,z:number,y:number) {
  if (x<140 || z<360) return y;
  const d=z-coast(x);
  if (d < -42) return y;
  const t=Math.min(1,(d+42)/42);
  const beach=seaLevel-Math.min(4,d*.16);
  // A low river bed must continue through the beach to open water.
  return Math.min(y, y+(beach-y)*t*t*(3-2*t));
}
