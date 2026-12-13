import { SUBSCRIPTION_LIMITS } from "./constants";
import { SubscriptionError } from "./errors";
import { assertSafeSubscriptionUrl } from "./safeUrl";

async function cancelWithLimit(cancelOperation, timeoutMs = 100) {
  if (typeof cancelOperation !== "function") return;
  let timer;
  try {
    await Promise.race([
      Promise.resolve().then(cancelOperation),
      new Promise((resolve) => { timer = setTimeout(resolve, timeoutMs); }),
    ]);
  } catch {
    // The original response error is more useful than a cancellation failure.
  } finally {
    clearTimeout(timer);
  }
}

function discardResponseBody(response, timeoutMs = 100) {
  return cancelWithLimit(() => response.body?.cancel?.(), timeoutMs);
}

export async function fetchSubscriptionResource(input, options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const lookup = options.lookup;
  let currentUrl = input;
  const visited = new Set();

  for (let redirectCount = 0; redirectCount <= SUBSCRIPTION_LIMITS.maxRedirects; redirectCount += 1) {
    const controller = new AbortController();
    let timedOut = false;
    let rejectOnTimeout;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
      rejectOnTimeout(new SubscriptionError("TIMEOUT", "订阅请求或内容读取超时", { status: 504, retryable: true }));
    }, options.timeoutMs ?? SUBSCRIPTION_LIMITS.requestTimeoutMs);
    const timeoutPromise = new Promise((resolve, reject) => {
      rejectOnTimeout = reject;
    });

    let url;
    try {
      url = await assertSafeSubscriptionUrl(currentUrl, {
        lookup,
        signal: controller.signal,
        timeoutPromise,
      });
    } finally {
      if (!url) clearTimeout(timeout);
    }
    if (visited.has(url.toString())) {
      clearTimeout(timeout);
      throw new SubscriptionError("REDIRECT_LOOP", "订阅地址存在重定向循环", { status: 400 });
    }
    visited.add(url.toString());

    let response;
    try {
      response = await Promise.race([fetchImpl(url, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          Accept: "application/json, text/plain;q=0.8",
          "User-Agent": "NextTV-Subscription/1.0",
        },
      }), timeoutPromise]);
    } catch (error) {
      clearTimeout(timeout);
      if (error instanceof SubscriptionError) throw error;
      if (timedOut || error?.name === "AbortError") {
        throw new SubscriptionError("TIMEOUT", "订阅请求超时", { status: 504, retryable: true });
      }
      throw new SubscriptionError("FETCH_FAILED", "无法访问订阅地址", { status: 502, retryable: true, cause: error });
    }

    try {
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get("location");
        if (!location) {
          await discardResponseBody(response);
          throw new SubscriptionError("INVALID_REDIRECT", "订阅重定向缺少目标地址", { status: 400 });
        }
        await discardResponseBody(response);
        try {
          currentUrl = new URL(location, url).toString();
        } catch {
          throw new SubscriptionError("INVALID_REDIRECT", "订阅重定向目标无效", { status: 400 });
        }
        continue;
      }

      if (response.status === 429 || response.status >= 500) {
        await discardResponseBody(response);
        throw new SubscriptionError("UPSTREAM_RETRYABLE", `订阅服务暂时不可用（HTTP ${response.status}）`, {
          status: response.status === 429 ? 429 : 502,
          retryable: true,
        });
      }
      if (!response.ok) {
        await discardResponseBody(response);
        throw new SubscriptionError("UPSTREAM_REJECTED", `订阅地址返回 HTTP ${response.status}`, { status: 422 });
      }

      const contentLength = Number(response.headers.get("content-length") || 0);
      if (contentLength > SUBSCRIPTION_LIMITS.maxResponseBytes) {
        await discardResponseBody(response);
        throw new SubscriptionError("RESPONSE_TOO_LARGE", "订阅内容超过 512 KiB 限制", { status: 413 });
      }

      let text;
      if (!response.body) {
        text = await response.text();
        if (new TextEncoder().encode(text).byteLength > SUBSCRIPTION_LIMITS.maxResponseBytes) {
          await discardResponseBody(response);
          throw new SubscriptionError("RESPONSE_TOO_LARGE", "订阅内容超过 512 KiB 限制", { status: 413 });
        }
      } else {
        const reader = response.body.getReader();
        const chunks = [];
        let total = 0;
        try {
          while (true) {
            const { done, value } = await Promise.race([reader.read(), timeoutPromise]);
            if (done) break;
            total += value.byteLength;
            if (total > SUBSCRIPTION_LIMITS.maxResponseBytes) {
              await cancelWithLimit(() => reader.cancel());
              throw new SubscriptionError("RESPONSE_TOO_LARGE", "订阅内容超过 512 KiB 限制", { status: 413 });
            }
            chunks.push(value);
          }
        } catch (error) {
          void reader.cancel?.().catch?.(() => {});
          if (error instanceof SubscriptionError) throw error;
          if (timedOut || error?.name === "AbortError") {
            throw new SubscriptionError("TIMEOUT", "订阅内容读取超时", { status: 504, retryable: true });
          }
          throw new SubscriptionError("RESPONSE_READ_FAILED", "读取订阅内容失败", {
            status: 502,
            retryable: true,
            cause: error,
          });
        } finally {
          reader.releaseLock?.();
        }
        const merged = new Uint8Array(total);
        let offset = 0;
        for (const chunk of chunks) {
          merged.set(chunk, offset);
          offset += chunk.byteLength;
        }
        text = new TextDecoder().decode(merged);
      }

      return { text, etag: response.headers.get("etag") };
    } finally {
      clearTimeout(timeout);
    }
  }

  throw new SubscriptionError("TOO_MANY_REDIRECTS", "订阅重定向次数过多", { status: 400 });
}
