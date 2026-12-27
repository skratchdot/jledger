import { glob, open, realpath, stat } from 'node:fs/promises';
import { constants } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { homedir } from 'node:os';
import {
  parseJournal,
  type ParseJournalOptions,
  type Source,
} from '@jledger/core';

/** Explicit files replace (rather than append to) the environment/default selection. */
export function selectFiles(
  explicit: string[] | undefined,
  environment: string | undefined,
  home = homedir(),
): string[] {
  if (explicit?.length) return explicit;
  return [environment?.trim() ? environment : join(home, '.hledger.journal')];
}

// Keep the number of in-flight filesystem requests independent of bundle size.
async function canonicalPaths(files: string[]) {
  const paths: string[] = [];
  const batchSize = 64;
  for (let i = 0; i < files.length; i += batchSize) {
    const batch = files.slice(i, i + batchSize);
    paths.push(...(await Promise.all(batch.map((file) => realpath(file)))));
  }
  return paths;
}

export async function resolveFiles(
  explicit: string[] | undefined,
  environment = process.env.LEDGER_FILE,
): Promise<string[]> {
  const chosen = selectFiles(explicit, environment);
  const result: string[] = [];
  for (const file of chosen) {
    const expanded = file.startsWith('~/')
      ? join(homedir(), file.slice(2))
      : file;
    // Match hledger's env-only glob behavior: use the alphabetically first match.
    if (
      !explicit?.length &&
      environment?.trim() &&
      /[*?[\]{}]/.test(expanded)
    ) {
      const matches: string[] = [];
      for await (const match of glob(expanded))
        if ((await stat(match)).isFile()) matches.push(match);
      matches.sort();
      if (!matches.length)
        throw new Error('LEDGER_FILE pattern matched no files.');
      result.push(resolve(matches[0]!));
    } else result.push(resolve(expanded));
  }
  const canonical = await canonicalPaths(result);
  if (new Set(canonical).size !== canonical.length)
    throw new Error('The same journal was selected more than once.');
  return canonical;
}

export async function readSources(files: string[]): Promise<Source[]> {
  if (!files.length) return [];
  const canonical = await canonicalPaths(files);
  if (canonical.some((file, i) => file !== resolve(files[i]!)))
    throw new Error(
      'A selected journal path changed or is a symbolic link. Reselect the journals.',
    );
  if (new Set(canonical).size !== canonical.length)
    throw new Error('The same journal was selected more than once.');
  // Virtual paths share only the selected files' common directory. This grants
  // no authority to open other files there: includes resolve against this allowlist.
  let directory = dirname(canonical[0]!);
  for (const file of canonical) {
    while (true) {
      const path = relative(directory, file);
      if (!isAbsolute(path) && path !== '..' && !path.startsWith(`..${sep}`))
        break;
      const parent = dirname(directory);
      if (parent === directory)
        throw new Error('Selected journals must share a filesystem root.');
      directory = parent;
    }
  }
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const sources: Source[] = [];
  for (const file of canonical) {
    const handle = await open(
      file,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
    try {
      const info = await handle.stat();
      if (!info.isFile())
        throw new Error('Each journal must be a regular file.');
      sources.push({
        name: relative(directory, file).split(sep).join('/'),
        text: decoder.decode(await handle.readFile()),
      });
    } finally {
      await handle.close();
    }
  }
  return sources;
}

export type DeclarationChecks = Pick<
  ParseJournalOptions,
  'strictAccounts' | 'strictPayees' | 'strictTags'
>;
/** Capture one local calendar year for the entire check or balance command. */
export async function readJournal(
  files: string[],
  checks: DeclarationChecks = {},
) {
  const sources = await readSources(files);
  return parseJournal(sources, {
    ...checks,
    defaultYear: String(new Date().getFullYear()).padStart(4, '0'),
  });
}
