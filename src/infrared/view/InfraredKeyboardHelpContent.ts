/**
 * InfraredKeyboardHelpContent.ts
 *
 * Keyboard Shortcuts dialog for the Infrared screen: the molecule viewer and spectrum on the left,
 * the stock combo-box, slider and basic-actions sections on the right. Wired via the Screen's
 * createKeyboardHelpNode.
 */

import {
  BasicActionsKeyboardHelpSection,
  ComboBoxKeyboardHelpSection,
  SliderControlsKeyboardHelpSection,
  TwoColumnKeyboardHelpContent,
} from "scenerystack/scenery-phet";
import {
  createSpectrumKeyboardHelpSection,
  createViewerKeyboardHelpSection,
} from "../../common/view/SpectroscopyLabKeyboardHelpSections.js";

export class InfraredKeyboardHelpContent extends TwoColumnKeyboardHelpContent {
  public constructor() {
    super(
      [createViewerKeyboardHelpSection(false), createSpectrumKeyboardHelpSection()],
      [
        new ComboBoxKeyboardHelpSection(),
        new SliderControlsKeyboardHelpSection(),
        new BasicActionsKeyboardHelpSection(),
      ],
    );
  }
}
