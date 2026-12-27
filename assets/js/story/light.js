// Fibers drawn as light, for the picture of the brain (scene.js): the tracts of the FOCUS atlas, a connectome, and what of one passes the
// stimulated site. A streamline is a chain of narrow ribbons that face the reader. Their light adds up, so nothing has to be sorted and
// one sees into the depth of a bundle; it is summed in a picture of half floats, and only then brought to what a screen can show (`show`): where
// thousands cross, the sum keeps its hue and does not burn out to white. What is solid is drawn into the same picture, as the
// light that comes out of it as its own colour again (DEEP), and hides the fibers behind it. Where a browser cannot draw into such a picture
// the lines are drawn faintly instead.
const breath = () => new Promise(done => setTimeout(done));

// for the shaders of what is solid: a colour as light (the reverse of `show`)
export const DEEP = `
uniform float uDeep;
vec3 deep(vec3 c) {
  float most = max(c.r, max(c.g, c.b)), m = min(most, 0.985);
  return uDeep > 0.5 && most > 0.0 ? c * (-log(1.0 - m) / most) : c;
}
`;
export const LIGHT = {
  // Each ribbon: its two points, how far along its streamline they are (0 where that is nearest to where the set grows from, 1 at its farther end),
  // its colour, when its streamline sets out, a number of it, and one by chance. uGrow: how far the set has grown; uSpread: how much later the
  // last streamline sets out than the first; uSoft: how soft its tip is. uFront: where a wave of light is (mm from uFrom), uWave how bright. uFog: from
  // where to where (mm from the eye) it gets darker. uShare: how many of the streamlines are drawn
  lines: [`#version 300 es
precision highp float;
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec3 aAt;
layout(location = 2) in float aAlong;
layout(location = 3) in vec4 aTint;
layout(location = 4) in vec4 aNumber;
layout(location = 5) in vec3 bAt;
layout(location = 6) in float bAlong;
layout(location = 7) in vec4 bNumber;
uniform mat4 uView;
uniform vec2 uPixels, uFog;
uniform vec3 uFrom, uEye;
uniform float uSolid, uUnit, uWide, uGrow, uSpread, uSoft, uLight, uShare, uWays, uClear, uFront, uWave;
out vec3 vColour, vOver, vTowards, vEye;
out vec2 vLit;
out float vAcross, vAlong, vLies;
flat out float vTip;
void main() {
  float grown = clamp((uGrow - aTint.a * uSpread) / max(1.0 - uSpread, 0.001), 0.0, 1.0) * (1.0 + uSoft);
  vec3 from = aAt * uUnit, to = bAt * uUnit;
  vec4 a = uView * vec4(from, 1.0), b = uView * vec4(to, 1.0);
  if (aNumber.x != bNumber.x || grown <= 0.0 || min(aAlong, bAlong) > grown || aNumber.y > uShare * 255.0 || a.w < 1.0 || b.w < 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 way = (b.xy / b.w - a.xy / a.w) * uPixels;
  float far = length(way), reach = uWide * 0.5 + 1.0 - uSolid;
  way = far > 1e-5 ? way / far : vec2(1.0, 0.0);
  gl_Position = mix(a, b, aCorner.x);
  gl_Position.xy += vec2(-way.y, way.x) * aCorner.y * reach / (uPixels * 0.5) * gl_Position.w;
  vec3 tint = uWays > 0.5 ? mix(abs(normalize(to - from)), vec3(1.0), 0.1) : aTint.rgb;
  tint = max(mix(vec3(dot(tint, vec3(0.333))), tint, uClear), 0.0);
  float after = distance(mix(from, to, aCorner.x), uFrom) - uFront;
  float bright = uLight * mix(1.0, 0.3, smoothstep(uFog.x, uFog.y, gl_Position.w)) * (0.6 + 0.4 * aNumber.y / 255.0);
  float wave = 1.0 + uWave * exp(-after * after / 160.0);
  vColour = uSolid > 0.5 ? min(tint * mix(1.0, wave, 0.5), 1.0) : tint * bright * wave;
  // (a round cable: which way its side and its front look)
  vec3 at = mix(from, to, aCorner.x), along = normalize(to - from);
  vEye = normalize(uEye - at);
  vOver = cross(vEye, along);
  vLies = length(vOver);
  vOver = normalize(vOver + 1e-5);
  vOver *= dot((uView * vec4(vOver, 0.0)).xy, vec2(-way.y, way.x)) < 0.0 ? -1.0 : 1.0;
  vTowards = cross(vOver, along);
  vTowards *= dot(vTowards, vEye) < 0.0 ? -1.0 : 1.0;
  float lit = mix(aNumber.z, bNumber.z, step(0.5, aCorner.x));
  vLit = vec2(floor(lit / 16.0), mod(lit, 16.0)) / 15.0;
  vAcross = aCorner.y * reach;
  vAlong = mix(aAlong, bAlong, aCorner.x);
  vTip = grown;
}`, `#version 300 es
precision highp float;
uniform float uWide, uSoft, uSolid, uThere, uTaper;
uniform vec3 uKey, uRim;
in vec3 vColour, vOver, vTowards, vEye;
in vec2 vLit;
in float vAcross, vAlong, vLies;
flat in float vTip;
out vec4 colour;
${DEEP}
void main() {
  float edge = 1.0 - smoothstep(uWide * 0.5 - 0.5, uWide * 0.5 + 0.5, abs(vAcross)), past = vTip - vAlong;
  // (what has just grown is brighter)
  float tip = smoothstep(0.0, uSoft, past) * (1.0 + 1.6 * (1.0 - smoothstep(0.0, 2.5 * uSoft, past)) * step(vTip, 1.0));
  if (uSolid < 0.5) { colour = vec4(vColour * (edge * tip), 0.0); return; }
  if (past < 0.0) discard;
  float side = clamp(vAcross / (uWide * 0.5), -1.0, 1.0), z = sqrt(1.0 - side * side);
  vec3 n = normalize(vOver) * side + normalize(vTowards) * z, own = pow(vColour, vec3(2.2)), key = vec3(2.1, 2.04, 1.95);
  vec3 c = own * (key * max(0.0, dot(n, uKey) * 0.85 + 0.15) * vLit.x + (1.45 * (0.65 + 0.35 * n.z) + 0.5 * pow(max(0.0, dot(n, uRim)), 1.5)) * vLit.y);
  c += 0.2 * pow(max(0.0, dot(n, normalize(uKey + vEye))), 36.0) * vLit.x * key * (0.65 + 0.7 * own);
  c *= mix(0.42, 1.0, z);
  c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
  // (one that points at the reader lets them see what it leads to; and uTaper: it is gone towards its ends)
  colour = vec4(deep(pow(c, vec3(0.4545))), 1.0) * (uThere * mix(1.0, vLies * vLies * (1.0 - smoothstep(0.35, 1.0, vAlong)), uTaper));
}`],
  show: [`#version 300 es
out vec2 vAt;
void main() { vAt = vec2(gl_VertexID == 1 ? 2.0 : 0.0, gl_VertexID == 2 ? 2.0 : 0.0); gl_Position = vec4(vAt * 2.0 - 1.0, 0.0, 1.0); }`, `#version 300 es
precision highp float;
uniform sampler2D uPicture;
in vec2 vAt;
out vec4 colour;
void main() {
  vec3 c = max(texture(uPicture, vAt).rgb, 0.0);
  float most = max(c.r, max(c.g, c.b));
  c *= most > 0.0 ? (1.0 - exp(-most)) / most : 0.0;
  colour = vec4(mix(c, vec3(1.0), 0.25 * smoothstep(3.0, 10.0, most)), 1.0);
}`],
};

// The picture in which the light is summed: four samples a pixel, and then as a texture. (null: this browser cannot)
export function createSum(gl) {
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  const [drawn, made] = [gl.createFramebuffer(), gl.createFramebuffer()], [light, depth] = [gl.createRenderbuffer(), gl.createRenderbuffer()], texture = gl.createTexture();
  let size = '', good = true;
  return {
    texture,
    // so large from now on, and what is drawn goes there; or not (false)
    begin(w, h) {
      if (size !== `${w} ${h}`) {
        size = `${w} ${h}`;
        const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
        for (const [buffer, format] of [[light, gl.RGBA16F], [depth, gl.DEPTH_COMPONENT24]]) { gl.bindRenderbuffer(gl.RENDERBUFFER, buffer); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h); }
        gl.bindFramebuffer(gl.FRAMEBUFFER, drawn);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, light);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
        good = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
        for (const [key, value] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${key}`], gl[value]);
        gl.bindFramebuffer(gl.FRAMEBUFFER, made);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
        good &&= gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, good ? drawn : null);
      return good;
    },
    end(w, h) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, drawn);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, made);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
    free() { if (size !== '1 1') { this.begin(1, 1); gl.bindFramebuffer(gl.FRAMEBUFFER, null); } },
  };
}

// The points of a set as the shader wants them, 16 bytes each. A streamline grows from its point nearest to one of `origins`, both ways, and sets out
// the later the farther that is from there (at `reach` mm the last).
const EACH = 16;
export async function lay({ head, block }, origins, reach, colour = [1, 1, 1]) {
  const counts = block('counts', Uint8Array), starts = block('starts', Int16Array), steps = block('steps', Int8Array), kinds = head.palette && block('kinds', Uint8Array), light = head.blocks.light && block('light', Uint8Array);
  const points = steps.length / 3 + counts.length, data = new ArrayBuffer(EACH * points), whole = new Int16Array(data), fine = new Uint16Array(data), bytes = new Uint8Array(data);
  const unit = head.lines, arc = new Float32Array(256), from = origins.map(origin => origin.map(v => v / unit));
  let first = 0, step = 0, chance = 7, worked = performance.now();
  for (let i = 0; i < counts.length; i++) {
    const n = counts[i], p = starts.slice(3 * i, 3 * i + 3);
    let least = Infinity, nearest = 0;
    for (let k = 0; k < n; k++) {
      const move = k ? [steps[step++], steps[step++], steps[step++]] : [0, 0, 0], at = (first + k) * EACH / 2;
      for (let c = 0; c < 3; c++) whole[at + c] = p[c] += move[c];
      arc[k] = k ? arc[k - 1] + Math.hypot(...move) : 0;
      for (const o of from) { const d = Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]); if (d < least) { least = d; nearest = k; } }
    }
    const span = Math.max(arc[nearest], arc[n - 1] - arc[nearest], 1e-3), tint = (kinds ? head.palette[kinds[i]] : colour).map(v => Math.round(255 * v)), late = Math.round(255 * Math.min(1, least * unit / reach));
    chance = (chance * 7919 + 104729) % 65521;
    for (let k = 0; k < n; k++) {
      const at = (first + k) * EACH;
      fine[at / 2 + 3] = Math.round(65535 * Math.abs(arc[k] - arc[nearest]) / span);
      bytes.set([...tint, late, i % 250, chance % 256, light ? light[first + k] : 255], at + 8);
    }
    first += n;
    if (performance.now() - worked > 5) { await breath(); worked = performance.now(); }
  }
  return { data: bytes, points, unit };
}
export function array(gl, { data, ...rest }) {
  const made = gl.createVertexArray();
  gl.bindVertexArray(made);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Int8Array([0, -1, 0, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.BYTE, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  for (const [place, count, type, even, at] of [[1, 3, 'SHORT', false, 0], [2, 1, 'UNSIGNED_SHORT', true, 6], [3, 4, 'UNSIGNED_BYTE', true, 8], [4, 4, 'UNSIGNED_BYTE', false, 12], [5, 3, 'SHORT', false, EACH], [6, 1, 'UNSIGNED_SHORT', true, EACH + 6], [7, 4, 'UNSIGNED_BYTE', false, EACH + 12]]) {
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, count, gl[type], even, EACH, at);
    gl.vertexAttribDivisor(place, 1);
  }
  gl.bindVertexArray(null);
  return { array: made, ...rest };
}
