import {
  assertValid,
  type Journal,
  type Location,
  type Posting,
} from './index.js';

export interface Tag {
  name: string;
  value: string;
  source: Location;
}

/** Each comma starts a fresh field. Colons after the first tag belong to its value. */
export function attachTags(
  owner: { tags?: Tag[] },
  comment: string,
  source: Location,
) {
  if (!comment.includes(':')) return;
  for (const field of comment.split(',')) {
    const match = /(?:^|[\s:])([^\s:]+):/.exec(field);
    if (!match) continue;
    (owner.tags ??= []).push({
      name: match[1]!,
      value: field.slice(match.index + match[0].length).trim(),
      source,
    });
  }
}

/** Resolve on demand. Copying inherited metadata onto every posting could
 * multiply a single account declaration across the whole journal. */
export function createPostingTagResolver(journal: Journal) {
  assertValid(journal);
  const declared = new Map<string, Tag[]>();
  for (const { account, tags } of journal.accountDeclarations) {
    if (!tags) continue;
    const group = declared.get(account) ?? [];
    for (const tag of tags) group.push(tag);
    declared.set(account, group);
  }
  return (posting: Posting, limit = Infinity): readonly Tag[] => {
    if (!(limit >= 1)) return [];
    if (posting.tags && posting.tags.length >= limit)
      return posting.tags.slice(0, limit);
    if (!declared.size) return posting.tags ?? [];
    const result = [...(posting.tags ?? [])];
    // Preserve duplicates written directly on a posting. Inherited pairs
    // are added only once, from the closest declaration first.
    const key = (tag: Tag) => JSON.stringify([tag.name, tag.value]);
    const seen = new Set(result.map(key));
    let account = posting.account;
    while (account) {
      for (const tag of declared.get(account) ?? []) {
        const pair = key(tag);
        if (!seen.has(pair)) {
          seen.add(pair);
          result.push(tag);
          if (result.length >= limit) return result;
        }
      }
      const colon = account.lastIndexOf(':');
      if (colon < 0) break;
      account = account.slice(0, colon);
    }
    return result;
  };
}
