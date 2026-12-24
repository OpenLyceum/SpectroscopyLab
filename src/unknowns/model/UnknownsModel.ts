import { UNKNOWNS_MODEL_SETTINGS } from "../../SpectroscopyLabConstants.js";
/**
 * UnknownsModel.ts
 *
 * The Unknowns game. Each round hides one molecule of an isomer family — every candidate has the
 * same formula, so the formula and molecular ion only narrow the field — and shows its IR and
 * ¹H NMR spectra, and on request its ¹³C spectrum, whose line count tells the xylenes apart. The
 * student picks the structure; a first-try answer scores a point.
 *
 * Level 1 has two or three candidates with very different functional groups (alcohol vs ether);
 * level 2 adds carbonyl and ester isomers; level 3 is the C₈H₁₀ aromatics, told apart by ring
 * substitution patterns. A family is offered only when every member has its IR data computed.
 */

import { BooleanProperty, NumberProperty, Property } from "scenerystack/axon";
import { dotRandom } from "scenerystack/dot";
import type { TModel } from "scenerystack/joist";
import { computePeaks, IsotopeScheme, transmittanceCurve } from "../../common/model/infrared/InfraredSpectrum.js";
import { hasVibrationData, loadMolecule } from "../../common/model/library/SpectroscopyLibrary.js";
import type { Molecule } from "../../common/model/Molecule.js";
import { MoleculeGraph } from "../../common/model/MoleculeGraph.js";
import {
  type CarbonLine,
  CarbonSpectrumType,
  carbonEnvironments,
  carbonLines,
} from "../../common/model/nmr/CarbonSpectrum.js";
import {
  carbonSpectrum,
  fullSpectrum,
  integralTrace,
  Nucleus,
  type NucleusValue,
} from "../../common/model/nmr/NMRSpectrum.js";
import { type ProtonEnvironment, protonEnvironments } from "../../common/model/nmr/ProtonSpectrum.js";
import type { SampledCurve } from "../../common/model/SpectrumCurve.js";

/**
 * Isomer families by level.
 * @internal Exported for unit tests; not part of the application API.
 */
export const LEVEL_FAMILIES: readonly (readonly (readonly string[])[])[] = [
  [
    ["ethanol", "dimethyl-ether"],
    ["1-propanol", "2-propanol", "ethyl-methyl-ether"],
  ],
  [
    ["acetone", "propanal", "allyl-alcohol", "methyl-vinyl-ether"],
    ["ethyl-acetate", "methyl-propanoate", "butanoic-acid", "1-4-dioxane"],
  ],
  [["ethylbenzene", "o-xylene", "m-xylene", "p-xylene"]],
];
export const LEVEL_COUNT = LEVEL_FAMILIES.length;

const IR_HALF_WIDTH: number = UNKNOWNS_MODEL_SETTINGS.IR_HALF_WIDTH; // cm⁻¹
const NMR_FIELD: number = UNKNOWNS_MODEL_SETTINGS.NMR_FIELD; // MHz
/** Dips shallower than this (percent transmittance) are left out of the band list. */
const BAND_MAX_TRANSMITTANCE: number = UNKNOWNS_MODEL_SETTINGS.BAND_MAX_TRANSMITTANCE;

export type Unknown = {
  readonly target: Molecule;
  readonly candidates: readonly string[];
  readonly irSpectrum: SampledCurve;
  readonly nmrSpectrum: SampledCurve;
  readonly nmrIntegral: SampledCurve;
  /** ¹H-decoupled ¹³C spectrum at the same field. */
  readonly carbonSpectrum: SampledCurve;
  /** The same spectra as lists, for the accessible descriptions. */
  readonly irBands: readonly InfraredBand[];
  readonly protonSignals: readonly ProtonEnvironment[];
  readonly carbonLines: readonly CarbonLine[];
};

/** A dip a reader would pick out of the transmittance curve. */
export type InfraredBand = {
  readonly wavenumber: number;
  /** Percent transmittance at the bottom of the dip. */
  readonly transmittance: number;
};

export const GuessResult = {
  NONE: "none",
  CORRECT: "correct",
  INCORRECT: "incorrect",
} as const;
export type GuessResultValue = (typeof GuessResult)[keyof typeof GuessResult];

export class UnknownsModel implements TModel {
  /** 1-based level. */
  public readonly levelProperty: NumberProperty;
  public readonly scoreProperty: NumberProperty;
  public readonly roundsProperty: NumberProperty;
  public readonly unknownProperty: Property<Unknown | null>;
  /** Candidate ids already guessed wrong this round. */
  public readonly wrongGuessesProperty: Property<readonly string[]>;
  public readonly resultProperty: Property<GuessResultValue>;
  /** Which NMR spectrum is shown. */
  public readonly nucleusProperty: Property<NucleusValue>;
  /** True when building the round's spectra failed. */
  public readonly loadErrorProperty: BooleanProperty;
  /** Answers are ineligible until the latest requested round is ready. */
  public readonly isLoadingProperty: BooleanProperty;
  private disposed = false;
  private loadGeneration = 0;
  private previousTargetId: string | undefined;

  public constructor() {
    this.levelProperty = new NumberProperty(1, { numberType: "Integer" });
    this.scoreProperty = new NumberProperty(0, { numberType: "Integer" });
    this.roundsProperty = new NumberProperty(0, { numberType: "Integer" });
    this.unknownProperty = new Property<Unknown | null>(null);
    this.wrongGuessesProperty = new Property<readonly string[]>([]);
    this.resultProperty = new Property<GuessResultValue>(GuessResult.NONE);
    this.nucleusProperty = new Property<NucleusValue>(Nucleus.PROTON);
    this.loadErrorProperty = new BooleanProperty(false);
    this.isLoadingProperty = new BooleanProperty(false);

    this.levelProperty.link(() => this.newUnknown());
  }

  public get solved(): boolean {
    return this.resultProperty.value === GuessResult.CORRECT;
  }

  /** Families at the current level whose members all have IR data (falling back to any level). */
  public availableFamilies(level = this.levelProperty.value): (readonly string[])[] {
    const ready = (family: readonly string[]) => family.every(hasVibrationData);
    const atLevel = (LEVEL_FAMILIES[level - 1] ?? []).filter(ready);
    return atLevel.length > 0 ? atLevel : LEVEL_FAMILIES.flat().filter(ready);
  }

  /** Starts a new round (the spectra are computed asynchronously). */
  public newUnknown(): void {
    if (this.disposed) {
      return;
    }
    const generation = ++this.loadGeneration;
    this.previousTargetId = this.unknownProperty.value?.target.id ?? this.previousTargetId;
    this.isLoadingProperty.value = true;
    this.loadErrorProperty.value = false;
    this.wrongGuessesProperty.value = [];
    this.resultProperty.value = GuessResult.NONE;
    // Clear old clues and candidate buttons immediately, including during a level change/reset.
    this.unknownProperty.value = null;
    this.loadUnknown(generation).catch(() => {
      if (!this.disposed && generation === this.loadGeneration) {
        this.unknownProperty.value = null;
        this.loadErrorProperty.value = true;
        this.isLoadingProperty.value = false;
      }
    });
  }

  private async loadUnknown(generation: number): Promise<void> {
    const families = this.availableFamilies();
    const family = families.length > 0 ? families[dotRandom.nextInt(families.length)] : undefined;
    if (!family) {
      this.unknownProperty.value = null;
      this.isLoadingProperty.value = false;
      return;
    }
    // Avoid repeating the previous molecule when there is a choice.
    const previous = this.previousTargetId;
    const choices = family.filter((id) => id !== previous);
    const targetId = choices[dotRandom.nextInt(choices.length)] ?? family[0] ?? "";
    const level = this.levelProperty.value;
    const unknown = await buildUnknown(targetId, family);
    if (!this.disposed && generation === this.loadGeneration && this.levelProperty.value === level) {
      this.unknownProperty.value = unknown;
      this.wrongGuessesProperty.value = [];
      this.resultProperty.value = GuessResult.NONE;
      this.isLoadingProperty.value = false;
    }
  }

  public guess(id: string): void {
    const unknown = this.unknownProperty.value;
    if (
      this.isLoadingProperty.value ||
      !unknown ||
      !unknown.candidates.includes(id) ||
      this.solved ||
      this.wrongGuessesProperty.value.includes(id)
    ) {
      return;
    }
    if (id === unknown.target.id) {
      if (this.wrongGuessesProperty.value.length === 0) {
        this.scoreProperty.value++;
      }
      this.roundsProperty.value++;
      this.resultProperty.value = GuessResult.CORRECT;
    } else {
      this.wrongGuessesProperty.value = [...this.wrongGuessesProperty.value, id];
      this.resultProperty.value = GuessResult.INCORRECT;
    }
  }

  public reset(): void {
    this.scoreProperty.reset();
    this.roundsProperty.reset();
    this.nucleusProperty.reset();
    if (this.levelProperty.value === 1) {
      this.newUnknown();
    }
    this.levelProperty.reset();
  }

  public step(_dt: number): void {
    // The game is turn-based; nothing animates.
  }

  public dispose(): void {
    this.disposed = true;
    this.levelProperty.dispose();
    this.scoreProperty.dispose();
    this.roundsProperty.dispose();
    this.unknownProperty.dispose();
    this.wrongGuessesProperty.dispose();
    this.resultProperty.dispose();
    this.nucleusProperty.dispose();
    this.loadErrorProperty.dispose();
    this.isLoadingProperty.dispose();
  }
}

/**
 * The spectra a student is given for one unknown.
 * @internal Exported for unit tests; not part of the application API.
 */
export async function buildUnknown(targetId: string, candidates: readonly string[]): Promise<Unknown> {
  const target = await loadMolecule(targetId);
  const graph = new MoleculeGraph(target);
  const environments = protonEnvironments(graph);
  const carbon = carbonLines(carbonEnvironments(graph), CarbonSpectrumType.DECOUPLED, NMR_FIELD);
  const irSpectrum = transmittanceCurve(computePeaks(target, IsotopeScheme.NATURAL), IR_HALF_WIDTH);
  return {
    target,
    candidates,
    irSpectrum,
    irBands: infraredBands(irSpectrum),
    protonSignals: environments,
    carbonLines: carbon,
    nmrSpectrum: fullSpectrum(environments, NMR_FIELD, true, graph),
    nmrIntegral: integralTrace(fullSpectrum(environments, NMR_FIELD, false, graph)),
    carbonSpectrum: carbonSpectrum(carbon, NMR_FIELD, true),
  };
}

/** The local minima of a transmittance curve, highest wavenumber first (as the axis reads). */
function infraredBands(curve: SampledCurve): InfraredBand[] {
  const bands: InfraredBand[] = [];
  for (let i = curve.y.length - 2; i > 0; i--) {
    const transmittance = curve.y[i] ?? 100;
    if (
      transmittance < BAND_MAX_TRANSMITTANCE &&
      transmittance < (curve.y[i + 1] ?? 100) &&
      transmittance <= (curve.y[i - 1] ?? 100)
    ) {
      bands.push({ wavenumber: curve.x[i] ?? 0, transmittance });
    }
  }
  return bands;
}
