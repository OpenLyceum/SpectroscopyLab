/**
 * peak-selection.test.ts
 *
 * Which mode a click or an arrow key selects, IR-inactive modes included, and what is said about them.
 */

import { BooleanProperty } from "scenerystack/axon";
import { describe, expect, it } from "vitest";
import { hasVibrationData, LIBRARY, loadMolecule } from "../../src/common/model/library/SpectroscopyLibrary.js";
import { StringManager } from "../../src/i18n/StringManager.js";
import { InfraredModel } from "../../src/infrared/model/InfraredModel.js";
import { activityNote, describePeak } from "../../src/infrared/view/InfraredDescriptions.js";

const strings = StringManager.getInstance().getInfraredStrings();
/** The view's click tolerance (8 px) and one-pixel resolution, cm⁻¹. */
const TOLERANCE = 55;
const RESOLUTION = 7;

async function modelOf(id: string): Promise<InfraredModel> {
  const model = new InfraredModel(new BooleanProperty(false));
  model.viewer.moleculeProperty.value = await loadMolecule(id);
  return model;
}

function steppedWavenumbers(model: InfraredModel): number[] {
  return model.selectablePeaks().map(() => {
    model.stepSelection(1);
    return model.selectedPeak?.wavenumber ?? 0;
  });
}

describe("Infrared peak selection", () => {
  it("selects the mode that was clicked, at any line width, for every well-separated mode", async () => {
    for (const entry of LIBRARY.filter((e) => hasVibrationData(e.id))) {
      const model = await modelOf(entry.id);
      const peaks = model.selectablePeaks();
      for (const peak of peaks) {
        if (peaks.some((p) => p !== peak && Math.abs(p.wavenumber - peak.wavenumber) <= RESOLUTION)) {
          continue;
        }
        for (const tolerance of [TOLERANCE, 120]) {
          model.selectNear(peak.wavenumber, tolerance, RESOLUTION);
          expect(model.selectedPeak, `${entry.id} ${peak.wavenumber}`).toBe(peak);
        }
      }
      model.dispose();
    }
  });

  it("prefers the stronger of two modes a pixel apart, and clears on an empty click", async () => {
    const model = await modelOf("toluene");
    const peaks = model.selectablePeaks();
    const gap = (k: number) => (peaks[k + 1]?.wavenumber ?? Infinity) - (peaks[k]?.wavenumber ?? -Infinity);
    const i = peaks.findIndex((_, k) => gap(k) <= RESOLUTION && gap(k + 1) > RESOLUTION && gap(k - 1) > RESOLUTION);
    const pair = [peaks[i]!, peaks[i + 1]!];
    const strongest = pair[0]!.intensity > pair[1]!.intensity ? pair[0]! : pair[1]!;
    const weakest = strongest === pair[0] ? pair[1]! : pair[0]!;
    model.selectNear(weakest.wavenumber, TOLERANCE, RESOLUTION);
    expect(model.selectedPeak).toBe(strongest);
    model.selectNear(2200, TOLERANCE, RESOLUTION);
    expect(model.selectedPeak).toBeNull();
    model.dispose();
  });

  it("reaches CO₂'s symmetric stretch only while the normal modes are shown, and calls it inactive", async () => {
    const model = await modelOf("carbon-dioxide");
    const isSymmetric = (w: number) => Math.abs(w - 1340) < 5;
    expect(steppedWavenumbers(model).some(isSymmetric)).toBe(false);
    model.showSticksProperty.value = true;
    expect(steppedWavenumbers(model).some(isSymmetric)).toBe(true);
    model.selectNear(1340, TOLERANCE, RESOLUTION);
    expect(activityNote(model.selectedPeak!)).toBe(strings.inactiveStringProperty.value);
    expect(describePeak(model.selectedPeak!)).toContain(strings.inactiveStringProperty.value);
    model.dispose();
  });

  it("calls acetonitrile's allowed C–H stretches very weak, not inactive", async () => {
    const model = await modelOf("acetonitrile");
    model.selectNear(3026, TOLERANCE, RESOLUTION);
    expect(activityNote(model.selectedPeak!)).toBe(strings.veryWeakStringProperty.value);
    model.dispose();
  });

  it("keeps the rotational-line cursor on the plotted window of hot HCl", async () => {
    const model = await modelOf("hydrogen-chloride");
    model.fineStructureProperty.value = true;
    model.temperatureProperty.value = 1000;
    model.stepSelection(1);
    expect(model.fineRangeProperty.value.contains(model.selectedLineDataProperty.value!.wavenumber)).toBe(true);
    model.dispose();
  });
});
