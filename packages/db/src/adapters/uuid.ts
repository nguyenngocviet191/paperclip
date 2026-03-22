/**
 * UUID generation utilities for SQLite
 * SQLite doesn't have native UUID support, so we generate UUIDs in the application layer
 */

export function randomUUID(): string {
  // Generate a random UUID v4
  // Format: xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx
  // where x is random and y is one of 8, 9, a, or b

  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);

  // Set version bits to 0100 (UUID v4)
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  // Set variant bits to 10xx
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join("-");
}

/**
 * Validates if a string is a valid UUID
 */
export function isValidUUID(value: string): boolean {
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(value);
}
