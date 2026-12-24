/**
 * InfraredDescriptions.ts
 *
 * Shared IR description helpers for the screen view and summary.
 */

import { toFixed } from "scenerystack/dot";
import { StringUtils } from "scenerystack/phetcommon";
import type { InfraredPeak } from "../../common/model/infrared/InfraredSpectrum.js";
import { StringManager } from "../../i18n/StringManager.js";
import { INFRARED_SCREEN_VIEW_SETTINGS } from "../../SpectroscopyLabConstants.js";
import type { RotationalLine } from "../model/RotationalFineStructure.js";

/** "H³⁵Cl R(3): J 3 → 4 — 2945.1 cm⁻¹". */
export function describeLine(line: RotationalLine, isotopologue: string): string {
  return StringUtils.fillIn(StringManager.getInstance().getInfraredStrings().lineTitleStringProperty.value, {
    isotopologue,
    branch: line.branch,
    j: line.j,
    upper: line.branch === "R" ? line.j + 1 : line.j - 1,
    wavenumber: toFixed(line.wavenumber, 1),
  });
}

/** "C=O stretch" / "H–C–H bend" / "C–H out-of-plane bend", localised. */
export function modeName(peak: InfraredPeak): string {
  const strings = StringManager.getInstance().getInfraredStrings();
  const { kind, label } = peak.character;
  switch (kind) {
    case "stretch":
      return StringUtils.fillIn(strings.stretchStringProperty.value, { bond: label });
    case "bend":
      return StringUtils.fillIn(strings.bendStringProperty.value, { angle: label });
    case "outOfPlane":
      return StringUtils.fillIn(strings.outOfPlaneStringProperty.value, { bond: label });
    case "torsion":
      return StringUtils.fillIn(strings.torsionStringProperty.value, { bond: label });
    default:
      return strings.otherModeStringProperty.value;
  }
}

/** Why a mode has no visible band: forbidden by symmetry, or allowed but very weak. Empty otherwise. */
export function activityNote(peak: InfraredPeak): string {
  const strings = StringManager.getInstance().getInfraredStrings();
  return peak.intensity < INFRARED_SCREEN_VIEW_SETTINGS.INACTIVE_INTENSITY
    ? strings.inactiveStringProperty.value
    : peak.intensity < INFRARED_SCREEN_VIEW_SETTINGS.WEAK_INTENSITY
      ? strings.veryWeakStringProperty.value
      : "";
}

/** The spoken description of a peak. */
export function describePeak(peak: InfraredPeak): string {
  const description = StringUtils.fillIn(
    StringManager.getInstance().getInfraredA11yStrings().peakStringProperty.value,
    {
      mode: modeName(peak),
      wavenumber: toFixed(peak.wavenumber, 0),
      intensity: toFixed(peak.intensity, 0),
    },
  );
  const note = activityNote(peak);
  return note ? `${description} ${note}.` : description;
}
