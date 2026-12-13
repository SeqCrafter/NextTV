import { normalizeSourceUrl } from "./normalize";

function hashText(value) {
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    first = Math.imul(first ^ code, 16777619) >>> 0;
    second = Math.imul(second + code, 2246822519) >>> 0;
  }
  return `${first.toString(36)}${second.toString(36)}`;
}

export function createImportedSourceId(subscriptionId, sourceKey) {
  return `subsrc_${hashText(`${subscriptionId}:${sourceKey}`)}`;
}

function sourceIdentity(source) {
  return normalizeSourceUrl(source.sourceKey || source.url) || source.sourceKey || source.url;
}

export function diffSubscriptionSources(previousSources = [], nextSources = []) {
  const previousByKey = new Map(previousSources.map((source) => [sourceIdentity(source), source]));
  const nextByKey = new Map(nextSources.map((source) => [sourceIdentity(source), source]));
  const result = { added: [], updated: [], removed: [], unchanged: [] };

  for (const [key, next] of nextByKey) {
    const previous = previousByKey.get(key);
    if (!previous) {
      result.added.push(next);
    } else if (previous.name !== next.name || previous.key !== next.key) {
      result.updated.push(next);
    } else {
      result.unchanged.push(next);
    }
  }
  for (const [key, previous] of previousByKey) {
    if (!nextByKey.has(key)) result.removed.push(previous);
  }
  result.counts = {
    added: result.added.length,
    updated: result.updated.length,
    removed: result.removed.length,
    unchanged: result.unchanged.length,
  };
  return result;
}

export function applySubscriptionSnapshot(videoSources, subscription, incomingSources, options = {}) {
  const { reconcile = true } = options;
  const subscriptionId = subscription.id;
  const incomingByKey = new Map(incomingSources.map((source) => [sourceIdentity(source), source]));
  const occupiedUrls = new Set(videoSources
    .filter((source) => source.subscriptionId !== subscriptionId)
    .map((source) => normalizeSourceUrl(source.url))
    .filter(Boolean));
  const previousByKey = new Map((subscription.snapshot?.sources ?? []).map((source) => [sourceIdentity(source), source]));
  const knownConflictKeys = new Set((subscription.conflictSourceKeys ?? []).map((key) => normalizeSourceUrl(key) || key));
  const retainedKeys = new Set();
  const conflicts = [];
  const conflictKeys = new Set();
  let addedCount = 0;
  let updatedCount = 0;
  let removedCount = 0;

  const updatedSources = [];
  for (const source of videoSources) {
    if (source.subscriptionId !== subscriptionId) {
      updatedSources.push(source);
      continue;
    }

    const sourceKey = sourceIdentity(source);
    const next = incomingByKey.get(sourceKey);
    if (!next) {
      if (reconcile) {
        removedCount += 1;
        continue;
      }
      updatedSources.push(source);
      continue;
    }

    retainedKeys.add(next.url);
    if (reconcile) {
      if (source.name !== next.name || source.key !== next.key) updatedCount += 1;
      updatedSources.push({
        ...source,
        name: next.name,
        key: next.key,
        url: next.url,
        sourceKey: next.url,
        type: "video",
      });
    } else {
      updatedSources.push(source);
    }
  }

  for (const next of incomingSources) {
    if (retainedKeys.has(next.url)) continue;
    if (occupiedUrls.has(next.url)) {
      conflicts.push(next);
      conflictKeys.add(next.url);
      continue;
    }

    const previous = previousByKey.get(next.url);
    const changedRemotely = previous && (previous.name !== next.name || previous.key !== next.key);
    if (previous && !changedRemotely && !knownConflictKeys.has(next.url)) continue;

    occupiedUrls.add(next.url);
    retainedKeys.add(next.url);
    addedCount += 1;
    updatedSources.push({
      id: createImportedSourceId(subscriptionId, next.url),
      name: next.name,
      key: next.key,
      url: next.url,
      enabled: next.enabled !== false,
      type: "video",
      subscriptionId,
      sourceKey: next.url,
    });
  }

  return {
    sources: updatedSources,
    counts: { added: addedCount, updated: updatedCount, removed: removedCount, conflicts: conflicts.length },
    conflicts,
    conflictKeys: [...conflictKeys],
  };
}

export function detachSubscriptionSources(videoSources, subscriptionId, removeSources = false) {
  if (removeSources) {
    return videoSources.filter((source) => source.subscriptionId !== subscriptionId);
  }
  return videoSources.map((source) => {
    if (source.subscriptionId !== subscriptionId) return source;
    const { subscriptionId: ignoredSubscription, sourceKey: ignoredKey, ...manualSource } = source;
    return manualSource;
  });
}
