/**
 * load-retry.test.ts
 *
 * Reset All retries a default molecule that failed to load, on every screen that loads one.
 */

import { BooleanProperty } from "scenerystack/axon";
import { describe, expect, it, vi } from "vitest";
import { loadMolecule } from "../../src/common/model/library/SpectroscopyLibrary.js";
import { InfraredModel } from "../../src/infrared/model/InfraredModel.js";
import { NMRModel } from "../../src/nmr/model/NMRModel.js";
import { UVVisModel } from "../../src/uv-vis/model/UVVisModel.js";

vi.mock(import("../../src/common/model/library/SpectroscopyLibrary.js"), async (original) => {
  const library = await original();
  return { ...library, loadMolecule: vi.fn(library.loadMolecule) };
});

describe("Reset All after a failed load", () => {
  it.each([
    ["Infrared", () => new InfraredModel(new BooleanProperty(false))],
    ["NMR", () => new NMRModel()],
    ["UV-Vis", () => new UVVisModel()],
  ])("loads the %s molecule again", async (_name, create) => {
    vi.mocked(loadMolecule).mockRejectedValueOnce(new Error("offline"));
    const model = create();
    await vi.waitFor(() => expect(model.viewer.loadErrorProperty.value).toBe(true));
    model.reset();
    expect(model.viewer.loadErrorProperty.value).toBe(false);
    await vi.waitFor(() => expect(model.viewer.molecule?.id).toBe(model.chooser.moleculeIdProperty.value));
    model.dispose();
  });

  it("does not reload a molecule that is already shown", async () => {
    const model = new NMRModel();
    await vi.waitFor(() => expect(model.viewer.molecule).not.toBeNull());
    const calls = vi.mocked(loadMolecule).mock.calls.length;
    model.reset();
    expect(vi.mocked(loadMolecule).mock.calls).toHaveLength(calls);
    model.dispose();
  });
});
