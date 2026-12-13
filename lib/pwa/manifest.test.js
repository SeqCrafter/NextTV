import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();

describe("PWA web app manifest", () => {
  test("contains installability fields and valid icon declarations", async () => {
    const manifest = JSON.parse(await readFile(path.join(root, "public/manifest.json"), "utf8"));

    expect(manifest.name).toBe("NextTV - 影视无限");
    expect(manifest.short_name).toBe("NextTV");
    expect(manifest.start_url).toBe("/");
    expect(manifest.scope).toBe("/");
    expect(manifest.display).toBe("standalone");
    expect(manifest.background_color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(manifest.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);

    const sizes = new Set();
    for (const icon of manifest.icons) {
      expect(icon.src).toMatch(/^\/icons\/.+\.png$/);
      expect(icon.type).toBe("image/png");
      expect(["any", "maskable"].includes(icon.purpose)).toBe(true);
      sizes.add(icon.sizes);
      const buffer = await readFile(path.join(root, "public", icon.src));
      expect(buffer.subarray(1, 4).toString()).toBe("PNG");
      expect(buffer.readUInt32BE(16)).toBe(Number(icon.sizes.split("x")[0]));
      expect(buffer.readUInt32BE(20)).toBe(Number(icon.sizes.split("x")[1]));
    }

    expect(sizes.has("192x192")).toBe(true);
    expect(sizes.has("512x512")).toBe(true);
    expect(manifest.icons.some((icon) => icon.purpose === "maskable")).toBe(true);
  });

  test("provides offline fallback and Apple touch icon", async () => {
    const offline = await readFile(path.join(root, "public/offline.html"), "utf8");
    expect(offline).toContain("当前无法连接网络");
    expect(offline).toContain("/icons/icon-192.png");
    expect(offline).toContain("window.location.reload()");

    const appleIcon = await readFile(path.join(root, "public/apple-touch-icon.png"));
    expect(appleIcon.readUInt32BE(16)).toBe(180);
    expect(appleIcon.readUInt32BE(20)).toBe(180);
  });
});
