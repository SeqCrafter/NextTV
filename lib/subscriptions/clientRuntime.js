"use client";

import { useSettingsStore } from "@/store/useSettingsStore";
import { useSubscriptionsStore } from "@/store/useSubscriptionsStore";
import { subscriptionEvents } from "./events";
import { applySubscriptionSnapshot, diffSubscriptionSources } from "./merge";
import { createSubscriptionService } from "./service";
import { SubscriptionError } from "./errors";

let service;

async function fetchSubscriptionConfig(subscription) {
  const response = await fetch("/api/subscriptions/fetch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: subscription.url }),
  });
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok || !data?.success) {
    const error = new Error(data?.error || "订阅检查失败");
    error.retryable = response.status === 429 || response.status >= 500;
    error.status = response.status;
    error.code = data?.code;
    throw error;
  }
  return data.config;
}

export function getSubscriptionService() {
  if (service) return service;
  const store = useSubscriptionsStore;

  service = createSubscriptionService({
    findSubscription: (id) => store.getState().subscriptions.find((item) => item.id === id),
    listSubscriptions: () => store.getState().subscriptions,
    beginCheck: (id, timing) => store.getState().beginCheck(id, timing),
    failCheck: (id, failure) => store.getState().failCheck(id, failure),
    loadConfig: fetchSubscriptionConfig,
    emit: (event) => subscriptionEvents.emit(event),
    completeCheck: (id, completion) => {
      const subscription = store.getState().subscriptions.find((item) => item.id === id);
      if (!subscription) return null;
      if (completion.expectedUrl && (subscription.url !== completion.expectedUrl || subscription.revision !== completion.expectedRevision || subscription.generation !== completion.expectedGeneration)) return null;
      const settings = useSettingsStore.getState();
      const unchanged = completion.result === "unchanged";
      const merged = applySubscriptionSnapshot(
        settings.videoSources,
        subscription,
        completion.config.sources,
        { reconcile: !unchanged },
      );
      settings.setVideoSources(merged.sources);
      const counts = merged.counts;
      if (completion.result === "created" && completion.config.name) {
        store.getState().adoptRemoteName(id, subscription.generation, completion.config.name);
      }
      const completed = store.getState().completeCheck(id, {
        ...completion,
        counts,
        conflictKeys: merged.conflictKeys,
      });
      return completed ? { ...completed, counts } : null;
    },
  });
  return service;
}

export function checkSubscription(id) {
  return getSubscriptionService().checkSubscription(id);
}

export function checkAllSubscriptions() {
  return getSubscriptionService().checkAllSubscriptions();
}

export async function previewSubscription(id) {
  const subscription = useSubscriptionsStore.getState().subscriptions.find((item) => item.id === id);
  if (!subscription) throw new SubscriptionError("SUBSCRIPTION_NOT_FOUND", "订阅不存在");

  const originalRevision = subscription.revision ?? 0;
  const config = await getSubscriptionService().loadWithRetry(subscription);
  const current = useSubscriptionsStore.getState().subscriptions.find((item) => item.id === id);
  if (!current) throw new SubscriptionError("SUBSCRIPTION_REMOVED", "订阅已取消");
  if (current.url !== subscription.url || current.generation !== subscription.generation || (current.revision ?? 0) !== originalRevision) {
    throw new SubscriptionError("SUBSCRIPTION_STALE", "订阅已修改，请重新预览");
  }

  const previousSources = current.snapshot?.sources ?? [];
  const diff = diffSubscriptionSources(previousSources, config.sources);
  const merged = applySubscriptionSnapshot(
    useSettingsStore.getState().videoSources,
    current,
    config.sources,
  );
  return {
    subscription: current,
    config,
    diff,
    sources: config.sources,
    previewSources: merged.sources,
    counts: merged.counts,
    conflicts: merged.conflicts,
  };
}
