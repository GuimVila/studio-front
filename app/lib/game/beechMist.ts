import * as T from "three";

export type Puff = {
  x: number;
  y: number;
  z: number;
  size: number;
  phase: number;
};

// The camera always sees the same face of each mist card. Store a centre
// and two UV coordinates at each corner and expand it in view space.
// Bucket locally so the renderer can still reject whole regions behind it.
export function beechMist(texture: T.Texture, puffs: Puff[]) {
  const group = new T.Group();
  group.name = "Beech mist";
  const time = { value: 0 };
  const mat = new T.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
  });
  mat.customProgramCacheKey = () => "beech-mist-1";
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uMistTime = time;
    shader.vertexShader =
      `
      uniform float uMistTime;
      attribute vec2 mistCard;
      varying float mistFade;
    ` +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        `
      vec3 drift = vec3(6.0*sin(.05*uMistTime+mistCard.y),
                         .6*sin(.13*uMistTime+mistCard.y),
                        6.0*cos(.04*uMistTime+mistCard.y));
      vec3 centre = transformed + drift;
      vec4 mvPosition = modelViewMatrix * vec4(centre, 1.);
      mistFade = smoothstep(9., 30., length(cameraPosition.xz - centre.xz));
      if (mistFade > 0.) mvPosition.xy += (uv - .5) * vec2(1.,.42) * mistCard.x;
      gl_Position = projectionMatrix * mvPosition;
    `,
      );
    shader.fragmentShader =
      "varying float mistFade;\n" +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        "#include <map_fragment>\n diffuseColor.a *= mistFade;",
      );
  };
  const cells = new Map<string, Puff[]>();
  for (const p of puffs) {
    const cell = Math.floor(p.x / 72) + ":" + Math.floor(p.z / 72);
    if (!cells.has(cell)) cells.set(cell, []);
    cells.get(cell)!.push(p);
  }
  for (const batch of cells.values()) {
    const g = new T.BufferGeometry();
    const positions: number[] = [],
      uv: number[] = [],
      cards: number[] = [],
      indices: number[] = [];
    let extra = 0;
    for (const { x, y, z, phase, size } of batch) {
      const offset = positions.length / 3;
      for (let j = 0; j < 4; j++) {
        positions.push(x, y, z);
        cards.push(size, phase);
      }
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      indices.push(
        offset,
        offset + 1,
        offset + 2,
        offset,
        offset + 2,
        offset + 3,
      );
      extra = Math.max(
        extra,
        Math.hypot(size * 0.5, size * 0.21) + Math.hypot(6, 0.6, 6),
      );
    }
    g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.setAttribute("mistCard", new T.Float32BufferAttribute(cards, 2));
    g.setIndex(indices);
    g.computeBoundingSphere();
    g.boundingSphere!.radius += extra;
    const mesh = new T.Mesh(g, mat);
    mesh.userData.noAO = true;
    group.add(mesh);
  }
  function update(t: number, sun: number) {
    time.value = t;
    mat.opacity = 0.13 + 0.15 * sun;
    mat.color.setRGB(0.55 + 0.4 * sun, 0.58 + 0.4 * sun, 0.62 + 0.37 * sun);
  }
  return { group, update };
}
