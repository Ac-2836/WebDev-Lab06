export interface SourceFile {
  /** Path relative to the scanned root, with `/` separators. */
  path: string;
  content: string;
}

export interface Finding {
  file: string;
  line: number;
  rule: string;
  message: string;
}

// Messages never echo the matched value: a report must not leak the secret.
const LEAK_RULES = [
  {
    rule: 'aws-access-key',
    pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/,
    message: 'Hardcoded AWS-style access key ID; load it from process.env',
  },
  {
    rule: 'private-key',
    pattern: /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/,
    message: 'Private key block committed to the repository',
  },
  {
    rule: 'herokuapp-url',
    pattern: /\b[\w-]+\.herokuapp\.com\b/i,
    message: 'Legacy *.herokuapp.com URL; use an env-configured API URL',
  },
];

const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1);

const isEnvFile = (path: string) => {
  const name = baseName(path);
  return (
    /^\.env(\..+)?$/.test(name) &&
    !/\.(example|sample|template)$/.test(name)
  );
};

const globToRegExp = (glob: string) =>
  new RegExp(
    '^' +
      glob
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*\*|\*|\?/g, (t) =>
          t === '**' ? '.*' : t === '*' ? '[^/]*' : '[^/]'
        ) +
      '$'
  );

// shortcut: root .gitignore only, no nested .gitignore files or
// directory-only semantics; use `git check-ignore` if that ever matters.
function isIgnored(path: string, gitignore: string): boolean {
  let ignored = false;
  for (const raw of gitignore.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const negated = line.startsWith('!');
    const pattern = line.replace(/^!/, '').replace(/\/$/, '');
    const anchored = pattern.startsWith('/') || pattern.includes('/');
    const re = globToRegExp(pattern.replace(/^\//, ''));
    const segments = path.split('/');
    const matches = anchored
      ? re.test(path) || segments.some((_, i) => re.test(segments.slice(0, i + 1).join('/')))
      : segments.some((segment) => re.test(segment));
    if (matches) ignored = !negated;
  }
  return ignored;
}

export function findEnvLeaks(files: SourceFile[]): Finding[] {
  const findings: Finding[] = [];
  const gitignore = files.find((f) => f.path === '.gitignore')?.content ?? '';

  for (const file of files) {
    if (isEnvFile(file.path)) {
      // A git-ignored .env is the right home for secrets: no content scan.
      if (!isIgnored(file.path, gitignore)) {
        findings.push({
          file: file.path,
          line: 1,
          rule: 'env-not-ignored',
          message: '.env file is not covered by .gitignore',
        });
      }
      continue;
    }
    file.content.split(/\r?\n/).forEach((text, i) => {
      for (const { rule, pattern, message } of LEAK_RULES) {
        if (pattern.test(text)) {
          findings.push({ file: file.path, line: i + 1, rule, message });
        }
      }
    });
  }
  return findings;
}

interface JsxTag {
  name: string;
  /** Attribute text with `{...}` expression bodies blanked out. */
  attrs: string;
  start: number;
  end: number;
  selfClosing: boolean;
}

/** Opening JSX tags, reading past `>` inside `{...}` and quotes. */
export function* openingTags(source: string): Generator<JsxTag> {
  const tagStart = /<([A-Za-z][\w.]*)/g;
  for (let m = tagStart.exec(source); m; m = tagStart.exec(source)) {
    let depth = 0;
    let quote: string | null = null;
    let attrs = '';
    let i = m.index + m[0].length;
    for (; i < source.length; i++) {
      const c = source.charAt(i);
      if (quote) {
        if (c === quote) quote = null;
      } else if (depth > 0) {
        if (c === '{') depth++;
        else if (c === '}') depth--;
        if (depth > 0) continue;
      } else if (c === '{') {
        depth = 1;
      } else if (c === '"' || c === "'") {
        quote = c;
      } else if (c === '>') {
        break;
      }
      attrs += c;
    }
    yield {
      name: m[1] ?? '',
      attrs,
      start: m.index,
      end: i + 1,
      selfClosing: attrs.trimEnd().endsWith('/'),
    };
  }
}

const lineAt = (source: string, index: number) =>
  source.slice(0, index).split('\n').length;

export const hasAttr = (attrs: string, name: string) =>
  new RegExp(`(?:^|\\s)${name}\\s*=`).test(attrs);

export function findWcagButtonIssues(source: string, file = '<source>'): Finding[] {
  const findings: Finding[] = [];
  const add = (index: number, rule: string, message: string) =>
    findings.push({ file, line: lineAt(source, index), rule, message });

  for (const tag of openingTags(source)) {
    if ((tag.name === 'div' || tag.name === 'span') && hasAttr(tag.attrs, 'onClick')) {
      add(
        tag.start,
        'clickable-non-interactive',
        `Clickable <${tag.name}> is not keyboard accessible; use <button type="button">`
      );
    }
    if (tag.name !== 'button') continue;
    if (!hasAttr(tag.attrs, 'type')) {
      add(tag.start, 'button-missing-type', '<button> without an explicit type');
    }
    if (tag.selfClosing || hasAttr(tag.attrs, 'aria-label') || hasAttr(tag.attrs, 'aria-labelledby')) {
      continue;
    }
    const close = source.indexOf('</button>', tag.end);
    const children = source.slice(tag.end, close === -1 ? undefined : close);
    // Icon-only: nothing left once child elements are removed.
    if (children.replace(/<[^<>]*>/g, '').trim() === '') {
      add(tag.start, 'icon-button-no-label', 'Icon-only <button> needs an aria-label');
    }
  }
  return findings;
}
