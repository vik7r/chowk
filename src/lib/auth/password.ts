import argon2 from "argon2";

/**
 * Argon2id with parameters sized for a 2-vCPU app server: ~19 MiB, 2 passes.
 * Raises to OWASP's minimum recommendation without stalling a login request.
 */
const OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, OPTIONS);
}

export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plain);
  } catch {
    return false;
  }
}

/**
 * Burn roughly the same time as a real verify when the email doesn't exist,
 * so response timing can't be used to enumerate accounts.
 */
const DUMMY_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHR2YWx1ZQ$K7gNU3sdo+OL0wNhqoVWhr3g6s1xYv72ol/pe/Unols";

export async function fakeVerify(): Promise<void> {
  await argon2.verify(DUMMY_HASH, "not-the-password").catch(() => false);
}
