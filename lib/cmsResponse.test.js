import { describe, expect, test } from "bun:test";
import { parseCmsResponse } from "./cmsResponse";

describe("CMS 影片 ID 解析", () => {
  test("在精度丢失前将所有数字影片 ID 转为字符串", () => {
    const data = parseCmsResponse(`{
      "code": 1,
      "total": 3,
      "list": [
        {"vod_id": 629659042301607941},
        {"vod_id": 7},
        {"vod_id": 0}
      ]
    }`);

    expect(data.list.map((item) => item.vod_id)).toEqual([
      "629659042301607941", "7", "0",
    ]);
    expect(data.code).toBe(1);
    expect(data.total).toBe(3);
    expect(JSON.parse(JSON.stringify(data)).list[0].vod_id).toBe("629659042301607941");
  });

  test("保留原本的字符串 ID、其他字段和文本内容", () => {
    const content = '简介含有 "vod_id": 629659042301607941，以及反斜杠 \\ 和换行\n';
    const expected = {
      list: [{ vod_id: "629659042301607941", vod_content: content }],
      message: '"vod_id": 7',
      nested: { vod_id: "007" },
    };

    expect(parseCmsResponse(JSON.stringify(expected))).toEqual(expected);
  });

  test("兼容空白、嵌套对象、负整数和转义字段名", () => {
    const data = parseCmsResponse('{"list":[{"vod_id" : -123}, {"vod_\\u0069d":9007199254740993}]}');
    expect(data.list.map((item) => item.vod_id)).toEqual(["-123", "9007199254740993"]);
  });

  test("不改变空结果或不含数字影片 ID 的响应", () => {
    expect(parseCmsResponse('{"code":1,"list":[]}')).toEqual({ code: 1, list: [] });
    expect(parseCmsResponse('{"list":[{"vod_id":null}]}')).toEqual({ list: [{ vod_id: null }] });
  });

  test("无效 JSON 仍然报错而不是被转换为有效响应", () => {
    expect(() => parseCmsResponse('{"vod_id":007}')).toThrow(SyntaxError);
    expect(() => parseCmsResponse('<html>上游错误</html>')).toThrow(SyntaxError);
  });
});
