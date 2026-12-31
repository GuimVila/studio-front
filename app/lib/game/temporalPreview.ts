// Dev-only experiment. The world is reconstructed in display space. Actors
// with deforming meshes are rasterised once, in a smaller native MSAA view.
// No previous-frame actor colour is needed for the final composite.
import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import type { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { VegetationMotion } from "./vegetationMotion";
import { TemporalResolve } from "./temporalResolve";

type Animals = readonly { a: { group: THREE.Group } }[];
const ACTORS = 29; // 30 is the forest shadow layer.
const coverage = [.43,.68,.18,.81,.56,.31,.93,.06];
const plane = `
  varying vec2 coord;
  void main() { coord=uv; gl_Position=vec4(position.xy,0.,1.); }
`;
const cropped = `
  uniform vec4 region;
  vec4 windowPosition(vec2 uv) { return vec4(2.*(region.xy+uv*region.zw)-1.,0.,1.); }
`;

export class TemporalPreview extends RenderPass {
  private view: THREE.PerspectiveCamera;
  private hero: () => THREE.Group | undefined;
  private fauna: Animals;
  private focus = new THREE.PerspectiveCamera();
  private actors = new THREE.Scene();
  private native = new THREE.WebGLRenderTarget(1,1,{
    type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1,1,THREE.UnsignedIntType),
  });
  private region = { value: new THREE.Vector4() };
  private shift = { value: new THREE.Vector2() };
  private worldDepth = { value: null as THREE.DepthTexture | null };
  private size = new THREE.Vector2();
  private crop = new THREE.Matrix4();
  private bounds = new THREE.Box2();
  private projected = new THREE.Vector3();
  private point = new THREE.Vector2();
  private masks = new Map<THREE.Object3D,number>();
  private motion = new VegetationMotion();
  private resolve = new TemporalResolve();
  private overlay = new OutputPass();
  private cutoff = { value: -1 };
  private mipBias = { value: 0 };
  private modified = new Map<THREE.Material, () => void>();
  private frame = 0;
  private oversized = 0;
  active = false;
  samples: 0 | 4 = 0;

  // Seed the actor depth attachment with the world in this exact window.
  // Drawing this as the first opaque mesh avoids a second MSAA resolve.
  private seed = new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    uniforms: { region: this.region, shift: this.shift, worldZ: this.worldDepth },
    vertexShader: plane, depthFunc: THREE.AlwaysDepth,
    fragmentShader: `
      varying vec2 coord;
      uniform vec4 region;
      uniform vec2 shift;
      uniform highp sampler2D worldZ;
      void main() {
        gl_FragDepth=texture2D(worldZ,region.xy+coord*region.zw-shift).r;
        gl_FragColor=vec4(0.);
      }`,
  }));

  // Make the solid body and lamp visible to contact shading, bloom and
  // scattering before the world is graded. Leave the fine hair to the overlay.
  private stamp = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: {
      region: this.region, shift: this.shift,
      nativeColor: { value: this.native.texture }, nativeZ: { value: this.native.depthTexture },
    },
    vertexShader: cropped + `
      uniform vec2 shift;
      varying vec2 coord;
      void main() { coord=uv; gl_Position=windowPosition(uv); gl_Position.xy-=2.*shift; }`,
    fragmentShader: `
      varying vec2 coord;
      uniform sampler2D nativeColor;
      uniform highp sampler2D nativeZ;
      void main() {
        if(any(greaterThan(coord,vec2(1.)))) discard;
        vec4 c=texture2D(nativeColor,coord);
        if(c.a<.98) discard;
        gl_FragDepth=texture2D(nativeZ,coord).r;
        gl_FragColor=vec4(c.rgb/c.a,1.);
      }`,
  }));

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, hero: () => THREE.Group | undefined, fauna: Animals) {
    super(scene,camera);
    this.view = camera;
    this.hero = hero;
    this.fauna = fauna;
    this.actors.matrixWorldAutoUpdate = false;
    this.seed.frustumCulled = false;
    this.seed.renderOrder = -Infinity;
    this.focus.layers.enable(ACTORS);
  }

  init(output: OutputPass) {
    const m = this.overlay.material;
    Object.assign(this.overlay.uniforms, output.uniforms, {
      tDiffuse: { value: this.native.texture }, tSceneZ: { value: this.native.depthTexture },
      uPixel: { value: new THREE.Vector2() }, uFocal: { value: 1 }, region: this.region,
    });
    this.overlay.renderToScreen = true;
    m.depthWrite = m.depthTest = false;
    m.transparent = true;
    m.vertexShader = m.vertexShader.replace("void main()", cropped+"\nvoid main()")
      .replace(/gl_Position\s*=.*?;/, "gl_Position=windowPosition(uv);");
    m.fragmentShader = output.material.fragmentShader
      .replace(/void main\(\)\s*\{/, `uniform vec4 region;
        void main() {
          if(any(greaterThan(vUv,vec2(1.)))) discard;
          vec2 total=region.xy+vUv*region.zw;`)
      .replace("float path = 0.;", `
        float coverage=gl_FragColor.a;
        if(coverage<=.001) discard;
        gl_FragColor.rgb/=coverage;
        float path = 0.;`)
      .replace("uBloom, vUv","uBloom, total").replace("uScattering, vUv","uScattering, total")
      .replace("distance(vUv,","distance(total,").replace("vec3(0.0)), 1.0);","vec3(0.0)), coverage);");
  }

  // A single-sample surface has no intermediate alpha-to-coverage levels.
  // Vary the coverage threshold with the projection samples on the main pass
  // only. Other views (including the river) retain the original leaf shader.
  private adaptVegetation(m: THREE.Material) {
    if (this.modified.has(m)) return;
    const compile = m.onBeforeCompile, key = m.customProgramCacheKey;
    const meadow = m instanceof THREE.MeshLambertMaterial && key.call(m).startsWith("meadow-");
    if (!m.alphaToCoverage && !meadow) return;
    this.modified.set(m, () => { m.onBeforeCompile = compile; m.customProgramCacheKey = key; m.needsUpdate = true; });
    m.customProgramCacheKey = () => key.call(m)+"-temporal-leaf";
    m.onBeforeCompile = (shader,renderer) => {
      compile.call(m,shader,renderer);
      shader.uniforms.uCover = this.cutoff;
      if (meadow || key.call(m).startsWith("valley-canopy")) this.motion.bind(shader);
      shader.uniforms.uMipBias = this.mipBias;
      shader.fragmentShader = "uniform float uCover, uMipBias;\n"+shader.fragmentShader
        .replace("#include <alphatest_fragment>","#include <alphatest_fragment>\nif(diffuseColor.a<uCover) discard;")
        .replace("#include <map_fragment>", THREE.ShaderChunk.map_fragment.replace("map, vMapUv","map, vMapUv, uCover>0.?uMipBias:0."));
    };
    m.needsUpdate = true;
  }

  private select = (o: THREE.Object3D) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Sprite || o instanceof THREE.Points || o instanceof THREE.Line)) return;
    this.masks.set(o,o.layers.mask);
    o.layers.set(ACTORS);
  };

  private collect = (o: THREE.Object3D) => {
    if (o instanceof THREE.Light) {
      this.actors.children.push(o);
      const camera = o instanceof THREE.DirectionalLight || o instanceof THREE.SpotLight || o instanceof THREE.PointLight
        ? o.shadow.camera : undefined;
      if (camera) {
        this.masks.set(camera,camera.layers.mask);
        camera.layers.enable(ACTORS);
      }
    } else if (o instanceof THREE.Mesh || o instanceof THREE.Sprite || o instanceof THREE.Points || o instanceof THREE.Line) {
      if (!o.layers.test(this.view.layers)) return;
      const m = o.material;
      if (Array.isArray(m)) {
        for (const material of m) this.motion.protect(material);
      } else {
        if (m.transparent) this.motion.protect(m);
        if (o instanceof THREE.Mesh && (m.alphaToCoverage || o.geometry instanceof THREE.InstancedBufferGeometry)) {
          this.adaptVegetation(m);
        }
      }
    }
  };

  private add(root: THREE.Group, radius: number, height: number) {
    if (!root.visible || root.parent !== this.scene) return;
    const v = this.projected.copy(root.position);
    v.y += height;
    v.applyMatrix4(this.view.matrixWorldInverse);
    const z = -v.z;
    if (z + radius <= this.view.near) return;
    // Bound a view-space sphere conservatively on both sides of the near plane.
    const p = this.view.projectionMatrix.elements;
    const near = Math.max(this.view.near,z-radius), far = z+radius;
    const left = .5+.5*p[0]*(v.x-radius)/(v.x<radius ? near : far);
    const right = .5+.5*p[0]*(v.x+radius)/(v.x>-radius ? near : far);
    const bottom = .5+.5*p[5]*(v.y-radius)/(v.y<radius ? near : far);
    const top = .5+.5*p[5]*(v.y+radius)/(v.y>-radius ? near : far);
    if (right<0 || left>1 || top<0 || bottom>1) return;
    this.bounds.expandByPoint(this.point.set(Math.max(0,left),Math.max(0,bottom)));
    this.bounds.expandByPoint(this.point.set(Math.min(1,right),Math.min(1,top)));
    this.actors.children.push(root);
    root.traverseVisible(this.select);
  }

  private frameActors() {
    this.bounds.makeEmpty();
    this.actors.children.length = 0;
    const hero = this.hero();
    if (hero) this.add(hero,1.26,.91);
    for (const { a } of this.fauna) {
      if (a.group.visible && a.group.position.distanceToSquared(this.view.position)<144) this.add(a.group,2.1,1.);
    }
    this.scene.traverseVisible(this.collect);
    if (this.bounds.isEmpty()) return;
    this.actors.children.push(this.seed);
    this.actors.fog = this.scene.fog;
    this.actors.environment = this.scene.environment;
    this.actors.environmentIntensity = this.scene.environmentIntensity;
    this.actors.environmentRotation.copy(this.scene.environmentRotation);
    const { x:w, y:h } = this.size;
    const { min,max } = this.bounds;
    // Reuse storage as the camera moves. Quantise the origin in physical
    // pixels so that the final draw samples exactly at texel centres.
    const requestedW = Math.min(w,128*Math.ceil(((max.x-min.x)*w+4)/128));
    const requestedH = Math.min(h,128*Math.ceil(((max.y-min.y)*h+4)/128));
    const large = 1.5*requestedW*requestedH < this.native.width*this.native.height;
    this.oversized = large ? this.oversized+1 : 0;
    const shrink = this.oversized >= 30;
    const width = shrink ? requestedW : Math.min(w,Math.max(this.native.width,requestedW));
    const height = shrink ? requestedH : Math.min(h,Math.max(this.native.height,requestedH));
    this.native.setSize(width,height);
    const x = THREE.MathUtils.clamp(Math.round(.5*((max.x+min.x)*w-width)),0,w-width);
    const y = THREE.MathUtils.clamp(Math.round(.5*((max.y+min.y)*h-height)),0,h-height);
    this.region.value.set(x/w,y/h,width/w,height/h);
    this.crop.makeScale(w/width,h/height,1);
    this.crop.elements[12] = (w-2*x)/width-1;
    this.crop.elements[13] = (h-2*y)/height-1;
    this.focus.copy(this.view,false);
    this.focus.layers.enable(ACTORS);
    this.focus.projectionMatrix.premultiply(this.crop);
    this.focus.projectionMatrixInverse.copy(this.focus.projectionMatrix).invert();
    this.overlay.uniforms.uPixel!.value.set(1/width,1/height);
    this.overlay.uniforms.uFocal!.value = .5*h*this.view.projectionMatrix.elements[5];
  }

  override render(renderer: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget, dt: number, mask: boolean) {
    super.render(renderer,write,read,dt,mask);
    this.motion.restore();
    if (!this.active || this.bounds.isEmpty()) return;
    this.worldDepth.value = read.depthTexture;
    renderer.setRenderTarget(this.native);
    renderer.render(this.actors,this.focus);
    renderer.setRenderTarget(read);
    this.stamp.render(renderer);
  }

  draw(renderer: THREE.WebGLRenderer, composer: EffectComposer) {
    const input = composer.renderTarget2;
    renderer.getDrawingBufferSize(this.size);
    this.view.updateMatrixWorld();
    try {
      this.frameActors();
      this.mipBias.value = Math.log2(input.width/this.size.x);
      this.cutoff.value = input.samples ? 0 : coverage[this.frame++ % coverage.length]!;
      this.shift.value.copy(this.resolve.begin(this.view,input,this.size.x,this.size.y));
      this.motion.begin(this.resolve.previous,this.view,this.size);
      try { composer.render(); }
      finally { this.resolve.restore(this.view); }
      this.resolve.draw(renderer,this.view,composer.renderTarget1.texture,input.depthTexture!,input.texture);
      this.motion.commit();
      if (!this.bounds.isEmpty()) this.overlay.render(renderer,composer.renderTarget1,this.native,0,false);
    } finally {
      this.motion.restore();
      this.cutoff.value = -1;
      for (const [object,mask] of this.masks) object.layers.mask = mask;
      this.masks.clear();
      this.actors.children.length = 0;
    }
  }

  release() {
    this.native.dispose();
    this.resolve.release();
    this.motion.reset();
    this.frame = 0;
  }

  override dispose() {
    for (const restore of this.modified.values()) restore();
    this.modified.clear();
    this.native.dispose();
    this.seed.geometry.dispose();
    this.seed.material.dispose();
    this.stamp.material.dispose();
    this.stamp.dispose();
    this.overlay.dispose();
    this.resolve.dispose();
  }
}
