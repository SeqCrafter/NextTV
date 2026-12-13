import { describe, expect, mock, test } from "bun:test";
import { fetchSubscriptionResource } from "./fetchResource";

const lookup = async () => [{ address: "93.184.216.34", family: 4 }];
const json = JSON.stringify({ sources: [{ name: "One", url: "https://one.example/api" }] });

function response(body, init = {}) {
  return new Response(body, { status: 200, headers: { "Content-Length": String(Buffer.byteLength(body)) }, ...init });
}

describe("fetchSubscriptionResource", () => {
  test("returns limited text from a successful response", async () => {
    const fetchImpl = mock(async () => response(json));
    const result = await fetchSubscriptionResource("https://public.example/config", { fetchImpl, lookup });
    expect(result.text).toBe(json);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  test("validates every redirect target manually", async () => {
    const fetchImpl = mock(async (url) => {
      if (url.hostname === "public.example") {
        return new Response(null, { status: 302, headers: { location: "http://127.0.0.1/admin" } });
      }
      return response(json);
    });
    await expect(fetchSubscriptionResource("https://public.example/config", { fetchImpl, lookup })).rejects.toThrow("内网");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  test("rejects retryable upstream errors and cancels their bodies", async () => {
    let cancelled = 0;
    const fetchImpl = mock(async () => new Response(new ReadableStream({
      cancel() { cancelled += 1; },
    }), { status: 503 }));
    await expect(fetchSubscriptionResource("https://public.example/config", { fetchImpl, lookup })).rejects.toMatchObject({ retryable: true });
    expect(cancelled).toBe(1);
  });

  test("cancels response bodies on deterministic rejection and oversized headers", async () => {
    let cancelled = 0;
    const fetchImpl = mock(async () => new Response(new ReadableStream({
      cancel() { cancelled += 1; },
    }), { status: 403 }));
    await expect(fetchSubscriptionResource("https://public.example/config", { fetchImpl, lookup })).rejects.toMatchObject({ code: "UPSTREAM_REJECTED" });

    const large = "x".repeat(1024);
    const oversized = mock(async () => response(large, { headers: { "Content-Length": String(512 * 1024 + 1) } }));
    await expect(fetchSubscriptionResource("https://public.example/config", { fetchImpl: oversized, lookup })).rejects.toMatchObject({ code: "RESPONSE_TOO_LARGE" });
    expect(cancelled).toBe(1);
  });

  test("does not wait forever for response cancellation", async () => {
    const fetchImpl = mock(async () => new Response({
      cancel() { return new Promise(() => {}); },
    }, { status: 503 }));
    const started = Date.now();
    await expect(fetchSubscriptionResource("https://public.example/config", { fetchImpl, lookup }))
      .rejects.toMatchObject({ code: "UPSTREAM_RETRYABLE" });
    expect(Date.now() - started).toBeLessThan(1000);
  });

  test("keeps the timeout active while reading the response body", async () => {
    const fetchImpl = mock(async () => new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("{"));
      },
    }), { status: 200 }));
    await expect(fetchSubscriptionResource("https://public.example/config", {
      fetchImpl,
      lookup,
      timeoutMs: 5,
    })).rejects.toMatchObject({ code: "TIMEOUT", retryable: true });
  });

  test("bounds DNS resolution by the same timeout", async () => {
    const neverLookup = () => new Promise(() => {});
    await expect(fetchSubscriptionResource("https://slow-dns.example/config", {
      fetchImpl: mock(async () => response(json)),
      lookup: neverLookup,
      timeoutMs: 5,
    })).rejects.toMatchObject({ code: "TIMEOUT" });
  });

  test("returns size overflow even when cancelling the open stream never settles", async () => {
    const large = new Uint8Array(512 * 1024 + 1);
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(large);
      },
      cancel() {
        return new Promise(() => {});
      },
    });
    const fetchImpl = mock(async () => new Response(stream, { status: 200, headers: { "Content-Length": "0" } }));
    const started = Date.now();
    await expect(fetchSubscriptionResource("https://public.example/config", {
      fetchImpl,
      lookup,
      timeoutMs: 20,
    })).rejects.toMatchObject({ code: "RESPONSE_TOO_LARGE" });
    expect(Date.now() - started).toBeLessThan(1000);
  });

  test("rejects responses over the size limit while streaming", async () => {
    const large = "x".repeat(512 * 1024 + 1);
    const fetchImpl = mock(async () => response(large, { headers: { "Content-Length": "0" } }));
    await expect(fetchSubscriptionResource("https://public.example/config", { fetchImpl, lookup })).rejects.toThrow("512 KiB");
  });
});
