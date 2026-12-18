import { ageLine, type ScriptLine } from './page-script.ts';

/** An age fact tied to the Personal record's published display name. */
export function recordAgeLine(bornOn: string, fullName: string): ScriptLine {
  return { ...ageLine(bornOn), fullName };
}
