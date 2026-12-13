import { beforeEach, describe, expect, test } from "bun:test";
import { useSettingsStore } from "./useSettingsStore";
import { useSubscriptionsStore } from "./useSubscriptionsStore";
import { subscribeToSubscriptionEvents, subscriptionEvents } from "../lib/subscriptions/events";

beforeEach(() => {
  subscriptionEvents.clear();
  useSubscriptionsStore.setState({ subscriptions: [] });
  useSettingsStore.setState({ videoSources: [] });
});

describe("subscription store", () => {
  test("adds normalized subscriptions and rejects duplicates and invalid URLs", () => {
    const first = useSubscriptionsStore.getState().addSubscription({
      name: "One",
      url: "https://example.com/config",
    }, { id: "sub_1", now: 1000 });
    expect(first).toMatchObject({ id: "sub_1", name: "One", enabled: true, checking: false });
    expect(() => useSubscriptionsStore.getState().addSubscription({
      url: "https://EXAMPLE.com:443/config",
    })).toThrow("已存在");
    expect(() => useSubscriptionsStore.getState().addSubscription({ url: "file:///tmp/a" })).toThrow("HTTP(S)");
  });

  test("completes and fails checks without losing the previous snapshot", () => {
    useSubscriptionsStore.getState().addSubscription({ url: "https://example.com/config" }, { id: "sub_1", now: 1000 });
    const config = { sources: [{ name: "One", url: "https://one.example/api", key: "one", enabled: true }] };
    useSubscriptionsStore.getState().beginCheck("sub_1", { startedAt: 2000 });
    expect(useSubscriptionsStore.getState().subscriptions[0].checking).toBe(true);
    useSubscriptionsStore.getState().completeCheck("sub_1", {
      config,
      fingerprint: "abc",
      result: "created",
      checkedAt: 3000,
      counts: { added: 1 },
    });
    const completed = useSubscriptionsStore.getState().subscriptions[0];
    expect(completed).toMatchObject({ checking: false, lastSuccessAt: 3000, fingerprint: "abc", sourceCount: 1 });

    useSubscriptionsStore.getState().failCheck("sub_1", { error: "网络错误", checkedAt: 4000 });
    const failed = useSubscriptionsStore.getState().subscriptions[0];
    expect(failed.snapshot.sources).toHaveLength(1);
    expect(failed.consecutiveFailures).toBe(1);
    expect(failed.lastError).toBe("网络错误");
  });

  test("import sanitized subscriptions and omit transient checking state in export", () => {
    useSubscriptionsStore.getState().importSubscriptions([
      { id: "sub_1", name: "One", url: "https://one.example/config", checking: true, snapshot: { sources: [] } },
      { id: "sub_2", name: "Duplicate", url: "https://ONE.example:443/config" },
      { id: "bad", url: "javascript:alert(1)" },
      null,
    ]);
    const subscriptions = useSubscriptionsStore.getState().subscriptions;
    expect(subscriptions).toHaveLength(1);
    expect(subscriptions[0].checking).toBe(false);
    expect(useSubscriptionsStore.getState().exportSubscriptions()[0].checking).toBe(false);
  });
});

describe("settings import/export integration", () => {
  test("keeps legacy video sources and restores new subscription metadata", () => {
    useSettingsStore.getState().importSettings({
      videoSources: [{ name: "Legacy", url: "https://legacy.example/api" }],
      danmakuSources: [],
    });
    expect(useSettingsStore.getState().videoSources[0]).toMatchObject({ name: "Legacy", enabled: true });

    useSubscriptionsStore.getState().importSubscriptions([
      { id: "sub_1", name: "One", url: "https://one.example/config" },
    ]);
    useSettingsStore.getState().setVideoSources([
      { id: "subsrc_1", name: "One", url: "https://one.example/api", subscriptionId: "sub_1", sourceKey: "https://one.example/api" },
    ]);
    const exported = useSettingsStore.getState().exportSettings();
    expect(exported.subscriptions).toHaveLength(1);

    useSettingsStore.getState().importSettings(exported);
    expect(useSettingsStore.getState().videoSources[0]).toMatchObject({
      id: "subsrc_1",
      subscriptionId: "sub_1",
      sourceKey: "https://one.example/api",
    });
    expect(useSubscriptionsStore.getState().subscriptions).toHaveLength(1);
  });

  test("deduplicates imported IDs and discards malformed snapshots", () => {
    useSubscriptionsStore.getState().importSubscriptions([
      { id: "same", name: "One", url: "https://one.example/config", snapshot: { sources: [null, { url: "not-a-url" }] } },
      { id: "same", name: "Duplicate ID", url: "https://two.example/config" },
      { id: "other", name: "Other", url: "https://one.example:443/config" },
    ]);
    const subscriptions = useSubscriptionsStore.getState().subscriptions;
    expect(subscriptions).toHaveLength(1);
    expect(subscriptions[0].snapshot).toBeNull();
    expect(subscriptions[0].revision).toBe(1);
  });

  test("recomputes fingerprints for sanitized imported snapshots", async () => {
    const { createSourceFingerprint } = await import("../lib/subscriptions/fingerprint");
    const clean = { name: "One", key: "one", url: "https://one.example/api", enabled: true, type: "video" };
    useSubscriptionsStore.getState().importSubscriptions([{
      id: "sub_1",
      url: "https://one.example/config",
      fingerprint: "forged-stale-fingerprint",
      sourceCount: 99,
      snapshot: { sources: [null, clean] },
    }]);
    const imported = useSubscriptionsStore.getState().subscriptions[0];
    expect(imported.fingerprint).toBe(createSourceFingerprint([clean]));
    expect(imported.sourceCount).toBe(1);
  });

  test("sanitizes malformed lastResult values", () => {
    useSubscriptionsStore.getState().importSubscriptions([{
      id: "sub_1",
      url: "https://one.example/config",
      lastResult: { status: "<img>", counts: { added: {}, removed: -5 }, checkedAt: "bad", error: { message: "x" } },
    }]);
    expect(useSubscriptionsStore.getState().subscriptions[0].lastResult).toEqual({
      status: "error",
      counts: { added: 0, updated: 0, removed: 0, conflicts: 0 },
      checkedAt: null,
      error: null,
    });
  });

  test("updates only the supplied name without requiring URL or options", () => {
    useSubscriptionsStore.getState().addSubscription({ url: "https://one.example/config", name: "Old" }, { id: "sub_1" });
    const updated = useSubscriptionsStore.getState().updateSubscription("sub_1", { name: "New" });
    expect(updated.name).toBe("New");
    expect(updated.url).toBe("https://one.example/config");
    expect(updated.revision).toBe(1);
  });

  test("emits removal once and ignores removal of a missing subscription", () => {
    const events = [];
    const stop = subscribeToSubscriptionEvents((event) => events.push(event));
    useSubscriptionsStore.getState().addSubscription({ url: "https://one.example/config" }, { id: "sub_1" });
    expect(useSubscriptionsStore.getState().removeSubscription("sub_1", { now: 2000 })).toBe(true);
    expect(useSubscriptionsStore.getState().removeSubscription("sub_1")).toBe(false);
    expect(events.filter((event) => event.type === "subscription.removed")).toHaveLength(1);
    stop();
  });

  test("resetting video sources clears stale applied snapshots", () => {
    useSubscriptionsStore.getState().addSubscription({ url: "https://one.example/config" }, { id: "sub_1" });
    useSubscriptionsStore.getState().completeCheck("sub_1", {
      config: { sources: [{ name: "One", url: "https://one.example/api" }] },
      fingerprint: "abc",
      result: "created",
      checkedAt: 3000,
    });
    useSettingsStore.getState().resetToDefaults("video");
    const subscription = useSubscriptionsStore.getState().subscriptions[0];
    expect(subscription.snapshot).toBeNull();
    expect(subscription.fingerprint).toBeNull();
    expect(subscription.sourceCount).toBe(0);
  });

  test("clearing all video sources preserves subscriptions, danmaku and the remote baseline", () => {
    useSubscriptionsStore.getState().addSubscription({ url: "https://one.example/config" }, { id: "sub_1" });
    useSubscriptionsStore.getState().beginCheck("sub_1", { startedAt: 2000 });
    useSubscriptionsStore.getState().completeCheck("sub_1", {
      config: { sources: [{ name: "One", url: "https://one.example/api" }] },
      fingerprint: "abc",
      result: "created",
      checkedAt: 3000,
    });
    const before = useSubscriptionsStore.getState().subscriptions[0];
    useSubscriptionsStore.setState((state) => ({
      subscriptions: state.subscriptions.map((subscription) => ({ ...subscription, checking: true })),
    }));
    const danmakuSources = [{ id: "danmaku", name: "Danmaku", url: "https://danmaku.example/api", enabled: true }];
    useSettingsStore.setState({
      videoSources: [
        { id: "one", name: "One", url: "https://one.example/api", enabled: true },
        { id: "two", name: "Two", url: "https://two.example/api", enabled: false },
      ],
      danmakuSources,
    });

    expect(useSettingsStore.getState().clearAllVideoSources()).toBe(2);

    const after = useSubscriptionsStore.getState().subscriptions[0];
    expect(useSettingsStore.getState().videoSources).toEqual([]);
    expect(useSettingsStore.getState().danmakuSources).toEqual(danmakuSources);
    expect(useSubscriptionsStore.getState().subscriptions).toHaveLength(1);
    expect(after.id).toBe(before.id);
    expect(after.url).toBe(before.url);
    expect(after.snapshot).toEqual(before.snapshot);
    expect(after.fingerprint).toBe("abc");
    expect(after.sourceCount).toBe(1);
    expect(after.revision).toBe(before.revision + 1);
    expect(after.generation).not.toBe(before.generation);
    expect(after.checking).toBe(false);
    expect(useSettingsStore.getState().clearAllVideoSources()).toBe(0);
  });

  test("restores video sources if subscription invalidation fails", () => {
    const subscriptionsStore = useSubscriptionsStore.getState();
    const invalidate = subscriptionsStore.invalidateChecksForSourceChanges;
    const videoSources = [{ id: "one", name: "One", url: "https://one.example/api", enabled: true }];
    useSettingsStore.setState({ videoSources });
    useSubscriptionsStore.setState({
      invalidateChecksForSourceChanges: () => {
        throw new Error("storage unavailable");
      },
    });

    try {
      expect(() => useSettingsStore.getState().clearAllVideoSources()).toThrow("storage unavailable");
      expect(useSettingsStore.getState().videoSources).toEqual(videoSources);
    } finally {
      useSubscriptionsStore.setState({ invalidateChecksForSourceChanges: invalidate });
    }
  });

  test("rejects malformed video source state without replacing it", () => {
    useSettingsStore.setState({ videoSources: null });
    expect(() => useSettingsStore.getState().clearAllVideoSources()).toThrow("数据格式异常");
    expect(useSettingsStore.getState().videoSources).toBeNull();
    useSettingsStore.setState({ videoSources: [] });
  });
});
