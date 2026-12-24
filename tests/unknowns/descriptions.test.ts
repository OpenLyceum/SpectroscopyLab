/**
 * descriptions.test.ts
 *
 * The clues in words must tell the isomers of a family apart without naming any of them.
 */

import { describe, expect, it } from "vitest";
import { moleculeName } from "../../src/common/view/moleculeName.js";
import { buildUnknown, LEVEL_FAMILIES } from "../../src/unknowns/model/UnknownsModel.js";
import {
  describeCarbonNMR,
  describeFormulaClues,
  describeInfrared,
  describeProtonNMR,
} from "../../src/unknowns/view/UnknownsDescriptions.js";

describe("Unknowns descriptions", () => {
  it("reads ethanol's clues", async () => {
    const ethanol = await buildUnknown("ethanol", ["ethanol", "dimethyl-ether"]);
    expect(describeProtonNMR(ethanol)).toMatch(/2H at 3\.\d+ ppm, quartet/);
    expect(describeProtonNMR(ethanol)).toMatch(/1H at 2\.00 ppm, broad/);
    expect(describeInfrared(ethanol)).toMatch(/36\d\d (weak|medium|strong)/);
    expect(describeCarbonNMR(ethanol)).toContain("2 lines");
    expect(describeFormulaClues(ethanol)).toContain("Degree of unsaturation: 0");
    expect(describeFormulaClues(ethanol)).toContain("mass 46, 100.0 percent");
  });

  it("separates every isomer family by each spectrum and never names a candidate", async () => {
    for (const family of LEVEL_FAMILIES.flat()) {
      const unknowns = await Promise.all(family.map((id) => buildUnknown(id, family)));
      for (const describeSpectrum of [describeInfrared, describeProtonNMR, describeCarbonNMR]) {
        const texts = unknowns.map(describeSpectrum);
        expect(new Set(texts).size).toBe(family.length);
        for (const text of texts) {
          expect(family.filter((id) => text.includes(moleculeName(id)))).toEqual([]);
        }
      }
    }
  });

  it("gives no clue while a round is loading", () => {
    expect(describeFormulaClues(null)).toBe("");
    expect(describeInfrared(null)).toBe("Infrared transmittance spectrum of the unknown.");
  });
});
