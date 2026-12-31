import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";

// Centred eight-frame Halton sequence in input pixels. Positive projection
// offsets move the rendered image left/down. Read at the opposite offset.
const offsets = [
  [0, -1/6], [-.25, 1/6], [.25, -7/18], [-.375, -1/18],
  [.125, 5/18], [-.125, -5/18], [.375, 1/18], [-.4375, 7/18],
] as const;
export function sampleOffset(index: number, out: THREE.Vector2) {
  const [x,y] = offsets[index % offsets.length]!;
  return out.set(x + .0546875, y);
}

const vertexShader = `
  varying vec2 coords;
  void main() { coords=uv; gl_Position=vec4(position.xy,0.,1.); }
`;

const resolve = `
  varying vec2 coords;
  uniform sampler2D color, last, world;
  uniform highp sampler2D depth;
  uniform vec2 pixel, clip, outPixel, shift;
  uniform mat4 reproject;
  uniform float blend;
  uniform bool multisample;

  // Catmull-Rom history, merging the middle pair on each axis and
  // renormalising after dropping the four small positive corner weights.
  vec3 cubic(vec2 uv) {
    vec2 texel=uv/outPixel-.5;
    vec2 f=fract(texel), uv0=(floor(texel)+.5)*outPixel;
    vec2 a=f*(-.5+f*(1.-.5*f));
    vec2 b=1.+f*f*(1.5*f-2.5);
    vec2 c=f*(.5+f*(2.-1.5*f));
    vec2 d=f*f*(.5*f-.5);
    vec2 middle=b+c;
    vec2 mid=uv0+outPixel*c/middle;
    vec2 left=uv0-outPixel, right=uv0+outPixel*2.;
    vec3 centre=textureLod(last,mid,0.).rgb;
    vec3 rgb=centre*(middle.x*middle.y)
      +textureLod(last,vec2(left.x,mid.y),0.).rgb*(a.x*middle.y)
      +textureLod(last,vec2(right.x,mid.y),0.).rgb*(d.x*middle.y)
      +textureLod(last,vec2(mid.x,left.y),0.).rgb*(middle.x*a.y)
      +textureLod(last,vec2(mid.x,right.y),0.).rgb*(middle.x*d.y);
    vec3 history=rgb/(middle.x*middle.y + (a.x+d.x)*middle.y + middle.x*(a.y+d.y));
    // Multisample resolve already filters fine edges. Preserve contrast
    // without another texture read. Clamp to the current neighbourhood below.
    return multisample ? centre+1.5*(history-centre) : history;
  }
  // Match depth and motion from the same foreground sample. A leaf
  // narrower than an input pixel can cover a display sample even when the
  // closest input texel is background. Keep actual surfaces (e.g. the
  // player or a wall) on the centre depth when no leaf is in front.
  vec2 vegetation(vec2 uv, out float z) {
    vec2 p = uv / pixel;
    vec2 centre = (floor(p)+.5)*pixel;
    vec2 stepUV = sign(p-floor(p)-.5)*pixel;
    z = texture2D(depth,centre).r;
    float front = z;
    vec2 nearest = centre;
    for(int i=0;i<3;i++) {
      vec2 tap = centre+(i==0 ? vec2(stepUV.x,0.) : i==1 ? vec2(0.,stepUV.y) : stepUV);
      float d = texture2D(depth,tap).r;
      if(d<front){nearest=tap;front=d;}
    }
    float code = texelFetch(world,clamp(ivec2(nearest/pixel),ivec2(0),textureSize(world,0)-1),0).a-2.;
    if(code<0. || mod(code,2.)!=0.) return vec2(0.);
    z=front;
    vec2 flow=vec2(.5*mod(code,32.),floor(code/32.))-7.;
    return flow*abs(flow)*(1./12.)*outPixel;
  }
  float distanceAt(float z) {
    return (clip.x*clip.y)/(clip.y-z*(clip.y-clip.x));
  }
  void main() {
    vec2 uv=coords-shift;
    float z;
    vec2 motion=vegetation(uv,z);
    vec4 prev=reproject*vec4(coords*2.-1., z*2.-1.,1.);
    vec3 pos=prev.xyz/max(prev.w,.0001)*.5+.5;
    pos.xy += motion;
    float weight=blend;
    if(prev.w<=0. || any(greaterThan(abs(pos-.5),vec3(.5)))) weight=0.;
    float expected=distanceAt(pos.z);
    // Compare the nearest depth, not a mix of leaf and distant sky.
    // Log depth keeps half a quantisation step below 1.8% throughout
    // the 0.3–1600 m range. History colour is already display-referred.
    float logRange=log2(clip.y/clip.x);
    float code=textureLod(last,(floor(pos.xy/outPixel)+.5)*outPixel,0.).a;
    float oldZ=clip.x*exp2(code*logRange);
    // Reduce trust across thin depth discontinuities without erasing
    // subpixel grass at each camera step. Reject large disocclusions.
    float dz=abs(oldZ-expected);
    weight*=1.-smoothstep(.035,.22,dz/max(expected,.7));
    // Reconstruct from actual texel centres. A second bilinear interpolation
    // of the current frame washes out the weave and the fine grass.
    vec2 f=fract(uv/pixel)-.5, base=uv-f*pixel;
    vec3 lo=vec3(1.),hi=vec3(0.), total=vec3(0.);
    float sum=0.;
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
      vec2 offset=vec2(float(x),float(y));
      vec3 tap=texture2D(color,base+offset*pixel).rgb;
      lo=min(lo,tap); hi=max(hi,tap);
      vec2 r=offset-f;
      float d=min(dot(r,r)*.92,4.);
      float k=.4*d-1.;
      float w=(1.-.25*d);w*=w*(1.5625*k*k-.5625);
      total+=tap*w;sum+=w;
    }
    vec3 now=clamp(total/max(sum,.01),lo,hi);
    vec3 hist=clamp(cubic(pos.xy),lo,hi);
    weight*=1.-.25*smoothstep(.06,.32,abs(dot(now-hist,vec3(.3,.6,.1))));
    // Give samples closest to the requested point more influence.
    float confidence=smoothstep(.04,.34,dot(f,f));
    weight*=mix(.84,1.05,confidence);
    gl_FragColor=vec4(mix(now,hist,weight),log2(distanceAt(z)/clip.x)/logRange);
  }`;

const present = `
  varying vec2 coords;
  uniform sampler2D last;
  uniform bool multisample;
  uniform vec2 outPixel;
  void main() {
    vec3 c=texture2D(last,coords).rgb;
    vec2 dx=vec2(outPixel.x,0.),dy=vec2(0.,outPixel.y);
    vec3 a=texture2D(last,coords+dx).rgb,b=texture2D(last,coords-dx).rgb;
    vec3 d=texture2D(last,coords+dy).rgb,e=texture2D(last,coords-dy).rgb;
    vec3 lo=min(min(a,b),min(d,e)),hi=max(max(a,b),max(d,e));
    vec3 margin=multisample ? min((hi-lo)*.12,vec3(.034)) : vec3(0.);
    vec3 detail=(c-(a+b+d+e)*.25)*(multisample ? .65 : .56);
    gl_FragColor=vec4(clamp(c+detail,min(c,lo)-margin,max(c,hi)+margin),1.);
  }`;

function history() {
  return new THREE.WebGLRenderTarget(1,1,{ type: THREE.UnsignedByteType, depthBuffer: false });
}

export class TemporalResolve {
  private back = history();
  private front = history();
  private uniforms = {
    pixel: { value: new THREE.Vector2() }, outPixel: { value: new THREE.Vector2() },
    shift: { value: new THREE.Vector2() }, clip: { value: new THREE.Vector2() },
    multisample: { value: false },
    world: { value: null as THREE.Texture | null },
    color: { value: null as THREE.Texture | null }, depth: { value: null as THREE.DepthTexture | null },
    last: { value: this.back.texture }, reproject: { value: new THREE.Matrix4() }, blend: { value: 0 },
  };
  private filter = this.pass(resolve);
  private display = this.pass(present);
  private size = new THREE.Vector2();
  private projection = new THREE.Matrix4();
  private inverse = new THREE.Matrix4();
  readonly previous = new THREE.Matrix4();
  private current = new THREE.Matrix4();
  private position = new THREE.Vector3();
  private orientation = new THREE.Quaternion();
  private phase = 0;
  private valid = false;

  private pass(fragmentShader: string) {
    return new FullScreenQuad(new THREE.ShaderMaterial({
      vertexShader, fragmentShader, uniforms: this.uniforms, depthTest: false, depthWrite: false, toneMapped: false,
    }));
  }

  begin(camera: THREE.PerspectiveCamera, input: THREE.WebGLRenderTarget, width: number, height: number) {
    if (this.front.width !== width || this.front.height !== height) {
      this.front.setSize(width,height);
      this.back.setSize(width,height);
      this.valid = false;
    }
    if (this.position.distanceToSquared(camera.position) > 4 || Math.abs(this.orientation.dot(camera.quaternion)) < .98 ||
        this.size.x !== input.width || this.size.y !== input.height) this.valid = false;
    this.size.set(input.width,input.height);
    const u = this.uniforms;
    u.multisample.value = input.samples > 0;
    u.pixel.value.set(1/input.width,1/input.height);
    u.outPixel.value.set(1/width,1/height);
    u.clip.value.set(camera.near,camera.far);
    this.projection.copy(camera.projectionMatrix);
    this.inverse.copy(camera.projectionMatrixInverse);
    camera.updateMatrixWorld();
    this.current.multiplyMatrices(this.projection,camera.matrixWorldInverse);
    u.reproject.value.copy(this.current).invert().premultiply(this.previous);
    u.blend.value = this.valid ? .85 : 0;
    this.valid = false;
    const shift = sampleOffset(this.phase,u.shift.value).multiply(u.pixel.value);
    camera.projectionMatrix.elements[8] += 2*shift.x;
    camera.projectionMatrix.elements[9] += 2*shift.y;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    return shift;
  }

  restore(camera: THREE.PerspectiveCamera) {
    camera.projectionMatrix.copy(this.projection);
    camera.projectionMatrixInverse.copy(this.inverse);
  }

  draw(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, color: THREE.Texture, depth: THREE.DepthTexture, world: THREE.Texture) {
    const u = this.uniforms;
    u.color.value = color;
    u.world.value = world;
    u.depth.value = depth;
    u.last.value = this.back.texture;
    renderer.setRenderTarget(this.front);
    this.filter.render(renderer);
    u.last.value = this.front.texture;
    renderer.setRenderTarget(null);
    this.display.render(renderer);
    const old = this.back;
    this.back = this.front;
    this.front = old;
    this.previous.copy(this.current);
    this.position.copy(camera.position);
    this.orientation.copy(camera.quaternion);
    this.valid = true;
    this.phase++;
  }

  release() {
    this.valid = false;
    this.phase = 0;
    this.back.dispose();
    this.front.dispose();
  }

  dispose() {
    this.release();
    for (const quad of [this.filter, this.display]) { quad.material.dispose(); quad.dispose(); }
  }
}
