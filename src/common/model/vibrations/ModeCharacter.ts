import { MODE_CHARACTER_NUMERICS, MODE_CHARACTER_SETTINGS } from "../../../SpectroscopyLabConstants.js";
/**
 * ModeCharacter.ts
 *
 * A textbook name for a normal mode — "C=O stretch", "H–C–H bend" — from its dominant internal
 * coordinate, by a crude potential-energy distribution. Each coordinate's energy share is k·Δ²:
 *
 *  - **stretch**: Δr = (uᵦ − uₐ)·êₐᵦ along each bond, k_s ≈ 5 mdyn/Å per bond order;
 *  - **bend**: Δθ of each bond angle, k_b ≈ 0.7 mdyn·Å/rad². A linear angle (O=C=O, C–C≡N) opens
 *    equally in both directions, so its Δθ is the perpendicular displacement instead;
 *  - **out-of-plane bend**: Wilson's angle between a bond and the plane of the other two at a
 *    planar three-coordinate atom (a benzene C–H, the C=O of formaldehyde);
 *  - **torsion**: the mean change of the dihedral angles about a bond, stiffer for a double bond.
 *
 * The force constants are typical values that make the comparison fair: a C=O stretch also opens
 * the H–C–H angle, but far less energy goes into it. A mode that no coordinate describes gets the
 * neutral kind "other" rather than a wrong name.
 */

import type { Molecule } from "../Molecule.js";
import { MoleculeGraph } from "../MoleculeGraph.js";
import { dihedral, type Vec3 } from "../structure/Geometry.js";

const ModeKind = {
  STRETCH: "stretch",
  BEND: "bend",
  OUT_OF_PLANE: "outOfPlane",
  TORSION: "torsion",
  OTHER: "other",
} as const;
type ModeKindValue = (typeof ModeKind)[keyof typeof ModeKind];

export type ModeCharacter = {
  readonly kind: ModeKindValue;
  /**
   * Atoms of the dominant coordinate: [a, b] for a stretch or an out-of-plane bend (of bond a–b),
   * [a, centre, b] for a bend, [a, b, c, d] for a torsion about b–c, none for "other".
   */
  readonly atoms: readonly number[];
  /** "C=O", "O–H", "H–C–H"; the bond for an out-of-plane bend or a torsion; "" for "other". */
  readonly label: string;
  /** Order of the dominant bond for a stretch (1 otherwise). */
  readonly bondOrder: number;
};

const BOND_GLYPHS = ["", "–", "=", "≡"];

/** Stretch force constant per unit bond order, mdyn/Å. */
const STRETCH_CONSTANT: number = MODE_CHARACTER_SETTINGS.STRETCH_CONSTANT;
/** Bend force constant, mdyn·Å/rad². */
const BEND_CONSTANT: number = MODE_CHARACTER_SETTINGS.BEND_CONSTANT;
const OUT_OF_PLANE_CONSTANT: number = MODE_CHARACTER_SETTINGS.OUT_OF_PLANE_CONSTANT;
/** Bond orders of an aromatic and a double bond, which resist twisting more than a single bond. */
const AROMATIC_ORDER = 1.5;
const DOUBLE_ORDER = 2;
/** Below this energy (mdyn·Å, for a 1 Å largest displacement) no coordinate describes the mode. */
const MIN_ENERGY: number = MODE_CHARACTER_SETTINGS.MIN_ENERGY;

/** One internal coordinate of a molecule and the energy a displacement puts into it. */
type InternalCoordinate = {
  readonly kind: ModeKindValue;
  readonly atoms: readonly number[];
  readonly bondOrder: number;
  readonly energy: (displacements: Float64Array) => number;
};

/** The coordinates depend only on the molecule, so every mode and isotope scheme shares them. */
const coordinateCache = new WeakMap<Molecule, readonly InternalCoordinate[]>();

/**
 * @param masses - isotope masses parallel to `molecule.elements`. A hydrogen heavier than protium
 * is written D, so a D₂O shake names the stretch O–D rather than O–H.
 */
export function describeMode(
  molecule: Molecule,
  displacements: Float64Array,
  masses?: readonly number[],
): ModeCharacter {
  let coordinates = coordinateCache.get(molecule);
  if (!coordinates) {
    coordinates = internalCoordinates(molecule);
    coordinateCache.set(molecule, coordinates);
  }
  let best: InternalCoordinate | null = null;
  let bestEnergy = MIN_ENERGY;
  for (const coordinate of coordinates) {
    const energy = coordinate.energy(displacements);
    if (energy > bestEnergy) {
      best = coordinate;
      bestEnergy = energy;
    }
  }
  if (!best) {
    return { kind: ModeKind.OTHER, atoms: [], label: "", bondOrder: 1 };
  }

  const symbol = (i: number) => isotopeSymbol(molecule, i, masses);
  if (best.kind === ModeKind.BEND) {
    return { kind: best.kind, atoms: best.atoms, label: best.atoms.map(symbol).join("–"), bondOrder: 1 };
  }
  // As chemists write bonds: carbon first, hydrogen last, otherwise heavier first ("C=O", "O–H", "C–Cl").
  const rank = (i: number) => {
    const z = molecule.elements[i]?.number ?? 0;
    return z === 6 ? Number.POSITIVE_INFINITY : z;
  };
  const bond = best.kind === ModeKind.TORSION ? best.atoms.slice(1, 3) : best.atoms;
  const [heavy = 0, light = 0] = [...bond].sort((x, y) => rank(y) - rank(x));
  return {
    kind: best.kind,
    atoms: best.kind === ModeKind.TORSION ? best.atoms : [heavy, light],
    label: `${symbol(heavy)}${BOND_GLYPHS[best.bondOrder] ?? "–"}${symbol(light)}`,
    bondOrder: best.kind === ModeKind.STRETCH ? best.bondOrder : 1,
  };
}

function internalCoordinates(molecule: Molecule): InternalCoordinate[] {
  const graph = new MoleculeGraph(molecule);
  const p = molecule.positions;
  const order = (a: number, b: number) =>
    molecule.bonds.find((bond) => (bond.a === a && bond.b === b) || (bond.a === b && bond.b === a))?.order ?? 1;
  const coordinates: InternalCoordinate[] = molecule.bonds.map((bond) => ({
    kind: ModeKind.STRETCH,
    atoms: [bond.a, bond.b],
    bondOrder: bond.order,
    energy: (d) => STRETCH_CONSTANT * bond.order * lengthChange(p, d, bond.a, bond.b) ** 2,
  }));

  graph.neighbors.forEach((neighbors, center) => {
    neighbors.forEach((a, i) => {
      for (const b of neighbors.slice(i + 1)) {
        const change = isLinear(p, a, center, b) ? linearAngleChange : angleChange;
        coordinates.push({
          kind: ModeKind.BEND,
          atoms: [a, center, b],
          bondOrder: 1,
          energy: (d) => BEND_CONSTANT * change(p, d, a, center, b) ** 2,
        });
      }
    });
    const [first, second, third] = neighbors;
    if (neighbors.length === 3 && first !== undefined && second !== undefined && third !== undefined) {
      const planar =
        Math.abs(outOfPlaneSine(p, center, first, second, third)) < MODE_CHARACTER_NUMERICS.PLANAR_TOLERANCE;
      if (planar) {
        const [moving, b, c] = outOfPlaneOrder(graph, center, [first, second, third]);
        coordinates.push({
          kind: ModeKind.OUT_OF_PLANE,
          atoms: [center, moving],
          bondOrder: order(center, moving),
          energy: (d) =>
            OUT_OF_PLANE_CONSTANT * derivative(p, d, (at) => outOfPlaneSine(at, center, moving, b, c)) ** 2,
        });
      }
    }
  });

  for (const bond of molecule.bonds) {
    const ends = (from: number, to: number) =>
      (graph.neighbors[from] ?? []).filter((n) => n !== to && !isLinear(p, n, from, to));
    const quadruples = ends(bond.a, bond.b).flatMap((a) =>
      ends(bond.b, bond.a).map((d) => [a, bond.a, bond.b, d] as const),
    );
    const representative = quadruples[0];
    if (representative) {
      const constant = torsionConstant(graph.order(bond.a, bond.b));
      coordinates.push({
        kind: ModeKind.TORSION,
        atoms: representative,
        bondOrder: bond.order,
        energy: (d) => {
          const total = quadruples.reduce((sum, quadruple) => sum + dihedralChange(p, d, quadruple), 0);
          return constant * (total / quadruples.length) ** 2;
        },
      });
    }
  }
  return coordinates;
}

/** Torsion force constant, mdyn·Å/rad²; `order` is 1.5 for an aromatic bond. */
function torsionConstant(order: number): number {
  return order >= DOUBLE_ORDER
    ? MODE_CHARACTER_SETTINGS.TORSION_CONSTANT_DOUBLE
    : order >= AROMATIC_ORDER
      ? MODE_CHARACTER_SETTINGS.TORSION_CONSTANT_AROMATIC
      : MODE_CHARACTER_SETTINGS.TORSION_CONSTANT_SINGLE;
}

/**
 * The three neighbours of a planar atom with the one an out-of-plane bend is named after first:
 * a hydrogen, else a terminal atom (the O of a carbonyl), else one outside the aromatic ring.
 */
function outOfPlaneOrder(
  graph: MoleculeGraph,
  center: number,
  neighbors: readonly [number, number, number],
): [number, number, number] {
  const priority = (atom: number) =>
    graph.symbol(atom) === "H"
      ? 0
      : (graph.neighbors[atom]?.length ?? 0) === 1
        ? 1
        : graph.order(center, atom) === AROMATIC_ORDER
          ? 3
          : 2;
  const [a, b, c] = neighbors;
  const sorted = [a, b, c].sort((x, y) => priority(x) - priority(y));
  return [sorted[0] ?? a, sorted[1] ?? b, sorted[2] ?? c];
}

/** Protium stays H. A substituted hydrogen (deuterium in this library) is written D. */
function isotopeSymbol(molecule: Molecule, index: number, masses: readonly number[] | undefined): string {
  const element = molecule.elements[index];
  if (!element) {
    return "?";
  }
  const mass = masses?.[index];
  if (element.symbol === "H" && mass !== undefined && mass > MODE_CHARACTER_NUMERICS.HEAVY_HYDROGEN_MASS) {
    return "D";
  }
  return element.symbol;
}

// ── First-order changes per unit displacement ────────────────────────────────────

function positionOf(array: Float64Array, atom: number): Vec3 {
  return [array[3 * atom] ?? 0, array[3 * atom + 1] ?? 0, array[3 * atom + 2] ?? 0];
}

/** Vector from atom `from` to atom `to` (of positions), or their relative displacement. */
function between(array: Float64Array, from: number, to: number): Vec3 {
  const u = positionOf(array, from);
  const v = positionOf(array, to);
  return [v[0] - u[0], v[1] - u[1], v[2] - u[2]];
}

function dot(u: Vec3, v: Vec3): number {
  return u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
}

function unit(u: Vec3): Vec3 {
  const length = Math.hypot(...u) || 1;
  return [u[0] / length, u[1] / length, u[2] / length];
}

/** Change in the length of bond a–b, Å. */
function lengthChange(p: Float64Array, d: Float64Array, a: number, b: number): number {
  return dot(between(d, a, b), unit(between(p, a, b)));
}

/** Angle a–centre–b, radians. */
function bondAngle(p: Float64Array, a: number, center: number, b: number): number {
  const cosine = dot(unit(between(p, center, a)), unit(between(p, center, b)));
  return Math.acos(Math.max(-1, Math.min(1, cosine)));
}

function isLinear(p: Float64Array, a: number, center: number, b: number): boolean {
  return bondAngle(p, a, center, b) > MODE_CHARACTER_NUMERICS.LINEAR_ANGLE;
}

/** Change of a bent angle a–centre–b, radians. */
function angleChange(p: Float64Array, d: Float64Array, a: number, center: number, b: number): number {
  return derivative(p, d, (at) => bondAngle(at, a, center, b));
}

/**
 * How far a linear angle a–centre–b bends, radians: each bond turns by its perpendicular
 * displacement over its length, and turns to the same side add up.
 */
function linearAngleChange(p: Float64Array, d: Float64Array, a: number, center: number, b: number): number {
  const turn = (end: number): Vec3 => {
    const bond = between(p, center, end);
    const length = Math.hypot(...bond) || 1;
    const axis = unit(bond);
    const moved = between(d, center, end);
    const along = dot(moved, axis);
    return [
      (moved[0] - along * axis[0]) / length,
      (moved[1] - along * axis[1]) / length,
      (moved[2] - along * axis[2]) / length,
    ];
  };
  const u = turn(a);
  const v = turn(b);
  return Math.hypot(u[0] + v[0], u[1] + v[1], u[2] + v[2]);
}

/** Sine of Wilson's out-of-plane angle: bond centre–a against the plane of centre–b and centre–c. */
function outOfPlaneSine(p: Float64Array, center: number, a: number, b: number, c: number): number {
  const u = unit(between(p, center, a));
  const v = unit(between(p, center, b));
  const w = unit(between(p, center, c));
  const normal: Vec3 = [v[1] * w[2] - v[2] * w[1], v[2] * w[0] - v[0] * w[2], v[0] * w[1] - v[1] * w[0]];
  return dot(u, unit(normal));
}

/** Change of the dihedral a–b–c–d, radians. */
function dihedralChange(
  p: Float64Array,
  d: Float64Array,
  [a, b, c, e]: readonly [number, number, number, number],
): number {
  const equilibrium = dihedral(positionOf(p, a), positionOf(p, b), positionOf(p, c), positionOf(p, e));
  // Measured from equilibrium and wrapped, so a planar dihedral does not jump between ±180°.
  const degrees = derivative(p, d, (at) => {
    const change = dihedral(positionOf(at, a), positionOf(at, b), positionOf(at, c), positionOf(at, e)) - equilibrium;
    return change - 360 * Math.floor((change + 180) / 360);
  });
  return (degrees * Math.PI) / 180;
}

/** Central difference of `measure` along the displacement direction. */
function derivative(p: Float64Array, d: Float64Array, measure: (positions: Float64Array) => number): number {
  const h: number = MODE_CHARACTER_NUMERICS.FINITE_DIFFERENCE_STEP;
  const plus = measure(p.map((value, i) => value + h * (d[i] ?? 0)));
  const minus = measure(p.map((value, i) => value - h * (d[i] ?? 0)));
  return (plus - minus) / (2 * h);
}
