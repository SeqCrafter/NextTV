import { beforeEach, describe, expect, mock, test } from "bun:test";
import { useSettingsStore } from "@/store/useSettingsStore";
import { useSubscriptionsStore } from "@/store/useSubscriptionsStore";
import { createSubscriptionEventBus } from "./events";
import { applySubscriptionSnapshot } from "./merge";
import { parseSubscriptionConfig } from "./parse";
import { createSubscriptionService } from "./service";

function buildRuntime(loadConfig) {
  const bus = createSubscriptionEventBus();
  const service = createSubscriptionService({
    findSubscription: (id) => useSubscriptionsStore.getState().subscriptions.find((item) => item.id === id),
    listSubscriptions: () => useSubscriptionsStore.getState().subscriptions,
    beginCheck: (id, timing) => useSubscriptionsStore.getState().beginCheck(id, timing),
    failCheck: (id, failure) => useSubscriptionsStore.getState().failCheck(id, failure),
    completeCheck: (id, completion) => {
      const subscription = useSubscriptionsStore.getState().subscriptions.find((item) => item.id === id);
      if (!subscription) return null;
      const merged = applySubscriptionSnapshot(useSettingsStore.getState().videoSources, subscription, completion.config.sources);
      useSettingsStore.getState().setVideoSources(merged.sources);
      return useSubscriptionsStore.getState().completeCheck(id, { ...completion, counts: merged.counts });
    },
    loadConfig,
    emit: bus.emit,
    sleep: async () => {},
    now: () => 1000,
  });
  return { service, bus };
}

beforeEach(() => {
  useSubscriptionsStore.setState({ subscriptions: [] });
  useSettingsStore.setState({
    videoSources: [{ id: "manual", name: "Manual", url: "https://manual.example/api", enabled: true }],
  });
});

describe("data source subscription integration", () => {
  test("registers, imports, avoids duplicate notifications, updates and detaches", async () => {
    let payload = {
      sources: [
        { name: "One", url: "https://one.example/api", enabled: true },
        { name: "Two", url: "https://two.example/api", enabled: true },
      ],
    };
    const loadConfig = mock(async () => parseSubscriptionConfig(payload));
    const { service, bus } = buildRuntime(loadConfig);
    const events = [];
    const unsubscribe = bus.subscribe((event) => events.push(event));

    useSubscriptionsStore.getState().addSubscription({ name: "Config", url: "https://config.example" }, { id: "sub_1" });
    const first = await service.checkSubscription("sub_1");
    expect(first.result).toBe("created");
    expect(useSettingsStore.getState().videoSources).toHaveLength(3);
    expect(events.at(-1).type).toBe("subscription.created");

    await service.checkSubscription("sub_1");
    expect(events.at(-1).type).toBe("subscription.unchanged");
    expect(events.filter((event) => event.type === "subscription.created")).toHaveLength(1);

    payload = { sources: [{ name: "One renamed", url: "https://one.example/api", enabled: true }] };
    const updated = await service.checkSubscription("sub_1");
    expect(updated.result).toBe("updated");
    expect(useSettingsStore.getState().videoSources).toHaveLength(2);
    expect(useSettingsStore.getState().videoSources.find((source) => source.url === "https://one.example/api").name).toBe("One renamed");

    unsubscribe();
    bus.clear();
    expect(bus.size()).toBe(0);
  });

  test("keeps the last good snapshot and sources when a later check fails", async () => {
    let shouldFail = false;
    const loadConfig = mock(async () => {
      if (shouldFail) throw Object.assign(new Error("offline"), { retryable: false });
      return parseSubscriptionConfig({ sources: [{ name: "One", url: "https://one.example/api" }] });
    });
    const { service } = buildRuntime(loadConfig);
    useSubscriptionsStore.getState().addSubscription({ url: "https://config.example" }, { id: "sub_1" });
    await service.checkSubscription("sub_1");
    const before = useSettingsStore.getState().videoSources;
    shouldFail = true;
    const result = await service.checkSubscription("sub_1");
    expect(result.result).toBe("error");
    expect(useSettingsStore.getState().videoSources).toBe(before);
    expect(useSubscriptionsStore.getState().subscriptions[0].snapshot.sources).toHaveLength(1);
    expect(useSubscriptionsStore.getState().subscriptions[0].consecutiveFailures).toBe(1);
  });
});
