import {
  BasicActionsKeyboardHelpSection,
  KeyboardHelpIconFactory,
  KeyboardHelpSection,
  KeyboardHelpSectionRow,
  TwoColumnKeyboardHelpContent,
} from "scenerystack/scenery-phet";
import { StringManager } from "../../i18n/StringManager.js";

export class UnknownsKeyboardHelpContent extends TwoColumnKeyboardHelpContent {
  public constructor() {
    const help = StringManager.getInstance().getUnknownsA11yStrings().keyboardHelp;
    const section = new KeyboardHelpSection(help.headingStringProperty, [
      KeyboardHelpSectionRow.labelWithIcon(
        help.changeSelectionStringProperty,
        KeyboardHelpIconFactory.arrowKeysRowIcon(),
        {
          labelInnerContent: help.changeSelectionDescriptionStringProperty,
        },
      ),
      KeyboardHelpSectionRow.labelWithIcon(help.chooseCandidateStringProperty, KeyboardHelpIconFactory.spaceOrEnter(), {
        labelInnerContent: help.chooseCandidateDescriptionStringProperty,
      }),
      KeyboardHelpSectionRow.labelWithIcon(help.newRoundStringProperty, KeyboardHelpIconFactory.spaceOrEnter(), {
        labelInnerContent: help.newRoundDescriptionStringProperty,
      }),
    ]);
    super([section], [new BasicActionsKeyboardHelpSection()]);
  }
}
