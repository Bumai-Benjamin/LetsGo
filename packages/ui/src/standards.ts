/**
 * Development-time checks for the UI standards in SDD section 4.8. They warn in
 * development builds and tests, and do nothing in release builds.
 */

const VAGUE_LABELS = new Set(["yes", "no", "ok", "okay", "submit", "continue"]);

declare const __DEV__: boolean | undefined;
const isDev = typeof __DEV__ === "undefined" ? true : __DEV__;

/** Returns the problems with a button label, if any. Exported for tests. */
export function buttonLabelProblems(label: string): string[] {
  const problems: string[] = [];
  const words = label.trim().split(/\s+/).filter(Boolean);
  if (words.length > 2) {
    problems.push(
      `"${label}" has ${words.length} words; buttons use one or two.`,
    );
  }
  if (VAGUE_LABELS.has(label.trim().toLowerCase())) {
    problems.push(
      `"${label}" doesn't say what the button does; name the action instead.`,
    );
  }
  return problems;
}

export function checkButtonLabel(label: string): void {
  if (!isDev) return;
  for (const problem of buttonLabelProblems(label)) {
    console.warn(`[LetsGo UI standards] ${problem}`);
  }
}
