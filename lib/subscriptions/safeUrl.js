import { lookup as defaultLookup } from "node:dns/promises";
import { isIP } from "node:net";
import { SubscriptionError } from "./errors";
import { normalizeHttpUrl } from "./normalize";

function ipv4ToInt(address) {
  return address.split(".").reduce((value, part) => value * 256 + Number(part), 0) >>> 0;
}

function inIpv4Range(address, network, prefix) {
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return (ipv4ToInt(address) & mask) === (ipv4ToInt(network) & mask);
}

export function isPrivateIpv4(address) {
  if (isIP(address) !== 4) return false;
  return [
    ["0.0.0.0", 8],
    ["10.0.0.0", 8],
    ["100.64.0.0", 10],
    ["127.0.0.0", 8],
    ["169.254.0.0", 16],
    ["172.16.0.0", 12],
    ["192.0.0.0", 24],
    ["192.0.2.0", 24],
    ["192.168.0.0", 16],
    ["198.18.0.0", 15],
    ["198.51.100.0", 24],
    ["203.0.113.0", 24],
    ["224.0.0.0", 4],
    ["240.0.0.0", 4],
  ].some(([network, prefix]) => inIpv4Range(address, network, prefix));
}

function parseIpv6(address) {
  let value = address.toLowerCase().split("%")[0];
  if (isIP(value) !== 6) return null;

  if (value.includes(".")) {
    const lastColon = value.lastIndexOf(":");
    const ipv4 = value.slice(lastColon + 1);
    if (isIP(ipv4) !== 4) return null;
    const integer = ipv4ToInt(ipv4);
    value = `${value.slice(0, lastColon + 1)}${(integer >>> 16).toString(16)}:${(integer & 0xffff).toString(16)}`;
  }

  const halves = value.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  if (halves.length === 1 && head.length !== 8) return null;
  const missing = 8 - head.length - tail.length;
  if (halves.length === 2 && missing < 1) return null;
  const words = [...head, ...Array(Math.max(0, missing)).fill("0"), ...tail];
  if (words.length !== 8 || words.some((word) => !/^[0-9a-f]{1,4}$/.test(word))) return null;
  return words.reduce((result, word) => (result << 16n) | BigInt(parseInt(word, 16)), 0n);
}

function inIpv6Range(address, network, prefix) {
  const value = parseIpv6(address);
  const base = parseIpv6(network);
  if (value === null || base === null) return false;
  const shift = BigInt(128 - prefix);
  return (value >> shift) === (base >> shift);
}

export function isPrivateIpv6(address) {
  if (isIP(address) !== 6) return false;
  if ([
    ["::", 128],
    ["::1", 128],
    ["::ffff:0:0", 96],
    ["::127.0.0.1", 128],
    ["::", 96],
    ["fec0::", 10],
    ["64:ff9b::", 96],
    ["64:ff9b:1::", 48],
    ["100::", 64],
    ["2001::", 32],
    ["2001:2::", 48],
    ["2001:10::", 28],
    ["2001:db8::", 32],
    ["2001:20::", 28],
    ["2002::", 16],
    ["fc00::", 7],
    ["fe80::", 10],
    ["ff00::", 8],
  ].some(([network, prefix]) => inIpv6Range(address, network, prefix))) {
    return true;
  }

  const mapped = parseIpv6(address);
  const mappedPrefix = parseIpv6("::ffff:0:0");
  if (mapped !== null && mappedPrefix !== null && (mapped >> 32n) === (mappedPrefix >> 32n)) {
    const last = Number(mapped & 0xffffffffn) >>> 0;
    const ipv4 = [last >>> 24, (last >>> 16) & 255, (last >>> 8) & 255, last & 255].join(".");
    return isPrivateIpv4(ipv4);
  }
  return false;
}

export function isBlockedIp(address) {
  const version = isIP(address);
  if (version === 4) return isPrivateIpv4(address);
  if (version === 6) return isPrivateIpv6(address);
  return true;
}

export async function assertSafeSubscriptionUrl(value, options = {}) {
  const url = new URL(normalizeHttpUrl(value, "订阅地址"));
  if (url.username || url.password) {
    throw new SubscriptionError("INVALID_URL", "订阅地址不能包含用户名或密码");
  }
  const hostname = url.hostname.startsWith("[") && url.hostname.endsWith("]")
    ? url.hostname.slice(1, -1)
    : url.hostname;

  if (isIP(hostname)) {
    if (isBlockedIp(hostname)) {
      throw new SubscriptionError("BLOCKED_HOST", "不允许访问内网或保留地址", { status: 400 });
    }
    return url;
  }
  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local")) {
    throw new SubscriptionError("BLOCKED_HOST", "不允许访问本地主机", { status: 400 });
  }

  const lookup = options.lookup ?? defaultLookup;
  let addresses;
  try {
    const lookupPromise = Promise.resolve().then(() => lookup(hostname, {
      all: true,
      verbatim: true,
      signal: options.signal,
    }));
    addresses = options.timeoutPromise
      ? await Promise.race([lookupPromise, options.timeoutPromise])
      : await lookupPromise;
  } catch (error) {
    if (error instanceof SubscriptionError) throw error;
    const transientCodes = new Set(["EAI_AGAIN", "EAI_FAIL", "EAI_MEMORY", "ETIMEDOUT", "ECONNRESET"]);
    throw new SubscriptionError("DNS_FAILED", "无法解析订阅域名", {
      status: transientCodes.has(error?.code) ? 503 : 400,
      retryable: transientCodes.has(error?.code),
      cause: error,
    });
  }
  if (!Array.isArray(addresses) || addresses.length === 0 || addresses.some(({ address }) => isBlockedIp(address))) {
    throw new SubscriptionError("BLOCKED_HOST", "订阅域名解析到不允许的地址", { status: 400 });
  }
  return url;
}
