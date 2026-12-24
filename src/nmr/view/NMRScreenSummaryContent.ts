/**
 * NMRScreenSummaryContent.ts
 *
 * The accessible screen summary for the NMR screen. Its current-details paragraph is live: it
 * names the molecule, counts the signals of the observed nucleus at the current field and describes
 * the selected one.
 */

import { DerivedProperty } from "scenerystack/axon";
import { toFixed } from "scenerystack/dot";
import { StringUtils } from "scenerystack/phetcommon";
import { ScreenSummaryContent } from "scenerystack/sim";
import { allStringProperties, StringManager } from "../../i18n/StringManager.js";
import type { NMRModel } from "../model/NMRModel.js";
import { describeSignal, moleculeName } from "./NMRDescriptions.js";

export class NMRScreenSummaryContent extends ScreenSummaryContent {
  public constructor(model: NMRModel) {
    const stringManager = StringManager.getInstance();
    const a11y = stringManager.getNMRA11yStrings();

    // ScreenSummaryContent lives as long as its ScreenView (the whole sim), so this is never disposed.
    const currentDetailsProperty = DerivedProperty.deriveAny(
      [
        model.viewer.moleculeProperty,
        model.environmentsProperty,
        model.carbonEnvironmentsProperty,
        model.nucleusProperty,
        model.selectedSignalProperty,
        model.fieldProperty,
        ...allStringProperties(a11y),
        ...allStringProperties(stringManager.getNMRStrings()),
        ...allStringProperties(stringManager.getMoleculeStrings()),
      ],
      () => {
        const molecule = model.viewer.molecule;
        const signal = model.selectedSignal;
        return StringUtils.fillIn(a11y.currentDetailsStringProperty.value, {
          molecule: molecule ? moleculeName(molecule.id) : "",
          count: model.signals.length,
          field: toFixed(model.fieldProperty.value, 0),
          selection: signal ? describeSignal(signal) : a11y.noSelectionStringProperty.value,
        });
      },
    );

    super({
      playAreaContent: a11y.screenSummary.playAreaStringProperty,
      controlAreaContent: a11y.screenSummary.controlAreaStringProperty,
      currentDetailsContent: currentDetailsProperty,
      interactionHintContent: a11y.screenSummary.interactionHintStringProperty,
    });
  }
}
