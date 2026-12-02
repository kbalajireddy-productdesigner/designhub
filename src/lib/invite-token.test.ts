import { describe, expect, it } from "vitest";
import { hashInviteToken, newInviteToken } from "./invite-token";

describe("invite tokens", () => {
  it("are unique, URL-safe and stored only as a hash", () => {
    const a = newInviteToken();
    const b = newInviteToken();
    expect(a.token).not.toBe(b.token);
    expect(a.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a.hash).toBe(hashInviteToken(a.token));
    expect(a.hash).not.toContain(a.token);
  });

  it("matches the database's sha256 hex encoding", () => {
    // encode(sha256(convert_to('abc','UTF8')),'hex') in Postgres
    expect(hashInviteToken("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});
