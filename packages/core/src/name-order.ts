// hledger sorts names by Unicode code point, independently of locale.
// JS string comparisons instead order UTF-16 code units for astral characters.
export function compareNames(a: string, b: string): number {
  for (let i = 0; i < a.length && i < b.length;) {
    const left = a.codePointAt(i)!;
    const right = b.codePointAt(i)!;
    if (left !== right) return left - right;
    i += left > 0xffff ? 2 : 1;
  }
  return a.length - b.length;
}
