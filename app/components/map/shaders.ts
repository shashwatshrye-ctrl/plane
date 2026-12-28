/**
 * Every shader places things the same way as `toScreen` in cameraView.ts: a
 * flat-map position, a height in pixels and an offset in pixels.
 */
const PLACE = `#version 300 es
precision highp float;
uniform mat4 u_flat;
uniform mat4 u_globe;
uniform vec4 u_horizon;
uniform vec2 u_origin;
uniform float u_globeness;
uniform float u_world;
uniform float u_radius;
uniform float u_top;
const float PI = 3.141592653589793;

vec4 place(vec2 position, float share, vec3 offset, out float visible) {
  float lift = share * u_top + offset.z;
  vec4 flatPosition = u_flat * vec4(position + vec2(offset.x, -offset.y) / u_world, lift / u_world, 1.0);
  visible = 1.0;
  if (u_globeness <= 0.0) return flatPosition;
  vec2 mercator = position + u_origin;
  float longitude = (mercator.x - 0.5) * 2.0 * PI;
  float t = exp(PI - mercator.y * 2.0 * PI);
  float sinLat = (t * t - 1.0) / (t * t + 1.0);
  float cosLat = 2.0 * t / (t * t + 1.0);
  vec3 up = vec3(sin(longitude) * cosLat, sinLat, cos(longitude) * cosLat);
  vec3 east = vec3(cos(longitude), 0.0, -sin(longitude));
  vec3 north = cross(up, east);
  vec3 globePosition = up * (1.0 + lift / u_radius) + (east * offset.x + north * offset.y) / u_radius;
  visible = dot(globePosition, u_horizon.xyz) + u_horizon.w;
  return mix(flatPosition, u_globe * vec4(globePosition, 1.0), u_globeness);
}
`;

export const PLANE_VERTEX = `${PLACE}
layout(location = 0) in vec3 a_position;
layout(location = 1) in vec3 a_normal;
layout(location = 2) in float a_shade;
layout(location = 3) in vec3 i_place;
layout(location = 4) in vec3 i_pose;
layout(location = 5) in vec3 i_color;
out vec3 v_color;
out float v_visible;

vec3 turn(vec3 v) {
  float c = cos(i_pose.y), s = sin(i_pose.y);
  v = vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c);
  c = cos(i_pose.x); s = sin(i_pose.x);
  return vec3(v.x * c + v.y * s, v.y * c - v.x * s, v.z);
}

void main() {
  gl_Position = place(i_place.xy, i_place.z, turn(a_position) * i_pose.z, v_visible);
  vec3 normal = turn(a_normal);
  // Mostly light from above, with some from the north-west to show the shape.
  float light = 0.5 + 0.42 * max(normal.z, 0.0) + 0.16 * dot(normal, vec3(-0.6, 0.6, 0.3));
  v_color = i_color * min(light, 1.05) * a_shade;
}`;

export const PLANE_FRAGMENT = `#version 300 es
precision mediump float;
in vec3 v_color;
in float v_visible;
out vec4 color;
void main() {
  if (v_visible < 0.0) discard;
  color = vec4(v_color, 1.0);
}`;

/** One instance is a stretch between two points; the corner picks where on it. */
export const TRAIL_VERTEX = `${PLACE}
layout(location = 0) in vec2 a_corner;
layout(location = 1) in vec3 i_from;
layout(location = 2) in vec3 i_to;
layout(location = 3) in vec3 i_fromColor;
layout(location = 4) in vec3 i_toColor;
uniform vec2 u_viewport;
uniform float u_width;
uniform float u_alpha;
uniform bool u_curtain;
out vec4 v_color;
out float v_visible;

void main() {
  vec3 color = mix(i_fromColor, i_toColor, a_corner.x);
  vec3 point = mix(i_from, i_to, a_corner.x);
  if (u_curtain) {
    float high = step(0.0, a_corner.y);
    gl_Position = place(point.xy, point.z * high, vec3(0.0), v_visible);
    v_color = vec4(color, u_alpha * (0.15 + 0.85 * high));
    return;
  }
  float other;
  vec4 from = place(i_from.xy, i_from.z, vec3(0.0), v_visible);
  vec4 to = place(i_to.xy, i_to.z, vec3(0.0), other);
  v_visible = mix(v_visible, other, a_corner.x);
  vec4 here = mix(from, to, a_corner.x);
  vec2 along = (to.xy / to.w - from.xy / from.w) * u_viewport;
  along = length(along) > 0.0001 ? normalize(along) : vec2(1.0, 0.0);
  vec2 across = vec2(-along.y, along.x) * a_corner.y + along * (a_corner.x * 2.0 - 1.0) * 0.4;
  gl_Position = here + vec4(across * u_width / u_viewport * here.w, 0.0, 0.0);
  v_color = vec4(color, u_alpha);
}`;

export const TRAIL_FRAGMENT = `#version 300 es
precision mediump float;
in vec4 v_color;
in float v_visible;
out vec4 color;
void main() {
  if (v_visible < 0.0) discard;
  color = vec4(v_color.rgb * v_color.a, v_color.a);
}`;
