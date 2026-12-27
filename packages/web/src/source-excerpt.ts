export const SOURCE_PAGE_SIZE = 50;
export const SOURCE_LINE_LIMIT = 1000;
export interface SourcePage {
  fileIndex: number;
  start: number;
  lines: string[];
  total: number;
  truncated: boolean;
}
const CHECKPOINT_LINES = 256;

/** Stateless inclusive one-based source lines, with LF display separators. */
export function sourceExcerpt(
  text: string,
  first: number,
  last: number,
): string {
  return extract(text, first, last);
}

/** Worker-owned, lazy UTF-16 offsets every 256 lines. Never persists source data. */
export class SourceExcerptIndex {
  private readonly checkpoints = [0];
  constructor(private readonly text: string) {}

  private total?: number;

  async page(
    fileIndex: number,
    line: number,
    cancelled: () => boolean,
  ): Promise<SourcePage | null> {
    const text = this.text;
    if (this.total === undefined) {
      // Resume from a checkpoint if an earlier page request was interrupted.
      const block = this.checkpoints.length - 1;
      let cursor = this.checkpoints[block]!;
      let total = block * CHECKPOINT_LINES + 1;
      while (cursor < text.length) {
        const next = text.indexOf('\n', cursor);
        if (next < 0 || next + 1 === text.length) break;
        cursor = next + 1;
        if (
          total % CHECKPOINT_LINES === 0 &&
          total / CHECKPOINT_LINES === this.checkpoints.length
        )
          this.checkpoints.push(cursor);
        if (total % 262144 === 0) {
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
          if (cancelled()) return null;
        }
        total++;
      }
      // Excerpt offsets can point just past a terminal newline.
      this.total =
        cursor === text.length && text.length > 0 ? total - 1 : total;
    }
    if (cancelled()) return null;
    const total = this.total;
    const start =
      Math.floor((Math.min(line, total) - 1) / SOURCE_PAGE_SIZE) *
        SOURCE_PAGE_SIZE +
      1;
    const block = Math.floor((start - 1) / CHECKPOINT_LINES);
    let cursor = this.checkpoints[block]!;
    const lines: string[] = [];
    let truncated = false;
    for (
      let n = block * CHECKPOINT_LINES + 1;
      n <= total && n < start + SOURCE_PAGE_SIZE;
      n++
    ) {
      const next = text.indexOf('\n', cursor);
      let end = next === -1 ? text.length : next;
      if (n >= start) {
        if (next !== -1 && text[end - 1] === '\r') end--;
        if (end - cursor > SOURCE_LINE_LIMIT) {
          truncated = true;
          let cut = cursor + SOURCE_LINE_LIMIT - 1;
          if (
            text.charCodeAt(cut - 1) >= 0xd800 &&
            text.charCodeAt(cut - 1) <= 0xdbff
          )
            cut--;
          lines.push(text.slice(cursor, cut) + '…');
        } else lines.push(text.slice(cursor, end));
      }
      cursor = next + 1;
    }
    return { fileIndex, start, lines, total, truncated };
  }

  get checkpointCount() {
    return this.checkpoints.length;
  }

  excerpt(first: number, last: number): string {
    return extract(this.text, first, last, this.checkpoints);
  }
}

function extract(
  text: string,
  first: number,
  last: number,
  checkpoints?: number[],
): string {
  if (
    !Number.isSafeInteger(first) ||
    !Number.isSafeInteger(last) ||
    first < 1 ||
    last < first
  )
    return '';
  const block = checkpoints
    ? Math.min(
        Math.floor((first - 1) / CHECKPOINT_LINES),
        checkpoints.length - 1,
      )
    : 0;
  const remember = (line: number, offset: number) => {
    if (
      checkpoints &&
      (line - 1) % CHECKPOINT_LINES === 0 &&
      (line - 1) / CHECKPOINT_LINES === checkpoints.length
    )
      checkpoints.push(offset);
  };
  let start = checkpoints?.[block] ?? 0;
  for (let line = block * CHECKPOINT_LINES + 1; line < first; line++) {
    const newline = text.indexOf('\n', start);
    if (newline < 0) return '';
    start = newline + 1;
    remember(line + 1, start);
  }
  let cursor = start;
  for (let line = first; line <= last; line++) {
    const newline = text.indexOf('\n', cursor);
    if (newline < 0) return text.slice(start).replaceAll('\r\n', '\n');
    remember(line + 1, newline + 1);
    if (line === last) {
      const end =
        newline > cursor && text[newline - 1] === '\r' ? newline - 1 : newline;
      return text.slice(start, end).replaceAll('\r\n', '\n');
    }
    cursor = newline + 1;
  }
  return '';
}
