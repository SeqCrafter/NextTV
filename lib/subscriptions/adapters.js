import { SUBSCRIPTION_LIMITS } from "./constants";
import { normalizeSourceUrl, normalizeText, createStableKey } from "./normalize";

export function toSource(item) {
  if (typeof item === "string") {
    const url = normalizeSourceUrl(item);
    if (!url) return null;
    return {
      name: new URL(url).hostname,
      url,
      key: createStableKey(url),
      enabled: true,
      type: "video",
    };
  }
  if (!item || typeof item !== "object" || Array.isArray(item)) return null;
  if (item.type === "live") return null;

  const rawUrl = item.url ?? item.api ?? item.apiUrl ?? item.baseUrl;
  const url = normalizeSourceUrl(rawUrl);
  if (!url) return null;
  const name = normalizeText(
    item.name ?? item.title ?? item.siteName,
    SUBSCRIPTION_LIMITS.maxSourceNameLength,
    new URL(url).hostname,
  );
  const key = normalizeText(
    item.key ?? item.id,
    SUBSCRIPTION_LIMITS.maxKeyLength,
    createStableKey(url),
  ) || createStableKey(url);
  const enabled = item.enabled !== false && item.disabled !== true && item.status !== 0;
  const type = "video";

  return {
    name,
    url,
    key,
    enabled,
    type: "video",
  };
}

function fromArray(value) {
  if (!Array.isArray(value)) return null;
  return value.map((item) => toSource(item)).filter(Boolean);
}

function fromApiSite(apiSite) {
  if (!apiSite || typeof apiSite !== "object" || Array.isArray(apiSite)) return null;
  return Object.entries(apiSite).map(([key, item]) => {
    if (!item || typeof item !== "object") return null;
    return toSource({ ...item, key: item.key ?? key });
  }).filter(Boolean);
}

const adapters = new Map();

export function registerSubscriptionAdapter(name, adapter) {
  const normalizedName = normalizeText(name, 40);
  if (!normalizedName) throw new TypeError("适配器名称不能为空");
  if (typeof adapter !== "function") throw new TypeError("适配器必须是函数");
  if (adapters.has(normalizedName)) throw new Error(`适配器已存在: ${normalizedName}`);
  adapters.set(normalizedName, adapter);
  return () => adapters.delete(normalizedName);
}

export function getSubscriptionAdapters() {
  return [...adapters.entries()];
}

registerSubscriptionAdapter("libretv", (data) => {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  if (data.sources === undefined) return null;
  return fromArray(data.sources);
});

registerSubscriptionAdapter("nexttv", (data) => {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  if (data.videoSources === undefined) return null;
  return fromArray(data.videoSources);
});

registerSubscriptionAdapter("decotv", (data) => {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  if (data.api_site === undefined) return null;
  return fromApiSite(data.api_site);
});

registerSubscriptionAdapter("array", (data) => fromArray(data));

export function adaptSubscriptionData(data) {
  for (const [name, adapt] of adapters) {
    const sources = adapt(data);
    if (sources) return { format: name, sources };
  }
  return null;
}
