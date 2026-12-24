/**
 * nmr-model.test.ts
 *
 * Field dependence (J fixed in Hz, so multiplets narrow in ppm), the D₂O shake, and picking.
 */

import { describe, expect, it } from "vitest";
import { loadMolecule } from "../../src/common/model/library/SpectroscopyLibrary.js";
import { MoleculeGraph } from "../../src/common/model/MoleculeGraph.js";
import { CarbonSpectrumType, carbonEnvironments } from "../../src/common/model/nmr/CarbonSpectrum.js";
import { Nucleus, spectrumSticks } from "../../src/common/model/nmr/NMRSpectrum.js";
import { protonEnvironments } from "../../src/common/model/nmr/ProtonSpectrum.js";
import { NMRModel } from "../../src/nmr/model/NMRModel.js";

async function ethanolModel(): Promise<NMRModel> {
  const model = new NMRModel();
  model.viewer.moleculeProperty.value = await loadMolecule("ethanol");
  return model;
}

describe("NMR model", () => {
  it("narrows a multiplet tenfold in ppm from 60 to 600 MHz", async () => {
    const environments = protonEnvironments(new MoleculeGraph(await loadMolecule("ethanol")));
    const quartet = environments.filter((e) => e.multiplicity === "q");
    const width = (field: number) => {
      const positions = spectrumSticks(quartet, field, false).map((s) => s.position);
      return Math.max(...positions) - Math.min(...positions);
    };
    expect(width(60)).toBeCloseTo(21 / 60, 6);
    expect(width(60) / width(600)).toBeCloseTo(10, 6);
  });

  it("removes the O–H signal on a D₂O shake", async () => {
    const model = await ethanolModel();
    expect(model.environmentsProperty.value).toHaveLength(3);
    model.d2oShakeProperty.value = true;
    expect(model.environmentsProperty.value).toHaveLength(2);
    expect(model.environmentsProperty.value.every((e) => !e.exchangeable)).toBe(true);
  });

  it("selects a signal from a click near one of its lines, and from an atom", async () => {
    const model = await ethanolModel();
    model.selectNear(3.65 + 3.5 / 300, 0.01);
    expect(model.selectedSignal?.atoms).toHaveLength(2);
    const methylHydrogen = model.environmentsProperty.value.find((e) => e.atoms.length === 3)?.atoms[0] ?? -1;
    model.selectAtom(methylHydrogen);
    expect(model.environmentsProperty.value[model.selectedSignalProperty.value ?? -1]?.multiplicity).toBe("t");
    model.selectNear(7, 0.05);
    expect(model.selectedSignal).toBeNull();
  });

  it("integrates to the proton counts", async () => {
    const model = await ethanolModel();
    const sticks = spectrumSticks(model.environmentsProperty.value, 300, false);
    const total = sticks.reduce((sum, s) => sum + s.height, 0);
    // The broad O–H stick is scaled down for its width, so compare the sharp ones: 2 + 3 protons.
    const sharp = spectrumSticks(
      model.environmentsProperty.value.filter((e) => !e.exchangeable),
      300,
      false,
    );
    expect(sharp.reduce((sum, s) => sum + s.height, 0)).toBeCloseTo(5, 10);
    expect(total).toBeGreaterThan(5);
  });

  it("switches to ¹³C: signals are carbons, and clicking a hydrogen selects its carbon", async () => {
    const model = await ethanolModel();
    model.nucleusProperty.value = Nucleus.CARBON;
    expect(model.signals).toHaveLength(2);
    const methylHydrogen = model.environmentsProperty.value.find((e) => e.atoms.length === 3)?.atoms[0] ?? -1;
    model.selectAtom(methylHydrogen);
    const carbon = model.carbonEnvironmentsProperty.value[model.selectedSignalProperty.value ?? -1];
    expect(carbon?.hydrogens).toBe(3);
    model.selectNear(carbon?.shift ?? 0, 0.5);
    expect(model.selectedSignal).toBe(carbon);
    expect(model.viewer.highlightedAtomsProperty.value).toEqual(carbon?.atoms);
  });

  it("uses exact lines by default and first-order lines when asked", async () => {
    const model = await ethanolModel();
    model.fieldProperty.value = 60;
    const exact = model.linesProperty.value.length;
    model.secondOrderProperty.value = false;
    expect(model.linesProperty.value.length).toBeLessThan(exact);
  });

  it("offers only molecules the shift rules cover", () => {
    const model = new NMRModel();
    const offered = model.chooser.families.flatMap((family) => model.chooser.entries(family).map((e) => e.id));
    expect(offered).toContain("toluene");
    for (const id of ["naphthalene", "anthracene", "azulene", "trimethine-cyanine", "hydrogen-chloride"]) {
      expect(offered).not.toContain(id);
    }
    model.dispose();
  });

  it("gives every offered molecule signals that account for all its protons and carbons", async () => {
    const model = new NMRModel();
    for (const { id } of model.chooser.families.flatMap((family) => model.chooser.entries(family))) {
      const graph = new MoleculeGraph(await loadMolecule(id));
      const count = (symbol: string) => graph.molecule.elements.filter((e) => e.symbol === symbol).length;
      const atoms = (signals: readonly { atoms: readonly number[] }[]) =>
        signals.reduce((sum, signal) => sum + signal.atoms.length, 0);
      expect(atoms(protonEnvironments(graph)), id).toBe(count("H"));
      expect(atoms(carbonEnvironments(graph)), id).toBe(count("C"));
      if (graph.aromaticRings.length > 0) {
        const aromatic = protonEnvironments(graph).filter((e) => graph.isAromatic(graph.neighbors[e.atoms[0]!]![0]!));
        expect(Math.min(...aromatic.map((e) => e.shift)), id).toBeGreaterThan(6.5);
      }
    }
    model.dispose();
  });

  it("edits the ¹³C TMS line like any methyl carbon", async () => {
    const model = await ethanolModel();
    const peakAt = (from: number, to: number) => {
      const { x, y } = model.carbonSpectrumProperty.value;
      return Math.max(...y.filter((_, i) => (x[i] ?? 0) > from && (x[i] ?? 0) < to));
    };
    model.nucleusProperty.value = Nucleus.CARBON;
    expect(peakAt(-1, 1)).toBeGreaterThan(0.9);
    model.carbonSpectrumTypeProperty.value = CarbonSpectrumType.DEPT_90;
    // Ethanol has no CH and TMS is CH₃, so the whole spectrum is empty.
    expect(Math.max(...model.carbonSpectrumProperty.value.y.map(Math.abs))).toBe(0);
    model.carbonSpectrumTypeProperty.value = CarbonSpectrumType.DEPT_135;
    expect(peakAt(-1, 1)).toBeGreaterThan(0.9);
    model.carbonSpectrumTypeProperty.value = CarbonSpectrumType.COUPLED;
    // A quartet has no line at its centre.
    expect(peakAt(-0.2, 0.2)).toBeLessThan(0.1);
    expect(peakAt(0.5, 1)).toBeGreaterThan(0.2);
    model.dispose();
  });
});
