import {
  findWcagButtonIssues,
  hasAttr,
  openingTags,
  type Finding,
} from './scanners.ts';

export interface A11yPatch {
  patched: string;
  /** Unified diff of source -> patched; '' when nothing changed. */
  diff: string;
  fixed: Finding[];
  /** Issues a human must decide (labels, element choice). */
  manual: Finding[];
}

const CONTEXT = 3;

/** Fixes what is mechanical (button type) and lists the rest. */
export function proposeA11yPatch(source: string, file: string): A11yPatch {
  const fixed = findWcagButtonIssues(source, file).filter(
    (f) => f.rule === 'button-missing-type'
  );

  const inserts = [...openingTags(source)]
    .filter((tag) => tag.name === 'button' && !hasAttr(tag.attrs, 'type'))
    .map((tag) => tag.start + '<button'.length);
  let patched = source;
  for (const at of inserts.reverse()) {
    patched = `${patched.slice(0, at)} type="button"${patched.slice(at)}`;
  }

  const manual = findWcagButtonIssues(patched, file).filter(
    (f) => f.rule !== 'button-missing-type'
  );
  return { patched, diff: unifiedDiff(source, patched, file), fixed, manual };
}

// The patch only inserts inside lines, so both sides keep the same line
// count and lines pair up one to one.
// shortcut: no "\ No newline at end of file" marker, add it if a patch ever
// changes line count or the final newline.
function unifiedDiff(before: string, after: string, file: string): string {
  const a = toLines(before);
  const b = toLines(after);
  const changed = a.flatMap((line, i) => (line === b[i] ? [] : [i]));
  if (changed.length === 0) return '';

  // Group changes whose context windows touch into one hunk.
  const hunks: [number, number][] = [];
  for (const i of changed) {
    const start = Math.max(0, i - CONTEXT);
    const end = Math.min(a.length - 1, i + CONTEXT);
    const last = hunks.at(-1);
    if (last && start <= last[1] + 1) last[1] = end;
    else hunks.push([start, end]);
  }

  let out = `--- a/${file}\n+++ b/${file}\n`;
  for (const [start, end] of hunks) {
    const count = end - start + 1;
    out += `@@ -${start + 1},${count} +${start + 1},${count} @@\n`;
    for (let i = start; i <= end; i++) {
      out +=
        a[i] === b[i] ? ` ${a[i]}\n` : `-${a[i]}\n+${b[i]}\n`;
    }
  }
  return out;
}

const toLines = (text: string) =>
  (text.endsWith('\n') ? text.slice(0, -1) : text).split('\n');
