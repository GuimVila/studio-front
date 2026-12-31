// One upright card turns around the trunk. Eight views span a half
// turn. The opposite directions reuse each view with its U axis reversed.
import * as THREE from "three";

function farTreeShape(branches: THREE.BufferGeometry, crown: THREE.BufferGeometry) {
  let radius2 = 0,
    bottom = Infinity,
    top = -Infinity;
  for (const mesh of [branches, crown]) {
    const pos = mesh.getAttribute("position");
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i);
      radius2 = Math.max(radius2, x * x + z * z);
      bottom = Math.min(bottom, y);
      top = Math.max(top, y);
    }
  }
  const halfWidth = Math.sqrt(radius2),
    halfHeight = (top - bottom) * 0.5;
  return { halfWidth, halfHeight, centre: (top + bottom) * 0.5 };
}

// Leave transparent gutters between cells so the mip chain can be
// filtered across the distant ridgeline without importing the next trunk.
const padding = 1.125;
const columns = 4;
const rows = 2;
const views = columns * rows;

export function treeSheet(branches: THREE.Mesh, crown: THREE.Mesh, scale: number) {
  const shape = farTreeShape(branches.geometry, crown.geometry);
  const x = shape.halfWidth * padding,
    y = shape.halfHeight * padding;
  const camera = new THREE.OrthographicCamera(-columns * x, columns * x, rows * y, -rows * y, -500, 500);
  camera.position.set(0, 0, 100);
  const scene = new THREE.Scene();
  // Draw all directions in one pass so there is only one multisample
  // resolve and mipmap chain. Tree geometry and materials stay shared.
  for (let i = 0; i < views; i++) {
    for (const source of [branches, crown]) {
      const view = new THREE.Mesh(source.geometry, source.material);
      view.rotation.y = (-i * Math.PI) / views;
      const column = i % columns,
        row = Math.floor(i / columns);
      view.position.set((2 * column + 1 - columns) * x, (2 * row + 1 - rows) * y - shape.centre, 0);
      scene.add(view);
    }
  }
  const plane = new THREE.PlaneGeometry(2 * shape.halfWidth * scale, 2 * shape.halfHeight * scale).translate(
    0,
    shape.centre * scale,
    0,
  );
  // Keep the 256-pixel width of a single view. Match its height to
  // the species and align adjacent cells through four downsample levels.
  const width = columns * 256;
  const height = rows * Math.max(128, Math.min(512, Math.ceil((16 * y) / x) * 16));
  return { scene, camera, plane, width, height };
}

export function faceTree(shader: THREE.WebGLProgramParametersWithUniforms) {
  const both = "varying vec4 vTreeUv; varying float vTurn;";
  shader.vertexShader = shader.vertexShader
    .replace(
      "#include <common>",
      `#include <common>
${both}
vec2 treeUv(float k,vec2 coord) {
  float side=mod(k,${2 * views}.);
  if(side>=${views}.) coord.x=1.-coord.x;
  vec2 cell=vec2(mod(side,${columns}.),floor(mod(side,${views}.)/${columns}.));
  return (cell+.5+(coord-.5)/${padding})/vec2(${columns}.,${rows}.);
}`,
    )
    .replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
#ifdef USE_INSTANCING
  mat4 treeWorld=modelMatrix*instanceMatrix;
  // The forest uses uniform scale, so its transpose takes directions
  // back to local axes up to a common length.
  vec2 localEye=((cameraPosition-treeWorld[3].xyz)*mat3(treeWorld)).xz;
  vec2 toward=dot(localEye,localEye)>1.e-8 ? normalize(localEye) : vec2(0.,1.);
  transformed.xz=vec2(toward.y,-toward.x)*position.x;
  float turn=atan(toward.x,toward.y+1.e-7)*${views / Math.PI};
  float k=floor(turn);
  vTurn=smoothstep(.15,.85,turn-k);
  vTreeUv=vec4(treeUv(k,uv),treeUv(k+1.,uv));
#else
  vTreeUv=treeUv(0.,uv).xyxy;
  vTurn=0.;
#endif`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\n" + both)
    .replace(
      "#include <alphatest_fragment>",
      `
      // The photograph already contains pixel coverage. A second edge
      // test on the blended views thickens branches between bearings.
      if (diffuseColor.a < alphaTest) discard;
      diffuseColor.a = smoothstep(.08,.94,diffuseColor.a);
    `,
    )
    .replace(
      "#include <map_fragment>",
      `
      // Mix before unpremultiplying so a half-covered branch keeps its colour.
      vec4 sampleA=texture2D(map,vTreeUv.xy);
      vec4 sampleB=texture2D(map,vTreeUv.zw);
      vec4 view=mix(sampleA,sampleB,vTurn);
      diffuseColor*=view;
      diffuseColor.rgb/=clamp(view.a,.3,1.);`,
    );
}
