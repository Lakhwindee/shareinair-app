/**
 * Room Code Utilities
 * Specification: Pure numbers (0-9).
 * Default length = 6 digits.
 * Example: '482937', '710523'
 */

const DIGITS = '0123456789';

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += DIGITS[Math.floor(Math.random() * DIGITS.length)];
  }
  return code;
}

/**
 * Validates whether a room code is valid numeric or standard format.
 */
export function isValidRoomCode(code: string): boolean {
  if (!code) return false;
  const clean = code.trim();
  return clean.length >= 3 && clean.length <= 12 && /^[0-9]+$/.test(clean);
}

/**
 * Checks if code adheres to the 6-digit numeric pattern
 */
export function isStandardRoomCodeFormat(code: string): boolean {
  if (!code) return false;
  const clean = code.trim();
  return /^[0-9]{6}$/.test(clean);
}


