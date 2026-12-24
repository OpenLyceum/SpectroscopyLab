import { SIGNAL_TABLE_NODE_SETTINGS } from "../../SpectroscopyLabConstants.js";
/**
 * SignalTableNode.ts
 *
 * The list of NMR signals, one row per environment: a main line (¹H: letter, shift, integration,
 * multiplicity; ¹³C: number, shift, CHₙ type, count) and a detail line (J values, or ¹J and DEPT
 * behaviour). Each row is a button: click it, or focus the list and use the arrow keys. The selected
 * row is drawn in the highlight colour.
 *
 * The table shows MAX_ROWS signals at a time. A longer list (β-carotene has 14 ¹H signals) scrolls to
 * keep the selected signal in view, or page by page with the arrow buttons beside the heading.
 */

import { Multilink, NumberProperty, type Property, type TReadOnlyProperty } from "scenerystack/axon";
import { StringUtils } from "scenerystack/phetcommon";
import { FireListener, HBox, KeyboardListener, Text, VBox } from "scenerystack/scenery";
import { PhetFont } from "scenerystack/scenery-phet";
import { ArrowButton } from "scenerystack/sun";
import { FLAT_RECTANGULAR_BUTTON_OPTIONS } from "../../common/SpectroscopyLabButtonOptions.js";
import SpectroscopyLabHotkeyData from "../../common/SpectroscopyLabHotkeyData.js";
import { StringManager } from "../../i18n/StringManager.js";
import SpectroscopyLabColors from "../../SpectroscopyLabColors.js";

const ROW_FONT = new PhetFont({ size: SIGNAL_TABLE_NODE_SETTINGS.ROW_FONT_SIZE, family: "monospace" });
const DETAIL_FONT = new PhetFont(SIGNAL_TABLE_NODE_SETTINGS.DETAIL_FONT_SIZE);
const HEADING_FONT = new PhetFont({ size: SIGNAL_TABLE_NODE_SETTINGS.HEADING_FONT_SIZE, weight: "bold" });
const MAX_ROWS: number = SIGNAL_TABLE_NODE_SETTINGS.MAX_ROWS;

export type SignalRow = {
  readonly main: string;
  readonly detail: string;
};

export class SignalTableNode extends VBox {
  private readonly disposeSignalTableNode: () => void;

  public constructor(
    rowsProperty: TReadOnlyProperty<readonly SignalRow[]>,
    selectedProperty: Property<number | null>,
    width: number,
  ) {
    const strings = StringManager.getInstance().getNMRStrings();
    /** Index of the signal in the top row. */
    const firstRowProperty = new NumberProperty(0);
    const rows = Array.from({ length: MAX_ROWS }, (_, position) => {
      const main = new Text("", { font: ROW_FONT, maxWidth: width });
      const detail = new Text("", {
        font: DETAIL_FONT,
        maxWidth: width - SIGNAL_TABLE_NODE_SETTINGS.DETAIL_MAX_WIDTH_OFFSET,
        fill: SpectroscopyLabColors.textColorProperty,
      });
      const listener = new FireListener({
        fire: () => {
          selectedProperty.value = firstRowProperty.value + position;
        },
      });
      const keyboardListener = new KeyboardListener({
        keyStringProperties: [
          ...SpectroscopyLabHotkeyData.NEXT_PEAK.keyStringProperties,
          ...SpectroscopyLabHotkeyData.PREVIOUS_PEAK.keyStringProperties,
        ],
        fire: (_event, keysPressed) => {
          const count = rowsProperty.value.length;
          if (count === 0) {
            return;
          }
          const forward = keysPressed === "arrowRight" || keysPressed === "arrowDown";
          const current = selectedProperty.value;
          const start = current === null || current < 0 || current >= count ? (forward ? -1 : 0) : current;
          const next = (start + (forward ? 1 : -1) + count) % count;
          selectedProperty.value = next;
          // The selection has already scrolled the table, so the row is in view.
          rows[next - firstRowProperty.value]?.content.focus();
        },
      });
      const content = new VBox({
        align: "left",
        spacing: 1,
        children: [main, detail],
        tagName: "button",
        focusable: false,
        cursor: "pointer",
        inputListeners: [listener, keyboardListener],
      });
      return { main, detail, content, listener, keyboardListener };
    });
    const heading = new Text("", {
      font: HEADING_FONT,
      fill: SpectroscopyLabColors.textColorProperty,
      maxWidth: width - SIGNAL_TABLE_NODE_SETTINGS.HEADING_MAX_WIDTH_OFFSET,
    });
    const lastFirstRow = () => Math.max(0, rowsProperty.value.length - MAX_ROWS);
    const pageButton = (direction: 1 | -1, accessibleName: TReadOnlyProperty<string>) =>
      new ArrowButton(
        direction > 0 ? "down" : "up",
        () => {
          firstRowProperty.value = Math.min(lastFirstRow(), Math.max(0, firstRowProperty.value + direction * MAX_ROWS));
        },
        {
          ...FLAT_RECTANGULAR_BUTTON_OPTIONS,
          arrowHeight: SIGNAL_TABLE_NODE_SETTINGS.PAGE_ARROW_HEIGHT,
          arrowWidth: SIGNAL_TABLE_NODE_SETTINGS.PAGE_ARROW_WIDTH,
          fireOnHold: false,
          accessibleName,
        },
      );
    const previousButton = pageButton(-1, strings.previousSignalsStringProperty);
    const nextButton = pageButton(1, strings.nextSignalsStringProperty);

    super({
      tagName: "div",
      accessibleName: strings.signalsStringProperty,
      align: "left",
      spacing: SIGNAL_TABLE_NODE_SETTINGS.CONSTRUCTOR_SPACING,
      children: [
        new HBox({
          spacing: SIGNAL_TABLE_NODE_SETTINGS.HEADING_SPACING,
          children: [heading, previousButton, nextButton],
        }),
        ...rows.map((r) => r.content),
      ],
    });

    // Linked before the drawing below, so a new selection is in view when its row is drawn.
    const scrollMultilink = Multilink.multilink([rowsProperty, selectedProperty], (_signalRows, selected) => {
      const first = Math.min(firstRowProperty.value, lastFirstRow());
      firstRowProperty.value = selected === null ? 0 : Math.max(selected - MAX_ROWS + 1, Math.min(selected, first), 0);
    });
    const headingMultilink = Multilink.multilink(
      [rowsProperty, firstRowProperty, strings.signalsStringProperty, strings.signalsRangeStringProperty],
      (signalRows, first, signals, range) => {
        const total = signalRows.length;
        const paged = total > MAX_ROWS;
        heading.string = paged
          ? StringUtils.fillIn(range, { first: first + 1, last: Math.min(total, first + MAX_ROWS), total })
          : signals;
        previousButton.visible = paged;
        nextButton.visible = paged;
        previousButton.enabled = first > 0;
        nextButton.enabled = first < total - MAX_ROWS;
      },
    );
    const drawRows = (signalRows: readonly SignalRow[], selected: number | null, first: number) => {
      rows.forEach((r, position) => {
        const index = first + position;
        const row = signalRows[index];
        r.content.visible = !!row;
        r.content.focusable = !!row;
        if (row) {
          r.main.string = row.main;
          r.main.fill =
            selected === index ? SpectroscopyLabColors.highlightColorProperty : SpectroscopyLabColors.textColorProperty;
          r.detail.string = row.detail;
          r.content.accessibleName = `${row.main}. ${row.detail}`;
        }
      });
    };
    const multilink = Multilink.multilink([rowsProperty, selectedProperty, firstRowProperty], drawRows);

    this.disposeSignalTableNode = () => {
      multilink.dispose();
      headingMultilink.dispose();
      scrollMultilink.dispose();
      firstRowProperty.dispose();
      previousButton.dispose();
      nextButton.dispose();
      heading.dispose();
      for (const r of rows) {
        r.listener.dispose();
        r.keyboardListener.dispose();
        r.main.dispose();
        r.detail.dispose();
      }
    };
  }

  public override dispose(): void {
    this.disposeSignalTableNode();
    super.dispose();
  }
}
