/**
 * Small aircraft models built from code. One unit is roughly the length of the
 * aircraft: x points to the right wing, y to the nose and z up.
 */
type Point = [x: number, y: number, z: number];

export type ModelName = "airliner" | "light" | "helicopter" | "vehicle";

/** Position, normal and shade of every triangle corner. */
export type Mesh = Float32Array;
export const MESH_FLOATS = 7;

class MeshBuilder {
  private readonly data: number[] = [];
  /** Darkens the parts added next: 1 is the plain colour, 0 is black. */
  shade = 1;

  /** Adds a closed part; normals point away from the part's own middle. */
  part(triangles: [Point, Point, Point][]) {
    const corners = triangles.flat();
    const middle = [0, 1, 2].map(
      (axis) => corners.reduce((sum, corner) => sum + corner[axis], 0) / corners.length,
    );
    for (const [a, b, c] of triangles) {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const normal = [
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      ];
      const length = Math.hypot(...normal);
      if (length < 1e-9) continue;
      const outward = normal.reduce(
        (sum, value, axis) => sum + value * ((a[axis] + b[axis] + c[axis]) / 3 - middle[axis]),
        0,
      );
      const sign = (outward < 0 ? -1 : 1) / length;
      for (const corner of [a, b, c]) {
        this.data.push(...corner, normal[0] * sign, normal[1] * sign, normal[2] * sign, this.shade);
      }
    }
    return this;
  }

  /**
   * A round body along y, given as rings of [y, radius, height]. An `arc` in
   * half turns keeps only part of the way round. Many sides are shaded smoothly.
   */
  body(rings: [y: number, radius: number, height: number][], sides: number, x = 0, arc = [0, 2]) {
    const at = ([y, radius, height]: (typeof rings)[number], side: number): Point => {
      const angle = (arc[0] + ((side + (sides < 12 ? 0.5 : 0)) / sides) * (arc[1] - arc[0])) * Math.PI;
      return [x + Math.cos(angle) * radius, y, height + Math.sin(angle) * radius];
    };
    if (sides >= 12) {
      for (let ring = 1; ring < rings.length; ring++) {
        const [front, back] = [rings[ring - 1], rings[ring]];
        const slope = (back[1] - front[1]) / (front[0] - back[0]);
        const corner = (which: typeof front, side: number) => {
          const [px, py, pz] = at(which, side);
          const angle = (arc[0] + (side / sides) * (arc[1] - arc[0])) * Math.PI;
          const length = Math.hypot(1, slope);
          this.data.push(px, py, pz, Math.cos(angle) / length, slope / length, Math.sin(angle) / length, this.shade);
        };
        for (let side = 0; side < sides; side++) {
          corner(front, side);
          corner(front, side + 1);
          corner(back, side);
          corner(front, side + 1);
          corner(back, side + 1);
          corner(back, side);
        }
      }
      return this;
    }
    const triangles: [Point, Point, Point][] = [];
    for (let ring = 1; ring < rings.length; ring++) {
      for (let side = 0; side < sides; side++) {
        const [a, b] = [at(rings[ring - 1], side), at(rings[ring - 1], side + 1)];
        const [c, d] = [at(rings[ring], side), at(rings[ring], side + 1)];
        triangles.push([a, b, c], [b, d, c]);
      }
    }
    return this.part(triangles);
  }

  /** A flat four-cornered plate with some thickness along one axis. */
  plate(corners: [Point, Point, Point, Point], thickness: number, axis: 0 | 2) {
    const move = (point: Point, by: number) =>
      point.map((value, index) => (index === axis ? value + by : value)) as Point;
    const [a, b, c, d] = corners.map((corner) => move(corner, thickness / 2));
    const [e, f, g, h] = corners.map((corner) => move(corner, -thickness / 2));
    return this.part([
      [a, b, c], [a, c, d], [e, f, g], [e, g, h],
      [a, b, f], [a, f, e], [b, c, g], [b, g, f],
      [c, d, h], [c, h, g], [d, a, e], [d, e, h],
    ]);
  }

  /** The same plate on both sides of the body. */
  pair(corners: [Point, Point, Point, Point], thickness: number) {
    const mirrored = corners.map(([x, y, z]) => [-x, y, z]) as typeof corners;
    return this.plate(corners, thickness, 2).plate(mirrored, thickness, 2);
  }

  build(): Mesh {
    return new Float32Array(this.data);
  }
}

/** How closely a model is looked at: a dot on the globe, a map symbol, or on its own. */
export type Detail = "far" | "near" | "hero";
const SIDES: Record<Detail, number> = { far: 4, near: 10, hero: 18 };

function airliner(detail: Detail) {
  if (detail === "hero") return heroAirliner();
  const mesh = new MeshBuilder()
    .body([[0.52, 0, -0.01], [0.48, 0.03, 0], [0.4, 0.052, 0], [-0.22, 0.052, 0], [-0.52, 0.012, 0.025]], SIDES[detail])
    .pair([[0.03, 0.13, -0.02], [0.5, -0.17, 0.03], [0.5, -0.23, 0.03], [0.03, -0.11, -0.02]], 0.016)
    .pair([[0.01, -0.36, 0.03], [0.19, -0.47, 0.045], [0.19, -0.52, 0.045], [0.01, -0.47, 0.03]], 0.012)
    .plate([[0, -0.32, 0.04], [0, -0.46, 0.2], [0, -0.53, 0.2], [0, -0.49, 0.03]], 0.014, 0);
  if (detail === "near") {
    for (const x of [-0.18, 0.18]) {
      mesh.body([[0.1, 0.02, -0.05], [0.08, 0.028, -0.05], [-0.02, 0.026, -0.05], [-0.06, 0.012, -0.05]], 8, x);
    }
  }
  return mesh.build();
}

/** A twin-engine jet with windows, engine intakes and wingtips. */
function heroAirliner() {
  const mesh = new MeshBuilder()
    .body(
      [
        [0.5, 0, -0.012], [0.494, 0.011, -0.011], [0.475, 0.024, -0.008], [0.445, 0.036, -0.004],
        [0.405, 0.045, -0.001], [0.36, 0.048, 0], [-0.2, 0.048, 0], [-0.3, 0.042, 0.006],
        [-0.4, 0.028, 0.016], [-0.48, 0.012, 0.026], [-0.5, 0, 0.028],
      ],
      SIDES.hero,
    )
    .pair([[0.03, 0.14, -0.026], [0.17, 0.045, -0.014], [0.17, -0.075, -0.014], [0.03, -0.1, -0.026]], 0.017)
    .pair([[0.17, 0.045, -0.014], [0.47, -0.155, 0.022], [0.47, -0.2, 0.022], [0.17, -0.075, -0.014]], 0.01)
    .pair([[0.47, -0.155, 0.022], [0.5, -0.205, 0.06], [0.5, -0.225, 0.06], [0.47, -0.2, 0.022]], 0.006)
    .pair([[0.01, -0.37, 0.024], [0.18, -0.46, 0.036], [0.18, -0.495, 0.036], [0.01, -0.46, 0.024]], 0.009)
    .plate([[0, -0.3, 0.04], [0, -0.43, 0.185], [0, -0.49, 0.185], [0, -0.465, 0.03]], 0.01, 0);
  for (const x of [-0.165, 0.165]) {
    mesh
      .body([[0.135, 0.021, -0.056], [0.12, 0.026, -0.056], [0.05, 0.026, -0.056], [0, 0.016, -0.053], [-0.02, 0.008, -0.052]], 18, x)
      .plate([[x, 0.09, -0.035], [x, 0.03, -0.012], [x, -0.03, -0.012], [x, 0.01, -0.045]], 0.007, 0);
  }
  mesh.shade = 0.12;
  for (const x of [-0.165, 0.165]) mesh.body([[0.1355, 0, -0.056], [0.1354, 0.02, -0.056]], 18, x);
  for (let y = 0.33; y > -0.26; y -= 0.021) {
    for (const x of [-0.0472, 0.0472]) {
      mesh.plate([[x, y, 0.017], [x, y - 0.009, 0.017], [x, y - 0.009, 0.007], [x, y, 0.007]], 0.002, 0);
    }
  }
  mesh.body([[0.466, 0.0295, -0.0065], [0.438, 0.0395, -0.003]], 14, 0, [0.16, 0.84]);
  return mesh.build();
}

function light(detail: Detail) {
  return new MeshBuilder()
    .body([[0.42, 0, 0], [0.38, 0.045, 0], [0.18, 0.062, 0.01], [-0.05, 0.05, 0.01], [-0.42, 0.014, 0.02]], SIDES[detail])
    .pair([[0.02, 0.2, 0.07], [0.5, 0.17, 0.085], [0.5, 0.06, 0.085], [0.02, 0.05, 0.07]], 0.016)
    .pair([[0.01, -0.3, 0.03], [0.17, -0.33, 0.03], [0.17, -0.41, 0.03], [0.01, -0.42, 0.03]], 0.012)
    .plate([[0, -0.27, 0.03], [0, -0.36, 0.17], [0, -0.43, 0.17], [0, -0.43, 0.03]], 0.014, 0)
    .build();
}

function helicopter(detail: Detail) {
  const mesh = new MeshBuilder()
    .body([[0.32, 0, -0.02], [0.27, 0.06, -0.01], [0.12, 0.095, 0], [-0.06, 0.07, 0.01], [-0.18, 0.022, 0.03], [-0.5, 0.014, 0.05]], SIDES[detail])
    .plate([[0, -0.42, 0.04], [0, -0.48, 0.16], [0, -0.53, 0.16], [0, -0.52, 0.02]], 0.014, 0);
  for (const angle of [0.6, 0.6 + Math.PI / 2]) {
    const [x, y] = [Math.cos(angle) * 0.46, Math.sin(angle) * 0.46];
    const [sx, sy] = [-Math.sin(angle) * 0.022, Math.cos(angle) * 0.022];
    mesh.plate(
      [[x + sx, y + 0.06 + sy, 0.14], [-x + sx, -y + 0.06 + sy, 0.14], [-x - sx, -y + 0.06 - sy, 0.14], [x - sx, y + 0.06 - sy, 0.14]],
      0.008,
      2,
    );
  }
  return mesh.build();
}

function vehicle() {
  return new MeshBuilder().body([[0.2, 0.12, 0.06], [-0.2, 0.12, 0.06]], 4).build();
}

export function buildModels(detail: Detail): Record<ModelName, Mesh> {
  return {
    airliner: airliner(detail),
    light: light(detail),
    helicopter: helicopter(detail),
    vehicle: vehicle(),
  };
}

/** Emitter categories from the feed: 2 light, 8 helicopter, 9 to 12 gliders and the like, 16 and up vehicles. */
export function modelFor(category: number): ModelName {
  if (category >= 16) return "vehicle";
  if (category === 8) return "helicopter";
  return category === 2 || (category >= 9 && category <= 12) ? "light" : "airliner";
}
