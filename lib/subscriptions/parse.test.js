import { describe, expect, test } from "bun:test";
import { registerSubscriptionAdapter } from "./adapters";
import { normalizeHttpUrl } from "./normalize";
import { parseSubscriptionConfig } from "./parse";

describe("normalizeHttpUrl", () => {
  test("normalizes equivalent subscription URLs", () => {
    const first = normalizeHttpUrl("HTTPS://Example.COM:443/config?b=2&a=1#section");
    const second = normalizeHttpUrl("https://example.com/config/?a=1&b=2");
    expect(first).toBe(second);
    expect(normalizeHttpUrl("https://example.com/config///?b=2&a=1")).toBe(second);
  });

  test("adds a root path and removes default http port", () => {
    expect(normalizeHttpUrl("http://example.com:80")).toBe("http://example.com/");
  });

  test.each(["", "not a url", "ftp://example.com/config", "file:///tmp/config"]) (
    "rejects invalid URL %p",
    (value) => {
      expect(() => normalizeHttpUrl(value)).toThrow();
    },
  );
});

describe("parseSubscriptionConfig", () => {
  test("parses LibreTV sources and keeps source metadata", () => {
    const result = parseSubscriptionConfig({
      name: "  My sources  ",
      sources: [{ name: "CMS", url: "https://cms.example/api.php", enabled: true }],
      liveSources: [{ name: "Live", url: "https://live.example/list.m3u" }],
    });
    expect(result.name).toBe("My sources");
    expect(result.format).toBe("libretv");
    expect(result.sourceCount).toBe(1);
    expect(result.sources[0]).toMatchObject({
      name: "CMS",
      url: "https://cms.example/api.php",
      type: "video",
      enabled: true,
    });
  });

  test("parses a top-level source array and string URLs", () => {
    const result = parseSubscriptionConfig(["https://one.example/api", { url: "https://two.example/api", name: "Two" }]);
    expect(result.format).toBe("array");
    expect(result.sources.map((source) => source.name)).toEqual(["one.example", "Two"]);
  });

  test("parses DecoTV api_site key-value configuration", () => {
    const result = parseSubscriptionConfig({
      api_site: {
        cms_one: { name: "One", api: "https://one.example/api.php" },
        cms_two: { key: "ignored", name: "Two", api: "https://two.example/api.php", disabled: true },
      },
    });
    expect(result.format).toBe("decotv");
    expect(result.sources).toHaveLength(2);
    expect(result.sources[0].key).toBe("cms_one");
    expect(result.sources[1].enabled).toBe(false);
  });

  test("parses NextTV videoSources export", () => {
    const result = parseSubscriptionConfig({
      videoSources: [{ id: "1", key: "one", name: "One", url: "https://one.example/api", type: "video" }],
    });
    expect(result.format).toBe("nexttv");
    expect(result.sources[0].key).toBe("one");
  });

  test("deduplicates normalized URLs and skips invalid or live entries", () => {
    const result = parseSubscriptionConfig({
      sources: [
        { name: "One", url: "https://EXAMPLE.com:443/api?b=2&a=1" },
        { name: "Duplicate", url: "https://example.com/api?a=1&b=2#hash" },
        { name: "Bad", url: "javascript:alert(1)" },
        { name: "Live", url: "https://live.example/a.m3u8", type: "live" },
        null,
      ],
    });
    expect(result.sources).toHaveLength(1);
    expect(result.sources[0].name).toBe("One");
  });

  test("keeps stable URL-derived keys and disambiguates duplicate explicit keys", () => {
    const first = parseSubscriptionConfig({ sources: [
      { name: "One", url: "https://one.example/api" },
      { name: "Two", url: "https://two.example/api" },
    ] });
    const reordered = parseSubscriptionConfig({ sources: [first.sources[1], first.sources[0]] });
    expect(reordered.sources.find((source) => source.url === first.sources[0].url).key)
      .toBe(first.sources[0].key);

    const duplicates = parseSubscriptionConfig({ sources: [
      { name: "One", key: "same", url: "https://one.example/api" },
      { name: "Two", key: "same", url: "https://two.example/api" },
    ] });
    expect(new Set(duplicates.sources.map((source) => source.key)).size).toBe(2);
  });

  test("keeps suffixed duplicate keys within the 128 character limit", () => {
    const longKey = "k".repeat(128);
    const result = parseSubscriptionConfig({ sources: [
      { name: "One", key: longKey, url: "https://one.example/api" },
      { name: "Two", key: longKey, url: "https://two.example/api" },
      { name: "Three", key: longKey, url: "https://three.example/api" },
    ] });
    expect(result.sources.every((source) => source.key.length <= 128)).toBe(true);
    expect(new Set(result.sources.map((source) => source.key)).size).toBe(3);
  });

  test("limits a subscription to 100 valid sources", () => {
    const sources = Array.from({ length: 130 }, (_, index) => ({
      name: `Source ${index}`,
      url: `https://example.com/api/${index}`,
    }));
    expect(parseSubscriptionConfig({ sources }).sources).toHaveLength(100);
  });

  test("rejects malformed JSON, unsupported data and empty valid sources", () => {
    expect(() => parseSubscriptionConfig("{bad")).toThrow("有效的 JSON");
    expect(() => parseSubscriptionConfig({ hello: "world" })).toThrow("未识别");
    expect(() => parseSubscriptionConfig({ sources: [{ url: "ftp://invalid" }] })).toThrow("没有可用");
  });

  test("normalizes and filters results from custom adapters in the common parser", () => {
    const unregister = registerSubscriptionAdapter("custom-unsafe-test", () => [
      { name: "Safe", url: "HTTPS://EXAMPLE.COM:443/api" },
      { name: "Script", url: "javascript:alert(1)" },
      { name: "Live", url: "https://live.example/a.m3u8", type: "live" },
      null,
    ]);
    try {
      const result = parseSubscriptionConfig({ customUnsafe: true });
      expect(result.sources).toHaveLength(1);
      expect(result.sources[0].url).toBe("https://example.com/api");
      expect(result.sources[0].type).toBe("video");
    } finally {
      unregister();
    }
  });

  test("supports an additional format adapter without changing built-ins", () => {
    const unregister = registerSubscriptionAdapter("custom-test", (data) => {
      if (data?.custom !== true) return null;
      return [{ name: "Custom", url: "https://custom.example/api" }];
    });
    try {
      const result = parseSubscriptionConfig({ custom: true });
      expect(result.format).toBe("custom-test");
      expect(result.sourceCount).toBe(1);
      expect(() => registerSubscriptionAdapter("custom-test", () => [])).toThrow("已存在");
    } finally {
      unregister();
    }
  });
});
