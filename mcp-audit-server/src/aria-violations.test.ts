// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { findAriaViolations } from './aria-violations.ts';

// Contract (slide 31, project-rules section 9):
//   findAriaViolations(snapshot) -> AriaViolation[]
//   snapshot is the YAML from Playwright's locator.ariaSnapshot()
//   (page.accessibility.snapshot() was removed). Each violation has
//   { rule, role, name, line, message }; line is 1-based in the snapshot.
//   Rules:
//     unnamed-control    button or link with no accessible name
//     unlabelled-field   textbox, searchbox, combobox, checkbox, radio,
//                        spinbutton, slider or switch with no name
//     missing-h1         no level-1 heading at all (line 0)
//     multiple-h1        every level-1 heading after the first
//     skipped-heading-level  a heading more than one level below the
//                        previous heading
//   A clean snapshot gives []. Pure: no browser, no I/O.

// Captured from Playwright 1.66 on a page with planted defects.
const DEFECTS = `- main:
  - heading "Title \\"q\\"" [level=1]
  - heading "Skip" [level=3]
  - heading "Again" [level=1]
  - button
  - button "Like" [pressed]
  - link:
    - /url: /x
  - link "Home":
    - /url: /y
  - textbox
  - text: Name
  - textbox "Name"
  - checkbox
  - combobox:
    - option "a" [selected]
  - searchbox "Find"`;

const CLEAN = `- banner:
  - button "Đăng nhập"
- main:
  - heading "Bảng tin bằng chứng cộng đồng" [level=1]
  - region "Gửi bằng chứng":
    - heading "Gửi bằng chứng" [level=2]
    - textbox "Mô tả"
    - button "Đăng bằng chứng" [disabled]
  - region "Bảng tin bằng chứng":
    - heading "Bảng tin bằng chứng" [level=2]
    - list:
      - listitem:
        - article "TanVuu":
          - heading "TanVuu" [level=3]
          - button "Thích" [pressed]`;

describe('findAriaViolations', () => {
  it('returns nothing for a clean snapshot', () => {
    expect(findAriaViolations(CLEAN)).toEqual([]);
  });

  it('reports every planted defect with role, name and line', () => {
    const found = findAriaViolations(DEFECTS).map(
      ({ rule, role, name, line }) => ({ rule, role, name, line })
    );
    expect(found).toEqual([
      { rule: 'skipped-heading-level', role: 'heading', name: 'Skip', line: 3 },
      { rule: 'multiple-h1', role: 'heading', name: 'Again', line: 4 },
      { rule: 'unnamed-control', role: 'button', name: '', line: 5 },
      { rule: 'unnamed-control', role: 'link', name: '', line: 7 },
      { rule: 'unlabelled-field', role: 'textbox', name: '', line: 11 },
      { rule: 'unlabelled-field', role: 'checkbox', name: '', line: 14 },
      { rule: 'unlabelled-field', role: 'combobox', name: '', line: 15 },
    ]);
  });

  it('gives every violation a readable message', () => {
    for (const v of findAriaViolations(DEFECTS)) {
      expect(v.message).toMatch(/\S/);
    }
  });

  it('reports a page without a level-1 heading', () => {
    expect(
      findAriaViolations('- main:\n  - heading "Feed" [level=2]')
    ).toEqual([
      expect.objectContaining({ rule: 'missing-h1', line: 0 }),
    ]);
  });

  it('reads escaped quotes inside a name', () => {
    expect(
      findAriaViolations('- heading "Say \\"hi\\"" [level=1]\n- button "A \\"b\\""')
    ).toEqual([]);
  });

  // Playwright single-quotes a YAML line whose text holds ": " (a heading
  // like "Man Dan FC: chuỗi thua ..."); inside it, ' is written ''.
  it('reads nodes on YAML single-quoted lines', () => {
    expect(
      findAriaViolations(
        "- main:\n" +
          "  - 'heading \"Man Dan FC: chuỗi thua\" [level=1]'\n" +
          "  - 'link \"Fan''s view: live\"':\n" +
          "  - 'button \"\": x'"
      )
    ).toEqual([expect.objectContaining({ rule: 'unnamed-control', role: 'button', line: 4 })]);
  });

  it('treats an empty snapshot as a page without h1', () => {
    expect(findAriaViolations('').map((v) => v.rule)).toEqual(['missing-h1']);
  });
});
