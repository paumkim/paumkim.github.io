/**
 * The Prompt bar's trace: the decisions converse() actually took,
 * in order, so they can be shown in an expandable block instead of
 * cluttering the transcript.
 *
 * These are real steps from the decision script, not a model's free-form
 * reasoning: which checks ran, in what order, and what they found. Nothing is
 * invented, and nothing is hidden: a step is recorded only when a check
 * decided something, plus the final composition.
 *
 * The bar renders the steps as a collapsed <details> labeled
 * "Trace · N steps", so the transcript stays the conversation only.
 */

export interface TraceStep {
  /** What the script did, short: "Matched the site content". */
  title: string;
  /** What it found: 'intent "who", 3 keyword hits'. */
  detail?: string;
}

/** Records one step; passed into the decision script so it stays pure. */
export type TraceRecorder = (title: string, detail?: string) => void;

/** "Trace · 6 steps", the block's summary label. */
export function countLabel(count: number): string {
  return `Trace · ${count} ${count === 1 ? 'step' : 'steps'}`;
}

/** One step as one readable line: "Matched the site content: intent …". */
export function stepLine(step: TraceStep): string {
  return step.detail ? `${step.title}: ${step.detail}` : step.title;
}
