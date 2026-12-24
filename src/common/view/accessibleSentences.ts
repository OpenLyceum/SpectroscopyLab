/**
 * accessibleSentences.ts
 *
 * Joins the drawn lines of an info panel into one paragraph for screen readers.
 */

/** "Intensity: 82 km/mol", "Reduced mass: 1.1 u" → "Intensity: 82 km/mol. Reduced mass: 1.1 u." */
export function accessibleSentences(lines: readonly string[]): string {
  return lines
    .filter((line) => line.length > 0)
    .map((line) => (/[.!?]$/.test(line) ? line : `${line}.`))
    .join(" ");
}
