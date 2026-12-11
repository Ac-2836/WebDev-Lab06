import { readdir, readFile, stat } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import type { SourceFile } from './scanners.ts';

const SKIPPED_DIRS = new Set(['node_modules', 'dist', '.git']);
const MAX_FILE_BYTES = 512 * 1024;

/** Text files under root, paths relative with `/`; binaries are skipped. */
export async function readProjectFiles(root: string): Promise<SourceFile[]> {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  const files: SourceFile[] = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const full = join(entry.parentPath, entry.name);
    const path = relative(root, full).split(sep).join('/');
    if (path.split('/').some((part) => SKIPPED_DIRS.has(part))) continue;
    const buf = await readFile(full);
    if (buf.length > MAX_FILE_BYTES || buf.includes(0)) continue;
    files.push({ path, content: buf.toString('utf8') });
  }
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

/** Resolves a path inside root, or null when it escapes root. */
export function resolveInsideRoot(root: string, path: string): string | null {
  const abs = resolve(root, path);
  const rel = relative(root, abs);
  return rel.startsWith('..') || isAbsolute(rel) ? null : abs;
}

/** Resolves dir inside root, or returns why it cannot be scanned. */
export async function resolveScanDir(
  root: string,
  dir: string
): Promise<{ abs: string } | { error: string }> {
  const abs = resolveInsideRoot(root, dir);
  if (!abs) return { error: `"${dir}" is outside the project root` };
  const info = await stat(abs).catch(() => null);
  if (!info?.isDirectory()) return { error: `Directory "${dir}" not found` };
  return { abs };
}
