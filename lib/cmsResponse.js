/**
 * 在 JSON 解析前将数字 vod_id 转为字符串，避免长整数影片 ID 丢失精度。
 * 同时匹配完整 JSON 字符串，避免误改简介等文本中的类似内容。
 */
export function parseCmsResponse(text) {
  const normalized = text.replace(
    /("(?:\\.|[^"\\])*")(\s*:\s*)(-?(?:0|[1-9]\d*))(?=\s*[,}])|"(?:\\.|[^"\\])*"/g,
    (match, key, separator, id) => {
      if (key && JSON.parse(key) === "vod_id") {
        return `${key}${separator}"${id}"`;
      }
      return match;
    },
  );

  return JSON.parse(normalized);
}
