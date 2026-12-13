import { adaptSubscriptionData, toSource } from "./adapters";
import { SUBSCRIPTION_LIMITS } from "./constants";
import { SubscriptionError } from "./errors";
import { createStableKey, normalizeText } from "./normalize";

export function parseSubscriptionConfig(input) {
  let data = input;
  if (typeof input === "string") {
    try {
      data = JSON.parse(input);
    } catch {
      throw new SubscriptionError("INVALID_JSON", "订阅内容不是有效的 JSON");
    }
  }

  const adapted = adaptSubscriptionData(data);
  if (!adapted) {
    throw new SubscriptionError(
      "UNSUPPORTED_FORMAT",
      "未识别的订阅格式，需要 sources、videoSources、api_site 或源数组",
    );
  }

  const seenUrls = new Set();
  const seenKeys = new Set();
  const sources = [];
  for (const adaptedSource of adapted.sources) {
    const source = toSource(adaptedSource);
    if (!source?.url || seenUrls.has(source.url)) continue;
    seenUrls.add(source.url);
    let key = source.key;
    if (seenKeys.has(key)) key = createStableKey(source.url);
    let suffix = 2;
    const baseKey = key;
    while (seenKeys.has(key)) {
      const suffixText = `-${suffix}`;
      const prefix = baseKey.slice(0, SUBSCRIPTION_LIMITS.maxKeyLength - suffixText.length);
      key = `${prefix}${suffixText}`;
      suffix += 1;
    }
    seenKeys.add(key);
    sources.push({ ...source, key });
    if (sources.length >= SUBSCRIPTION_LIMITS.maxSources) break;
  }

  if (!sources.length) {
    throw new SubscriptionError("EMPTY_SOURCES", "订阅中没有可用的 HTTP(S) 视频源");
  }

  const name = normalizeText(
    data?.name ?? data?.site_name ?? data?.title,
    SUBSCRIPTION_LIMITS.maxNameLength,
  );

  return {
    name,
    format: adapted.format,
    sources,
    sourceCount: sources.length,
  };
}
