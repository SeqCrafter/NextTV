import { describe, expect, mock, test } from "bun:test";
import { createSubscriptionService } from "./service";

function setup(overrides = {}) {
  const subscriptions = overrides.subscriptions ?? [
    { id: "sub_1", revision: 0, url: "https://config.example/1", enabled: true, snapshot: null },
    { id: "sub_2", revision: 0, url: "https://config.example/2", enabled: true, snapshot: null },
  ];
  const beginCheck = mock(() => true);
  const completeCheck = mock((id) => ({ counts: { added: 1 } }));
  const failCheck = mock(() => true);
  const emit = mock(() => {});
  const sleep = mock(async () => {});
  let active = 0;
  let maxActive = 0;
  const loadConfig = mock(async (subscription) => {
    active += 1;
    maxActive = Math.max(maxActive, active);
    await overrides.delay?.(subscription);
    active -= 1;
    if (overrides.loadConfig) return overrides.loadConfig(subscription);
    return {
      name: "Config",
      sources: [{ name: "One", url: `https://${subscription.id}.example/api`, key: "one", enabled: true, type: "video" }],
    };
  });
  const service = createSubscriptionService({
    findSubscription: (id) => subscriptions.find((item) => item.id === id),
    listSubscriptions: () => subscriptions,
    beginCheck,
    completeCheck,
    failCheck,
    loadConfig,
    emit,
    sleep,
    now: () => 1000,
    ...overrides.serviceOptions,
  });
  return { service, subscriptions, beginCheck, completeCheck, failCheck, emit, sleep, loadConfig, maxActive: () => maxActive };
}

describe("subscription check service", () => {
  test("retries retryable failures up to three attempts and then records error", async () => {
    const error = Object.assign(new Error("server"), { retryable: true });
    const loadConfig = mock(async () => { throw error; });
    const { service, failCheck, emit, sleep } = setup({ loadConfig });
    const result = await service.checkSubscription("sub_1");

    expect(result.result).toBe("error");
    expect(loadConfig).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
    expect(failCheck).toHaveBeenCalledTimes(1);
    expect(emit.mock.calls[0][0].type).toBe("subscription.error");
  });

  test("does not retry deterministic client errors", async () => {
    const error = Object.assign(new Error("forbidden"), { retryable: false });
    const loadConfig = mock(async () => { throw error; });
    const { service } = setup({ loadConfig });
    await service.checkSubscription("sub_1");
    expect(loadConfig).toHaveBeenCalledTimes(1);
  });

  test("does not apply a response after the subscription URL changes", async () => {
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    const subscriptions = [{ id: "sub_1", revision: 0, url: "https://old.example/config", enabled: true, snapshot: null }];
    const { service, completeCheck, failCheck, emit } = setup({
      subscriptions,
      loadConfig: async () => { await gate; return { sources: [] }; },
    });
    const pending = service.checkSubscription("sub_1");
    subscriptions[0] = { ...subscriptions[0], revision: 1, url: "https://new.example/config" };
    release();
    await expect(pending).rejects.toMatchObject({ code: "SUBSCRIPTION_STALE" });
    expect(completeCheck).not.toHaveBeenCalled();
    expect(failCheck).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });

  test("stops retrying when a subscription is disabled mid-request", async () => {
    const subscriptions = [{ id: "sub_1", revision: 0, url: "https://config.example/1", enabled: true, snapshot: null }];
    const loadConfig = mock(async () => {
      subscriptions[0] = { ...subscriptions[0], revision: 1, enabled: false };
      throw new TypeError("offline");
    });
    const { service, failCheck, sleep } = setup({ subscriptions, loadConfig });
    await expect(service.checkSubscription("sub_1")).rejects.toMatchObject({ code: "SUBSCRIPTION_STALE" });
    expect(loadConfig).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
    expect(failCheck).not.toHaveBeenCalled();
  });

  test("retries ordinary network exceptions", async () => {
    const loadConfig = mock(async () => { throw new TypeError("Failed to fetch"); });
    const { service } = setup({ loadConfig });
    const result = await service.checkSubscription("sub_1");
    expect(result.result).toBe("error");
    expect(loadConfig).toHaveBeenCalledTimes(3);
  });

  test("reuses an in-flight promise for concurrent checks", async () => {
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    const loadConfig = mock(async () => { await gate; return { sources: [] }; });
    const { service } = setup({ loadConfig });
    const first = service.checkSubscription("sub_1");
    const second = service.checkSubscription("sub_1");
    expect(service.pendingCount()).toBe(1);
    release();
    await Promise.all([first, second]);
    expect(loadConfig).toHaveBeenCalledTimes(1);
    expect(service.pendingCount()).toBe(0);
  });

  test("checkAll reports stale tasks as skipped instead of failed", async () => {
    const subscriptions = [{ id: "sub_1", generation: "old", revision: 0, url: "https://config.example/1", enabled: true }];
    const pending = setup({ subscriptions, loadConfig: async () => {
      subscriptions[0] = { ...subscriptions[0], generation: "new", revision: 1, enabled: false };
      return { sources: [] };
    } });
    const results = await pending.service.checkAllSubscriptions();
    expect(results).toHaveLength(1);
    expect(results[0].result).toBe("skipped");
    expect(results[0].reason).toBe("SUBSCRIPTION_STALE");
  });

  test("checkAll skips a subscription deleted while it was queued", async () => {
    let releaseFirst;
    const firstGate = new Promise((resolve) => { releaseFirst = resolve; });
    const subscriptions = [
      { id: "sub_1", generation: "g1", revision: 0, url: "https://config.example/1", enabled: true },
      { id: "sub_2", generation: "g2", revision: 0, url: "https://config.example/2", enabled: true },
    ];
    const { service } = setup({
      subscriptions,
      concurrency: 1,
      loadConfig: async (subscription) => {
        if (subscription.id === "sub_1") {
          await firstGate;
          subscriptions.splice(1, 1);
        }
        return { sources: [] };
      },
    });
    const pending = service.checkAllSubscriptions();
    releaseFirst();
    const results = await pending;
    expect(results.map((result) => result.result)).toEqual(["created", "skipped"]);
    expect(["SUBSCRIPTION_NOT_FOUND", "SUBSCRIPTION_REMOVED"]).toContain(results[1].reason);
  });

  test("limits all-subscription checks to three workers", async () => {
    const subscriptions = Array.from({ length: 8 }, (_, index) => ({
      id: `sub_${index}`,
      url: `https://config.example/${index}`,
      enabled: true,
      snapshot: null,
    }));
    const { service, maxActive } = setup({ subscriptions, delay: async () => { await new Promise((resolve) => setTimeout(resolve, 10)); } });
    await service.checkAllSubscriptions();
    expect(maxActive()).toBe(3);
  });

  test("does not write completion after a subscription is removed", async () => {
    const subscriptions = [{ id: "sub_1", url: "https://config.example", enabled: true }];
    const { service, completeCheck } = setup({
      subscriptions,
      loadConfig: async () => {
        subscriptions.length = 0;
        return { sources: [] };
      },
    });
    await expect(service.checkSubscription("sub_1")).rejects.toThrow("取消");
    expect(completeCheck).not.toHaveBeenCalled();
  });
});
