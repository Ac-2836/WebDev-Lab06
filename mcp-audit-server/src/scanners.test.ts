// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { findEnvLeaks, findWcagButtonIssues } from './scanners.ts';

// Contract (project-rules section 6, Sprint 3):
//   findEnvLeaks(files: { path, content }[]) -> Finding[]
//     rules: aws-access-key, private-key, herokuapp-url, env-not-ignored
//     (`.env` / `.env.*` except `.env.example` not covered by the root
//     `.gitignore` among the given files).
//   findWcagButtonIssues(source, file?) -> Finding[]
//     rules: clickable-non-interactive, button-missing-type,
//     icon-button-no-label.
//   Finding = { file, line (1-based), rule, message }.
// Planted values are assembled at run time so this file holds no secret.
const AWS_KEY = 'AKIA' + 'IOSFODNN7EXAMPLE';
const PEM = '-----BEGIN ' + 'RSA PRIVATE KEY-----';
const HEROKU = 'heroku' + 'app.com';

const rules = (findings: { rule: string }[]) => findings.map((f) => f.rule);

describe('findEnvLeaks', () => {
  it('flags a planted AWS-style access key with its line', () => {
    const findings = findEnvLeaks([
      {
        path: 'src/config.ts',
        content: `export const region = 'us-east-1';\nconst key = '${AWS_KEY}';\n`,
      },
    ]);
    expect(findings).toEqual([
      expect.objectContaining({
        file: 'src/config.ts',
        line: 2,
        rule: 'aws-access-key',
        message: expect.any(String),
      }),
    ]);
  });

  it('flags a private key block', () => {
    const findings = findEnvLeaks([
      { path: 'certs/key.pem', content: `${PEM}\nMIIEow...\n` },
    ]);
    expect(rules(findings)).toEqual(['private-key']);
    expect(findings[0]?.line).toBe(1);
  });

  it('flags a legacy herokuapp URL', () => {
    const findings = findEnvLeaks([
      {
        path: 'src/api.ts',
        content: `const API = 'https://lab-chat.${HEROKU}/api';`,
      },
    ]);
    expect(rules(findings)).toEqual(['herokuapp-url']);
  });

  it('flags a .env file the .gitignore does not cover', () => {
    const findings = findEnvLeaks([
      { path: '.gitignore', content: 'node_modules\ndist\n' },
      { path: '.env', content: 'PORT=3002\n' },
      { path: '.env.example', content: 'PORT=3002\n' },
    ]);
    expect(findings).toEqual([
      expect.objectContaining({ file: '.env', rule: 'env-not-ignored' }),
    ]);
  });

  it.each([
    ['.env', '.env'],
    ['.env*', '.env.local'],
    ['*.local', 'server/.env.local'],
  ])('accepts a .gitignore entry %s covering %s', (pattern, envPath) => {
    const findings = findEnvLeaks([
      { path: '.gitignore', content: `node_modules\n${pattern}\n` },
      { path: envPath, content: 'PORT=3002\n' },
    ]);
    expect(findings).toEqual([]);
  });

  it('passes clean source and env placeholders', () => {
    const findings = findEnvLeaks([
      { path: '.gitignore', content: '.env\n' },
      {
        path: 'src/lib/firebase.ts',
        content: 'const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;',
      },
      {
        path: '.env.example',
        content: 'S3_ACCESS_KEY_ID=lab6s3\nS3_SECRET_ACCESS_KEY=change-me\n',
      },
    ]);
    expect(findings).toEqual([]);
  });
});

describe('findWcagButtonIssues', () => {
  it('flags a clickable div with its line', () => {
    const source = [
      'export function Card() {',
      '  return (',
      '    <div className="like" onClick={() => setLiked((v) => !v)}>',
      '      Thích',
      '    </div>',
      '  );',
      '}',
    ].join('\n');
    expect(findWcagButtonIssues(source, 'Card.tsx')).toEqual([
      expect.objectContaining({
        file: 'Card.tsx',
        line: 3,
        rule: 'clickable-non-interactive',
      }),
    ]);
  });

  it('flags a clickable span', () => {
    const source = '<span onClick={share}>Chia sẻ</span>';
    expect(rules(findWcagButtonIssues(source))).toEqual([
      'clickable-non-interactive',
    ]);
  });

  it('flags a button without a type', () => {
    const source = '<button onClick={() => like()}>Thích</button>';
    expect(rules(findWcagButtonIssues(source))).toEqual([
      'button-missing-type',
    ]);
  });

  it('flags an icon-only button without an aria-label', () => {
    const source = [
      '<button type="button" onClick={share}>',
      '  <Share2 aria-hidden="true" size={18} />',
      '</button>',
    ].join('\n');
    expect(rules(findWcagButtonIssues(source))).toEqual([
      'icon-button-no-label',
    ]);
  });

  it('passes compliant buttons', () => {
    const source = [
      '<button type="button" aria-pressed={liked} onClick={() => setLiked((v) => !v)}>',
      '  <Heart aria-hidden="true" /> Thích',
      '</button>',
      "<button type='button' aria-label='Chia sẻ bài' onClick={share}>",
      '  <Share2 aria-hidden="true" />',
      '</button>',
      '<button type="submit" disabled={busy}>{busy ? label : other}</button>',
      '<div className="row"><p>No handler here</p></div>',
    ].join('\n');
    expect(findWcagButtonIssues(source)).toEqual([]);
  });
});
