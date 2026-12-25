// The live pictures of the Home story (assets/js/home-story.js): the FOCUS atlas, a whole-brain connectome and
// the circuits behind four symptoms, drawn in the browser with WebGL 2. No library: a streamline is a chain of
// segments, each drawn as a narrow rectangle facing the screen; a nucleus is a lit surface. Everything is
// drawn on black and light adds up (additive blending), so nothing has to be sorted. The light is summed in a
// half-float picture first and then compressed (TONE_FRAGMENT): where thousands of streamlines cross, the sum
// keeps its hue and does not burn out to white. Where a browser cannot draw into such a picture the lines are
// drawn faintly instead.
//
// The atlas and the connectome come as streamlines and surfaces (the files that
// scripts/story/build_story_data.py writes). THE SYMPTOM CIRCUITS DO NOT: that atlas must not be published,
// so the page gets one flat picture of each tract, taken from one point of view by
// scripts/story/draw_circuits.py, and lays it over the connectome. That is why the camera stands still from
// HOLD on, at the view those pictures were taken from (it comes with them: `circuits.view`), and why from there
// the picture comes nearer only by being enlarged (ZOOM), which moves every point of it alike. A picture says
// for each of its points how much light the tract adds there and when its lines arrive, so the tract can
// still grow out of the nucleus (LAYER_FRAGMENT).
//
// One number moves it all, `u`, the reader's place in the three steps (the caller derives it from the scroll):
//   0 to 1  the FOCUS atlas: nuclei around the subthalamic nucleus, its tracts growing out of them
//   1 to 2  the camera steps back and turns to where it will stand; tracts and nuclei go (the subthalamic
//           nucleus stays), and the connectome grows outwards from that region to the cortex
//   2 to 3  the camera stands; the connectome fades to a veil, and the four symptom circuits grow in, one
//           after the other
// The camera turns one way only; nothing here runs on a clock.
//
// The phone tells the same story in a scene of its own: assets/js/story/journey.js.

const RAD = Math.PI / 180;
const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
const ease = x => x * x * (3 - 2 * x);
const ramp = (x, from, to) => ease(clamp((x - from) / (to - from)));
// a value from keys [[u, value], …]: eased between neighbours, held outside
const along = (keys, u) => {
  if (u <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (u < keys[i][0]) {
      const k = ease((u - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]));
      const a = keys[i - 1][1];
      const b = keys[i][1];
      return typeof a === 'number' ? a + (b - a) * k : a.map((v, j) => v + (b[j] - v) * k);
    }
  }
  return keys[keys.length - 1][1];
};

// The journey. Angles in degrees: azimuth 180 looks at the brain from the front, 90 from its right side;
// distances and targets in MNI millimetres. It ends at HOLD, in `view`: where the circuits' pictures were
// taken from (VIEW where there are none).
const HOLD = 2;
const VIEW = { azimuth: 66, elevation: 10, distance: 400, target: [0, -10, 16], fov: 26 };
const journey = view => ({
  azimuth: [[-0.3, 214], [1, 176], [HOLD, view.azimuth]],
  elevation: [[0, 16], [1, 12], [HOLD, view.elevation]],
  distance: [[0.8, 185], [1.4, 455], [HOLD, view.distance]],
  target: [[0.8, [0, -15, -7]], [1.4, [0, -17, 9]], [HOLD, view.target]],
});
const ZOOM = [[HOLD, 1], [3, 1.08]];
const SWAY = [1.6, HOLD]; // the pointer turns the view a little, until the camera stands
// when what is shown: [from, to] in u
const NUCLEI_IN = [-0.1, 0.06];
const NUCLEI_OUT = [1.05, 1.5];
const TRACTS_GROW = [0.06, 0.66];
const TRACTS_OUT = [0.9, 1.32];
const CONNECTOME_GROW = [0.98, 1.74];
const CONNECTOME_VEIL = [1.9, 2.2];
const CIRCUITS_FROM = 2.1;
const CIRCUIT_EVERY = 0.19;
const CIRCUIT_GROWS = 0.26;
// where a set grows from: the two subthalamic nuclei (their centres in the FOCUS atlas)
const ORIGINS = [[11.9, -13.6, -7.4], [-11.9, -13.6, -7.4]];
const STRIDE = 24; // bytes per point: x y z t (float32), r g b delay (uint8), fibre mark, seed, 0, 0 (uint8)

const LINE_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec2 corner;
layout(location = 1) in vec4 a;
layout(location = 2) in vec4 b;
layout(location = 3) in vec4 tint;
layout(location = 4) in vec2 ia;
layout(location = 5) in vec2 ib;
uniform mat4 uView, uProj;
uniform vec2 uPx, uShift, uFog;
uniform float uWidth, uGrow, uSpread, uSoft, uAlpha, uFogMin, uShare;
uniform int uMode;
out vec3 vColour;
out float vAcross, vT, vAlpha;
flat out float vFront;
void main() {
  float front = clamp((uGrow - tint.a * uSpread) / max(1.0 - uSpread, 0.001), 0.0, 1.0) * (1.0 + uSoft);
  vec4 va = uView * vec4(a.xyz, 1.0), vb = uView * vec4(b.xyz, 1.0);
  vec4 ca = uProj * va, cb = uProj * vb;
  if (abs(ia.x - ib.x) > 0.002 || front <= 0.0 || min(a.w, b.w) > front || ia.y > uShare || ca.w < 1.0 || cb.w < 1.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec2 sa = ca.xy / ca.w * uPx * 0.5, sb = cb.xy / cb.w * uPx * 0.5;
  vec2 d = sb - sa;
  float l = length(d);
  d = l > 0.00001 ? d / l : vec2(1.0, 0.0);
  float reach = uWidth * 0.5 + 1.0;
  vec4 c = mix(ca, cb, corner.x);
  c.xy += vec2(-d.y, d.x) * corner.y * reach / (uPx * 0.5) * c.w;
  c.xy += uShift * c.w;
  gl_Position = c;
  vec3 dir = normalize(b.xyz - a.xyz);
  vColour = uMode == 0 ? mix(abs(dir), vec3(1.0), 0.12) : tint.rgb; // by its direction, or its own colour
  float fog = mix(1.0, uFogMin, clamp((-mix(va.z, vb.z, corner.x) - uFog.x) / (uFog.y - uFog.x), 0.0, 1.0));
  vAlpha = uAlpha * fog * (0.6 + 0.4 * ia.y);
  vAcross = corner.y * reach;
  vT = mix(a.w, b.w, corner.x);
  vFront = front;
}`;
const LINE_FRAGMENT = `#version 300 es
precision highp float;
uniform float uWidth, uSoft;
in vec3 vColour;
in float vAcross, vT, vAlpha;
flat in float vFront;
out vec4 colour;
void main() {
  float edge = 1.0 - smoothstep(uWidth * 0.5 - 0.5, uWidth * 0.5 + 0.5, abs(vAcross));
  float tip = 1.0 - smoothstep(vFront - uSoft, vFront, vT);
  colour = vec4(vColour * (vAlpha * edge * tip), 1.0);
}`;
const MESH_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
uniform mat4 uView, uProj;
uniform vec2 uShift;
out vec3 vNormal, vEye;
void main() {
  vec4 v = uView * vec4(position, 1.0);
  vNormal = mat3(uView) * normal;
  vEye = v.xyz;
  vec4 c = uProj * v;
  c.xy += uShift * c.w;
  gl_Position = c;
}`;
const MESH_FRAGMENT = `#version 300 es
precision highp float;
uniform vec3 uColour;
uniform float uAlpha, uGain;
in vec3 vNormal, vEye;
out vec4 colour;
void main() {
  vec3 n = normalize(vNormal);
  vec3 eye = normalize(-vEye);
  if (dot(n, eye) < 0.0) n = -n;
  float lit = max(dot(n, normalize(vec3(-0.45, 0.6, 0.66))), 0.0);
  float rim = pow(1.0 - max(dot(n, eye), 0.0), 2.6);
  vec3 c = uColour * (0.3 + 0.8 * lit) + rim * 0.3 * (uColour + 0.2);
  colour = vec4(c * uAlpha * uGain, uAlpha);
}`;
// The summed light, compressed: the brightest channel follows 1 - exp(-x) and the others keep their share of
// it, so a dense bundle is a full colour, not white. uDim darkens the picture under the words: (axis: 0 across,
// 1 up; from, to, floor) in the window's coordinates from -1 to 1.
const TONE_VERTEX = `#version 300 es
out vec2 vAt;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vAt = p;
  gl_Position = vec4(p, 0.0, 1.0);
}`;
const TONE_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uLight;
uniform vec4 uDim;
in vec2 vAt;
out vec4 colour;
void main() {
  vec3 c = texture(uLight, vAt * 0.5 + 0.5).rgb;
  float peak = max(max(c.r, c.g), c.b);
  vec3 mapped = peak > 0.0 ? c * ((1.0 - exp(-peak)) / peak) : vec3(0.0);
  mapped = mix(mapped, vec3(1.0), 0.3 * smoothstep(2.5, 9.0, peak));
  float dim = mix(uDim.w, 1.0, smoothstep(uDim.y, uDim.z, uDim.x < 0.5 ? vAt.x : vAt.y));
  colour = vec4(mapped * dim, 1.0);
}`;

// A circuit's picture, laid over the view: uRect is where it lies in the window, uTile its part of the sheet.
// In the sheet red is the light (1 - exp(-light)), green when the first of the tract's lines arrives there
// and blue when the last one has (0 to 1): the light comes in between those two moments of uGrow.
const LAYER_VERTEX = `#version 300 es
uniform vec4 uRect, uTile;
out vec2 vAt;
void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vAt = vec2(uTile.x + uTile.z * corner.x, uTile.y + uTile.w * (1.0 - corner.y));
  gl_Position = vec4(mix(uRect.xy, uRect.zw, corner), 0.0, 1.0);
}`;
const LAYER_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uSheet;
uniform vec3 uColour;
uniform float uGrow, uAlpha;
in vec2 vAt;
out vec4 colour;
void main() {
  vec3 t = texture(uSheet, vAt).rgb;
  float light = -log(1.0 - min(t.r, 0.996));
  float shown = smoothstep(t.g, max(t.g, t.b) + 0.045, uGrow);
  colour = vec4(uColour * (light * shown * uAlpha), 1.0);
}`;

const fetched = async url => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response;
};
async function read(url) {
  const buffer = await (await fetched(url)).arrayBuffer();
  const length = new DataView(buffer).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
  const block = (name, Type) => {
    const [offset, bytes] = head.blocks[name];
    return new Type(buffer, 4 + length + offset, bytes / Type.BYTES_PER_ELEMENT);
  };
  return { head, block };
}

// the streamlines of a file: how many points each has, and all points in millimetres
function streamlines({ head, block }) {
  const counts = block('counts', Uint16Array);
  let total = 0;
  for (const n of counts) total += n;
  const xyz = new Float32Array(total * 3);
  const unit = head.unit;
  if (head.fibres.encoding === 'delta8') {
    const starts = block('starts', Int16Array);
    const steps = block('steps', Int8Array);
    let p = 0;
    let s = 0;
    for (let i = 0; i < counts.length; i++) {
      let x = starts[i * 3];
      let y = starts[i * 3 + 1];
      let z = starts[i * 3 + 2];
      for (let k = 0; k < counts[i]; k++) {
        if (k) { x += steps[s++]; y += steps[s++]; z += steps[s++]; }
        xyz[p++] = x * unit; xyz[p++] = y * unit; xyz[p++] = z * unit;
      }
    }
  } else {
    const points = block('points', Int16Array);
    for (let i = 0; i < xyz.length; i++) xyz[i] = points[i] * unit;
  }
  return { counts, xyz, total, colours: head.fibres.colours ? block('colours', Uint8Array) : null };
}

// The points as the line program wants them. A streamline grows from its point nearest to an origin, in
// both directions (t: 0 there, 1 at its farther end), and starts the later the farther that point is from
// the origin (delay), so a set grows outwards as a whole.
function pack({ counts, xyz, total, colours }, reach) {
  const data = new ArrayBuffer(total * STRIDE);
  const floats = new Float32Array(data);
  const bytes = new Uint8Array(data);
  let seed = 0x9e3779b9;
  const random = () => { // mulberry32
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let first = 0;
  const arc = new Float32Array(65536);
  for (let i = 0; i < counts.length; i++) {
    const n = counts[i];
    let nearest = 0;
    let least = Infinity;
    for (let k = 0; k < n; k++) {
      const at = (first + k) * 3;
      if (k) arc[k] = arc[k - 1] + Math.hypot(xyz[at] - xyz[at - 3], xyz[at + 1] - xyz[at - 2], xyz[at + 2] - xyz[at - 1]);
      else arc[0] = 0;
      for (const o of ORIGINS) {
        const d = Math.hypot(xyz[at] - o[0], xyz[at + 1] - o[1], xyz[at + 2] - o[2]);
        if (d < least) { least = d; nearest = k; }
      }
    }
    const span = Math.max(arc[nearest], arc[n - 1] - arc[nearest], 0.001);
    const delay = Math.round(clamp(least / reach) * 255);
    const mark = (i % 250) + 1;
    const chance = Math.floor(random() * 256);
    for (let k = 0; k < n; k++) {
      const p = first + k;
      floats.set([xyz[p * 3], xyz[p * 3 + 1], xyz[p * 3 + 2], Math.abs(arc[k] - arc[nearest]) / span], p * 6);
      const at = p * STRIDE + 16;
      if (colours) bytes.set([colours[i * 3], colours[i * 3 + 1], colours[i * 3 + 2]], at);
      bytes[at + 3] = delay;
      bytes[at + 4] = mark;
      bytes[at + 5] = chance;
    }
    first += n;
  }
  return data;
}

function program(gl, vertex, fragment) {
  const made = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(made, shader);
  }
  gl.linkProgram(made);
  if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(made));
  const uniforms = {};
  for (let i = 0; i < gl.getProgramParameter(made, gl.ACTIVE_UNIFORMS); i++) {
    const { name } = gl.getActiveUniform(made, i);
    uniforms[name] = gl.getUniformLocation(made, name);
  }
  return { made, uniforms };
}

function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
}
function lookAt(eye, target) { // up is +z (superior)
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const z = unit(sub(eye, target));
  const x = unit(cross([0, 0, 1], z));
  const y = cross(z, x);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
}

// urls: { focus, connectome: [first, more], circuits }; `more` is loaded only when `dense`. `circuits` is what
// scripts/story/draw_circuits.py wrote beside the sheet of pictures (data/story_circuits.json): view, rect and
// groups (name, color, tile); without it, or without urls.circuits, no circuits are shown.
export function createBrain(canvas, urls, { dense, circuits = null }) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
  if (!gl) return null;
  const lines = program(gl, LINE_VERTEX, LINE_FRAGMENT);
  const solids = program(gl, MESH_VERTEX, MESH_FRAGMENT);
  const tone = program(gl, TONE_VERTEX, TONE_FRAGMENT);
  const layer = program(gl, LAYER_VERTEX, LAYER_FRAGMENT);
  const groups = (urls.circuits && circuits?.groups) || [];
  const stand = { ...VIEW, ...(groups.length ? circuits.view : null) }; // where the camera stands from HOLD on
  const path = journey(stand);
  let sheet = null; // the circuits' pictures, as a texture
  // the picture the light is summed in: drawn with four samples a pixel, resolved into a texture
  const deep = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  const light = deep ? { drawn: gl.createFramebuffer(), colour: gl.createRenderbuffer(), depth: gl.createRenderbuffer(), resolved: gl.createFramebuffer(), texture: gl.createTexture(), width: 0, height: 0, good: true } : null;
  const fit = (width, height) => {
    if (!light || (light.width === width && light.height === height)) return;
    Object.assign(light, { width, height });
    const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    gl.bindRenderbuffer(gl.RENDERBUFFER, light.colour);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA16F, width, height);
    gl.bindRenderbuffer(gl.RENDERBUFFER, light.depth);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, light.drawn);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, light.colour);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, light.depth);
    light.good = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindTexture(gl.TEXTURE_2D, light.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
    gl.bindFramebuffer(gl.FRAMEBUFFER, light.resolved);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, light.texture, 0);
    light.good &&= gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };
  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, -1, 0, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  const sets = {}; // name -> { vao, points, groups }
  const meshes = []; // { name, colour, first, count, core }
  let meshVao = null;
  let lost = false;
  let lastKey = '';
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); lost = true; });

  const addLines = (name, file, reach) => {
    const set = streamlines(file);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, pack(set, reach), gl.STATIC_DRAW);
    for (let i = 1; i <= 5; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
    const groups = (file.head.fibres.groups ?? []).map(group => {
      let first = 0;
      for (let i = 0; i < group.fibres[0]; i++) first += set.counts[i];
      let points = 0;
      for (let i = 0; i < group.fibres[1]; i++) points += set.counts[group.fibres[0] + i];
      return { name: group.name, colour: group.color, first, points };
    });
    sets[name] = { vao, buffer, points: set.total, groups };
  };
  const addMeshes = (file, core) => {
    const list = file.head.meshes;
    const vertices = file.block('vertices', Int16Array);
    const indices = file.block('indices', Uint16Array);
    const unit = file.head.unit;
    const positions = new Float32Array(vertices.length);
    for (let i = 0; i < vertices.length; i++) positions[i] = vertices[i] * unit;
    const normals = new Float32Array(vertices.length);
    const all = new Uint32Array(indices.length);
    for (const mesh of list) {
      const [vFirst] = mesh.vertices;
      const [iFirst, iCount] = mesh.indices;
      for (let i = iFirst; i < iFirst + iCount; i += 3) {
        const [a, b, c] = [indices[i] + vFirst, indices[i + 1] + vFirst, indices[i + 2] + vFirst];
        all[i] = a; all[i + 1] = b; all[i + 2] = c;
        const [ax, ay, az] = [positions[a * 3], positions[a * 3 + 1], positions[a * 3 + 2]];
        const [ux, uy, uz] = [positions[b * 3] - ax, positions[b * 3 + 1] - ay, positions[b * 3 + 2] - az];
        const [vx, vy, vz] = [positions[c * 3] - ax, positions[c * 3 + 1] - ay, positions[c * 3 + 2] - az];
        const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
        for (const p of [a, b, c]) { normals[p * 3] += n[0]; normals[p * 3 + 1] += n[1]; normals[p * 3 + 2] += n[2]; }
      }
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    for (const [location, array] of [[0, positions], [1, normals]]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, array, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 0, 0);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, all, gl.STATIC_DRAW);
    meshVao = vao;
    for (const mesh of list) meshes.push({ name: mesh.name, colour: mesh.color, first: mesh.indices[0], count: mesh.indices[1], core: mesh.name === core });
  };

  const drawLines = (set, first, points, values) => {
    if (!set || points < 2) return;
    const u = lines.uniforms;
    gl.bindVertexArray(set.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, set.buffer);
    const at = first * STRIDE;
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, STRIDE, at);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, STRIDE, at + STRIDE);
    gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, STRIDE, at + 16);
    gl.vertexAttribPointer(4, 2, gl.UNSIGNED_BYTE, true, STRIDE, at + 20);
    gl.vertexAttribPointer(5, 2, gl.UNSIGNED_BYTE, true, STRIDE, at + STRIDE + 20);
    gl.uniform1f(u.uWidth, values.width);
    gl.uniform1f(u.uGrow, values.grow);
    gl.uniform1f(u.uSpread, values.spread ?? 0);
    gl.uniform1f(u.uSoft, values.soft ?? 0.08);
    gl.uniform1f(u.uAlpha, values.alpha);
    gl.uniform1f(u.uShare, values.share ?? 1);
    gl.uniform1i(u.uMode, values.mode);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, points - 1);
  };

  // the sheet as it is: its numbers are not colours, so nothing may convert them
  const picture = async url => {
    const bitmap = await createImageBitmap(await (await fetched(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    if (lost) { bitmap.close(); return; }
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, bitmap);
    gl.generateMipmap(gl.TEXTURE_2D);
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
    bitmap.close();
    sheet = texture;
  };

  return {
    // `all`: wait for the whole connectome too (for a still). Everything is asked for at once, and taken up
    // in the order in which the story shows it.
    async load(all = false) {
      const asked = {
        focus: read(urls.focus),
        first: read(urls.connectome[0]),
        sheet: groups.length ? picture(urls.circuits) : null,
        more: dense && urls.connectome[1] ? read(urls.connectome[1]) : null,
      };
      // (one that fails must not go unheard while an earlier one is awaited)
      for (const wait of Object.values(asked)) wait?.catch(() => {});
      const focus = await asked.focus;
      addMeshes(focus, 'STN');
      addLines('focus', focus, 60);
      addLines('connectome', await asked.first, 95);
      await asked.sheet;
      // the rest of the connectome may come while the first part is already on show
      const rest = asked.more?.then(more => { if (!lost) { addLines('more', more, 95); lastKey = ''; } });
      if (all) await rest;
    },
    // how far each circuit has grown at u (0 to 1 each), for the legend beside the picture
    grown: u => groups.map((_, k) => clamp((u - CIRCUITS_FROM - k * CIRCUIT_EVERY) / CIRCUIT_GROWS)),
    // `still` (scripts/story/render_stills.mjs): the picture alone, in the middle and undimmed; its value is
    // how much it is enlarged (1: as in a wide window). `cw`/`ch` are the canvas's cached CSS size so the caller need not
    // read layout after writing styles in the same frame.
    draw({ u, wide, px = 0, py = 0, still = 0, words = -0.34, cw = 0, ch = 0 }) {
      if (lost) return;
      const ratio = Math.min(devicePixelRatio || 1, 2);
      const width = Math.round((cw || canvas.clientWidth) * ratio);
      const height = Math.round((ch || canvas.clientHeight) * ratio);
      if (!width || !height) return;
      const key = `${u.toFixed(4)}|${px.toFixed(3)}|${py.toFixed(3)}|${words.toFixed(3)}|${width}x${height}|${wide ? 1 : 0}|${still}`;
      if (key === lastKey && !still) return;
      lastKey = key;
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      fit(width, height);
      const summed = !!light?.good;
      // without the summing picture every line has to be faint enough not to burn out
      const share = summed ? 1 : 0.22;
      gl.bindFramebuffer(gl.FRAMEBUFFER, summed ? light.drawn : null);
      gl.viewport(0, 0, width, height);
      const aspect = width / height;
      const sway = 1 - ramp(u, ...SWAY);
      const azimuth = (along(path.azimuth, u) - px * 7 * sway) * RAD;
      const elevation = (along(path.elevation, u) + py * 4 * sway) * RAD;
      const distance = along(path.distance, u);
      const target = along(path.target, u);
      // in a narrow window the picture is made smaller until the brain fits its width
      const zoom = along(ZOOM, u) * (still || Math.min(1, aspect / (wide ? 1.5 : 0.98)));
      const eye = [
        target[0] + distance * Math.sin(azimuth) * Math.cos(elevation),
        target[1] - distance * Math.cos(azimuth) * Math.cos(elevation),
        target[2] + distance * Math.sin(elevation),
      ];
      const view = lookAt(eye, target);
      const proj = perspective(stand.fov * RAD, aspect, Math.max(1, distance - 220), distance + 260);
      proj[0] *= zoom;
      proj[5] *= zoom;
      // the picture stands to the right of the words (wide) or above them (narrow), and is dimmed under them
      // (narrow: `words` is where they begin, from 1 at the top of the canvas to -1 at its bottom)
      const shift = still ? [0, 0] : wide ? [0.3, 0] : [0, (1 + words) / 2];
      const dim = still ? [0, -1, 0, 1] : wide ? [0, -0.62, -0.1, 0.14] : [1, words - 0.3, words + 0.1, 0.14];

      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.BLEND);

      const nuclei = ramp(u, ...NUCLEI_IN);
      const others = nuclei * (1 - ramp(u, ...NUCLEI_OUT));
      if (meshVao && nuclei > 0) {
        gl.useProgram(solids.made);
        gl.uniformMatrix4fv(solids.uniforms.uView, false, view);
        gl.uniformMatrix4fv(solids.uniforms.uProj, false, proj);
        gl.uniform2fv(solids.uniforms.uShift, shift);
        gl.uniform1f(solids.uniforms.uGain, summed ? 1.7 : 1);
        gl.depthMask(true);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.bindVertexArray(meshVao);
        for (const mesh of meshes) {
          const alpha = mesh.core ? nuclei : others;
          if (alpha <= 0) continue;
          gl.uniform3fv(solids.uniforms.uColour, mesh.colour);
          gl.uniform1f(solids.uniforms.uAlpha, alpha);
          gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, mesh.first * 4);
        }
      }

      gl.useProgram(lines.made);
      gl.uniformMatrix4fv(lines.uniforms.uView, false, view);
      gl.uniformMatrix4fv(lines.uniforms.uProj, false, proj);
      gl.uniform2f(lines.uniforms.uPx, width, height);
      gl.uniform2fv(lines.uniforms.uShift, shift);
      gl.uniform2f(lines.uniforms.uFog, distance - 70, distance + 80);
      gl.uniform1f(lines.uniforms.uFogMin, 0.3);
      gl.depthMask(false);
      gl.blendFunc(gl.ONE, gl.ONE);

      const tracts = 1 - ramp(u, ...TRACTS_OUT);
      if (tracts > 0) {
        drawLines(sets.focus, 0, sets.focus?.points, { width: 1.2 * ratio, grow: clamp((u - TRACTS_GROW[0]) / (TRACTS_GROW[1] - TRACTS_GROW[0])), spread: 0.5, alpha: 0.26 * tracts * share, mode: 1 });
      }
      const grow = clamp((u - CONNECTOME_GROW[0]) / (CONNECTOME_GROW[1] - CONNECTOME_GROW[0]));
      if (grow > 0) {
        const veil = ramp(u, ...CONNECTOME_VEIL);
        // fewer streamlines need more light each
        const values = { width: 0.8 * ratio, grow, spread: 0.6, soft: 0.12, alpha: (sets.more ? 0.075 : 0.2) * (1 - 0.72 * veil) * share, share: 1 - 0.4 * veil, mode: 0 };
        drawLines(sets.connectome, 0, sets.connectome?.points, values);
        drawLines(sets.more, 0, sets.more?.points, values);
      }
      gl.depthMask(true);
      gl.bindVertexArray(null);
      if (sheet && u > CIRCUITS_FROM) {
        gl.useProgram(layer.made);
        gl.disable(gl.DEPTH_TEST);
        gl.bindTexture(gl.TEXTURE_2D, sheet);
        gl.uniform1i(layer.uniforms.uSheet, 0);
        // the part of the view the pictures show, in this window
        const [left, bottom, right, top] = circuits.rect;
        gl.uniform4f(layer.uniforms.uRect, left * zoom / aspect + shift[0], bottom * zoom + shift[1], right * zoom / aspect + shift[0], top * zoom + shift[1]);
        gl.uniform1f(layer.uniforms.uAlpha, share);
        groups.forEach((group, k) => {
          const from = CIRCUITS_FROM + k * CIRCUIT_EVERY;
          if (u <= from) return;
          gl.uniform4fv(layer.uniforms.uTile, group.tile);
          gl.uniform3fv(layer.uniforms.uColour, group.color);
          gl.uniform1f(layer.uniforms.uGrow, clamp((u - from) / CIRCUIT_GROWS));
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        });
      }
      if (!summed) return;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, light.drawn);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, light.resolved);
      gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(tone.made);
      gl.bindTexture(gl.TEXTURE_2D, light.texture);
      gl.uniform1i(tone.uniforms.uLight, 0);
      gl.uniform4fv(tone.uniforms.uDim, dim);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
