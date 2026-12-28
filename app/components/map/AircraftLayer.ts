import type { CustomLayerInterface, CustomRenderMethodInput, Map as MapLibreMap } from "maplibre-gl";
import { emergencyLabel } from "../../lib/aircraft";
import { altitudeColor, PALETTE } from "../../lib/altitudeScale";
import { flightPathAngle, greatCircle, unwrapLine, type LatLng } from "../../lib/geo";
import type { RouteOverlay } from "../../lib/routeOverlay";
import type { Flight } from "../../lib/types";
import { drawLabels } from "./aircraftLabels";
import { heightShare, mercatorX, mercatorY, readCamera, toScreen, type CameraView } from "./cameraView";
import { dashes } from "./dashes";
import { FlightMotion } from "./flightMotion";
import { withoutFolds } from "./flownTrack";
import { buildModels, MESH_FLOATS, modelFor, type Detail, type ModelName } from "./planeModels";
import { PLANE_FRAGMENT, PLANE_VERTEX, TRAIL_FRAGMENT, TRAIL_VERTEX } from "./shaders";

const PLANE_FLOATS = 9;
const TRAIL_FLOATS = 12;
/** Every other frame on most screens, which is smooth enough at this pace. */
const FOLLOW_MS = 30;
/** One dash and its gap on the route ahead. */
const DASH_PX = 16;
/** From this zoom on, planes get engines and only those on screen are drawn. */
const CLOSE_ZOOM = 5;

export interface LayerOptions {
  selectedId: string | null;
  colorByAltitude: boolean;
  showLabels: boolean;
  /** Shows the selected aircraft alone, large and in detail. */
  solo: boolean;
}

export interface PlacedFlight {
  flight: Flight;
  x: number;
  y: number;
  /** Distance from the camera; larger is further away. */
  depth: number;
}

interface Model {
  vertices: WebGLVertexArrayObject;
  instances: WebGLBuffer;
  corners: number;
  count: number;
}

const channels = new Map<string, [number, number, number]>();
function rgb(hex: string) {
  let color = channels.get(hex);
  if (!color) {
    const value = parseInt(hex.slice(1), 16);
    color = [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
    channels.set(hex, color);
  }
  return color;
}

function planeSize(zoom: number) {
  return Math.min(64, 8.5 * 1.24 ** Math.max(0, zoom - 1.5));
}

/**
 * Draws every aircraft as a small 3D model at its height above the map. All
 * planes of one kind share a single draw call, so ten thousand stay smooth.
 */
export class AircraftLayer implements CustomLayerInterface {
  readonly id = "aircraft";
  readonly type = "custom";
  readonly renderingMode = "3d";
  readonly motion = new FlightMotion();

  private map: MapLibreMap | null = null;
  private view: CameraView | null = null;
  private programs: { plane: WebGLProgram; trail: WebGLProgram } | null = null;
  private models: Record<Detail, Map<ModelName, Model>> | null = null;
  private trail: { vertices: WebGLVertexArrayObject; instances: WebGLBuffer } | null = null;
  private readonly uniforms = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  private readonly reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  private origin: [number, number] = [0, 0];
  private placed: PlacedFlight[] = [];
  private overlay: RouteOverlay | null = null;
  private options: LayerOptions = { selectedId: null, colorByAltitude: true, showLabels: true, solo: false };
  private hoveredId: string | null = null;
  private frame = 0;
  private lastBuild = 0;
  private lastFollow = 0;
  private dirty = true;
  private selectedMoved: ((position: LatLng) => void) | null = null;

  constructor(private readonly labels: HTMLCanvasElement) {}

  onAdd(map: MapLibreMap, gl: WebGL2RenderingContext) {
    this.map = map;
    this.uniforms.clear();
    this.programs = {
      plane: link(gl, PLANE_VERTEX, PLANE_FRAGMENT),
      trail: link(gl, TRAIL_VERTEX, TRAIL_FRAGMENT),
    };
    this.models = {
      far: uploadModels(gl, "far"),
      near: uploadModels(gl, "near"),
      hero: uploadModels(gl, "hero"),
    };
    this.trail = uploadTrail(gl);
    this.dirty = true;
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(this.tick);
  }

  onRemove() {
    cancelAnimationFrame(this.frame);
    this.map = null;
  }

  setFlights(flights: Flight[]) {
    this.motion.setFlights(flights);
    this.refresh();
  }

  setOverlay(overlay: RouteOverlay | null) {
    this.overlay = overlay;
    this.refresh();
  }

  setOptions(options: LayerOptions) {
    this.options = options;
    this.refresh();
  }

  setHovered(id: string | null) {
    if (id === this.hoveredId) return;
    this.hoveredId = id;
    this.refresh();
  }

  /** Calls back before each frame with the selected aircraft's position. */
  onSelectedMove(callback: ((position: LatLng) => void) | null) {
    this.selectedMoved = callback;
    this.refresh();
  }

  get selectedId() {
    return this.options.selectedId;
  }

  selectedPosition() {
    const flight = this.motion.get(this.options.selectedId);
    return flight ? this.motion.positionOf(flight) : null;
  }

  /** The aircraft nearest to a point on the map, within reach. */
  hitTest(x: number, y: number, reach: number) {
    if (!this.view) return null;
    const now = Date.now();
    let best: string | null = null;
    let bestDistance = reach;
    for (const flight of this.shown) {
      const point = this.screenPosition(this.view, flight, now);
      const distance = point ? Math.hypot(point.x - x, point.y - y) : Infinity;
      if (distance <= bestDistance) {
        best = flight.id;
        bestDistance = distance;
      }
    }
    return best;
  }

  render(gl: WebGL2RenderingContext, input: CustomRenderMethodInput) {
    if (!this.map || !this.programs || !this.models) return;
    const view = readCamera(this.map, input);
    this.view = view;
    const now = Date.now();
    const close = view.zoom >= CLOSE_ZOOM;
    const models = this.models[this.isSolo ? "hero" : close ? "near" : "far"];
    // Far out the buffers hold every aircraft, so moving the map needs no rebuild.
    if (this.dirty || close || now - this.lastBuild >= this.interval(now)) {
      this.build(gl, view, models, now);
      this.lastBuild = now;
      this.dirty = false;
    }

    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthRange(0, 1);
    gl.depthMask(true);
    // Hills and coastlines never cover a plane; the horizon check does that job.
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    this.drawTrail(gl, view, now);

    gl.useProgram(this.programs.plane);
    this.setCamera(gl, this.programs.plane, view);
    for (const model of models.values()) {
      if (!model.count) continue;
      gl.bindVertexArray(model.vertices);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, model.corners, model.count);
    }
    gl.bindVertexArray(null);

    drawLabels(this.labels, view, {
      placed: this.placed,
      size: planeSize(view.zoom),
      selectedSize: this.selectedSize(view),
      // On its own the aircraft needs no label: the card beside it says it all.
      selectedId: this.isSolo ? null : this.options.selectedId,
      hoveredId: this.isSolo ? null : this.hoveredId,
      showAll: !this.isSolo && this.options.showLabels && view.zoom >= 7,
      airports: this.overlay?.airports ?? [],
      centerDepth:
        toScreen(view, view.centerX, mercatorY(this.map.getCenter().lat), 0)?.depth ?? Infinity,
    });
  }

  private get isSolo() {
    return this.options.solo && this.motion.get(this.options.selectedId) !== undefined;
  }

  private get shown() {
    const selected = this.motion.get(this.options.selectedId);
    return this.options.solo && selected ? [selected] : this.motion.flights;
  }

  private selectedSize(view: CameraView) {
    if (this.isSolo) {
      // Half the size over a whole continent, where it would cover countries.
      const share = 0.5 + 0.5 * Math.min(1, Math.max(0, (view.zoom - 3) / 5));
      return share * Math.min(105, Math.max(72, view.width * 0.075));
    }
    return Math.max(34, planeSize(view.zoom) * 1.5);
  }

  private refresh() {
    this.dirty = true;
    this.map?.triggerRepaint();
  }

  /** Redraw only as often as movement is visible at this zoom level. */
  private interval(now: number) {
    if (this.reducedMotion.matches) return 1_000;
    if (this.selectedMoved) return FOLLOW_MS;
    const zoom = this.map?.getZoom() ?? 0;
    if (zoom < CLOSE_ZOOM) return 1_000;
    if (this.motion.correcting(now)) return 33;
    return zoom < 8 ? 200 : 40;
  }

  private readonly tick = () => {
    this.frame = requestAnimationFrame(this.tick);
    const now = Date.now();
    if (this.selectedMoved && now - this.lastFollow >= FOLLOW_MS) {
      this.lastFollow = now;
      const position = this.selectedPosition();
      if (position) this.selectedMoved(position);
    }
    if (now - this.lastBuild >= this.interval(now)) this.map?.triggerRepaint();
  };

  private screenPosition(view: CameraView, flight: Flight, now: number) {
    const [lat, lon] = this.motion.positionOf(flight, now);
    const share = flight.onGround ? 0 : heightShare(flight.altitudeFt);
    return toScreen(view, mercatorX(lon), mercatorY(lat), share);
  }

  private colorOf(flight: Flight) {
    if (flight.id === this.options.selectedId) return PALETTE.selected;
    if (emergencyLabel(flight.squawk)) return PALETTE.emergency;
    if (flight.onGround) return PALETTE.ground;
    return this.options.colorByAltitude ? altitudeColor(flight.altitudeFt) : PALETTE.plain;
  }

  /** Positions relative to the map centre keep enough precision when zoomed in. */
  private setOrigin(view: CameraView) {
    this.origin = [view.centerX, mercatorY(this.map!.getCenter().lat)];
  }

  private build(
    gl: WebGL2RenderingContext,
    view: CameraView,
    models: Map<ModelName, Model>,
    now: number,
  ) {
    this.setOrigin(view);
    const { selectedId } = this.options;
    const close = view.zoom >= CLOSE_ZOOM;
    const size = planeSize(view.zoom);
    const rows: Record<ModelName, number[]> = { airliner: [], light: [], helicopter: [], vehicle: [] };
    this.placed = [];
    for (const flight of this.shown) {
      const special =
        flight.id === selectedId || flight.id === this.hoveredId || emergencyLabel(flight.squawk) !== null;
      const [lat, lon] = this.motion.positionOf(flight, now);
      const x = mercatorX(lon);
      const y = mercatorY(lat);
      const share = flight.onGround ? 0 : heightShare(flight.altitudeFt);
      if (close || special) {
        const point = toScreen(view, x, y, share);
        const inside =
          point && point.x > -80 && point.x < view.width + 80 && point.y > -80 && point.y < view.height + 80;
        if (inside) this.placed.push({ flight, ...point });
        else if (close) continue;
      }
      const dx = x - this.origin[0];
      const scale = flight.id === selectedId ? this.selectedSize(view) : special ? size * 1.3 : size;
      const climb = flight.onGround ? 0 : flightPathAngle(flight.verticalRateFpm, flight.speedKts);
      rows[modelFor(flight.category)].push(
        dx - Math.round(dx),
        y - this.origin[1],
        share,
        ((flight.heading ?? 0) * Math.PI) / 180,
        // Doubled, because real climbs of two or three degrees are hard to see.
        (Math.max(-12, Math.min(12, climb * 2)) * Math.PI) / 180,
        flight.onGround ? scale * 0.75 : scale,
        ...rgb(this.colorOf(flight)),
      );
      if (this.isSolo && !flight.onGround) {
        // A dark copy flat on the ground serves as the shadow.
        const row = rows[modelFor(flight.category)];
        const [px, py, , heading] = row.slice(-PLANE_FLOATS);
        row.push(px, py, 0, heading, 0, scale * 0.6, ...rgb(PALETTE.shadow));
      }
    }
    for (const [name, model] of models) {
      model.count = rows[name].length / PLANE_FLOATS;
      gl.bindBuffer(gl.ARRAY_BUFFER, model.instances);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(rows[name]), gl.DYNAMIC_DRAW);
    }
  }

  /** The flown path at its real relative height, and the way ahead on the ground. */
  private drawTrail(gl: WebGL2RenderingContext, view: CameraView, now: number) {
    const flight = this.motion.get(this.options.selectedId);
    if (!flight || !this.trail || !this.programs) return;
    const position = this.motion.positionOf(flight, now);
    const altitude = flight.onGround ? 0 : flight.altitudeFt;
    type End = { position: LatLng; altitudeFt: number | null };
    const flown = withoutFolds<End>([
      ...(this.overlay?.flown ?? []),
      { position, altitudeFt: altitude },
    ]);
    const rows: number[] = [];
    const add = (from: End, to: End, color?: string) => {
      const ends = [from, to].map(({ position: [lat, lon], altitudeFt }) => [
        mercatorX(lon) - this.origin[0],
        mercatorY(lat) - this.origin[1],
        heightShare(altitudeFt),
      ]);
      ends[0][0] -= Math.round(ends[0][0]);
      ends[1][0] -= Math.round(ends[1][0] - ends[0][0]);
      rows.push(...ends[0], ...ends[1]);
      for (const end of [from, to]) rows.push(...rgb(color ?? altitudeColor(end.altitudeFt)));
    };
    for (let index = 1; index < flown.length; index++) add(flown[index - 1], flown[index]);
    const flownCount = rows.length / TRAIL_FLOATS;
    // The straight drop to the ground shows where the plane is on the map.
    const ground = { position, altitudeFt: 0 };
    add(ground, { position, altitudeFt: altitude }, PALETTE.selected);
    // The route ahead, from where the plane is now rather than its last report.
    const destination = this.overlay?.destination;
    const ahead = destination ? unwrapLine(greatCircle(position, destination, 120)) : [];
    for (const [from, to] of dashes(ahead, DASH_PX / view.worldSize)) {
      add({ position: from, altitudeFt: 0 }, { position: to, altitudeFt: 0 }, PALETTE.ahead);
    }
    const count = rows.length / TRAIL_FLOATS;

    const { trail: program } = this.programs;
    gl.useProgram(program);
    this.setCamera(gl, program, view);
    gl.uniform2f(this.uniform(gl, program, "u_viewport"), view.width, view.height);
    gl.bindVertexArray(this.trail.vertices);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.trail.instances);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(rows), gl.DYNAMIC_DRAW);
    const draw = (total: number, width: number, alpha: number, curtain: boolean) => {
      gl.uniform1f(this.uniform(gl, program, "u_width"), width);
      gl.uniform1f(this.uniform(gl, program, "u_alpha"), alpha);
      gl.uniform1i(this.uniform(gl, program, "u_curtain"), curtain ? 1 : 0);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, total);
    };
    gl.depthMask(false);
    draw(flownCount, 0, 0.3, true);
    draw(count, 2.5, 1, false);
    gl.depthMask(true);
  }

  private setCamera(gl: WebGL2RenderingContext, program: WebGLProgram, view: CameraView) {
    const at = (name: string) => this.uniform(gl, program, name);
    const [x, y] = this.origin;
    // The world repeats sideways on the flat map: use the copy on screen.
    const shift = x + Math.round(view.centerX - x);
    const flat = Float32Array.from(view.flat);
    for (let row = 0; row < 4; row++) {
      flat[12 + row] = view.flat[row] * shift + view.flat[4 + row] * y + view.flat[12 + row];
    }
    gl.uniformMatrix4fv(at("u_flat"), false, flat);
    gl.uniformMatrix4fv(at("u_globe"), false, Float32Array.from(view.globe));
    gl.uniform4f(at("u_horizon"), ...view.horizon);
    gl.uniform2f(at("u_origin"), x, y);
    gl.uniform1f(at("u_globeness"), view.globeness);
    gl.uniform1f(at("u_world"), view.worldSize);
    gl.uniform1f(at("u_radius"), view.radius);
    gl.uniform1f(at("u_top"), view.topPx);
  }

  private uniform(gl: WebGL2RenderingContext, program: WebGLProgram, name: string) {
    let known = this.uniforms.get(program);
    if (!known) this.uniforms.set(program, (known = new Map()));
    if (!known.has(name)) known.set(name, gl.getUniformLocation(program, name));
    return known.get(name) ?? null;
  }
}

function link(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
    const logs = gl.getAttachedShaders(program)?.map((shader) => gl.getShaderInfoLog(shader));
    throw new Error(`Aircraft shader failed: ${logs?.join(" ")} ${gl.getProgramInfoLog(program)}`);
  }
  return program;
}

/** Points the next attributes at a buffer; `sizes` are floats per attribute. */
function attributes(gl: WebGL2RenderingContext, first: number, sizes: number[], perInstance: boolean) {
  const stride = sizes.reduce((sum, size) => sum + size, 0) * 4;
  let offset = 0;
  sizes.forEach((size, index) => {
    gl.enableVertexAttribArray(first + index);
    gl.vertexAttribPointer(first + index, size, gl.FLOAT, false, stride, offset);
    gl.vertexAttribDivisor(first + index, perInstance ? 1 : 0);
    offset += size * 4;
  });
}

function uploadModels(gl: WebGL2RenderingContext, detail: Detail) {
  const models = new Map<ModelName, Model>();
  for (const [name, mesh] of Object.entries(buildModels(detail))) {
    const vertices = gl.createVertexArray();
    gl.bindVertexArray(vertices);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
    attributes(gl, 0, [3, 3, 1], false);
    const instances = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, instances);
    attributes(gl, 3, [3, 3, 3], true);
    models.set(name as ModelName, { vertices, instances, corners: mesh.length / MESH_FLOATS, count: 0 });
  }
  gl.bindVertexArray(null);
  return models;
}

function uploadTrail(gl: WebGL2RenderingContext) {
  const vertices = gl.createVertexArray();
  gl.bindVertexArray(vertices);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, -1, 0, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  attributes(gl, 0, [2], false);
  const instances = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, instances);
  attributes(gl, 1, [3, 3, 3, 3], true);
  gl.bindVertexArray(null);
  return { vertices, instances };
}
