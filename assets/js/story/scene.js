// The picture of the brain, drawn live, from wherever the camera stands (shot.js says where, and what is there): the nuclei
// around the target and the electrode on a plane of the 100 micron MRI; the electrode with what it stimulates; the FOCUS atlas, its
// tracts and more of its nuclei; a whole connectome; the streamlines of another that pass the stimulated site; and the circuits
// behind symptoms, in what is left of the connectome. All in MNI152 millimetres (x right, y anterior, z up).
//
// How light falls on the nuclei and the MRI was worked out before, in Blender (scripts/story/blender_light.py). The lamps stand still while the
// camera goes round. Fibers are light themselves (light.js): as soon as there are any, everything is drawn into a picture that sums it.
//
// The symptom circuits are pictures taken from one point of view, and must stay so: see scripts/story/draw_circuits.py. They
// stand in the scene like a pane of glass, and are shown only when the camera is about there.
import { array as linesOf, createSum, DEEP, lay, LIGHT } from './light.js';

const RAD = Math.PI / 180;
const FAR = 2.139; // how far the camera stands from what it looks at, for each mm that fits across the picture
const CONTACT = [-12.3, -12.9, -6.6]; // the active contact, in the dorsolateral subthalamic nucleus of the left side
const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
const ramp = (x, from, to) => { const t = clamp((x - from) / (to - from)); return t * t * (3 - 2 * t); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
const towards = (azimuth, elevation) => {
  const a = azimuth * RAD, e = elevation * RAD;
  return [Math.sin(a) * Math.cos(e), -Math.cos(a) * Math.cos(e), Math.sin(e)];
};
const AXIS = unit([-0.34, 0.5, 1]); // the electrode comes down from the front, the side and above, as it is implanted
// the point of view of the circuits' pictures (draw_circuits.py); 1 in their measure is 92.35 mm, 400 mm away
const VIEW = { out: towards(66, 10), at: [0, -10, 16], far: 400, size: 92.35, depth: 8 };
// The lamps of blender_light.py and light_strands.py, for what shines and for the strands: the first, and one behind for the edges
const LAMPS = {
  start: { uKey: towards(95, 50), uRim: towards(260, 16) },
  brain: { uKey: towards(130, 52), uRim: towards(310, 22) },
};
// where the fibers grow from: the two subthalamic nuclei (their centres in the FOCUS atlas)
const ORIGINS = [[11.9, -13.6, -7.4], [-11.9, -13.6, -7.4]];
const SITE = [1, 0.5, 0.13];
// How each set is drawn: the width of a line (CSS px), its light, how much later the last sets out than the first, how soft its tip is, how clear its colours;
// uWays: coloured by the way it runs, as tractography has it: left to right red, front to back green, up and down blue
const MADE = {
  tracts: { uWide: 1.15, uLight: 0.17, uSpread: 0.5, uSoft: 0.08, uClear: 1.45, uWays: 0 },
  wires: { uWide: 0.8, uLight: 0.12, uSpread: 0.6, uSoft: 0.12, uClear: 1.15, uWays: 1 },
  site: { uWide: 1.3, uLight: 0.55, uSpread: 0.35, uSoft: 0.1, uClear: 1, uWays: 0 },
};

const TOP = `#version 300 es
precision highp float;
uniform mat4 uView;
uniform vec3 uEye;
`;
// (finer than a step of brightness, so that the dark stays smooth)
const GRAIN = `
float grain() { return (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0; }
${DEEP}`;
const SOURCES = {
  // The nuclei: the light on them is in their corners' colours; only what shines depends on where one stands. uPool: how far from
  // uSite the light goes (mm), uDim: how much of it there is beyond (0: what is there is not seen at all, nor hides anything); and
  // uFrom: how far from it they are gone
  nuclei: [`${TOP}
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec2 aNormal;
layout(location = 2) in vec3 aColour;
uniform float uUnit;
out vec3 vColour, vNormal, vAt;
void main() {
  vAt = aAt * uUnit;
  vNormal = vec3(aNormal, 1.0 - abs(aNormal.x) - abs(aNormal.y));
  if (vNormal.z < 0.0) vNormal.xy = (1.0 - abs(vNormal.yx)) * vec2(vNormal.x < 0.0 ? -1.0 : 1.0, vNormal.y < 0.0 ? -1.0 : 1.0);
  vColour = aColour;
  gl_Position = uView * vec4(vAt, 1.0);
}`, `${TOP}
uniform vec3 uKey, uRim, uSite;
uniform vec2 uPool;
uniform float uThere, uLight, uGlass, uShine, uWhole, uDim, uFrom;
in vec3 vColour, vNormal, vAt;
out vec4 colour;
${GRAIN}
void main() {
  vec3 n = normalize(vNormal), v = normalize(uEye - vAt);
  float lit = max(vColour.r, max(vColour.g, vColour.b)), high = max(dot(n, normalize(uKey + v)), 0.0);
  float shine = pow(high, 26.0) * (0.3 + uShine) * smoothstep(0.12, 0.6, lit), edge = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  vec3 c = vColour + shine + edge * (0.05 + 0.12 * max(dot(n, uRim), 0.0));
  float off = distance(vAt, uSite), there = uThere * mix(1.0, edge, uGlass) * smoothstep(uFrom - 7.0, uFrom, off), dark = smoothstep(uPool.x, uPool.y, off);
  if (uDim > 0.0) c *= mix(1.0, uDim, dark); else there *= 1.0 - dark;
  if (there < uWhole) discard;
  colour = vec4(deep(max(c * uLight + grain(), 0.0)) * there, there);
}`],
  // a plane of the MRI, lying (at the height uAt) or upright (uAt: how far to the right): darker (uDim) where the light around uMiddle
  // does not reach; gone as far as uFrom from uSite, or there only as far as uTo from it
  scan: [`${TOP}
uniform vec4 uBox;
uniform float uAt, uUpright;
out vec2 vPicture, vAt;
void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vAt = mix(uBox.xy, uBox.zw, corner);
  vPicture = vec2(corner.x, 1.0 - corner.y);
  gl_Position = uView * vec4(uUpright > 0.5 ? vec3(uAt, vAt) : vec3(vAt, uAt), 1.0);
}`, `${TOP}
uniform sampler2D uPicture;
uniform float uLight, uDim, uFrom, uTo;
uniform vec2 uPool, uMiddle, uSite;
in vec2 vPicture, vAt;
out vec4 colour;
${GRAIN}
void main() {
  float off = length(vAt - uSite), there = smoothstep(uFrom, uFrom + 44.0, off) * (1.0 - smoothstep(uTo - 30.0, uTo, off));
  if (there < 0.004) discard;
  float c = texture(uPicture, vPicture).r * uLight * mix(1.0, uDim, smoothstep(uPool.x, uPool.y, length(vAt - uMiddle)));
  colour = vec4(deep(max(c * vec3(0.98, 1.0, 1.025) + grain(), 0.0)) * there, there);
}`],
  // The electrode, a Medtronic B33005: a tube with a round end, its parts told by where on it a point is (degrees, mm from its
  // end). A surface looks as the ball of its material does where that faces the same way.
  lead: [`${TOP}
layout(location = 0) in vec2 aPlace;
uniform vec3 uTip, uX, uY, uAxis;
uniform float uAhead;
out vec3 vNormal;
out vec2 vPlace;
const float R = 0.68;
void main() {
  vec3 out_ = uX * cos(aPlace.x) + uY * sin(aPlace.x);
  float r = R;
  vNormal = out_;
  if (aPlace.y < R) {
    float s = (R - aPlace.y) / R;
    r = R * sqrt(max(0.0, 1.0 - s * s));
    vNormal = out_ * r / R - uAxis * s;
  }
  vPlace = vec2(degrees(aPlace.x), aPlace.y);
  vec3 at = uTip + out_ * r + uAxis * aPlace.y;
  gl_Position = uView * vec4(at, 1.0);
  // (only what lies that far in front of it hides it)
  vec4 ahead = uView * vec4(at + normalize(uEye - at) * uAhead, 1.0);
  gl_Position.z = ahead.z / ahead.w * gl_Position.w;
}`, `${TOP}
uniform vec3 uAcross, uUp;
uniform sampler2D uSurfaces;
uniform float uThere, uLight, uHot, uOn, uWhole;
uniform vec2 uEnds;
in vec3 vNormal;
in vec2 vPlace;
out vec4 colour;
${DEEP}
float band(float x, float from, float to, float w) { return smoothstep(from - w, from + w, x) * (1.0 - smoothstep(to - w, to + w, x)); }
float off(float a, float b) { return abs(mod(a - b + 180.0, 360.0) - 180.0); }
void main() {
  vec3 n = normalize(vNormal);
  vec2 at = vec2(dot(n, uAcross), -dot(n, uUp)) * 0.47 + 0.5;
  float z = vPlace.y, w = max(fwidth(z), 1e-3) * 0.6;
  // three segments in a ring, 90 degrees each (the seam of the angle is no edge)
  float turn = 1e3;
  for (int k = 0; k < 3; k++) turn = min(turn, off(vPlace.x, 90.0 - 120.0 * float(k)));
  float wide = clamp(fwidth(turn), 0.5, 12.0) * 0.6;
  float segment = 1.0 - smoothstep(45.0 - wide, 45.0 + wide, turn);
  float metal = max(max(band(z, 1.0, 2.5, w), band(z, 7.0, 8.5, w)), segment * max(band(z, 3.0, 4.5, w), band(z, 5.0, 6.5, w)));
  float mark = band(z, 12.1, 14.4, w) * (1.0 - smoothstep(38.0, 42.0, off(vPlace.x, 90.0)));
  vec3 c = mix(texture(uSurfaces, vec2((at.x + 1.0) / 4.0, at.y)).rgb, texture(uSurfaces, vec2(at.x / 4.0, at.y)).rgb, metal);
  c = mix(c, texture(uSurfaces, vec2((at.x + 2.0) / 4.0, at.y)).rgb, mark);
  float hot = uOn * band(z, uHot - 0.75, uHot + 0.75, w) * metal;
  c = mix(c, vec3(1.0, 0.36, 0.2) * (0.55 + 0.6 * dot(c, vec3(0.333))), hot * 0.85);
  float there = uThere * (1.0 - smoothstep(uEnds.x, uEnds.y, z));
  if (uWhole > 0.5 && there < 0.9) discard;
  colour = vec4(deep(min(c * uLight, 1.0)) * there, there);
}`],
  ...LIGHT,
  // The stimulated volume, as Lead-DBS draws one: a clear body with a definite edge. uShape: how far it reaches on the screen
  // along the electrode and across (mm), and which way the electrode lies there
  body: [`${TOP}
uniform vec3 uAt, uAcross, uUp;
uniform vec4 uShape;
out vec2 vAt;
void main() {
  vAt = (vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0) * 1.05;
  vec2 along = uShape.zw, side = vec2(-along.y, along.x), p = along * vAt.x * uShape.x + side * vAt.y * uShape.y;
  gl_Position = uView * vec4(uAt + uAcross * p.x + uUp * p.y, 1.0);
}`, `${TOP}
uniform vec4 uShape;
uniform sampler2D uSurfaces;
uniform float uThere;
in vec2 vAt;
out vec4 colour;
${DEEP}
void main() {
  float d = length(vAt), w = fwidth(d);
  vec2 along = uShape.zw, side = vec2(-along.y, along.x), at = (along * vAt.x + side * vAt.y) / max(d, 1.0); // (its light stays where it is)
  vec3 c = texture(uSurfaces, vec2((at.x * 0.47 + 3.5) / 4.0, -at.y * 0.47 + 0.5)).rgb;
  float there = mix(0.34, 0.95, pow(min(d, 1.0), 3.2)) * (1.0 - smoothstep(1.0 - w, 1.0 + 0.2 * w, d)) * uThere;
  colour = vec4(deep(c) * there, there);
}`],
  // The symptom circuits: four pictures in one sheet, how bright the lines of each are; and in another when a trace from the nucleus
  // gets there. They are traced as far as uGrown (0 to 1), brighter where the trace is by uHead, and a wave of light goes through each
  // (uFront). What is brightest lies in front, so that each keeps its colour.
  circuits: [`${TOP}
uniform vec4 uRect;
uniform vec3 uAt, uAcross, uUp;
out vec2 vPicture;
void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)), p = mix(uRect.xy, uRect.zw, corner);
  vPicture = vec2(corner.x, 1.0 - corner.y);
  gl_Position = uView * vec4(uAt + uAcross * p.x + uUp * p.y, 1.0);
}`, `#version 300 es
precision mediump float;
uniform sampler2D uPicture, uArrival;
uniform vec4 uTiles[4];
uniform vec3 uColours[4];
uniform float uGrown[4], uLit[4], uFront[4], uWave, uHead, uFine;
in highp vec2 vPicture;
out vec4 colour;
${DEEP}
void main() {
  vec3 sum = vec3(0.0);
  float all = 1e-6, most = 0.0, there = 0.0;
  for (int k = 0; k < 4; k++) {
    if (uGrown[k] <= 0.0) continue;
    highp vec2 at = uTiles[k].xy + uTiles[k].zw * vPicture;
    float light = textureLod(uPicture, at, uFine).r * 1.2 * uLit[k];
    if (light < 0.015) continue;
    float when = textureLod(uArrival, at, 0.0).r, past = uGrown[k] * 1.05 - 0.05 - when, after = (when - uFront[k]) * 130.0;
    float shown = smoothstep(0.0, 0.05, past), head = uHead * shown * exp(-past / 0.06);
    there = max(there, shown * smoothstep(0.02, 0.26, light));
    light *= shown * (1.0 + 1.1 * head);
    float weight = light * light * light * light;
    sum += uColours[k] * weight * (1.0 + uWave * (after > 0.0 ? exp(-after * 0.35) : exp(after * 0.06)));
    all += weight;
    most = max(most, light);
  }
  vec3 c = sum / all * most;
  // (light that adds up with the connectome's behind it, of which it hides some)
  colour = vec4(deep(min(c * 1.15 + 0.3 * max(most - 0.8, 0.0), 1.0)) * 1.25, 0.6 * there);
}`],
  // What shines gives some of its light to the dark around it (uGlow), near it and farther off (uNear, the picture's smaller and smaller copies): only
  // what has a colour, the fibers and the field. The scan is gray and stays as clear as it is.
  glow: [`#version 300 es
void main() { gl_Position = vec4(float(gl_VertexID & 1) * 2.0 - 1.0, float(gl_VertexID >> 1) * 2.0 - 1.0, 0.0, 1.0); }`, `#version 300 es
precision highp float;
uniform sampler2D uPicture;
uniform vec2 uSize;
uniform vec3 uNear;
uniform float uGlow;
out vec4 colour;
${GRAIN}
vec3 around(vec2 at, float level) {
  vec2 step = exp2(level) / uSize;
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 9; i++) sum += textureLod(uPicture, at + vec2(float(i % 3) - 1.0, float(i / 3) - 1.0) * step * 0.75, level).rgb * (i == 4 ? 0.2 : 0.1);
  return max(sum - 0.8 * min(sum.r, min(sum.g, sum.b)), 0.0);
}
void main() {
  vec2 at = gl_FragCoord.xy / uSize;
  colour = vec4(uGlow * (0.16 * around(at, uNear.x) + 0.34 * around(at, uNear.y) + 0.5 * around(at, uNear.z)) + grain(), 0.0);
}`],
  // the picture's edges, into the dark
  edge: [`#version 300 es
uniform vec2 uFrom;
void main() { gl_Position = vec4(float(gl_VertexID & 1) * 2.0 - 1.0, mix(uFrom.x, uFrom.y, float(gl_VertexID >> 1)), 0.0, 1.0); }`, `#version 300 es
precision highp float;
uniform vec2 uGone;
out vec4 colour;
void main() { colour = vec4(0.0, 0.0, 0.0, smoothstep(uGone.x, uGone.y, gl_FragCoord.y)); }`],
  // the shade under words that stand on the picture (uBand: their foot and their head, with some room): soft where it begins, so deep, and from their
  // last line down it goes on into the black. What came out lighter again under them was a gray strip that belonged to nothing.
  shade: [`#version 300 es
uniform vec2 uFrom;
void main() { gl_Position = vec4(float(gl_VertexID & 1) * 2.0 - 1.0, mix(uFrom.x, uFrom.y, float(gl_VertexID >> 1)), 0.0, 1.0); }`, `#version 300 es
precision highp float;
uniform vec2 uBand;
uniform float uDeep, uUnder;
out vec4 colour;
void main() {
  float at = (gl_FragCoord.y - uBand.x) / (uBand.y - uBand.x);
  colour = vec4(0.0, 0.0, 0.0, 1.0 - uDeep * smoothstep(0.0, 0.28, 1.0 - at) * (1.0 + uUnder * smoothstep(0.42, 0.0, at)));
}`],
};

async function read(url) {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
  return answer;
}
const files = new Map();
// (two pictures may ask for the same file)
const parts = url => {
  if (!files.has(url)) files.set(url, read(url).then(answer => answer.arrayBuffer()).then(file => {
    const length = new Uint32Array(file, 0, 1)[0], head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, length)));
    return { head, block: (name, Type) => new Type(file, 4 + length + head.blocks[name][0], head.blocks[name][1] / Type.BYTES_PER_ELEMENT) };
  }));
  return files.get(url);
};
// (what is needed next is on its way before it is asked for)
export const preload = ({ focus, wires }) => { for (const url of [focus, wires]) parts(url).catch(() => files.delete(url)); };
const breath = () => new Promise(done => setTimeout(done));

// `circuits`: data/story_circuits.json (rect, groups)
export function createScene(canvas, { circuits }) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, depth: true, powerPreference: 'high-performance' });
  if (!gl) return null;
  let lost = false;
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); lost = true; });

  const programs = {};
  const compile = name => {
    if (programs[name]) return;
    const made = gl.createProgram();
    programs[name] = { made, shaders: SOURCES[name].map((source, i) => {
      const shader = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(made, shader);
      return shader;
    }) };
    gl.linkProgram(made);
  };
  // (asked only when all of them are on their way, so that they are made side by side; and where the browser can say so, when they
  // are made: to ask before holds up the page)
  const aside = gl.getExtension('KHR_parallel_shader_compile');
  const ready = async () => {
    for (const [name, one] of Object.entries(programs)) {
      if (one.at) continue;
      await breath();
      for (let n = 0; aside && n < 200 && !lost && !gl.getProgramParameter(one.made, aside.COMPLETION_STATUS_KHR); n++) await new Promise(done => setTimeout(done, 12));
      if (lost) return;
      if (!gl.getProgramParameter(one.made, gl.LINK_STATUS)) throw new Error(`${name}: ${one.shaders.map(s => gl.getShaderInfoLog(s)).join(' ') || gl.getProgramInfoLog(one.made)}`);
      const at = {};
      for (let i = 0; i < gl.getProgramParameter(one.made, gl.ACTIVE_UNIFORMS); i++) {
        const uniform = gl.getActiveUniform(one.made, i).name.replace('[0]', '');
        at[uniform] = gl.getUniformLocation(one.made, uniform);
      }
      one.at = at;
    }
  };

  const nothing = gl.createVertexArray();
  const fill = (target, data) => { gl.bindBuffer(target, gl.createBuffer()); gl.bufferData(target, data, gl.STATIC_DRAW); };
  const array = (data, layout, index) => {
    const made = gl.createVertexArray();
    gl.bindVertexArray(made);
    fill(gl.ARRAY_BUFFER, data);
    for (const [place, ...rest] of layout) {
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, ...rest);
    }
    if (index) fill(gl.ELEMENT_ARRAY_BUFFER, index);
    gl.bindVertexArray(null);
    return made;
  };
  // (the maps' numbers are not colours, so nothing may convert them)
  const picture = async (url, inside, format, { smaller = true, aslant = false } = {}) => {
    const bitmap = await createImageBitmap(await (await read(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    if (lost) return null;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl[inside], gl[format], gl.UNSIGNED_BYTE, bitmap);
    if (smaller) gl.generateMipmap(gl.TEXTURE_2D);
    const sharp = aslant && gl.getExtension('EXT_texture_filter_anisotropic');
    if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    for (const [key, value] of [['MIN_FILTER', smaller ? 'LINEAR_MIPMAP_LINEAR' : 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${key}`], gl[value]);
    bitmap.close();
    return texture;
  };
  // (a copy of what is drawn so far, for what shines)
  const copy = { size: '' };
  const again = (w, h) => {
    if (copy.size !== `${w} ${h}`) {
      gl.deleteTexture(copy.texture ?? null);
      Object.assign(copy, { texture: gl.createTexture(), size: `${w} ${h}` });
      gl.bindTexture(gl.TEXTURE_2D, copy.texture);
      gl.texStorage2D(gl.TEXTURE_2D, 1 + Math.floor(Math.log2(Math.max(w, h))), gl.RGB8, w, h);
      for (const [key, value] of [['MIN_FILTER', 'LINEAR_MIPMAP_LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${key}`], gl[value]);
    }
    gl.bindTexture(gl.TEXTURE_2D, copy.texture);
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, w, h);
    gl.generateMipmap(gl.TEXTURE_2D);
    return copy.texture;
  };
  const surfaces = ({ head, block }) => {
    const code = block('indices', Uint8Array), index = [], meshes = [];
    for (const { name, vertices: [first], indices: [start, length] } of head.meshes) {
      const from = index.length;
      for (let i = start, top = 0; i < start + length; i++) {
        let back = code[i];
        if (back === 255) { back = code[i + 1] | code[i + 2] << 8; i += 2; }
        index.push(first + top - back);
        if (!back) top++;
      }
      meshes.push({ name, from: 2 * from, corners: index.length - from });
    }
    const layout = [[0, 3, gl.SHORT, false, 12, 0], [1, 2, gl.BYTE, true, 12, 6], [2, 3, gl.UNSIGNED_BYTE, true, 12, 8]];
    return { array: array(block('vertices', Uint8Array), layout, new Uint16Array(index)), meshes, unit: head.unit };
  };
  const fibers = async (file, origins, reach, colour) => { const data = await lay(file, origins, reach, colour); return lost ? null : linesOf(gl, data); };
  const sum = createSum(gl);

  const lead = {};
  const tube = () => {
    const around = 72, rings = [...Array(11).keys()].map(i => 0.68 * (1 - Math.cos(i / 10 * Math.PI / 2))).concat(1, 20, 60), points = [], net = [];
    rings.forEach((z, r) => {
      for (let i = 0; i <= around; i++) {
        points.push(i / around * 2 * Math.PI, z);
        if (r && i < around) { const a = (r - 1) * (around + 1) + i, b = a + around + 1; net.push(a, a + 1, b, b, a + 1, b + 1); }
      }
    });
    Object.assign(lead, { array: array(new Float32Array(points), [[0, 2, gl.FLOAT, false, 8, 0]], new Uint16Array(net)), count: net.length });
    lead.y = unit(cross(AXIS, [1, 0, 0]));
    lead.x = cross(lead.y, AXIS);
  };

  const have = {}, since = {};
  const add = {
    async lead({ surfaces: balls }) {
      ['lead', 'body', 'edge', 'shade'].forEach(compile);
      const made = await picture(balls, 'RGBA8', 'RGBA', { smaller: false });
      await ready();
      if (lost) return;
      tube();
      have.lead = made;
    },
    // `plain`: without the MRI
    async near({ near, scan }, plain) {
      ['nuclei', ...(plain ? [] : ['scan']), 'edge', 'shade'].forEach(compile);
      const [file, plane] = await Promise.all([parts(near), plain ? null : picture(scan, 'R8', 'RED', { aslant: true })]);
      await ready();
      if (!lost) have.near = { ...surfaces(file), scan: plane, plane: file.head.scan };
    },
    async focus({ focus }) {
      ['nuclei', 'lines', 'show', 'glow', 'edge', 'shade'].forEach(compile);
      const file = await parts(focus), tracts = await fibers(file, ORIGINS, 60);
      await ready();
      if (!lost) Object.assign(have, { atlas: surfaces(file), tracts });
    },
    // the connectome (in a wide window `more` of it) and what passes the site
    async wires({ wires, site, half }) {
      ['lines', 'show'].forEach(compile);
      const [all, some, inner] = await Promise.all([parts(wires), parts(site), parts(half)]), made = await fibers(all, ORIGINS, 95), passes = await fibers(some, [CONTACT], 20, SITE), left = await fibers(inner, ORIGINS, 95);
      await ready();
      if (!lost) Object.assign(have, { wires: made, site: passes, half: left });
    },
    async more({ more }) {
      const made = await fibers(await parts(more), ORIGINS, 95);
      if (!lost) have.more = made;
    },
    async circuits({ circuits: sheet, arrival }) {
      compile('circuits');
      const [pictures, when] = await Promise.all([picture(sheet, 'R8', 'RED'), picture(arrival, 'R8', 'RED', { smaller: false })]);
      await ready();
      if (!lost) Object.assign(have, { circuits: pictures, arrival: when });
    },
  };

  return {
    get lost() { return lost; },
    has: name => Boolean(have[name]),
    add: (name, urls, ...more) => add[name](urls, ...more),
    // what it takes to be drawn on is given back while nobody looks
    rest() { if (canvas.width > 1) { canvas.width = canvas.height = 1; sum?.free(); } },
    close() { lost = true; gl.getExtension('WEBGL_lose_context')?.loseContext(); },

    // width, height: the picture in CSS px, `ratio` device px to one; where `centre` is, which `shift` (CSS px) puts beside the middle,
    // `across` mm are `wide` CSS px; it ends softly, at its top from `roof` to `top` px, at its foot in `foot`, `floor` px above it. The rest:
    // see shot.js. `shades`: [top, bottom (px from the picture's top), how deep, and so much more of that under them] of each shade under words
    draw(s) {
      const w = Math.round(s.width * s.ratio), h = Math.round(s.height * s.ratio);
      if (lost || !w || !h) return;
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      const back = towards(s.azimuth, s.elevation), across = unit(cross([0, 0, 1], back)), up = cross(back, across);
      const far = s.across * FAR, eye = s.centre.map((v, i) => v + back[i] * far), side = s.wide ?? s.width * (s.zoom ?? 1);
      const near = far * 0.15, end = far + 400, deep = (end + near) / (end - near), shift = s.shift ?? [0, 0];
      const sx = 2 * FAR * side / s.width, sy = 2 * FAR * side / s.height, ox = 2 * shift[0] / s.width, oy = -2 * shift[1] / s.height;
      const column = i => [sx * across[i] - ox * back[i], sy * up[i] - oy * back[i], -deep * back[i], -back[i]];
      const e = [across, up, back].map(v => dot(v, eye));
      const view = new Float32Array([...column(0), ...column(1), ...column(2), ox * e[2] - sx * e[0], oy * e[2] - sy * e[1], deep * e[2] - 2 * end * near / (end - near), e[2]]);
      // what has just been loaded comes up, and does not jump into the picture
      const came = name => { if (!have[name]) return 0; since[name] ??= s.time; return ramp(s.time - since[name], 0, 0.5); };
      const lamps = Object.fromEntries(Object.entries(LAMPS.brain).map(([key, to]) => [key, unit(to.map((v, i) => LAMPS.start[key][i] + (v - LAMPS.start[key][i]) * (s.lamps ?? 1)))]));

      let program;
      const use = (name, values) => {
        program = programs[name];
        gl.useProgram(program.made);
        let unit_ = 0;
        for (const [key, value] of Object.entries({ uView: view, uEye: eye, uDeep: +summed, ...values })) {
          const at = program.at[key];
          if (at === undefined) continue;
          if (key === 'uView') gl.uniformMatrix4fv(at, false, value);
          else if (typeof value === 'number') gl.uniform1f(at, value);
          else if (value instanceof WebGLTexture) { gl.activeTexture(gl.TEXTURE0 + unit_); gl.bindTexture(gl.TEXTURE_2D, value); gl.uniform1i(at, unit_++); }
          else gl[`uniform${value.length}f`](at, ...value);
        }
      };
      const sheet = () => { gl.bindVertexArray(nothing); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };

      // (the light is summed in a picture that is not finer than LIGHTS device pixels to one: fibers are soft)
      const shine = s.tracts?.light > 0 || s.wires?.light > 0 || s.site?.light > 0 || s.circuits?.some(k => k.grown > 0);
      const k = Math.min(1, (s.lights ?? 2) / s.ratio), [lw, lh] = [w, h].map(v => Math.round(v * k)), summed = Boolean(shine && sum && programs.show?.at && sum.begin(lw, lh)), [dw, dh] = summed ? [lw, lh] : [w, h];
      gl.viewport(0, 0, dw, dh);
      gl.clearColor(0, 0, 0, 1);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.disable(gl.CULL_FACE);
      const ground = () => {
        const { z, box } = have.near.plane;
        use('scan', { uBox: box, uAt: z, uUpright: 0, uPicture: have.near.scan, uLight: s.scan.light, uDim: s.scan.dim ?? 0, uPool: s.scan.pool, uMiddle: s.scan.middle ?? [8, -13], uFrom: s.scan.from ?? -99, uTo: 999, uSite: CONTACT.slice(0, 2) });
        sheet();
      };
      // (as it opens it comes last, so that what is under it shows through)
      const opens = s.scan?.from > -44, lies = s.scan?.light > 0.004 && have.near;
      if (lies && !opens) ground();
      gl.enable(gl.CULL_FACE);
      // some of a set's nuclei: `there` as a whole, `glass`: only their edges. As far as they are that much there (`hides`), one does
      // not see through them what lies behind
      const nuclei = (set, { there = 1, light = 1, glass = 0, shine = 0, hides = 0.4, pool = [998, 999], dim = 1, from = -99, at = CONTACT }, only) => {
        if (there <= 0) return;
        use('nuclei', { ...lamps, uUnit: set.unit, uThere: there, uLight: light, uGlass: glass, uShine: shine, uPool: pool, uDim: dim, uFrom: from, uSite: at });
        gl.bindVertexArray(set.array);
        // (first only where they are: what is hardly there yet hides nothing, or it would be a black shape in front of the slice)
        const partly = there * (1 - glass) < 1 || !dim || from > 0;
        for (const whole of partly ? [hides, 0] : [0]) {
          gl.uniform1f(program.at.uWhole, whole);
          gl.colorMask(!whole, !whole, !whole, !whole);
          gl.depthMask(!partly || whole > 0);
          for (const mesh of set.meshes) if (only(mesh.name)) gl.drawElements(gl.TRIANGLES, mesh.corners, gl.UNSIGNED_SHORT, mesh.from);
        }
        gl.colorMask(true, true, true, true);
        gl.depthMask(true);
      };
      const some = (name, how, only) => { if (have[name]) nuclei(have[name], how, only); };
      // (of the nuclei around the target those on the right only as far as they are wanted)
      const target = name => name === 'STN_left';
      if (s.nuclei) for (const [side, there] of [['right', s.nuclei.right ?? 1], ['left', 1]]) some('near', { ...s.nuclei, glass: 0, there }, name => name.endsWith(side) && !target(name));
      if (s.lead && have.lead) {
        use('lead', { uTip: CONTACT.map((v, i) => v + AXIS[i] * (s.lead.out - 3.75)), uX: lead.x, uY: lead.y, uAxis: AXIS, uAcross: across, uUp: up, uSurfaces: have.lead, uThere: s.lead.there, uLight: s.lead.light, uHot: 3.75 + s.lead.hot, uOn: s.lead.on, uEnds: s.lead.ends, uAhead: s.lead.ahead ?? 0 });
        gl.bindVertexArray(lead.array);
        // (it hides what is behind it only as far up as it is all there)
        for (const whole of [0, 1]) {
          gl.uniform1f(program.at.uWhole, whole);
          gl.depthMask(Boolean(whole));
          gl.colorMask(!whole, !whole, !whole, !whole);
          gl.drawElements(gl.TRIANGLES, lead.count, gl.UNSIGNED_SHORT, 0);
        }
        gl.colorMask(true, true, true, true);
      }
      // (the target after it, as one can see the electrode in it)
      if (s.nuclei) some('near', s.nuclei, target);
      if (s.around) some('atlas', s.around, () => true);
      gl.disable(gl.CULL_FACE);
      gl.depthMask(false);
      if (lies && opens) ground();
      // The fibers, over what is solid, which hides those behind it
      const threads = (names, how, { light = 1, grown = 1, front = -999, wave = 0, share = 1, wide = 1 } = {}, from = CONTACT) => {
        const there = came(names[0]);
        if (!have[names[0]] || !(light * there > 0.004) || grown <= 0) return;
        const made = MADE[how], unit_ = dw / s.width, most = share * Math.min(1, s.detail + 0.1);
        // (fewer streamlines need more light each; and where it is not summed, it must not burn out)
        const strength = (have.more && how === 'wires' ? 0.4 : 1) * (summed ? 1 : 0.25);
        gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
        for (const name of names) {
          const set = have[name];
          if (!set) continue;
          use('lines', { ...made, uSolid: 0, uWide: Math.max(1, made.uWide * wide * unit_), uLight: made.uLight * light * there * strength * (name === names[0] ? 1 : came(name)), uUnit: set.unit, uPixels: [dw, dh], uFog: [far - 70, far + 80], uFrom: from, uGrow: grown, uFront: front, uWave: wave, uShare: how === 'tracts' ? most : 1 });
          gl.bindVertexArray(set.array);
          // (a connectome's streamlines lie in no order: so many of them)
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.round((how === 'wires' ? most : 1) * (set.points - 1)));
        }
        gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      };
      // (as round cables, which hide some of what is behind them: `solid` of a set, over its light)
      const cables = (name, how, mm, solid, { light = 1, grown = 1, front = -999, wave = 0, taper = 0 }) => {
        const set = have[name], there = came(name) * light * solid;
        if (!set || !summed || !(there > 0.004) || grown <= 0) return;
        gl.depthMask(true);
        use('lines', { ...MADE[how], ...lamps, uSolid: 1, uThere: there, uTaper: taper, uClear: 1.1 * MADE[how].uClear, uWide: Math.max(1.15 * Math.max(1, dw / s.width * 0.6), 2 * mm * sx * dw / 2 / far), uLight: 1, uUnit: set.unit, uPixels: [dw, dh], uFog: [9e3, 9e4], uFrom: CONTACT, uGrow: grown, uFront: front, uWave: wave, uShare: 1 });
        gl.bindVertexArray(set.array);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, set.points - 1);
        gl.depthMask(false);
      };
      if (s.tracts) { threads(['tracts'], 'tracts', s.tracts); cables('tracts', 'tracts', 0.1, s.tracts.solid ?? 0, { ...s.tracts, taper: 1 }); }
      if (s.wires) { threads(['wires', 'more'], 'wires', s.wires); cables('half', 'wires', 0.155, s.wires.solid ?? 0, { ...s.wires, light: s.wires.cables ?? 1 }); }
      if (s.site) threads(['site'], 'site', s.site);
      // (in front of all)
      if (have.circuits && s.circuits?.some(k => k.grown > 0)) {
        const x = unit(cross([0, 0, 1], VIEW.out)), y = cross(VIEW.out, x), size = VIEW.size * (VIEW.far - VIEW.depth) / VIEW.far;
        use('circuits', { uRect: circuits.rect, uAt: VIEW.at.map((v, i) => v + VIEW.out[i] * VIEW.depth), uAcross: x.map(v => v * size), uUp: y.map(v => v * size), uPicture: have.circuits, uArrival: have.arrival, uWave: s.pulse, uHead: s.head ?? 0, uFine: Math.max(0, Math.log2(1024 / ((circuits.rect[2] - circuits.rect[0]) * size * (sx * dw / 2) / far))) });
        gl.uniform4fv(program.at.uTiles, circuits.groups.flatMap(group => group.tile));
        gl.uniform3fv(program.at.uColours, circuits.groups.flatMap(group => group.color));
        gl.uniform1fv(program.at.uGrown, s.circuits.map(k => k.grown));
        gl.uniform1fv(program.at.uLit, s.circuits.map(k => k.light * came('circuits')));
        gl.uniform1fv(program.at.uFront, s.circuits.map(k => k.front ?? 0));
        gl.disable(gl.DEPTH_TEST);
        sheet();
        gl.enable(gl.DEPTH_TEST);
      }


      gl.disable(gl.DEPTH_TEST);
      if (s.body?.there > 0 && have.lead) {
        // an ellipsoid of revolution, as it lies on the screen
        const lies = [dot(AXIS, across), dot(AXIS, up)], long = Math.hypot(...lies), [x, y] = lies.map(v => v / long), { at, along, wide, aside } = s.body;
        use('body', { uAt: CONTACT.map((v, i) => v + AXIS[i] * at + (across[i] * y - up[i] * x) * aside), uAcross: across, uUp: up, uShape: [Math.sqrt((along * long) ** 2 + wide ** 2 * (1 - long * long)), wide, x, y], uSurfaces: have.lead, uThere: s.body.there });
        sheet();
      }
      if (summed) {
        sum.end(lw, lh);
        gl.viewport(0, 0, w, h);
        gl.disable(gl.BLEND);
        use('show', { uPicture: sum.texture });
        gl.bindVertexArray(nothing);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.enable(gl.BLEND);
      }
      if (s.glow > 0.004 && programs.glow?.at) {
        gl.activeTexture(gl.TEXTURE0);
        const picture = again(w, h);
        gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
        use('glow', { uPicture: picture, uSize: [w, h], uNear: [2.5, 7, 19].map(px => Math.log2(px * s.ratio)), uGlow: s.glow });
        sheet();
      }
      const edge = (from, to, gone) => { use('edge', { uFrom: [2 * from / h - 1, 2 * to / h - 1], uGone: gone }); sheet(); };
      gl.blendFuncSeparate(gl.ZERO, gl.SRC_ALPHA, gl.ZERO, gl.ONE);
      if (s.top > 0) edge(h - s.top * s.ratio, h, [h - (s.roof ?? 0) * s.ratio, h - s.top * s.ratio]);
      if (s.foot > 0) edge(0, ((s.floor ?? 0) + s.foot) * s.ratio, [(s.floor ?? 0) * s.ratio, ((s.floor ?? 0) + s.foot) * s.ratio]);
      for (const [top, bottom, deep, under] of s.shades ?? []) {
        const band = [h - bottom * s.ratio, h - top * s.ratio];
        use('shade', { uFrom: [-1, 2 * band[1] / h - 1], uBand: band, uDeep: deep, uUnder: under });
        sheet();
      }
      gl.bindVertexArray(null);
    },
  };
}
