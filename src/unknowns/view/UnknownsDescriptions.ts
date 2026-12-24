/**
 * UnknownsDescriptions.ts
 *
 * The clues of a round in words: what a sighted student reads off the plots, so the game can be
 * solved with a screen reader. Nothing here names the molecule or its functional groups.
 */

import { toFixed } from "scenerystack/dot";
import { StringUtils } from "scenerystack/phetcommon";
import { accessibleSentences } from "../../common/view/accessibleSentences.js";
import { multiplicityWord } from "../../common/view/multiplicityWord.js";
import { StringManager } from "../../i18n/StringManager.js";
import { UNKNOWNS_SCREEN_VIEW_SETTINGS } from "../../SpectroscopyLabConstants.js";
import { degreeOfUnsaturation, formulaText, molecularIonCluster } from "../model/MolecularFormula.js";
import type { InfraredBand, Unknown } from "../model/UnknownsModel.js";

const SEPARATOR = "; ";

function bandStrength(band: InfraredBand): string {
  const a11y = StringManager.getInstance().getUnknownsA11yStrings();
  return band.transmittance < UNKNOWNS_SCREEN_VIEW_SETTINGS.STRONG_BAND_TRANSMITTANCE
    ? a11y.strongStringProperty.value
    : band.transmittance < UNKNOWNS_SCREEN_VIEW_SETTINGS.MEDIUM_BAND_TRANSMITTANCE
      ? a11y.mediumStringProperty.value
      : a11y.weakStringProperty.value;
}

/** "Infrared … of the unknown. Dips, in wavenumbers: 3674 weak; 2991 strong; …" */
export function describeInfrared(unknown: Unknown | null): string {
  const a11y = StringManager.getInstance().getUnknownsA11yStrings();
  const bands = unknown?.irBands.map((band) =>
    StringUtils.fillIn(a11y.irBandStringProperty.value, {
      wavenumber: toFixed(band.wavenumber, 0),
      strength: bandStrength(band),
    }),
  );
  return accessibleSentences([
    a11y.irDescriptionStringProperty.value,
    bands ? StringUtils.fillIn(a11y.irBandsStringProperty.value, { bands: bands.join(SEPARATOR) }) : "",
  ]);
}

/** "… Signals …: 2H at 3.65 ppm, quartet; 1H at 2.00 ppm, broad; …" */
export function describeProtonNMR(unknown: Unknown | null): string {
  const a11y = StringManager.getInstance().getUnknownsA11yStrings();
  const signals = unknown?.protonSignals.map((signal) =>
    StringUtils.fillIn(a11y.protonSignalStringProperty.value, {
      count: signal.atoms.length,
      shift: toFixed(signal.shift, 2),
      multiplicity: signal.exchangeable ? a11y.broadSignalStringProperty.value : multiplicityWord(signal.multiplicity),
    }),
  );
  return accessibleSentences([
    a11y.nmrDescriptionStringProperty.value,
    signals ? StringUtils.fillIn(a11y.protonSignalsStringProperty.value, { signals: signals.join(SEPARATOR) }) : "",
  ]);
}

/** "… 2 lines …: 57.9 ppm, relative height 100 percent; …" */
export function describeCarbonNMR(unknown: Unknown | null): string {
  const a11y = StringManager.getInstance().getUnknownsA11yStrings();
  const tallest = Math.max(...(unknown?.carbonLines ?? []).map((line) => line.height), Number.MIN_VALUE);
  const lines = unknown?.carbonLines.map((line) =>
    StringUtils.fillIn(a11y.carbonSignalStringProperty.value, {
      shift: toFixed(line.position, 1),
      height: toFixed((100 * line.height) / tallest, 0),
    }),
  );
  return accessibleSentences([
    a11y.carbonDescriptionStringProperty.value,
    lines
      ? StringUtils.fillIn(a11y.carbonSignalsStringProperty.value, {
          count: lines.length,
          lines: lines.join(SEPARATOR),
        })
      : "",
  ]);
}

/** Formula, degree of unsaturation and molecular-ion cluster. */
export function describeFormulaClues(unknown: Unknown | null): string {
  if (!unknown) {
    return "";
  }
  const strings = StringManager.getInstance().getUnknownsStrings();
  const a11y = StringManager.getInstance().getUnknownsA11yStrings();
  const peaks = molecularIonCluster(unknown.target).map((peak) =>
    StringUtils.fillIn(a11y.ionPeakStringProperty.value, { mz: peak.mz, relative: toFixed(peak.relative, 1) }),
  );
  return accessibleSentences([
    StringUtils.fillIn(strings.formulaStringProperty.value, { formula: formulaText(unknown.target) }),
    StringUtils.fillIn(strings.unsaturationStringProperty.value, { value: degreeOfUnsaturation(unknown.target) }),
    StringUtils.fillIn(a11y.ionPeaksStringProperty.value, { peaks: peaks.join(SEPARATOR) }),
  ]);
}
