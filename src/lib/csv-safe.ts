/**
 * Spreadsheet apps run a cell that starts with = + - @ (or a tab / carriage
 * return) as a formula. Text from customers or staff (names, notes) could
 * use that to run something on the CA's computer, so such text gets a
 * leading apostrophe. Numbers are left alone. Pure.
 */
export function neutralizeFormulaInjection(str: string): string {
  return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
}
