import { randomInt } from "node:crypto";

const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const SLUG_LENGTH = 6;

/** Generates a cryptographically random, case-sensitive 6-character alphanumeric slug. */
export function generateSlug(): string {
  let result = "";
  for (let i = 0; i < SLUG_LENGTH; i += 1) {
    result += ALPHABET[randomInt(0, ALPHABET.length)];
  }
  return result;
}
