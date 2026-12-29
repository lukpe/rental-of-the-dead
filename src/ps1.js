// PS1-style rendering: low-res framebuffer, vertex snapping, affine texture warp,
// per-vertex lighting, 15-bit ordered dither. Plus a Silent Hill flashlight, fog and grain.
// Colours are authored and blended directly in display space, as the hardware did.
import * as THREE from 'three';

THREE.ColorManagement.enabled = false;
export const MAX_LIGHTS = 24;
const LINES = 270; // target vertical resolution

export const shared = {
  uRes: { value: new THREE.Vector2(480, LINES) },
  uTime: { value: 0 },
  uLightPos: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3()) },
  uLightCol: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3()) },
  uAmbient: { value: new THREE.Color(0x1d2320) },
  uFog: { value: new THREE.Color(0x20261f) },
  uFogDensity: { value: 0.17 },
  uFlash: { value: 0 },
  uFlashPos: { value: new THREE.Vector3() },
  uFlashDir: { value: new THREE.Vector3(0, 0, -1) },
};

const vertexShader = /* glsl */`
uniform vec2 uRes;
uniform vec3 uLightPos[${MAX_LIGHTS}];
uniform vec3 uLightCol[${MAX_LIGHTS}];
uniform vec3 uAmbient;
uniform int uHover;
#ifdef ATLAS
attribute vec4 aCell;
#endif
varying vec2 vUv; varying vec3 vAffine; varying vec3 vLight; varying vec3 vWorld; varying vec3 vN; varying vec3 vTint;
void main() {
  vec4 wp = vec4(position, 1.0); vec3 n = normal; vec2 st = uv; vTint = vec3(1.0);
  #ifdef ATLAS
    st = aCell.xy + uv * aCell.zw;
    if (gl_InstanceID == uHover) { wp.z += 0.05; vTint = vec3(1.45); }
  #endif
  #ifdef USE_INSTANCING
    wp = instanceMatrix * wp; n = mat3(instanceMatrix) * n;
  #endif
  #ifdef USE_INSTANCING_COLOR
    vTint *= instanceColor;
  #endif
  wp = modelMatrix * wp; n = normalize(mat3(modelMatrix) * n);
  vec3 l = uAmbient;
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    vec3 d = uLightPos[i] - wp.xyz; float r2 = dot(d, d);
    l += uLightCol[i] * max(dot(n, d / sqrt(r2 + 1e-4)) * 0.65 + 0.35, 0.0) / (1.0 + r2 * 0.9);
  }
  vLight = l; vWorld = wp.xyz; vN = n; vUv = st;
  vec4 p = projectionMatrix * viewMatrix * wp;
  // Snap to a grid slightly coarser than the framebuffer: the PS1 wobble.
  if (p.w > 0.05) { vec2 grid = uRes * 0.36; p.xy = floor(p.xy / p.w * grid + 0.5) / grid * p.w; }
  float w = max(p.w, 0.35); vAffine = vec3(st * w, w);
  gl_Position = p;
}`;

const fragmentShader = /* glsl */`
uniform sampler2D map; uniform vec3 uColor; uniform float uEmissive; uniform float uTime;
uniform vec3 uFog; uniform float uFogDensity; uniform float uFlash; uniform vec3 uFlashPos; uniform vec3 uFlashDir;
varying vec2 vUv; varying vec3 vAffine; varying vec3 vLight; varying vec3 vWorld; varying vec3 vN; varying vec3 vTint;
void main() {
  vec4 t = texture2D(map, mix(vUv, vAffine.xy / vAffine.z, 0.6));
  if (t.a < 0.5) discard;
  vec3 d = vWorld - uFlashPos; float dist = length(d); d /= dist;
  float cone = dot(d, uFlashDir);
  float beam = smoothstep(0.86, 0.975, cone) + 0.18 * smoothstep(0.72, 0.9, cone);
  vec3 light = vLight + vec3(1.0, 0.93, 0.76) * uFlash * beam * (0.35 + 0.65 * max(dot(vN, -d), 0.0)) / (1.0 + 0.3 * dist * dist);
  vec3 c = t.rgb * uColor * vTint * mix(min(light, vec3(1.35)), vec3(1.0), uEmissive);
  float eye = distance(vWorld, cameraPosition);
  float mist = 0.5 + 0.25 * sin(vWorld.x * 2.1 + uTime * 0.35) + 0.25 * sin(vWorld.z * 1.7 - uTime * 0.27 + vWorld.x);
  float f = 1.0 - exp(-pow(eye * uFogDensity, 1.35));
  f += (1.0 - f) * mist * 0.3 * smoothstep(0.9, 0.0, vWorld.y) * smoothstep(0.5, 3.0, eye);
  gl_FragColor = vec4(mix(c, uFog, f * (1.0 - 0.45 * uEmissive)), 1.0);
}`;

export function ps1Material(map, { color = 0xffffff, emissive = 0, atlas = false, side = THREE.FrontSide } = {}) {
  return new THREE.ShaderMaterial({
    vertexShader, fragmentShader, side, defines: atlas ? { ATLAS: 1 } : {},
    uniforms: { ...shared, map: { value: map }, uColor: { value: new THREE.Color(color) }, uEmissive: { value: emissive }, uHover: { value: -1 } },
  });
}

export function setLights(lights) {
  for (let i = 0; i < MAX_LIGHTS; i++) {
    const l = lights[i];
    if (!l) { shared.uLightCol.value[i].set(0, 0, 0); continue; }
    shared.uLightPos.value[i].set(l.x, l.y, l.z);
    shared.uLightCol.value[i].set(...l.color).multiplyScalar(l.level ?? 1);
  }
}

// The mood of a floor: { ambient, fog, density, flash }, where flash is the strength of the flashlight.
export function setAir({ ambient, fog, density, flash }) {
  shared.uAmbient.value.set(ambient); shared.uFog.value.set(fog); shared.uFogDensity.value = density; shared.uFlash.value = flash;
}

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const target = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const post = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { tScene: { value: target.texture }, uSeed: { value: 0 }, uGrain: { value: 0.085 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`
      uniform sampler2D tScene; uniform float uSeed; uniform float uGrain; varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
      float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
      float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
      void main() {
        vec3 c = texture2D(tScene, vUv).rgb;
        float g = dot(c, vec3(0.3, 0.59, 0.11));
        c = mix(vec3(g), c, 0.82) * vec3(1.0, 1.01, 0.93);
        c += (hash(gl_FragCoord.xy) - 0.5) * uGrain * (0.5 + g);
        vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * 1.35;
        c = floor(c * 31.0 + bayer4(gl_FragCoord.xy)) / 31.0;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post); quad.frustumCulled = false;
  const postScene = new THREE.Scene(); postScene.add(quad);
  const postCam = new THREE.Camera();

  return {
    renderer, post,
    // The canvas itself is low-res; CSS scales it by a whole number of pixels.
    resize(camera) {
      const scale = Math.max(1, Math.round(innerHeight / LINES));
      const w = Math.ceil(innerWidth / scale), h = Math.ceil(innerHeight / scale);
      renderer.setPixelRatio(1); renderer.setSize(w, h, false); target.setSize(w, h);
      canvas.style.width = `${w * scale}px`; canvas.style.height = `${h * scale}px`;
      shared.uRes.value.set(w, h);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      return scale;
    },
    render(scene, camera, still) {
      if (!still) post.uniforms.uSeed.value = Math.floor(shared.uTime.value * 18) % 97;
      renderer.setRenderTarget(target); renderer.render(scene, camera);
      renderer.setRenderTarget(null); renderer.render(postScene, postCam);
    },
  };
}
