import { SUBSCRIPTION_LIMITS } from "./constants";
import { SubscriptionError } from "./errors";

export function normalizeHttpUrl(value, field = "订阅地址") {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) {
    throw new SubscriptionError("INVALID_URL", `请输入${field}`);
  }
  if (raw.length > SUBSCRIPTION_LIMITS.maxUrlLength) {
    throw new SubscriptionError("INVALID_URL", `${field}过长`);
  }

  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new SubscriptionError("INVALID_URL", `${field}格式不正确`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new SubscriptionError("INVALID_URL", `${field}仅支持 HTTP(S)`);
  }
  if (!url.hostname) {
    throw new SubscriptionError("INVALID_URL", `${field}缺少主机名`);
  }

  url.hash = "";
  url.hostname = url.hostname.toLowerCase();
  if ((url.protocol === "http:" && url.port === "80") || (url.protocol === "https:" && url.port === "443")) {
    url.port = "";
  }
  if (url.pathname === "") url.pathname = "/";
  if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "") || "/";
  url.searchParams.sort();
  return url.toString();
}

export function normalizeSourceUrl(value) {
  try {
    return normalizeHttpUrl(value, "数据源地址");
  } catch {
    return null;
  }
}

export function normalizeText(value, maxLength, fallback = "") {
  if (typeof value !== "string" && typeof value !== "number") return fallback;
  return String(value).trim().slice(0, maxLength) || fallback;
}

export function createStableKey(value) {
  return `url:${value}`;
}

export function normalizeSubscriptionInput(input = {}) {
  const url = normalizeHttpUrl(input.url);
  const name = normalizeText(input.name, SUBSCRIPTION_LIMITS.maxNameLength);
  return { url, name };
}

export function sameSubscriptionUrl(left, right) {
  try {
    return normalizeHttpUrl(left) === normalizeHttpUrl(right);
  } catch {
    return false;
  }
}
