/** Keep unitless amounts and literal whitespace names distinct in controls. */
export function commodityLabel(name: string): string {
  if (!name) return 'No commodity';
  if (name.trim()) return name;
  return Array.from(
    name,
    (character) =>
      'U+' +
      character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0'),
  ).join(' ');
}
