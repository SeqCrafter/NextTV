"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { SUBSCRIPTION_EVENTS, SUBSCRIPTION_LIMITS } from "../lib/subscriptions/constants";
import { SubscriptionError } from "../lib/subscriptions/errors";
import { subscriptionEvents } from "../lib/subscriptions/events";
import { createSourceFingerprint } from "../lib/subscriptions/fingerprint";
import { createStableKey, normalizeSourceUrl, normalizeSubscriptionInput, normalizeText } from "../lib/subscriptions/normalize";

function createGeneration() {
  return `gen_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

function createSubscription(input, now, id) {
  const { url, name } = normalizeSubscriptionInput(input);
  return {
    id,
    generation: createGeneration(),
    revision: 0,
    name: name || new URL(url).hostname,
    url,
    enabled: input.enabled !== false,
    createdAt: now,
    updatedAt: now,
    lastCheckedAt: null,
    lastSuccessAt: null,
    fingerprint: null,
    sourceCount: 0,
    consecutiveFailures: 0,
    lastError: null,
    lastResult: null,
    conflictSourceKeys: [],
    checking: false,
    snapshot: null,
  };
}

function sanitizeLastResult(result) {
  if (!result || typeof result !== "object") return null;
  const statuses = new Set(["created", "updated", "unchanged", "error"]);
  const counts = result.counts && typeof result.counts === "object" ? result.counts : {};
  const normalizedCounts = {};
  for (const key of ["added", "updated", "removed", "conflicts"]) {
    normalizedCounts[key] = Number.isFinite(counts[key]) && counts[key] >= 0 ? Math.floor(counts[key]) : 0;
  }
  return {
    status: statuses.has(result.status) ? result.status : "error",
    checkedAt: Number.isFinite(result.checkedAt) ? result.checkedAt : null,
    counts: normalizedCounts,
    error: typeof result.error === "string" ? result.error.slice(0, 500) : null,
  };
}

function sanitizeSnapshot(snapshot) {
  if (!snapshot || !Array.isArray(snapshot.sources)) return null;
  const sources = [];
  const seen = new Set();
  for (const source of snapshot.sources) {
    if (!source || typeof source !== "object") continue;
    const url = normalizeSourceUrl(source.url);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    sources.push({
      name: normalizeText(source.name, SUBSCRIPTION_LIMITS.maxSourceNameLength, new URL(url).hostname),
      url,
      key: normalizeText(source.key, SUBSCRIPTION_LIMITS.maxKeyLength, createStableKey(url)),
      enabled: source.enabled !== false,
      type: "video",
      sourceKey: typeof source.sourceKey === "string" ? normalizeSourceUrl(source.sourceKey) || url : url,
    });
    if (sources.length >= SUBSCRIPTION_LIMITS.maxSources) break;
  }
  if (!sources.length) return null;
  return {
    checkedAt: Number.isFinite(snapshot.checkedAt) ? snapshot.checkedAt : null,
    sources,
  };
}

function sanitizeSubscription(value) {
  if (!value || typeof value !== "object" || typeof value.id !== "string") return null;
  try {
    const created = createSubscription(value, value.createdAt ?? null, value.id);
    const snapshot = sanitizeSnapshot(value.snapshot);
    return {
      ...created,
      generation: typeof value.generation === "string" && value.generation.length >= 8 ? value.generation : createGeneration(),
      revision: Number.isInteger(value.revision) && value.revision >= 0 ? value.revision : 0,
      enabled: value.enabled !== false,
      name: normalizeText(value.name, SUBSCRIPTION_LIMITS.maxNameLength, created.name),
      createdAt: value.createdAt ?? null,
      updatedAt: value.updatedAt ?? value.createdAt ?? null,
      lastCheckedAt: value.lastCheckedAt ?? null,
      lastSuccessAt: value.lastSuccessAt ?? null,
      fingerprint: snapshot ? createSourceFingerprint(snapshot.sources) : null,
      sourceCount: snapshot?.sources.length ?? 0,
      consecutiveFailures: Number.isInteger(value.consecutiveFailures) ? value.consecutiveFailures : 0,
      lastError: typeof value.lastError === "string" ? value.lastError.slice(0, 500) : null,
      lastResult: sanitizeLastResult(value.lastResult),
      conflictSourceKeys: snapshot && Array.isArray(value.conflictSourceKeys)
        ? [...new Set(value.conflictSourceKeys.filter((key) => typeof key === "string"))].slice(0, SUBSCRIPTION_LIMITS.maxSources)
        : [],
      snapshot,
      checking: false,
    };
  } catch {
    return null;
  }
}

function uniqueSubscriptions(values) {
  if (!Array.isArray(values)) return [];
  const urls = new Set();
  const ids = new Set();
  return values.map(sanitizeSubscription).filter((subscription) => {
    if (!subscription || urls.has(subscription.url) || ids.has(subscription.id)) return false;
    urls.add(subscription.url);
    ids.add(subscription.id);
    return true;
  }).slice(0, SUBSCRIPTION_LIMITS.maxSubscriptions);
}

export const useSubscriptionsStore = create(
  persist(
    (set, get) => ({
      subscriptions: [],

      addSubscription: (input, options = {}) => {
        const now = options.now ?? Date.now();
        const { url } = normalizeSubscriptionInput(input);
        const existing = get().subscriptions.find((subscription) => subscription.url === url);
        if (existing) {
          throw new SubscriptionError("SUBSCRIPTION_EXISTS", "该订阅地址已存在");
        }
        if (get().subscriptions.length >= SUBSCRIPTION_LIMITS.maxSubscriptions) {
          throw new SubscriptionError("SUBSCRIPTION_LIMIT", `最多添加 ${SUBSCRIPTION_LIMITS.maxSubscriptions} 个订阅`);
        }
        const id = options.id ?? `sub_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        const subscription = createSubscription(input, now, id);
        set((state) => ({ subscriptions: [...state.subscriptions, subscription] }));
        subscriptionEvents.emit({
          type: SUBSCRIPTION_EVENTS.added,
          subscriptionId: id,
          url,
          checkedAt: now,
        });
        return subscription;
      },

      updateSubscription: (id, input, options = {}) => {
        const now = options.now ?? Date.now();
        const current = get().subscriptions.find((subscription) => subscription.id === id);
        if (!current) throw new SubscriptionError("SUBSCRIPTION_NOT_FOUND", "订阅不存在");
        const normalizedInput = normalizeSubscriptionInput({ ...current, ...input });
        const normalized = {
          ...normalizedInput,
          name: typeof input.name === "string" || input.name === undefined ? normalizedInput.name : current.name,
        };
        const duplicate = get().subscriptions.find((subscription) => subscription.id !== id && subscription.url === normalized.url);
        if (duplicate) throw new SubscriptionError("SUBSCRIPTION_EXISTS", "该订阅地址已存在");

        set((state) => ({
          subscriptions: state.subscriptions.map((subscription) => subscription.id === id ? {
            ...subscription,
            ...normalized,
            name: normalized.name || subscription.name,
            enabled: input.enabled ?? subscription.enabled,
            revision: subscription.revision + 1,
            generation: createGeneration(),
            checking: false,
            updatedAt: now,
          } : subscription),
        }));
        const updated = get().subscriptions.find((subscription) => subscription.id === id);
        subscriptionEvents.emit({
          type: SUBSCRIPTION_EVENTS.updated,
          subscriptionId: id,
          url: updated.url,
          checkedAt: now,
        });
        return updated;
      },

      setSubscriptionEnabled: (id, enabled) => {
        const current = get().subscriptions.find((subscription) => subscription.id === id);
        if (!current || current.enabled === Boolean(enabled)) return;
        set((state) => ({
          subscriptions: state.subscriptions.map((subscription) => subscription.id === id ? {
            ...subscription,
            enabled: Boolean(enabled),
            revision: subscription.enabled === Boolean(enabled) ? subscription.revision : subscription.revision + 1,
            generation: subscription.enabled === Boolean(enabled) ? subscription.generation : createGeneration(),
            checking: false,
          } : subscription),
        }));
        subscriptionEvents.emit({
          type: SUBSCRIPTION_EVENTS.updated,
          subscriptionId: id,
          url: current.url,
          enabled: Boolean(enabled),
          checkedAt: Date.now(),
        });
      },

      removeSubscription: (id, options = {}) => {
        const current = get().subscriptions.find((subscription) => subscription.id === id);
        if (!current) return false;
        set((state) => ({ subscriptions: state.subscriptions.filter((subscription) => subscription.id !== id) }));
        subscriptionEvents.emit({
          type: SUBSCRIPTION_EVENTS.removed,
          subscriptionId: id,
          url: current.url,
          checkedAt: options.now ?? Date.now(),
        });
        return true;
      },

      beginCheck: (id, { startedAt }) => {
        let found = false;
        set((state) => ({
          subscriptions: state.subscriptions.map((subscription) => {
            if (subscription.id !== id) return subscription;
            found = true;
            return { ...subscription, checking: true, lastCheckedAt: startedAt };
          }),
        }));
        return found;
      },

      adoptRemoteName: (id, expectedGeneration, name) => {
        const current = get().subscriptions.find((subscription) => subscription.id === id);
        const remoteName = normalizeText(name, SUBSCRIPTION_LIMITS.maxNameLength, "");
        if (!current || current.generation !== expectedGeneration || !remoteName) return false;
        if (current.name !== new URL(current.url).hostname) return false;
        set((state) => ({
          subscriptions: state.subscriptions.map((subscription) => subscription.id === id ? { ...subscription, name: remoteName } : subscription),
        }));
        return true;
      },

      completeCheck: (id, completion) => {
        const current = get().subscriptions.find((subscription) => subscription.id === id);
        if (!current) return null;
        if (completion.expectedUrl && (current.url !== completion.expectedUrl || current.revision !== completion.expectedRevision || current.generation !== completion.expectedGeneration)) return null;
        const counts = completion.counts ?? completion.diff?.counts ?? null;
        const result = {
          status: completion.result,
          checkedAt: completion.checkedAt,
          counts,
        };
        set((state) => ({
          subscriptions: state.subscriptions.map((subscription) => subscription.id === id ? {
            ...subscription,
            checking: false,
            lastCheckedAt: completion.checkedAt,
            lastSuccessAt: completion.checkedAt,
            lastError: null,
            consecutiveFailures: 0,
            fingerprint: completion.fingerprint,
            sourceCount: completion.config.sources.length,
            conflictSourceKeys: completion.conflictKeys ?? [],
            lastResult: result,
            snapshot: {
              checkedAt: completion.checkedAt,
              sources: completion.config.sources,
            },
          } : subscription),
        }));
        return { ...current, counts };
      },

      failCheck: (id, { error, checkedAt, expectedRevision, expectedGeneration, expectedUrl }) => {
        const current = get().subscriptions.find((subscription) => subscription.id === id);
        if (!current) return false;
        if (expectedUrl && (current.url !== expectedUrl || current.revision !== expectedRevision || current.generation !== expectedGeneration)) return false;
        set((state) => ({
          subscriptions: state.subscriptions.map((subscription) => subscription.id === id ? {
            ...subscription,
            checking: false,
            lastCheckedAt: checkedAt,
            consecutiveFailures: subscription.consecutiveFailures + 1,
            lastError: error,
            lastResult: { status: "error", checkedAt, error },
          } : subscription),
        }));
        return true;
      },

      // Preserve the remote baseline after manual source edits so an unchanged
      // check cannot import deleted sources again. The new generation discards
      // any check that was in flight while the source list was cleared.
      invalidateChecksForSourceChanges: () => {
        set((state) => ({
          subscriptions: state.subscriptions.map((subscription) => ({
            ...subscription,
            revision: subscription.revision + 1,
            generation: createGeneration(),
            checking: false,
          })),
        }));
      },

      clearAppliedSnapshots: () => {
        set((state) => ({
          subscriptions: state.subscriptions.map((subscription) => ({
            ...subscription,
            revision: subscription.revision + 1,
            generation: createGeneration(),
            checking: false,
            fingerprint: null,
            sourceCount: 0,
            lastResult: null,
            conflictSourceKeys: [],
            snapshot: null,
          })),
        }));
      },

      importSubscriptions: (subscriptions) => {
        if (!Array.isArray(subscriptions)) return;
        const valid = uniqueSubscriptions(subscriptions)
          .map((subscription) => ({
            ...subscription,
            revision: subscription.revision + 1,
            generation: createGeneration(),
          }));
        set({ subscriptions: valid });
      },

      exportSubscriptions: () => get().subscriptions.map((subscription) => ({ ...subscription, checking: false })),
    }),
    {
      name: "nexttv-subscriptions",
      partialize: (state) => ({
        subscriptions: state.subscriptions.map((subscription) => ({ ...subscription, checking: false })),
      }),
      merge: (persistedState, currentState) => ({
        ...currentState,
        subscriptions: uniqueSubscriptions(persistedState?.subscriptions),
      }),
    },
  ),
);
