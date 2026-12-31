import { landscapeLights, landscapeShadows } from "./surfaceLight";
import * as THREE from "three";

const sunView = { value: new THREE.Vector3(0, 1, 0) }, through = { value: 0 }; // where the sun is, seen from the camera, and how strongly it shines through a leaf
/** Leaves between you and the sun light up. Called every frame with the sun direction in camera space. */
export function backlightPlants(dirInView: THREE.Vector3, strength: number) { sunView.value.copy(dirInView); through.value = strength; }
const lift = { value: 3 }; // how much sky reaches the shade; follows the time of day
const picture = new THREE.Color("#e6e6e6"), PICTURE_NIGHT = new THREE.Color("#2c3a56"), PICTURE_DUSK = new THREE.Color("#b98a78"), PICTURE_DAY = new THREE.Color("#e6e6e6");

/** Far trees are pictures that carry their own light, so their brightness has to follow the sky too. */
export const farTreeColor = picture;

export function lightPlants(day: number, dusk: number) {
  lift.value = 2.4 - 1.0 * day; // by day the shade under the leaves stays dark: that is what gives a wood its depth
  picture.copy(PICTURE_NIGHT).lerp(PICTURE_DAY, Math.max(day, dusk * 0.4)).lerp(PICTURE_DUSK, dusk * 0.45);
}

/** Runs `draw` with the light of full day: the pictures of the far trees must not depend on the hour. */
export function inDaylight(draw: () => void) {
  // The player's angle to the sun must not get baked into the texture.
  const now = lift.value, transmission = through.value, direction = sunView.value.clone();
  lift.value = 3;
  through.value = .4; // diffuse daylight, without a direct view into the sun
  sunView.value.set(0, 1, 0);
  try { draw(); }
  finally {
    lift.value = now;
    through.value = transmission;
    sunView.value.copy(direction);
  }
}

/** `grey` > 0 takes some of the colour out: the leaf pictures are greener than any real leaf. */
export function lightPlant(material: THREE.MeshPhongMaterial | THREE.MeshStandardMaterial, { leaf = false, grey = 0 } = {}) {
  // Only legacy shrubs need the substitute skylight. Standard
  // materials already integrate the scene's environment.
  const phong = material instanceof THREE.MeshPhongMaterial;
  if (phong) {
    material.shininess = 0;
    material.specular.set(0x000000);
  }
  const before = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = (shader: THREE.WebGLProgramParametersWithUniforms, renderer: THREE.WebGLRenderer) => {
    before(shader, renderer);
    shader.uniforms.skyLift = lift;
    shader.uniforms.sunView = sunView;
    shader.uniforms.sunThrough = through;
    let f = "uniform float skyLift;\nuniform vec3 sunView;\nuniform float sunThrough;\n" + shader.fragmentShader;
    if (leaf) f = f.replace("#include <opaque_fragment>", "outgoingLight += diffuseColor.rgb * (0.072 + vec3(1.7, 1.4, 0.46) * pow(max(dot(-normalize(vViewPosition), sunView), 0.0), 2.5)) * sunThrough;\n#include <opaque_fragment>");
    // both faces of a leaf take the light of the crown
    if (leaf) f = f.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n  normal = normalize(vNormal);");
    f = f.replace("#include <color_fragment>", `#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))) * vec3(1.06, 1.0, 0.72), ${grey.toFixed(2)});`);
    if (phong) f = f.replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n  reflectedLight.indirectDiffuse *= skyLift;");
    shader.fragmentShader = f
      .replace("#include <lights_fragment_begin>", landscapeLights)
      .replace("#include <shadowmap_pars_fragment>", landscapeShadows);
  };
  const key = material.customProgramCacheKey.bind(material);
  material.customProgramCacheKey = () => `${key()}-plant-${leaf}-${grey}`;
  material.needsUpdate = true;
}

/** A leaf card lit on its own turns black from behind: the whole crown is lit as one round mass. */
export function roundCrown(geometry: THREE.BufferGeometry) {
  const p = geometry.attributes.position as THREE.BufferAttribute, n = geometry.attributes.normal as THREE.BufferAttribute;
  geometry.computeBoundingBox();
  const middle = geometry.boundingBox!.getCenter(new THREE.Vector3()), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).sub(middle).normalize();
    v.y += 0.45;
    v.normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  n.needsUpdate = true;
}

// Feather the sample coverage, not the plant's local vertex positions.
// This also works for passes without multisampling and preserves opaque depth.
export function fadePlantEdge(material:THREE.Material, band:THREE.Vector3) {
  const prior=material.onBeforeCompile.bind(material);
  const key=material.customProgramCacheKey();
  material.onBeforeCompile=(sh,r)=>{
    prior(sh,r);
    sh.uniforms.uPlantEdge={value:band};
    sh.vertexShader=sh.vertexShader.replace("#include <common>",`#include <common>
      varying float vPlantFade; uniform vec3 uPlantEdge;`)
      .replace(/void main\s*\(\s*\)\s*\{/, `void main() {
        float gap=uPlantEdge.z-distance(instanceMatrix[3].xz,uPlantEdge.xy);
        vPlantFade=smoothstep(1.7,max(1.71,min(10.,uPlantEdge.z*.55)),gap);`);
    sh.fragmentShader=sh.fragmentShader.replace("#include <common>",`#include <common>
      varying float vPlantFade;`)
      .replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>
        if (vPlantFade<1. && vPlantFade<=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))) discard;`);
  };
  material.customProgramCacheKey=()=>key+"-plant-edge";
}
