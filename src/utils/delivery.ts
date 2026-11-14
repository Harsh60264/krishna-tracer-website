export function isValidIndianPinCode(pinCode: string): boolean {
  return /^[1-9]\d{5}$/.test(pinCode);
}
