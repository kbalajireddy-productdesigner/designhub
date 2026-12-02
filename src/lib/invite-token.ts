import { createHash, randomBytes } from "node:crypto";

/** 32 random bytes, base64url. Only the SHA-256 hex digest is stored. */
export function newInviteToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashInviteToken(token) };
}

export function hashInviteToken(token: string) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}
