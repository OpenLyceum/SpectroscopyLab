/**
 * multiplicityWord.ts
 *
 * Localised name of an NMR multiplicity (shared by the NMR and Unknowns screens).
 */

import { lookupStringProperty, StringManager } from "../../i18n/StringManager.js";

/** Localised multiplicity word ("quartet"), falling back to the code ("ddt"). */
export function multiplicityWord(code: string): string {
  const words = StringManager.getInstance().getNMRStrings().multiplicities;
  return lookupStringProperty(words, `${code}StringProperty`)?.value ?? code;
}
