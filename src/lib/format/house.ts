/** House numbers always read "House 214" (docs/design-system.md § HouseChip). */
export function formatHouse(number: string | number): string {
  return `House ${String(number).trim()}`;
}
