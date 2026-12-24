/**
 * mode-names.test.ts
 *
 * Mode names over the whole library: bends that leave every bond length and planar angle unchanged
 * to first order (linear, out-of-plane, torsional) must not be called stretches.
 */

import { describe, expect, it } from "vitest";
import { computePeaks, type InfraredPeak, IsotopeScheme } from "../../src/common/model/infrared/InfraredSpectrum.js";
import { hasVibrationData, LIBRARY, loadMolecule } from "../../src/common/model/library/SpectroscopyLibrary.js";
import { describeMode } from "../../src/common/model/vibrations/ModeCharacter.js";

async function peaksOf(id: string): Promise<InfraredPeak[]> {
  return computePeaks(await loadMolecule(id), IsotopeScheme.NATURAL);
}

function near(peaks: readonly InfraredPeak[], wavenumber: number): InfraredPeak {
  return peaks.reduce((best, peak) =>
    Math.abs(peak.wavenumber - wavenumber) < Math.abs(best.wavenumber - wavenumber) ? peak : best,
  );
}

describe("Mode names", () => {
  it("calls both 631 cm⁻¹ modes of CO₂ bends", async () => {
    const bends = (await peaksOf("carbon-dioxide")).filter((peak) => peak.wavenumber < 700);
    expect(bends.map((peak) => [peak.character.kind, peak.character.label])).toEqual([
      ["bend", "O–C–O"],
      ["bend", "O–C–O"],
    ]);
  });

  it.each([
    ["benzene", 671, "outOfPlane", "C–H"],
    ["phenol", 685, "outOfPlane", "C–H"],
    ["phenol", 747, "outOfPlane", "C–H"],
    ["phenol", 366, "torsion", "C–O"],
    ["formaldehyde", 1151, "outOfPlane", "C–H"],
    ["acetone", 472, "outOfPlane", "C=O"],
    ["acetonitrile", 368, "bend", "N–C–C"],
  ])("names the %s mode at %d cm⁻¹ %s (%s)", async (id, wavenumber, kind, label) => {
    const { character } = near(await peaksOf(id), wavenumber);
    expect([character.kind, character.label]).toEqual([kind, label]);
  });

  it("finds X–H stretches only, and always, above 2700 cm⁻¹ in every library molecule", async () => {
    for (const entry of LIBRARY.filter((e) => hasVibrationData(e.id))) {
      for (const peak of await peaksOf(entry.id)) {
        const hydrogenStretch = peak.character.kind === "stretch" && peak.character.label.endsWith("H");
        expect(hydrogenStretch, `${entry.id} ${peak.wavenumber} ${peak.character.label}`).toBe(peak.wavenumber > 2700);
      }
    }
  });

  it("gives a displacement no coordinate describes a neutral name", async () => {
    const benzene = await loadMolecule("benzene");
    const translation = new Float64Array(3 * benzene.elements.length).fill(1);
    expect(describeMode(benzene, translation).kind).toBe("other");
  });
});
