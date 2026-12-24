import { readFileSync } from 'node:fs';
import peggy from 'peggy';

const parser = peggy.generate(
  readFileSync(new URL('./journal.peggy', import.meta.url), 'utf8'),
);
export function scanJournalLines(source) {
  return parser.parse(source.text);
}
