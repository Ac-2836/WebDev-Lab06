// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { proposeA11yPatch } from './a11y-patch.ts';

// Contract (slide 31, project-rules section 9):
//   proposeA11yPatch(source, file) -> { patched, diff, fixed, manual }
//   - Every <button> without a type gets type="button" (inserted right
//     after `<button`); nothing else in the source changes.
//   - diff: unified diff of source -> patched (`--- a/file`, `+++ b/file`,
//     hunks with 3 lines of context); '' when nothing changed.
//   - fixed: the button-missing-type findings that were fixed.
//   - manual: findings that need a human (icon button without a label,
//     clickable <div>/<span>), checked on the patched source.
//   Pure: no I/O.

const SOURCE = [
  'export function Toolbar() {', // 1
  '  return (', // 2
  '    <div className="bar">', // 3
  '      <button onClick={save}>Lưu</button>', // 4
  '      <ButtonGroup />', // 5
  '      <button type="button" onClick={share}>', // 6
  '        <Share2 aria-hidden="true" />', // 7
  '      </button>', // 8
  '      <div onClick={close}>Đóng</div>', // 9
  '      <button', // 10
  '        onClick={reset}', // 11
  '      >', // 12
  '        Đặt lại', // 13
  '      </button>', // 14
  '    </div>', // 15
  '  );', // 16
  '}', // 17
  '',
].join('\n');

const PATCHED = SOURCE.replace(
  '<button onClick={save}>',
  '<button type="button" onClick={save}>'
).replace('<button\n', '<button type="button"\n');

const DIFF = `--- a/src/Toolbar.tsx
+++ b/src/Toolbar.tsx
@@ -1,13 +1,13 @@
 export function Toolbar() {
   return (
     <div className="bar">
-      <button onClick={save}>Lưu</button>
+      <button type="button" onClick={save}>Lưu</button>
       <ButtonGroup />
       <button type="button" onClick={share}>
         <Share2 aria-hidden="true" />
       </button>
       <div onClick={close}>Đóng</div>
-      <button
+      <button type="button"
         onClick={reset}
       >
         Đặt lại
`;

describe('proposeA11yPatch', () => {
  it('adds type="button" and returns a unified diff', () => {
    const result = proposeA11yPatch(SOURCE, 'src/Toolbar.tsx');
    expect(result.patched).toBe(PATCHED);
    expect(result.diff).toBe(DIFF);
    expect(result.fixed.map((f) => [f.rule, f.line])).toEqual([
      ['button-missing-type', 4],
      ['button-missing-type', 10],
    ]);
  });

  it('lists what a human must fix instead of guessing', () => {
    const { manual } = proposeA11yPatch(SOURCE, 'src/Toolbar.tsx');
    expect(manual.map((f) => [f.rule, f.line, f.file])).toEqual([
      ['icon-button-no-label', 6, 'src/Toolbar.tsx'],
      ['clickable-non-interactive', 9, 'src/Toolbar.tsx'],
    ]);
  });

  it('leaves compliant code untouched', () => {
    const clean = '<button type="submit">Gửi</button>\n';
    expect(proposeA11yPatch(clean, 'src/Form.tsx')).toEqual({
      patched: clean,
      diff: '',
      fixed: [],
      manual: [],
    });
  });

  it('splits distant changes into separate hunks', () => {
    const lines = Array.from({ length: 20 }, (_, i) => `// line ${i + 1}`);
    lines[1] = '<button>A</button>';
    lines[17] = '<button>B</button>';
    const { diff } = proposeA11yPatch(lines.join('\n'), 'x.tsx');
    expect(diff.match(/^@@ .* @@$/gm)).toEqual([
      '@@ -1,5 +1,5 @@',
      '@@ -15,6 +15,6 @@',
    ]);
  });
});
