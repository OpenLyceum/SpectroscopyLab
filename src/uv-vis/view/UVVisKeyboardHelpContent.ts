/**
 * UVVisKeyboardHelpContent.ts
 *
 * Keyboard Shortcuts dialog for the UV-Vis screen: the molecule viewer and the energy-level
 * diagram on the left; the combo-box, slider and stock basic-actions sections on the right.
 * Wired via the Screen's createKeyboardHelpNode.
 */

import {
  BasicActionsKeyboardHelpSection,
  ComboBoxKeyboardHelpSection,
  SliderControlsKeyboardHelpSection,
  TwoColumnKeyboardHelpContent,
} from "scenerystack/scenery-phet";
import {
  createEnergyLevelsKeyboardHelpSection,
  createViewerKeyboardHelpSection,
} from "../../common/view/SpectroscopyLabKeyboardHelpSections.js";

export class UVVisKeyboardHelpContent extends TwoColumnKeyboardHelpContent {
  public constructor() {
    super(
      [createViewerKeyboardHelpSection(false), createEnergyLevelsKeyboardHelpSection()],
      [
        new ComboBoxKeyboardHelpSection(),
        new SliderControlsKeyboardHelpSection(),
        new BasicActionsKeyboardHelpSection(),
      ],
    );
  }
}
