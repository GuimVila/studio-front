import { HalfFloatType, RGBAFormat, RGBFormat, UnsignedInt101111Type, type WebGLRenderTarget } from "three";

// R11F_G11F_B10F keeps HDR in 32 bits. Check the exact MSAA count, not
// MAX_SAMPLES: supported counts may differ between renderbuffer formats.
export function supportsCompactHDR(gl: WebGLRenderingContext | WebGL2RenderingContext) {
  if (!("getInternalformatParameter" in gl) || gl.isContextLost() || !gl.getExtension("EXT_color_buffer_float")) return false;
  const counts: Int32Array | null = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.R11F_G11F_B10F, gl.SAMPLES);
  return counts?.includes(4) === true;
}

// The opaque final composite reads only RGB from the scene. The scattering
// pass uses its own RGBA target, where alpha carries the solar visibility.
// Reallocate the scene only when changing storage or the depth attachment.
export function configureSceneBuffer(target: WebGLRenderTarget, samples: number,
  depth: WebGLRenderTarget["depthTexture"], compact: boolean) {
  // Keep depth testing at every sample. Only the detail passes read depth
  // after the scene has finished, so only they need a resolved copy.
  target.resolveDepthBuffer = depth !== null;
  const packed = compact && samples === 4 && depth !== null;
  const type = packed ? UnsignedInt101111Type : HalfFloatType;
  const format = packed ? RGBFormat : RGBAFormat;
  if (target.texture.type === type && target.texture.format === format &&
      target.samples === samples && target.depthTexture === depth) return;
  target.dispose();
  target.texture.type = type;
  target.texture.format = format;
  target.samples = samples;
  target.depthTexture = depth;
}
