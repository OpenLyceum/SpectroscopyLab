# AGENTS.md — Spectroscopy Lab

Sim-specific context for AI assistants. General SceneryStack guidance: [OpenLyceum/.github/AGENTS.md](https://github.com/OpenLyceum/.github/blob/main/AGENTS.md).

## Project

Read infrared, ¹H/¹³C NMR and UV-Vis spectra against a 3D molecule: click a peak and the atoms
behind it light up (or the molecule vibrates in that mode); click an atom and its peak lights up.
Four screens:

| Screen | Model |
|---|---|
| Infrared | In-browser normal-mode analysis of an offline B3LYP Hessian; isotope substitution re-diagonalises with new masses; HCl rotation–vibration fine structure (P/R branches, temperature, ³⁵Cl/³⁷Cl) |
| NMR | ¹H: topological equivalence, additivity shift rules, exact spin-Hamiltonian (second-order) or first-order lines, field slider with multiplet zoom, D₂O shake. ¹³C: additivity shifts, decoupled / DEPT-135 / DEPT-90 / coupled |
| UV-Vis | Hückel (per-family linear calibration) and Kuhn particle-in-a-box; energy levels, orbital lobes, perceived colour; Beer–Lambert mode with calibration plot and stray light |
| Unknowns | Identify an isomer from formula, unsaturation, molecular ion, IR and ¹H or ¹³C NMR; three levels |

Physics and every constant: [`doc/model.md`](doc/model.md). Architecture: [`doc/implementation-notes.md`](doc/implementation-notes.md).

### The one thing to understand first

**The QM is offline; the physics is live.** `scripts/qm/compute_vibrations.py` (PySCF, B3LYP/
def2-SVP) ships each molecule's optimised geometry, bond orders (from the PubChem SDF), Cartesian
**Hessian** and **dipole derivatives** — not frequencies. `NormalModeAnalysis.ts` mass-weights the
Hessian, projects out translations/rotations, diagonalises (`math/symmetricEigen.ts`, Jacobi) and
computes IR intensities, so changing an isotope only changes masses. Never hand-edit
`library/data/*.json`; rerun the script.

## Key files

| File | Purpose |
|---|---|
| `src/SpectroscopyLabConstants.ts` | Shared layout, chrome, and physics numeric constants |
| `scripts/qm/molecules.json` | Molecule catalogue: id, PubChem CID, expected formula (checked on fetch) |
| `scripts/qm/fetch_structures.py` | PubChem 3D SDF → `scripts/qm/structures/` |
| `scripts/qm/compute_vibrations.py` | SDF → optimise → Hessian + dipole derivatives → `src/common/model/library/data/<id>.json` |
| `scripts/qm/export_geometry.py` | Geometry-only `library/structures/<id>.json` for all molecules + generated streptocyanines |
| **Pure model** (`src/common/model/`) | **no Scenery imports except axon in `MoleculeViewModel`/`MoleculeChooser`; unit-tested** |
| `Molecule.ts` | Molecule type + JSON loader/validator, neighbour lists |
| `Isotopes.ts` | AME2020 isotope masses (most abundant first) |
| `math/symmetricEigen.ts` | Cyclic Jacobi eigen-solver (dot's `EigenvalueDecomposition.getV()` throws in scenerystack 3.0) |
| `vibrations/NormalModeAnalysis.ts` | Mass-weighting, Eckart projection, modes, intensities (km/mol), reduced masses |
| `vibrations/ModeCharacter.ts` | "C=O stretch" / "H–C–H bend" / "C–H out-of-plane bend" / "torsion about C–O" from an energy-weighted internal-coordinate analysis |
| `SpectrumCurve.ts` | Lorentzian broadening of stick spectra |
| `library/SpectroscopyLibrary.ts` | Library entries + families; lazy `import.meta.glob` of the data files |
| `MoleculeViewModel.ts` | Viewer state: molecule, camera, hover, highlights, labels, animated displacement, orbital lobes |
| `MoleculeChooser.ts` | Family → molecule choice with one selection Property per family (ComboBox needs values from its own items) |
| `structure/` | `Elements`, `Geometry`, `Rotation3` copied from MolScope |
| **View** (`src/common/view/`) | |
| `MoleculeRenderer.ts` / `MoleculeViewerNode.ts` | Ball-and-stick canvas renderer + input, trimmed from MolScope (no cartoons, cells, console) |
| `SpectrumChartNode.ts` | bamboo chart: curve, sticks, shaded regions, cursor; click-to-pick, arrow keys step peaks; optional x/y range and x tick Properties |
| `MoleculeChooserNode.ts` / `ControlFactory.ts` | Family/molecule combo boxes; themed control builders |
| `MoleculeGraph.ts` | Aromatic-ring perception, Morgan symmetry classes, bond-order and functional-group helpers |
| `MoleculeThumbnailNode.ts` | Still ball-and-stick picture (Unknowns answer buttons) |
| Shared IR calculations | `src/common/model/infrared/InfraredSpectrum.ts` — isotope masses, normal-mode peaks and broadened curves, reused by Infrared and Unknowns |
| `src/infrared/` | IR model (isotope schemes, peaks, transmittance/absorbance) and view |
| `src/infrared/model/RotationalFineStructure.ts` | Diatomic P/R lines from ν₀ (Hessian), B (B3LYP r_e), measured α_e; isotopologues at natural abundance |
| `src/common/model/nmr/ChemicalShiftRules.ts` / `ProtonSpectrum.ts` | Shift additivity rules; environments, ³J couplings, multiplets |
| `src/common/model/nmr/SpinSystem.ts` | Exact ¹H lines: spin Hamiltonian per coupled group, block-diagonal by Iz; first-order fallback above 9 spins |
| `src/common/model/nmr/CarbonSpectrum.ts` | ¹³C environments, additivity shifts, decoupled/DEPT/coupled lines |
| `src/nmr/model/NMRModel.ts` | Nucleus, field, D₂O, TMS, integral, zoom; uses shared `common/model/nmr/NMRSpectrum.ts` sampling, also used by Unknowns |
| `src/uv-vis/model/PiSystem.ts` | π atoms/electrons, Hückel matrix, Kuhn box, orbital lobes |
| `src/uv-vis/model/UVVisModel.ts` | Measured λmax and approximate ε tables (with sources), per-family Hückel calibration, band + colour, Beer–Lambert with stray light |
| `src/uv-vis/model/PerceivedColor.ts` | CIE 1931 (Wyman–Sloan–Shirley fit) → white-balanced sRGB |
| `src/unknowns/model/` | `MolecularFormula.ts` (Hill formula, unsaturation, M/M+1/M+2), `UnknownsModel.ts` (families, scoring) |

## Accessibility

- The viewer is a focusable `div` (arrows rotate, +/− zoom, Home resets, N/P walk atoms with an
  announcement, Enter/Space picks). The spectrum chart is focusable too: arrow keys step through
  peaks (announced via `addAccessibleResponse`), Escape clears. Atom picking is on only on NMR
  (`atomPicking`); the other screens neither handle nor document Enter/Space. Keys live in
  `SpectroscopyLabHotkeyData.ts` and feed both listeners and the keyboard-help dialog.
- Screen summaries have a **live** current-details paragraph naming the molecule and selected peak.
- Charts configured with `focusable: false` still accept pointer picks, but must not request focus.
- A derived text must depend on every string it reads: use `allStringProperties(group)`.
- Unknowns clues are also given in words (`UnknownsDescriptions.ts`); keep molecule and group names out.
- Unknowns candidate text and accessible names bind to localized molecule-name Properties;
  feedback and clue patterns must also update when the locale changes within a round.

## Runtime contracts

- Carbon spectrum sampling and chart transforms share derived ranges. Keep the default
  −5…225 ppm full range and ±6 ppm zoom as minima; expand for actual coupled components plus
  1 ppm margin at low fields. Zoom tick spacing adapts to the expanded window.
- The NMR chooser leaves out the acene and cyanine families: the shift rules do not cover them.
- Requesting an unknown immediately clears old clues/candidates and sets `isLoadingProperty`.
  Guesses are ineligible until the current load generation completes. Late successes/failures
  must not alter a newer request, including after Reset. Preserve the previous target separately
  so clearing the question does not remove the avoid-repeat behavior.

## Compliance carve-outs

- `biome.json`: excludes the generated data in `src/common/model/library/data/`, `src/common/model/library/structures/` and `scripts/qm/structures/`.

## Design decisions

Deliberate departures from fleet conventions, kept here to explain them. No Baton check reads this section; exemptions a check needs stay under Compliance carve-outs.

- **Data colours outside `SpectroscopyLabColors.ts`.** Atom colours are CPK data
  (`common/model/AtomStyle.ts`, Jmol's table in `structure/Elements.ts`), as in MolScope.
  UV-Vis solution fills in `UVVisScreenView.ts` also build `new Color(r, g, b)` from model-predicted
  / measured RGB — physics/data, not theme.
- **`scripts/qm/`** is a dev-only Python pipeline with its own gitignored `.venv`; CI never runs it.

## Testing

| Path | Purpose |
|---|---|
| `tests/common/normal-modes.test.ts` | NMA against B3LYP data + experiment: mode counts, fundamentals, CO₂ selection rule, D₂O and ³⁷Cl shifts |
| `tests/infrared/infrared-model.test.ts` | Mode naming, isotope schemes (D₂O shake), transmittance curve |
| `tests/infrared/mode-names.test.ts` | Mode names over the whole library: linear, out-of-plane and torsional bends are never "stretch" |
| `tests/infrared/peak-selection.test.ts` | Clicks select the nearest mode; IR-inactive modes reachable with the sticks on; inactive vs very weak |
| `tests/infrared/fine-structure.test.ts` | HCl P/R lines: no Q branch, 2B spacing, branch convergence, ³⁷Cl partners, DCl ratios, thermal envelope |
| `tests/nmr/*.test.ts` | 14 molecules vs literature ¹H shifts/multiplicities; field narrowing, D₂O, picking, integration; exact spin systems (AB quartet, roofing, high-field limit); 23 molecules vs literature ¹³C shifts, DEPT, coupled multiplets |
| `tests/uv-vis/pi-system.test.ts` | Hückel levels, cyanine box λ, calibration re-derived by least squares, colours |
| `tests/uv-vis/beer-lambert.test.ts` | A = εbc, stray-light saturation, per-molecule concentration range, colour vs concentration |
| `tests/unknowns/unknowns.test.ts` | Formula, unsaturation, ion cluster, isomer families, scoring |
| `tests/nmr/carbon-window.test.ts` | All coupled CH₃/CH₄ components remain sampled at both field limits |
| `tests/unknowns/descriptions.test.ts` | The clues in words separate every isomer family without naming a candidate |
| `tests/common/load-retry.test.ts` | Reset All retries a default molecule that failed to load |
| `tests/unknowns/round-loading.test.ts` | Pending-round answer rejection, Reset, obsolete completion/failure and retry |
| `tests/browser/review-regressions.spec.ts` | Chart focus/picks, carbon chart transforms, pending answers, live locale changes on every screen, slider units, info-panel paragraphs |
| `tests/memory-leak.test.ts` | Lists the sim's disposables for `describeDisposalLeaks()` (collected after dispose, repeated cycles; opt-in double dispose) |
| `tests/helpers/memoryLeak.ts` | Template-owned leak harness: `describeDisposalLeaks`, `forceGC`, `createAndDispose` |
| `tests/fuzz/fuzz.spec.ts` | Optional Playwright fuzz smoke: pointer `?fuzz` + keyboard `?fuzzBoard` (template-owned; add sim-specific specs as separate files) |
| `playwright.config.ts` | Chromium project + Vite webServer for `tests/**/*.spec.ts` (template-owned) |
| `tests/browser/*.spec.ts` | Optional sim-specific Playwright tests (`npx playwright test tests/browser`); `npm run test:fuzz` runs only `tests/fuzz/` |

- Change the `name` passed to `init()` in `tests/setup.ts` to match `package.json` after `npm run rename`.
- Add every model/view object that adds/removes nodes or links Properties at runtime to the
  `describeDisposalLeaks([...])` list in `memory-leak.test.ts`; put sim-specific leak scenarios
  after it using `forceGC()` from `tests/helpers/memoryLeak.ts` (never a local copy).
  Duration is 30s by default; override with `npm run test:fuzz -- 90` or `FUZZ_DURATION=90`.

## PWA

After `npm run build`, the sim is installable offline via Workbox (`dist/manifest.webmanifest`).
