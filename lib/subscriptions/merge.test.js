import { describe, expect, test } from "bun:test";
import { createSourceFingerprint } from "./fingerprint";
import {
  applySubscriptionSnapshot,
  detachSubscriptionSources,
  diffSubscriptionSources,
} from "./merge";

const subscription = { id: "sub_1", url: "https://config.example" };
const incoming = [
  { name: "One", key: "one", url: "https://one.example/api", enabled: true, type: "video" },
  { name: "Two", key: "two", url: "https://two.example/api", enabled: false, type: "video" },
];

describe("source fingerprint and diff", () => {
  test("is stable across object key order and detects changes", () => {
    const first = createSourceFingerprint([{ name: "One", url: "https://one.example", enabled: true, type: "video" }]);
    const second = createSourceFingerprint([{ type: "video", enabled: true, url: "https://one.example", name: "One" }]);
    const changed = createSourceFingerprint([{ name: "Changed", url: "https://one.example", enabled: true, type: "video" }]);
    expect(first).toBe(second);
    expect(first).not.toBe(changed);
    expect(createSourceFingerprint(incoming)).toBe(createSourceFingerprint([...incoming].reverse()));
  });

  test("groups added, updated, removed and unchanged sources", () => {
    const previous = [
      { url: "https://one.example", sourceKey: "https://one.example", name: "Old" },
      { url: "https://removed.example", sourceKey: "https://removed.example", name: "Removed" },
    ];
    const next = [
      { url: "https://one.example", name: "New" },
      { url: "https://added.example", name: "Added" },
    ];
    const diff = diffSubscriptionSources(previous, next);
    expect(diff.counts).toEqual({ added: 1, updated: 1, removed: 1, unchanged: 0 });
  });
});

describe("applySubscriptionSnapshot", () => {
  test("adds sources with ownership metadata and preserves manual sources", () => {
    const manual = { id: "manual", name: "Manual", url: "https://manual.example/api", enabled: true };
    const result = applySubscriptionSnapshot([manual], subscription, incoming);
    expect(result.sources).toHaveLength(3);
    expect(result.sources[0]).toBe(manual);
    expect(result.sources[1]).toMatchObject({
      subscriptionId: "sub_1",
      sourceKey: incoming[0].url,
      enabled: true,
    });
    expect(result.counts.added).toBe(2);
  });

  test("updates only owned sources, preserves local enabled state and removes deleted entries", () => {
    const first = applySubscriptionSnapshot([], subscription, incoming);
    const locallyDisabled = first.sources.map((source) => source.url === incoming[0].url ? { ...source, enabled: false } : source);
    const updatedIncoming = [
      { ...incoming[0], name: "One renamed" },
      { name: "Three", key: "three", url: "https://three.example/api", enabled: true },
    ];
    const otherSubscription = { id: "other", name: "Other", url: "https://other.example/api", subscriptionId: "sub_2" };
    const result = applySubscriptionSnapshot([...locallyDisabled, otherSubscription], subscription, updatedIncoming);

    const one = result.sources.find((source) => source.url === incoming[0].url);
    const two = result.sources.find((source) => source.url === incoming[1].url);
    const three = result.sources.find((source) => source.url === updatedIncoming[1].url);
    expect(one.name).toBe("One renamed");
    expect(one.enabled).toBe(false);
    expect(two).toBeUndefined();
    expect(three.subscriptionId).toBe("sub_1");
    expect(result.sources).toContain(otherSubscription);
    expect(result.counts.removed).toBe(1);
  });

  test("does not duplicate a URL owned by a manual source or another subscription", () => {
    const manual = { id: "manual", name: "Manual", url: incoming[0].url };
    const result = applySubscriptionSnapshot([manual], subscription, incoming);
    expect(result.sources.filter((source) => source.url === incoming[0].url)).toHaveLength(1);
    expect(result.sources[0]).toBe(manual);
    expect(result.counts.conflicts).toBe(1);
    expect(result.counts.added).toBe(1);

    const retry = applySubscriptionSnapshot(
      result.sources.filter((source) => source.url === incoming[1].url),
      {
        ...subscription,
        snapshot: { sources: incoming },
        conflictSourceKeys: result.conflictKeys,
      },
      incoming,
      { reconcile: false },
    );
    expect(retry.counts.added).toBe(1);
    expect(retry.sources).toHaveLength(2);
  });

  test("does not resurrect a source manually deleted from an unchanged snapshot", () => {
    const first = applySubscriptionSnapshot([], subscription, incoming);
    const retained = first.sources.filter((source) => source.url !== incoming[0].url);
    const second = applySubscriptionSnapshot(retained, {
      ...subscription,
      snapshot: { sources: incoming },
    }, incoming, { reconcile: false });
    expect(second.sources).toHaveLength(1);
    expect(second.counts.added).toBe(0);
  });

  test("normalizes existing equivalent URLs before detecting conflicts", () => {
    const manual = { id: "manual", name: "Manual", url: "HTTPS://EXAMPLE.COM:443/API" };
    const next = { ...incoming[0], url: "https://example.com/API" };
    const result = applySubscriptionSnapshot([manual], subscription, [next]);
    expect(result.sources).toHaveLength(1);
    expect(result.counts.conflicts).toBe(1);
  });

  test("restores a deleted source when the remote entry changed", () => {
    const first = applySubscriptionSnapshot([], subscription, incoming);
    const retained = first.sources.filter((source) => source.url !== incoming[0].url);
    const changed = [{ ...incoming[0], name: "Renamed remotely" }, incoming[1]];
    const second = applySubscriptionSnapshot(retained, {
      ...subscription,
      snapshot: { sources: incoming },
    }, changed, { reconcile: false });
    expect(second.sources.some((source) => source.url === incoming[0].url && source.name === "Renamed remotely")).toBe(true);
    expect(second.counts.added).toBe(1);
  });
});

describe("detachSubscriptionSources", () => {
  test("keeps sources as manual without ownership fields", () => {
    const applied = applySubscriptionSnapshot([], subscription, incoming).sources;
    const detached = detachSubscriptionSources(applied, "sub_1", false);
    expect(detached).toHaveLength(2);
    expect(detached.every((source) => !source.subscriptionId && !source.sourceKey)).toBe(true);
  });

  test("removes only sources belonging to the cancelled subscription", () => {
    const applied = applySubscriptionSnapshot([], subscription, incoming).sources;
    const other = { id: "other", subscriptionId: "sub_2", url: "https://other.example" };
    const removed = detachSubscriptionSources([...applied, other], "sub_1", true);
    expect(removed).toEqual([other]);
  });
});
