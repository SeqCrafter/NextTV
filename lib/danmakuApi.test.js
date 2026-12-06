import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import { createDanmakuLoader, createDanmakuLoaderDirect } from "./danmakuApi";

const originalFetch = globalThis.fetch;
const sources = [{ enabled: true, url: "https://example.test" }];

beforeEach(() => {
  spyOn(console, "log").mockImplementation(() => {});
  spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  mock.restore();
});

for (const [name, createLoader] of [
  ["普通播放", () => createDanmakuLoader(sources, "123", "第1集", 0, false)],
  ["直链播放", () => createDanmakuLoaderDirect(sources, "456")],
]) {
  describe(`${name}弹幕加载`, () => {
    test("成功请求返回弹幕列表", async () => {
      const danmuku = [{ text: "测试弹幕", time: 1 }];
      globalThis.fetch = mock(() => Promise.resolve(new Response(JSON.stringify({ danmuku }))));
      expect(await createLoader()()).toEqual(danmuku);
    });

    test("空弹幕列表保留为空，由播放器事件提示失败", async () => {
      globalThis.fetch = mock(() => Promise.resolve(new Response(JSON.stringify({ danmuku: [] }))));
      expect(await createLoader()()).toEqual([]);
    });

    test("HTTP 错误拒绝加载而不是返回空数组", async () => {
      globalThis.fetch = mock(() => Promise.resolve(new Response("", { status: 500 })));
      await expect(createLoader()()).rejects.toThrow("HTTP error! status: 500");
    });

    test("网络错误拒绝加载而不是返回空数组", async () => {
      const error = new Error("网络连接失败");
      globalThis.fetch = mock(() => Promise.reject(error));
      await expect(createLoader()()).rejects.toBe(error);
    });

    test("JSON 解析失败拒绝加载", async () => {
      globalThis.fetch = mock(() => Promise.resolve(new Response("invalid json")));
      await expect(createLoader()()).rejects.toThrow();
    });
  });
}

test("缺少豆瓣 ID 时拒绝自动加载，以便提示手动设置", async () => {
  globalThis.fetch = mock();
  await expect(createDanmakuLoader(sources, null, "第1集", 0, false)()).rejects.toThrow("缺少弹幕加载参数");
  expect(globalThis.fetch).not.toHaveBeenCalled();
});
