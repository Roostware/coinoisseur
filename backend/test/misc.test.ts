import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_CATEGORIES, defaultCategoryId, monthRange } from "../src/data/repo";
import { clearCookie, parseCookies, serializeCookie } from "../src/lib/cookies";
import { pkceChallenge } from "../src/lib/crypto";
import { parseReceiptImageKey, receiptImageKey } from "../src/receipts/keys";
import { splitStatements } from "../scripts/sql";

const USER = "11111111-1111-4111-8111-111111111111";
const RECEIPT = "33333333-3333-4333-8333-333333333333";

describe("cookies", () => {
  it("parses and serializes", () => {
    expect(parseCookies("a=1; b=x%20y; a=2")).toEqual({ a: "1", b: "x y" });
    expect(serializeCookie("__Host-s", "v", { maxAgeSeconds: 60 })).toBe(
      "__Host-s=v; Path=/; Max-Age=60; HttpOnly; Secure; SameSite=Lax",
    );
    expect(clearCookie("__Host-s")).toContain("Max-Age=0");
  });
});

describe("crypto", () => {
  it("computes the RFC 7636 example PKCE challenge", () => {
    expect(pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe(
      "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
    );
  });
});

describe("receipt keys", () => {
  it("round-trips and rejects anything else", () => {
    const key = receiptImageKey(USER, RECEIPT, "image/png");
    expect(key).toBe(`receipts/${USER}/${RECEIPT}.png`);
    expect(parseReceiptImageKey(key)).toEqual({ userId: USER, receiptId: RECEIPT });
    expect(parseReceiptImageKey(`receipts/${USER}/../${RECEIPT}.png`)).toBeNull();
    expect(() => receiptImageKey("../evil", RECEIPT, "image/png")).toThrow();
  });
});

describe("default categories", () => {
  it("get stable, distinct, UUID-shaped ids per user so concurrent seeding cannot duplicate them", () => {
    const ids = DEFAULT_CATEGORIES.map((c) => defaultCategoryId("user-a", c.name));
    expect(new Set(ids).size).toBe(DEFAULT_CATEGORIES.length);
    expect(ids).toEqual(DEFAULT_CATEGORIES.map((c) => defaultCategoryId("user-a", c.name)));
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(defaultCategoryId("user-b", "Groceries")).not.toBe(defaultCategoryId("user-a", "Groceries"));
  });
});

describe("monthRange", () => {
  it("handles year boundaries and rejects bad input", () => {
    expect(monthRange("2026-12")).toEqual(["2026-12-01", "2027-01-01"]);
    expect(monthRange("2026-01")).toEqual(["2026-01-01", "2026-02-01"]);
    expect(() => monthRange("2026-13")).toThrow();
  });
});

describe("migrations follow Aurora DSQL rules", () => {
  const dir = path.join(__dirname, "..", "migrations");
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql"));

  it("has migrations", () => expect(files.length).toBeGreaterThan(0));

  for (const file of files) {
    const statements = splitStatements(readFileSync(path.join(dir, file), "utf8"));
    it(`${file}: idempotent DDL without unsupported features`, () => {
      for (const sql of statements) {
        expect(sql).not.toMatch(/\bREFERENCES\b|\bFOREIGN KEY\b|\bSERIAL\b|\bSEQUENCE\b|\bTRIGGER\b|\bJSONB?\b/i);
        if (/^CREATE\s+(UNIQUE\s+)?INDEX/i.test(sql)) expect(sql).toMatch(/INDEX ASYNC/i);
        if (/^CREATE\s/i.test(sql)) expect(sql).toMatch(/IF NOT EXISTS/i);
      }
    });
  }
});
