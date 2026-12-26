import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { Scene } from '@babylonjs/core/scene'

// Work entirely in pedestal coordinates. The top and rim share the same draw
// as the metal housing, including the selection reticle outside the housing.
const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec4 color;
uniform mat4 worldViewProjection;
varying vec3 local;
varying vec3 tint;
varying vec3 surface;
void main() {
  local = position;
  tint = sqrt(color.rgb);
  surface = normal;
  gl_Position = worldViewProjection * vec4(position, 1.);
}
`

const fragmentSource = `
precision highp float;
varying vec3 local;
varying vec3 tint;
varying vec3 surface;
uniform float seconds;
uniform float strength;
uniform float selected;

// Signed distances are in board units. Soften a cut by one projected pixel
// independent of zoom, without differentiating the angular coordinate at its seam.
float edge(float d, float aa) {
  return 1. - smoothstep(-aa, aa, d);
}
float strip(float x, float start, float end, float aa) {
  return edge(max(start-x, x-end), aa);
}
void main() {
  vec2 p = local.xz;
  float r = length(p);
  float aa = clamp(0.5 * fwidth(r), .0004, .017);
  vec3 steel = vec3(.15,.195,.265);

  if (surface.y < .8) {
    float bevel = smoothstep(.052,.074,local.y);
    float reflection = .6 + .32 * surface.x - .23 * surface.z;
    float light = strip(local.y,.019,.032,aa);
    gl_FragColor = vec4(steel * reflection * (.54 + bevel) + tint * strength * .61 * light, 1.);
    return;
  }

  // Fixed circular sight with four inward pointers and fine flanking notches.
  if (r > .396) {
    if (selected == 0.) discard;
    float crossAxis = min(abs(p.x),abs(p.y));
    float pointer = max(.408 + .88 * crossAxis - r, r - .47);
    float rails = max(abs(crossAxis - .086) - .009, abs(r - .445) - .018);
    float d = min(abs(r - .437) - .013, min(pointer, rails));
    if (d > aa) discard;
    vec3 sight = tint + .34 + .48 * edge(abs(r-.437) - .005,aa);
    gl_FragColor = vec4(mix(steel, sight, edge(d,aa)), 1.);
    return;
  }

  // A raised brushed hub, a dark recess for the emitters and a bevel
  // catching the light on the two opposite sides of the metal housing.
  float specular = pow(abs(dot(p,vec2(.8,.6))) / max(r,.01), 8.);
  float lip = strip(r,.235,.248,aa) + strip(r,.388,.396,aa);
  float hub = edge(r-.23,aa);
  vec3 metal = steel * (.29 + .56 * hub + (.55 + specular) * lip + .19 * p.x);
  metal += steel * hub * (.25 * p.y + .035 * cos(490. * r));
  if (r < .16) {
    gl_FragColor = vec4(metal,1.);
    return;
  }

  float angle = atan(p.y,p.x) / 6.28318530718;
  // Positive sampling offset rotates clockwise on the XZ board (+Z up).
  // Three slashed armor plates, each with a cutout and a pair of signal bars.
  float bearing = fract(angle + seconds / 5.);
  float outer = fract(3. * bearing + .53 * (r-.36));
  float cap = strip(outer, .042, .493, aa*1.33);
  float notch = strip(outer, .134,.31,aa*1.33) * edge(.369-r,aa);
  // The lead plate carries a unique split, visible once per revolution.
  notch += strip(bearing, .117,.13,aa*.44);
  float bars = strip(outer,.553,.604,aa*1.33) + strip(outer,.646,.697,aa*1.33);
  float track = strip(outer,.756,.958,aa*1.33);
  float plate = (cap * (1.-notch) + bars) * strip(r,.344,.38,aa);
  float line = track * strip(r,.348,.362,aa);
  float rim = strip(outer,.756,.866,aa*1.33) * strip(r,.373,.38,aa);

  // Counter-rotating inner rails with keyed ends and an engraved vernier scale.
  float inner = fract(2. * (angle - seconds / 8.) - .56 * (r-.29));
  float rail = strip(inner,.042,.367,aa*1.12) + strip(inner,.51,.852,aa*1.12);
  float lug = strip(inner,.384,.454,aa*1.12) + strip(inner,.89,.948,aa*1.12);
  float ticks = strip(fract(inner * 24.),.16,.47,aa*27.) * strip(r,.316,.329,aa);
  float core = rail * strip(r,.281,.302,aa) + lug * strip(r,.274,.307,aa);

  // Keep the glow in the recess. This also works with scene bloom disabled.
  float halo = .40 * edge(abs(r-.36),.068) * (.35+cap+bars+track)
             + .36 * edge(abs(r-.29),.072) * (.35+rail+lug)
             + .18 * smoothstep(.16,.28,r);
  float light = plate + line + rim + .84 * core + .62 * ticks;
  float hot = (.04 + .28 * smoothstep(.357,.381,r)) * plate;
  float glint = strip(r,.347,.354,aa) * plate + .56 * lug * core;
  vec3 glow = tint * (.83 * light + halo) + .42 * glint + hot;
  vec3 color = metal + strength * glow + selected * .32 * light;
  gl_FragColor = vec4(color, 1.);
}
`

export function ringMaterial(scene: Scene, state: 'idle' | 'playable' | 'selected') {
  const material = new ShaderMaterial(
    state + ' base',
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ['position', 'normal', 'color'],
      uniforms: ['worldViewProjection', 'seconds', 'strength', 'selected'],
    },
  )
  material.setFloat('strength', state === 'idle' ? 0.4 : state === 'selected' ? 1.23 : 1)
  material.setFloat('selected', state === 'selected' ? 1 : 0)
  material.setFloat('seconds', 0)
  return material
}
