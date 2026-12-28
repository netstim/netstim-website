// The picture of the brain, drawn live, from wherever the camera stands (shot.js says where, and what is there): the nuclei
// around the target and the electrode on a plane of the 100 micron MRI; the electrode with what it stimulates; the FOCUS atlas, its
// nuclei and its tracts; the left half of a normative connectome; the streamlines of it that pass the stimulated site, and the
// circuits behind symptoms, both in front of the same MRI's plane near the middle of the brain. All in MNI152 millimetres (x right, y
// anterior, z up), and all but the atlas on the left side. The atlas's right half comes as in a mirror, in which the light on it was worked
// out like that on the left one (other_side.py), and is mirrored back here (uMirror).
//
// How light falls on what is solid was worked out before: for the nuclei and the MRI in Blender (scripts/story/blender_light.py),
// for the strands, how much of it comes through all the others (light_strands.py). The lamps stand still while the camera goes
// round. A strand is a round cable: a ribbon that faces the reader, lit as a cylinder is; and it is traced, from the electrode on.
//
// The symptom circuits are pictures taken from one point of view, and must stay so: see scripts/story/draw_circuits.py. They
// stand in the scene like a pane of glass, and are shown only when the camera is about there.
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
// What the strands are made of. uWide: a cable's radius (mm); uLeast: the least there is of it (device px); uTaper: how far from
// its end it begins to get thinner (mm); the lamps' light, that from everywhere and that from behind; what shines, across a cable
// (uShine, the higher uGloss the narrower) and along the bend of a bundle (uSilk); how dark its sides are; how clear its colour; uTips: how
// much darker it is at its end.
// uVary: how much brighter or darker than the others a cable may be, so that they can be told apart
const MADE = {
  tracts: { uWide: 0.18, uLeast: 0.6, uTaper: 24, uKeyLight: [2.15, 2.05, 1.85], uRoomLight: [0.6, 0.65, 0.72], uRimLight: [0.8, 0.95, 1.2], uShine: 0.3, uGloss: 46, uSilk: 0.12, uSides: 0.36, uClear: 1.6, uTips: 0.8, uVary: 0 },
  half: { uWide: 0.155, uLeast: 0.6, uTaper: 0, uKeyLight: [2.1, 2.04, 1.95], uRoomLight: [1.5, 1.54, 1.6], uRimLight: [0.4, 0.44, 0.5], uShine: 0.14, uGloss: 36, uSilk: 0.08, uSides: 0.42, uClear: 0.95, uTips: 0, uVary: 0.22 },
  site: { uWide: 0.24, uLeast: 0.7, uTaper: 8, uKeyLight: [2.1, 2, 1.8], uRoomLight: [1.1, 1.05, 1], uRimLight: [0.5, 0.5, 0.5], uShine: 0.12, uGloss: 30, uSilk: 0.07, uSides: 0.5, uClear: 1, uTips: 0.2, uVary: 0.15 },
};
// a streamline's colour by the way it runs, as tractography has it: left to right red, front to back green, up and down blue
const DIRECTIONS = [1, 0.17, 0.13, 0.2, 0.76, 0.24, 0.3, 0.3, 1];
const SITE = [0.98, 0.5, 0.17];
// mm: how far one strand's trace may be behind another's. (Those of the atlas grow nearly together, so that one can follow them outward from the target.)
const RAGGED = { tracts: 16, half: 46, site: 46 };

const TOP = `#version 300 es
precision highp float;
uniform mat4 uView;
uniform vec3 uEye;
const float FOLD = 14.0; // mm: longer than the way from any point of a strand to the next
`;
// (finer than a step of brightness, so that the dark stays smooth)
const GRAIN = `
float grain() { return (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0; }
`;
const SOURCES = {
  // The nuclei: the light on them is in their corners' colours; only what shines depends on where one stands. uPool: how far from
  // uSite the light goes (mm), uDim: how much of it there is beyond (0: what is there is not seen at all, nor hides anything); and
  // uFrom: how far from it they are gone
  nuclei: [`${TOP}
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec2 aNormal;
layout(location = 2) in vec3 aColour;
uniform float uUnit, uMirror;
out vec3 vColour, vNormal, vAt;
void main() {
  vAt = aAt * uUnit * vec3(uMirror, 1.0, 1.0);
  vNormal = vec3(aNormal, 1.0 - abs(aNormal.x) - abs(aNormal.y));
  if (vNormal.z < 0.0) vNormal.xy = (1.0 - abs(vNormal.yx)) * vec2(vNormal.x < 0.0 ? -1.0 : 1.0, vNormal.y < 0.0 ? -1.0 : 1.0);
  vNormal.x *= uMirror;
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
  colour = vec4(max(c * uLight + grain(), 0.0) * there, there);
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
  colour = vec4(max(c * vec3(0.98, 1.0, 1.025) + grain(), 0.0) * there, there);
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
  colour = vec4(min(c * uLight, 1.0) * there, there);
}`],
  // The strands: two corners at each point, one on either side as one looks at it, and half a width more at the ends, so that one
  // that points at the reader is seen too. They are traced: a trace sets out from the electrode's contact and goes along them
  // (light_strands.py), and uTrace says how far it has got (mm), some strands behind the others by up to uRagged; what it has just
  // come to is brighter, by uHead. What it has not reached lies folded up in its tip. uGone: they are gone again as far as that, uSoft:
  // in how many mm. uOpen: those that point at the reader are not there, so that one sees what they lead to. uLowest: and there is nothing of them below that (mm). uWave: a wave of light in them, which is at uFront
  strands: [`${TOP}
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec2 aLight;
layout(location = 2) in vec4 aAlong;
layout(location = 3) in vec4 aMore;
uniform float uMirror, uOpen, uUnit, uWide, uLeast, uPixel, uTaper, uVary, uReach, uTrace, uRagged, uHead, uGone, uSoft, uLowest, uWays, uFront, uWave, uClear, uGray;
uniform vec3 uAcross, uColour, uPalette[64];
uniform mat3 uDirections;
out mediump vec3 vAcross, vTowards, vColour, vEye;
out mediump vec2 vLight;
out mediump float vSide, vTip;
void main() {
  vec3 mirror = vec3(uMirror, 1.0, 1.0), at = aAt * uUnit * mirror, along = normalize(aAlong.xyz * mirror);
  float when = aLight.y / 255.0 * uReach, own = aMore.z / 255.0 * uRagged, past = uTrace - when - own, ends = mod(aMore.w, 4.0);
  at += along * (aMore.w > 3.5 ? -1.0 : 1.0) * max(min(past, 0.0), -FOLD);
  float there = sqrt(clamp(past / 8.0, 0.0, 1.0)) * smoothstep(uGone - uSoft, uGone, when - own) * smoothstep(uLowest, uLowest + 1.5, at.z);
  float head = uHead * exp(-max(past, 0.0) / 5.0);
  vEye = normalize(uEye - at);
  vec3 across = cross(along, vEye);
  float lies = length(across);
  there *= mix(1.0, smoothstep(0.45, 0.82, lies), uOpen);
  vAcross = normalize(across + uAcross * 0.02);
  vTowards = normalize(cross(vAcross, along) + vEye * (1.0 - lies));
  vSide = aAlong.w;
  vLight = vec2(floor(aLight.x / 16.0), mod(aLight.x, 16.0)) / 15.0;
  vTip = uTaper > 0.0 ? min(aMore.y / 10.2 / uTaper, 1.0) : 1.0;
  float least = uLeast * (uView * vec4(at, 1.0)).w / uPixel, r = max(uWide * mix(0.12, 1.0, vTip * (2.0 - vTip)), least) * there;
  r *= step(0.92 * least, r); // (thinner, it would be a row of dots)
  float after = when - uFront;
  vColour = pow(uWays > 1.5 ? uPalette[int(aMore.x)] : uWays > 0.5 ? min(uDirections * pow(abs(along), vec3(1.2)), 1.0) : uColour, vec3(2.2));
  vColour = mix(max(mix(vec3(dot(vColour, vec3(0.333))), vColour, uClear), 0.0), dot(vColour, vec3(0.3, 0.45, 0.25)) * vec3(0.86, 1.0, 1.2), uGray) * (1.0 + uVary * (aMore.z / 127.5 - 1.0)) * (1.0 + uWave * (after > 0.0 ? exp(-after * 0.35) : exp(after * 0.06)));
  vColour = mix(vColour, vColour * 1.5 + 0.5, head);
  vLight = mix(vLight, vec2(1.0), head);
  at += vAcross * vSide * r + cross(vEye, vAcross) * r * (2.0 - lies) * (ends > 1.5 ? 1.0 : ends > 0.5 ? -1.0 : 0.0);
  gl_Position = uView * vec4(at, 1.0);
}`, `#version 300 es
precision mediump float;
uniform vec3 uKey, uRim, uKeyLight, uRoomLight, uRimLight;
uniform float uShine, uGloss, uSilk, uSides, uTips, uLight;
in vec3 vAcross, vTowards, vColour, vEye;
in vec2 vLight;
in float vSide, vTip;
out vec4 colour;
void main() {
  float z = sqrt(max(0.0, 1.0 - vSide * vSide)), behind;
  vec3 n = normalize(vAcross * vSide + vTowards * z), v = normalize(vEye), along = normalize(cross(vAcross, vTowards));
  behind = max(0.0, dot(n, uRim));
  vec3 c = vColour * (uKeyLight * max(0.0, dot(n, uKey) * 0.85 + 0.15) * vLight.x + (uRoomLight * (0.65 + 0.35 * n.z) + uRimLight * behind * sqrt(behind)) * vLight.y);
  c += uShine * pow(max(0.0, dot(n, normalize(uKey + v))), uGloss) * vLight.x * uKeyLight * (0.65 + 0.7 * vColour);
  float lamp = dot(along, uKey), eye = dot(along, v), silk = max(0.0, sqrt(max(0.0, (1.0 - lamp * lamp) * (1.0 - eye * eye))) - lamp * eye);
  silk *= silk; silk *= silk; silk *= silk; silk *= silk; silk *= silk;
  c += uSilk * silk * (0.25 + 0.75 * vLight.x) * (0.45 + 1.65 * vColour);
  c *= mix(uSides, 1.0, z) * mix(1.0 - uTips, 1.0, vTip) * uLight;
  c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
  colour = vec4(pow(c, vec3(0.4545)), 1.0);
}`],
  // The stimulated volume, as Lead-DBS draws one: a clear body with a definite edge. It is a body in space, an ellipsoid of revolution around the
  // electrode (uHalf: half its length along that and across, mm), so that the target can hide a part of it. uShape: how far it reaches on the screen
  // along the electrode and across, and which way the electrode lies there
  body: [`${TOP}
uniform vec3 uAt, uAcross, uUp;
uniform vec4 uShape;
out vec3 vAt;
void main() {
  vec2 corner = (vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0) * 1.1;
  vec2 along = uShape.zw, side = vec2(-along.y, along.x), p = along * corner.x * uShape.x + side * corner.y * uShape.y;
  vAt = uAt + uAcross * p.x + uUp * p.y;
  gl_Position = uView * vec4(vAt, 1.0);
}`, `${TOP}
uniform vec3 uAt, uAcross, uUp, uAxis;
uniform vec2 uHalf;
uniform sampler2D uSurfaces;
uniform float uThere;
in vec3 vAt;
out vec4 colour;
vec3 round_(vec3 v) { float a = dot(v, uAxis); return (v - uAxis * a) / uHalf.y + uAxis * a / uHalf.x; }
void main() {
  // where the way from the eye through this point meets it, in a space in which it is a ball
  vec3 way = normalize(vAt - uEye), o = round_(uEye - uAt), d = round_(way);
  float b = dot(o, d) / dot(d, d), least = length(o - d * b), w = fwidth(least);
  float t = -b - sqrt(max(1.0 - least * least, 0.0) / dot(d, d));
  vec3 at = uEye + way * t, n = normalize(round_(round_(at - uAt)));
  vec4 place = uView * vec4(at, 1.0);
  gl_FragDepth = clamp(place.z / place.w * 0.5 + 0.5, 0.0, 1.0);
  float there = mix(0.34, 0.95, pow(min(least, 1.0), 3.2)) * (1.0 - smoothstep(1.0 - w, 1.0 + 0.2 * w, least)) * uThere;
  vec3 c = texture(uSurfaces, vec2((dot(n, uAcross) * 0.47 + 3.5) / 4.0, -dot(n, uUp) * 0.47 + 0.5)).rgb;
  colour = vec4(c * there, there);
}`],
  // The symptom circuits: four pictures in one sheet, how bright the lines of each are; and in another when a trace from the nucleus
  // gets there. They are traced as far as uGrown (0 to 1), brighter where the trace is by uHead, and a wave of light goes through each
  // (uFront). What is brightest lies in front, so that each keeps its colour.
  circuits: [`${TOP}
uniform vec4 uRect;
uniform vec3 uAt, uAcross, uUp;
out vec2 vPicture;
void main() {
  // (only the part of the pictures where there are lines: one_side.py)
  vec2 corner = mix(vec2(0.06, 0.04), vec2(0.62, 1.0), vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1))), p = mix(uRect.xy, uRect.zw, corner);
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
void main() {
  vec3 sum = vec3(0.0);
  float all = 1e-6, most = 0.0, there = 0.0;
  for (int k = 0; k < 4; k++) {
    if (uGrown[k] <= 0.0) continue;
    highp vec2 at = uTiles[k].xy + uTiles[k].zw * vPicture;
    float light = textureLod(uPicture, at, uFine).r * 1.2 * uLit[k];
    if (light < 0.015) continue;
    float when = textureLod(uArrival, at, 0.0).r, past = uGrown[k] * 1.05 - 0.05 - when, after = (when - uFront[k]) * 130.0;
    float shown = smoothstep(0.0, 0.05, past), head = uHead * shown * exp(-past / 0.1);
    there = max(there, shown * smoothstep(0.02, 0.26, light));
    light *= shown * (1.0 + 0.22 * head);
    float weight = light * light * light * light;
    sum += uColours[k] * weight * (1.0 + uWave * exp(-after * after / 900.0));
    all += weight;
    most = max(most, light);
  }
  most *= 1.3 / (1.0 + 0.42 * most); // (the brightest keeps its colour, and does not turn white)
  vec3 c = sum / all * most;
  colour = vec4(min(c, 1.0), there);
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
const laid = new Map(); // (nor are its strands laid out twice)
// (what is needed next is on its way before it is asked for)
export const preload = ({ atlas, right, wiring }) => { for (const url of [atlas, right, wiring]) parts(url).catch(() => files.delete(url)); };
// between two pieces of work, whatever else the page has to do comes first
const breath = () => new Promise(done => setTimeout(done));

// The strands as the shader wants them, as one long strip, 16 bytes a corner: where it is; how much light gets there, of the first
// lamp and from everywhere (four bits each), and when it is traced; which way the strand runs, and on which side of it the corner lies;
// the strand's colour; how far it is from the strand's own end (25 mm: 255); a number of its strand; and whether it is at its first
// point (1) or its last (2), and traced against the way it runs (4). The first and the last corner of each are there twice, so that
// nothing shows from one strand to the next.
async function lay({ head, block }, name) {
  const counts = block(`${name}Counts`, Uint8Array), kinds = block(`${name}Kinds`, Uint8Array), starts = block(`${name}Starts`, Int16Array);
  const steps = block(`${name}Steps`, Int8Array), light = block(`${name}Light`, Uint8Array), when = block(`${name}When`, Uint8Array);
  const corners = 2 * light.length + 2 * counts.length;
  const data = new ArrayBuffer(16 * corners), whole = new Int16Array(data), small = new Int8Array(data), bytes = new Uint8Array(data);
  const p = new Int32Array(3 * 256), along = new Float32Array(256);
  let n = 0, point = 0, step = 0, worked = performance.now();
  for (let s = 0; s < counts.length; s++) {
    const count = counts[s], kind = kinds[s] >> 2, begins = kinds[s] & 1, ends = kinds[s] & 2;
    for (let i = 0; i < count; i++) {
      let far = 0;
      for (let k = 0; k < 3; k++) {
        const move = i ? steps[step++] : 0;
        far += move * move;
        p[3 * i + k] = i ? p[3 * i + k - 3] + move : starts[3 * s + k];
      }
      along[i] = i ? along[i - 1] + Math.sqrt(far) * head.strands : 0;
    }
    for (let i = 0; i < count; i++, point++) {
      const a = 3 * Math.max(0, i - 1), b = 3 * Math.min(count - 1, i + 1), way = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], long = Math.hypot(...way) || 1;
      const tip = Math.min(255, 10.2 * Math.min(begins ? along[i] : 99, ends ? along[count - 1] - along[i] : 99));
      for (const side of [...(i ? [] : [-127]), -127, 127, ...(i < count - 1 ? [] : [127])]) {
        const at = 16 * n++;
        for (let k = 0; k < 3; k++) { whole[at / 2 + k] = p[3 * i + k]; small[at + 8 + k] = Math.round(127 * way[k] / long); }
        bytes[at + 6] = light[point];
        bytes[at + 7] = when[point];
        small[at + 11] = side;
        bytes[at + 12] = kind;
        bytes[at + 13] = tip;
        bytes[at + 14] = (s * 7919) % 256;
        bytes[at + 15] = (i ? i < count - 1 ? 0 : 2 : 1) + (when[point - (i > 0)] > when[point + (i < count - 1)] ? 4 : 0);
      }
    }
    if (performance.now() - worked > 5) { await breath(); worked = performance.now(); }
  }
  return { data: bytes, corners, unit: head.strands, reach: head[`${name}Reach`], palette: head.palette?.flat() };
}

// `circuits`: data/story_circuits.json (rect, groups)
export function createScene(canvas, { circuits }) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, depth: true, stencil: true, powerPreference: 'high-performance' });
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
  const strands = async (file, name, key = name) => {
    if (!laid.has(key)) laid.set(key, lay(file, name));
    const { data, ...rest } = await laid.get(key);
    if (lost) return null;
    return { array: array(data, [[0, 3, gl.SHORT, false, 16, 0], [1, 2, gl.UNSIGNED_BYTE, false, 16, 6], [2, 4, gl.BYTE, true, 16, 8], [3, 4, gl.UNSIGNED_BYTE, false, 16, 12]]), ...rest };
  };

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
    async atlas({ atlas, right }) {
      ['nuclei', 'strands', 'glow', 'edge', 'shade'].forEach(compile);
      const [file, other] = await Promise.all([parts(atlas), parts(right)]), tracts = await strands(file, 'tract'), across = await strands(other, 'tract', 'right');
      await ready();
      if (!lost) Object.assign(have, { atlas: { ...surfaces(file), other: surfaces(other) }, tracts: { ...tracts, other: across } });
    },
    // the connectome, or only what passes the site; and the MRI's plane behind it
    async wiring({ wiring, side }, only) {
      ['strands', 'scan', 'edge', 'shade'].forEach(compile);
      const [file, plane] = await Promise.all([parts(wiring), picture(side, 'R8', 'RED')]), site = await strands(file, 'site'), half = only ? null : await strands(file, 'half');
      await ready();
      if (!lost) Object.assign(have, { half, site, side: { picture: plane, ...file.head.side } });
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
    rest() { if (canvas.width > 1) canvas.width = canvas.height = 1; },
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
        for (const [key, value] of Object.entries({ uView: view, uEye: eye, ...values })) {
          const at = program.at[key];
          if (at === undefined) continue;
          if (key === 'uView') gl.uniformMatrix4fv(at, false, value);
          else if (key === 'uDirections') gl.uniformMatrix3fv(at, false, value);
          else if (key === 'uPalette') gl.uniform3fv(at, value);
          else if (typeof value === 'number') gl.uniform1f(at, value);
          else if (value instanceof WebGLTexture) { gl.activeTexture(gl.TEXTURE0 + unit_); gl.bindTexture(gl.TEXTURE_2D, value); gl.uniform1i(at, unit_++); }
          else gl[`uniform${value.length}f`](at, ...value);
        }
      };
      const sheet = () => { gl.bindVertexArray(nothing); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };

      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 1);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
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
      // (it lies in the middle of the half, and is seen only where that is gone: so it hides nothing)
      if (s.side?.light > 0.004 && have.side) {
        const { x, box, picture: plane } = have.side;
        gl.depthMask(false);
        use('scan', { uBox: box, uAt: x, uUpright: 1, uPicture: plane, uLight: s.side.light * came('side'), uDim: s.side.dim, uPool: s.side.pool, uMiddle: s.side.middle, uFrom: -99, uTo: s.side.to, uSite: CONTACT.slice(1) });
        sheet();
        gl.depthMask(true);
      }
      gl.disable(gl.BLEND);
      const threads = (name, { light = 1, gray = 0, trace = 1, head = 0, gone = 0, lowest = -999, front = -999, wave = 0, both = false, open = 0 } = {}) => {
        const set = have[name], there = came(name);
        if (!set || !(light * there > 0.004) || trace <= 0 || gone >= 1) return;
        const ragged = RAGGED[name], all = Math.max(set.reach, both && set.other ? set.other.reach : 0) + ragged + 8;
        use('strands', {
          ...MADE[name], ...lamps, uUnit: set.unit, uPixel: sx * w / 2, uTrace: trace * all, uRagged: ragged, uHead: head, uGone: gone ? gone * (all + 8) - ragged : -999, uSoft: 14, uLowest: lowest, uFront: front, uWave: wave, uOpen: open,
          uWays: set.palette ? 2 : name === 'half' ? 1 : 0, uDirections: DIRECTIONS, uColour: SITE, uAcross: across, uGray: gray, uLight: light * there,
        });
        if (set.palette) gl.uniform3fv(program.at.uPalette, set.palette);
        for (const [mirror, side] of both ? [[1, set], [-1, set.other ?? set]] : [[1, set]]) {
          gl.bindVertexArray(side.array);
          gl.uniform1f(program.at.uReach, side.reach);
          gl.uniform1f(program.at.uMirror, mirror);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, Math.round(side.corners * Math.min(1, s.detail + 0.15))); // (they lie in no order)
        }
      };
      if (s.half) threads('half', s.half);
      if (s.tracts) threads('tracts', s.tracts);
      if (s.site) threads('site', s.site);
      gl.enable(gl.BLEND);
      // (in front of all but the electrode, from which they come)
      if (have.circuits && s.circuits?.some(k => k.grown > 0)) {
        const x = unit(cross([0, 0, 1], VIEW.out)), y = cross(VIEW.out, x), size = VIEW.size * (VIEW.far - VIEW.depth) / VIEW.far;
        use('circuits', { uRect: circuits.rect, uAt: VIEW.at.map((v, i) => v + VIEW.out[i] * VIEW.depth), uAcross: x.map(v => v * size), uUp: y.map(v => v * size), uPicture: have.circuits, uArrival: have.arrival, uWave: s.pulse, uHead: s.head ?? 0, uFine: Math.max(0, Math.log2(1024 / ((circuits.rect[2] - circuits.rect[0]) * size * (sx * w / 2) / far))) });
        gl.uniform4fv(program.at.uTiles, circuits.groups.flatMap(group => group.tile));
        gl.uniform3fv(program.at.uColours, circuits.groups.flatMap(group => group.color));
        gl.uniform1fv(program.at.uGrown, s.circuits.map(k => k.grown));
        gl.uniform1fv(program.at.uLit, s.circuits.map(k => k.light * came('circuits')));
        gl.uniform1fv(program.at.uFront, s.circuits.map(k => k.front ?? 0));
        gl.disable(gl.DEPTH_TEST);
        sheet();
        gl.enable(gl.DEPTH_TEST);
      }

      gl.enable(gl.CULL_FACE);
      // some of a set's nuclei: `there` as a whole, `glass`: only their edges. As far as they are that much there (`hides`), one does
      // not see through them what lies behind
      const nuclei = (set, { there = 1, light = 1, glass = 0, shine = 0, hides = 0.4, pool = [998, 999], dim = 1, from = -99, at = CONTACT, mirror = 1 }, only) => {
        if (there <= 0) return;
        use('nuclei', { ...lamps, uUnit: set.unit, uThere: there, uLight: light, uGlass: glass, uShine: shine, uPool: pool, uDim: dim, uFrom: from, uSite: [at[0] * mirror, at[1], at[2]], uMirror: mirror });
        gl.frontFace(mirror > 0 ? gl.CCW : gl.CW);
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
      // an ellipsoid of revolution, as it lies on the screen
      const body = (there = 1) => {
        const lies = [dot(AXIS, across), dot(AXIS, up)], long = Math.hypot(...lies), [x, y] = lies.map(v => v / long), { at, along, wide, aside } = s.body;
        gl.disable(gl.CULL_FACE);
        gl.depthMask(false);
        use('body', { uAt: CONTACT.map((v, i) => v + AXIS[i] * at + (across[i] * y - up[i] * x) * aside), uAxis: AXIS, uHalf: [along, wide], uAcross: across, uUp: up, uShape: [Math.sqrt((along * long) ** 2 + wide ** 2 * (1 - long * long)), wide, x, y], uSurfaces: have.lead, uThere: s.body.there * there });
        sheet();
        gl.depthMask(true);
        gl.enable(gl.CULL_FACE);
      };
      // (the target after the electrode, as one can see that in it; and what is stimulated is partly in the target too: first all of it, then the target,
      // clear, over it, and over that again only what comes out of the target towards the reader)
      const stimulates = s.body?.there > 0 && have.lead, within = stimulates && s.nuclei && have.near;
      if (within) body();
      if (s.nuclei) {
        if (within) { gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.ALWAYS, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE); }
        some('near', { ...s.nuclei, ...s.target }, target);
        if (within) { gl.stencilFunc(gl.EQUAL, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP); body(0.62); gl.disable(gl.STENCIL_TEST); }
      }
      if (s.around) for (const mirror of s.around.both ? [1, -1] : [1]) if (have.atlas) nuclei(mirror > 0 ? have.atlas : have.atlas.other, { ...s.around, mirror }, () => true);
      gl.frontFace(gl.CCW);
      gl.disable(gl.CULL_FACE);
      gl.depthMask(false);
      if (lies && opens) ground();

      gl.disable(gl.DEPTH_TEST);
      if (stimulates && !within) { body(); gl.depthMask(false); gl.disable(gl.CULL_FACE); }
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
