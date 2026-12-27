import * as THREE from "three";

/** How the ground looks now: the colour of the leaves under the beeches (by season) and how much snow has settled (0..1). Shared by every material that shows it. */
export const groundLook = { rain: { value: 0 }, contact: { value: new THREE.Vector4(0,0,0,0) }, beechLitter: { value: new THREE.Color(1.3, 0.74, 0.4) }, snowCover: { value: 0 } };
