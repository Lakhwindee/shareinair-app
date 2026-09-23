/**
 * Room Code Utilities
 * Specification: 6 characters, all numbers (0-9).
 * Total length = 6 characters.
 * Example: '482937', '710523', '932145'
 */

const DIGITS = '0123456789';

export function generateRoomCode(): string {
  let code = '';
  // 6 characters: numbers
  for (let i = 0; i < 6; i++) {
    code += DIGITS.charAt(Math.floor(Math.random() * DIGITS.length));
  }
  return code;
}

/**
 * Validates whether a room code has at least 3 characters and is alphanumeric.
 */
export function isValidRoomCode(code: string): boolean {
  if (!code) return false;
  const clean = code.trim().toUpperCase();
  return clean.length >= 3 && clean.length <= 12 && /^[A-Z0-9_-]+$/.test(clean);
}

/**
 * Checks if code adheres to the 6-digit number pattern
 */
export function isStandardRoomCodeFormat(code: string): boolean {
  if (!code) return false;
  const clean = code.trim().toUpperCase();
  return /^\d{6}$/.test(clean);
}
