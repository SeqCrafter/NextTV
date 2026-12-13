import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { useSettingsStore } from "@/store/useSettingsStore";
import { useSubscriptionsStore } from "@/store/useSubscriptionsStore";
import { checkSubscription, previewSubscription } from "./clientRuntime";
import { subscriptionEvents } from "./events";

const originalFetch = globalThis.fetch;

beforeEach(() => {
  subscriptionEvents.clear();
  useSubscriptionsStore.setState({ subscriptions: [] });
  useSettingsStore.setState({ videoSources: [] });
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("client subscription runtime", () => {
  test("does not merge sources if the store generation changes before completion", async () => {
    let release;
    globalThis.fetch = mock(() => new Promise((resolve) => {
      release = () => resolve(new Response(JSON.stringify({
        success: true,
        config: { sources: [{ name: "Late", key: "late", url: "https://late.example/api" }] },
      }), { status: 200 }));
    }));
    useSubscriptionsStore.getState().addSubscription({ url: "https://config.example.com/runtime" }, { id: "sub_runtime" });
    const pending = checkSubscription("sub_runtime");
    await Promise.resolve();
    useSubscriptionsStore.getState().clearAppliedSnapshots();
    release();
    await expect(pending).rejects.toMatchObject({ code: "SUBSCRIPTION_STALE" });
    expect(useSettingsStore.getState().videoSources).toHaveLength(0);
    expect(useSubscriptionsStore.getState().subscriptions[0].snapshot).toBeNull();
  });

  test("does not merge a late response after clearing all video sources", async () => {
    let release;
    globalThis.fetch = mock(() => new Promise((resolve) => {
      release = () => resolve(new Response(JSON.stringify({
        success: true,
        config: { sources: [{ name: "Late", key: "late", url: "https://late.example/api" }] },
      }), { status: 200 }));
    }));
    useSubscriptionsStore.getState().addSubscription({ url: "https://config.example.com/runtime" }, { id: "sub_clear_late" });
    useSettingsStore.getState().setVideoSources([{ id: "pending", name: "Pending", url: "https://pending.example/api", enabled: true }]);
    const pending = checkSubscription("sub_clear_late");
    await Promise.resolve();
    useSettingsStore.getState().clearAllVideoSources();
    release();
    await expect(pending).rejects.toMatchObject({ code: "SUBSCRIPTION_STALE" });
    expect(useSettingsStore.getState().videoSources).toHaveLength(0);
    expect(useSubscriptionsStore.getState().subscriptions[0].checking).toBe(false);
  });

  test("rejects a late response after importing an older backup with the same ID", async () => {
    let release;
    globalThis.fetch = mock(() => new Promise((resolve) => {
      release = () => resolve(new Response(JSON.stringify({
        success: true,
        config: { sources: [{ name: "Late ABA", key: "late", url: "https://aba.example/api" }] },
      }), { status: 200 }));
    }));
    useSubscriptionsStore.getState().addSubscription({ url: "https://config.example.com/runtime" }, { id: "sub_aba" });
    const pending = checkSubscription("sub_aba");
    await Promise.resolve();
    useSubscriptionsStore.getState().updateSubscription("sub_aba", { name: "Edit 1" });
    useSubscriptionsStore.getState().updateSubscription("sub_aba", { name: "Edit 2" });
    useSubscriptionsStore.getState().importSubscriptions([{
      id: "sub_aba",
      revision: 0,
      url: "https://config.example.com/runtime",
      name: "Old backup",
    }]);
    release();
    await expect(pending).rejects.toMatchObject({ code: "SUBSCRIPTION_STALE" });
    expect(useSettingsStore.getState().videoSources).toHaveLength(0);
    expect(useSubscriptionsStore.getState().subscriptions[0].snapshot).toBeNull();
  });

  test("adopts remote config name only for an unnamed host-derived subscription", async () => {
    globalThis.fetch = mock(async () => new Response(JSON.stringify({
      success: true,
      config: { name: "Remote collection", sources: [{ name: "One", key: "one", url: "https://one.example/api" }] },
    }), { status: 200 }));
    useSubscriptionsStore.getState().addSubscription({ url: "https://config.example.com/named" }, { id: "sub_name" });
    await checkSubscription("sub_name");
    expect(useSubscriptionsStore.getState().subscriptions[0].name).toBe("Remote collection");
  });

  test("does not overwrite a user-provided subscription name with remote config name", async () => {
    globalThis.fetch = mock(async () => new Response(JSON.stringify({
      success: true,
      config: { name: "Remote collection", sources: [{ name: "One", key: "one", url: "https://one.example/api" }] },
    }), { status: 200 }));
    useSubscriptionsStore.getState().addSubscription({ url: "https://config.example.com/named", name: "My name" }, { id: "sub_name" });
    await checkSubscription("sub_name");
    expect(useSubscriptionsStore.getState().subscriptions[0].name).toBe("My name");
  });

  test("updates a renamed source even when an imported fingerprint was stale", async () => {
    globalThis.fetch = mock(async () => new Response(JSON.stringify({
      success: true,
      config: { sources: [{ name: "Remote renamed", key: "one", url: "https://one.example/api" }] },
    }), { status: 200 }));
    const oldSource = { name: "Old name", key: "one", url: "https://one.example/api", enabled: true, type: "video" };
    useSubscriptionsStore.getState().importSubscriptions([{
      id: "sub_fingerprint",
      url: "https://config.example.com/fingerprint",
      fingerprint: "forged",
      snapshot: { sources: [oldSource] },
    }]);
    useSettingsStore.getState().setVideoSources([{
      ...oldSource,
      id: "owned_1",
      subscriptionId: "sub_fingerprint",
      sourceKey: oldSource.url,
    }]);

    const result = await checkSubscription("sub_fingerprint");
    expect(result.result).toBe("updated");
    expect(useSettingsStore.getState().videoSources[0].name).toBe("Remote renamed");
  });

  test("rejects a late response after deletion and recreation with the same ID", async () => {
    let release;
    globalThis.fetch = mock(() => new Promise((resolve) => {
      release = () => resolve(new Response(JSON.stringify({
        success: true,
        config: { sources: [{ name: "Recreated late", key: "late", url: "https://recreated.example/api" }] },
      }), { status: 200 }));
    }));
    useSubscriptionsStore.getState().addSubscription({ url: "https://config.example.com/runtime" }, { id: "sub_recreate" });
    const pending = checkSubscription("sub_recreate");
    await Promise.resolve();
    useSubscriptionsStore.getState().removeSubscription("sub_recreate");
    useSubscriptionsStore.getState().addSubscription({ url: "https://config.example.com/runtime" }, { id: "sub_recreate" });
    release();
    await expect(pending).rejects.toMatchObject({ code: "SUBSCRIPTION_STALE" });
    expect(useSettingsStore.getState().videoSources).toHaveLength(0);
    expect(useSubscriptionsStore.getState().subscriptions[0].snapshot).toBeNull();
  });

  test("previews remotely without mutation and applies a real check once", async () => {
    globalThis.fetch = mock(async () => new Response(JSON.stringify({
      success: true,
      config: {
        format: "libretv",
        sources: [{ name: "Runtime", key: "runtime", url: "https://runtime.example.com/api", enabled: true, type: "video" }],
      },
    }), { status: 200, headers: { "Content-Type": "application/json" } }));

    useSubscriptionsStore.getState().addSubscription({ url: "https://config.example.com/runtime" }, { id: "sub_runtime" });
    const preview = await previewSubscription("sub_runtime");
    expect(preview.diff.counts.added).toBe(1);
    expect(preview.previewSources).toHaveLength(1);
    expect(useSettingsStore.getState().videoSources).toHaveLength(0);
    expect(useSubscriptionsStore.getState().subscriptions[0].snapshot).toBeNull();

    const checked = await checkSubscription("sub_runtime");
    expect(checked.result).toBe("created");
    expect(useSettingsStore.getState().videoSources).toHaveLength(1);

    useSettingsStore.getState().setVideoSources([]);
    const unchanged = await checkSubscription("sub_runtime");
    expect(unchanged.result).toBe("unchanged");
    expect(useSettingsStore.getState().videoSources).toHaveLength(0);
    expect(globalThis.fetch).toHaveBeenCalledTimes(3);
  });

  test("clearing all sources preserves the unchanged-check suppression for deleted imports", async () => {
    const remoteSource = { name: "Runtime", key: "runtime", url: "https://runtime.example.com/api", enabled: true, type: "video" };
    globalThis.fetch = mock(async () => new Response(JSON.stringify({
      success: true,
      config: { sources: [remoteSource] },
    }), { status: 200 }));

    useSubscriptionsStore.getState().addSubscription({ url: "https://config.example.com/runtime" }, { id: "sub_clear_unchanged" });
    const first = await checkSubscription("sub_clear_unchanged");
    expect(first.result).toBe("created");
    expect(useSettingsStore.getState().videoSources).toHaveLength(1);

    const deletedCount = useSettingsStore.getState().clearAllVideoSources();
    expect(deletedCount).toBe(1);
    const second = await checkSubscription("sub_clear_unchanged");
    expect(second.result).toBe("unchanged");
    expect(useSettingsStore.getState().videoSources).toEqual([]);
    expect(useSubscriptionsStore.getState().subscriptions[0].snapshot.sources).toHaveLength(1);
  });
});
