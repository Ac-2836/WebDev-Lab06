import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { tool } from 'ai';
import { z } from 'zod';
import {
  findEnvLeaks,
  findWcagButtonIssues,
  type Finding,
  type SourceFile,
} from '../mcp-audit-server/src/scanners.ts';
import {
  readProjectFiles,
  resolveInsideRoot,
  resolveScanDir,
} from '../mcp-audit-server/src/walk.ts';

const DirInput = z.object({
  dir: z.string().min(1).describe('Directory relative to the project root'),
});

/** The QA agent's tools; every path is confined to root. */
export function createQaTools(root: string) {
  const scan =
    (select: (files: SourceFile[]) => SourceFile[], run: (files: SourceFile[]) => Finding[]) =>
    async ({ dir }: { dir: string }) => {
      const target = await resolveScanDir(root, dir);
      if ('error' in target) return { error: target.error, findings: [] };
      const files = select(await readProjectFiles(target.abs));
      return { scannedFiles: files.length, findings: run(files) };
    };

  return {
    scanSecrets: tool({
      description:
        'Read-only. Finds hardcoded keys, private keys, herokuapp URLs and un-ignored .env files.',
      inputSchema: DirInput,
      execute: scan((files) => files, findEnvLeaks),
    }),
    auditWcag: tool({
      description:
        'Read-only. Finds clickable div/span, buttons without type and unlabelled icon buttons.',
      inputSchema: DirInput,
      execute: scan(
        (files) => files.filter((f) => /\.(tsx|jsx)$/.test(f.path)),
        (files) => files.flatMap((f) => findWcagButtonIssues(f.content, f.path))
      ),
    }),
    applyPatch: tool({
      description:
        'Writes the full new content of one file. Requires user approval.',
      inputSchema: z.object({
        path: z.string().min(1).describe('File path relative to the project root'),
        content: z.string().describe('Complete new file content'),
      }),
      execute: async ({ path, content }) => {
        const abs = resolveInsideRoot(root, path);
        if (!abs) throw new Error(`"${path}" is outside the project root`);
        await mkdir(dirname(abs), { recursive: true });
        await writeFile(abs, content);
        return { path, bytes: Buffer.byteLength(content) };
      },
    }),
  };
}
