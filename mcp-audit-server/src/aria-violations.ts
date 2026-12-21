// WCAG checks over Playwright's locator.ariaSnapshot() YAML. Pure, so the
// MCP tool only has to fetch the snapshot.
export interface AriaViolation {
  rule: string;
  role: string;
  name: string;
  /** 1-based line in the snapshot; 0 for page-level findings. */
  line: number;
  message: string;
}

const CONTROLS = new Set(['button', 'link']);
const FIELDS = new Set([
  'textbox',
  'searchbox',
  'combobox',
  'checkbox',
  'radio',
  'spinbutton',
  'slider',
  'switch',
]);

// `- role "name" [attr] [attr=value]:` ; the name may hold escaped quotes.
const NODE = /^\s*- ([a-z]+)(?: "((?:[^"\\]|\\.)*)")?((?: \[[^\]]*\])*)/;

export function findAriaViolations(snapshot: string): AriaViolation[] {
  const found: AriaViolation[] = [];
  let previousLevel = 0;
  let h1Count = 0;

  snapshot.split('\n').forEach((raw, index) => {
    // YAML single-quotes a line holding ": " ('' stands for ').
    const quoted = /^(\s*- )'((?:[^']|'')*)'/.exec(raw);
    const text = quoted ? `${quoted[1]}${quoted[2]?.replace(/''/g, "'")}` : raw;
    const match = NODE.exec(text);
    if (!match) return;
    const role = match[1] ?? '';
    const name = (match[2] ?? '').replace(/\\(.)/g, '$1');
    const line = index + 1;
    const add = (rule: string, message: string) =>
      found.push({ rule, role, name, line, message });

    if (CONTROLS.has(role) && !name) {
      add('unnamed-control', `${role} has no accessible name`);
    }
    if (FIELDS.has(role) && !name) {
      add('unlabelled-field', `${role} has no label`);
    }
    if (role !== 'heading') return;

    const level = Number(/\[level=(\d)\]/.exec(match[3] ?? '')?.[1] ?? 2);
    if (level === 1 && ++h1Count > 1) {
      add('multiple-h1', `extra level-1 heading "${name}"`);
    }
    if (previousLevel && level > previousLevel + 1) {
      add(
        'skipped-heading-level',
        `heading "${name}" jumps from level ${previousLevel} to ${level}`
      );
    }
    previousLevel = level;
  });

  if (h1Count === 0) {
    found.push({
      rule: 'missing-h1',
      role: 'heading',
      name: '',
      line: 0,
      message: 'page has no level-1 heading',
    });
  }
  return found;
}
