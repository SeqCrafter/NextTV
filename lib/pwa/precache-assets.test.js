import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PWA_PUBLIC_PRE_CACHE, createPublicPrecacheEntries } from "./precache-assets";

describe("public precache entries", () => {
  test("uses existing files and content-hash revisions", async () => {
    const entries = await createPublicPrecacheEntries();
    expect(entries).toHaveLength(PWA_PUBLIC_PRE_CACHE.length);

    for (const entry of entries) {
      expect(entry.url).toMatch(/^\//);
      expect(entry.revision).toMatch(/^[a-f0-9]{64}$/);
      const content = await readFile(path.join(process.cwd(), "public", entry.url.slice(1)));
      expect(entry.revision).toBe(createHash("sha256").update(content).digest("hex"));
    }

    expect(new Set(entries.map((entry) => entry.url)).size).toBe(entries.length);
    expect(entries.map((entry) => entry.url)).toContain("/offline.html");
    expect(entries.map((entry) => entry.url)).toContain("/icons/icon-512.png");
  });
});
