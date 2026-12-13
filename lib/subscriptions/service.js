import { SUBSCRIPTION_CHECK_STATUS, SUBSCRIPTION_EVENTS, SUBSCRIPTION_LIMITS } from "./constants";
import { SubscriptionError, toSubscriptionErrorMessage } from "./errors";
import { createSourceFingerprint } from "./fingerprint";
import { diffSubscriptionSources } from "./merge";

export function isRetryableSubscriptionError(error) {
  if (error instanceof SubscriptionError) {
    return !["SUBSCRIPTION_REMOVED", "SUBSCRIPTION_STALE", "SUBSCRIPTION_DISABLED"].includes(error.code) && error.retryable;
  }
  if (["SUBSCRIPTION_REMOVED", "SUBSCRIPTION_STALE", "SUBSCRIPTION_DISABLED"].includes(error?.code)) return false;
  return error?.retryable !== false && error?.status !== 400 && error?.status !== 401 && error?.status !== 403 && error?.status !== 404 && error?.status !== 422;
}

function subscriptionRevision(subscription) {
  return subscription?.revision ?? 0;
}

function isSameCheckGeneration(current, original) {
  return Boolean(current)
    && current.url === original.url
    && current.enabled !== false
    && current.generation === original.generation
    && subscriptionRevision(current) === subscriptionRevision(original);
}

function assertCurrentGeneration(current, original) {
  if (!current || current.id !== original.id) {
    throw new SubscriptionError("SUBSCRIPTION_REMOVED", "订阅已取消");
  }
  if (!isSameCheckGeneration(current, original)) {
    throw new SubscriptionError("SUBSCRIPTION_STALE", "订阅已修改，本次检查结果已丢弃");
  }
}

export function createSubscriptionService(options) {
  const {
    findSubscription,
    listSubscriptions,
    beginCheck,
    completeCheck,
    failCheck,
    loadConfig,
    emit,
    now = () => Date.now(),
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    maxAttempts = SUBSCRIPTION_LIMITS.maxAttempts,
    retryBaseDelayMs = SUBSCRIPTION_LIMITS.retryBaseDelayMs,
    concurrency = SUBSCRIPTION_LIMITS.checkConcurrency,
  } = options;
  const inFlight = new Map();

  async function loadWithRetry(subscription) {
    let lastError;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const currentBeforeAttempt = findSubscription(subscription.id);
        if (!isSameCheckGeneration(currentBeforeAttempt, subscription)) {
          assertCurrentGeneration(currentBeforeAttempt, subscription);
        }
        return await loadConfig(subscription);
      } catch (error) {
        const currentAfterError = findSubscription(subscription.id);
        if (!isSameCheckGeneration(currentAfterError, subscription)) {
          assertCurrentGeneration(currentAfterError, subscription);
        }
        lastError = error;
        const retryable = isRetryableSubscriptionError(error);
        if (!retryable || attempt >= maxAttempts) break;
        await sleep(retryBaseDelayMs * 2 ** (attempt - 1));
      }
    }
    throw lastError;
  }

  async function checkSubscription(id) {
    const subscription = findSubscription(id);
    if (!subscription) {
      throw new SubscriptionError("SUBSCRIPTION_NOT_FOUND", "订阅不存在");
    }
    if (!subscription.enabled) {
      throw new SubscriptionError("SUBSCRIPTION_DISABLED", "订阅已停用");
    }

    const existing = inFlight.get(id);
    if (existing && isSameCheckGeneration(subscription, existing.subscription)) return existing.promise;

    const entry = { subscription, promise: null };
    const task = (async () => {
      const startedAt = now();
      beginCheck(id, { startedAt });
      try {
        const config = await loadWithRetry(subscription);
        const current = findSubscription(id);
        assertCurrentGeneration(current, subscription);

        const hasSnapshot = Array.isArray(current.snapshot?.sources);
        const previousSources = current.snapshot?.sources ?? [];
        const previousFingerprint = current.fingerprint ?? (hasSnapshot ? createSourceFingerprint(previousSources) : null);
        const fingerprint = createSourceFingerprint(config.sources);
        const diff = diffSubscriptionSources(previousSources, config.sources);
        const result = !hasSnapshot
          ? SUBSCRIPTION_CHECK_STATUS.created
          : fingerprint === previousFingerprint
            ? SUBSCRIPTION_CHECK_STATUS.unchanged
            : SUBSCRIPTION_CHECK_STATUS.updated;
        const checkedAt = now();
        const completion = {
          config,
          fingerprint,
          diff,
          result,
          checkedAt,
          expectedRevision: current.revision ?? 0,
          expectedGeneration: current.generation,
          expectedUrl: current.url,
        };
        const applied = completeCheck(id, completion);
        if (!applied) throw new SubscriptionError("SUBSCRIPTION_STALE", "订阅已修改，本次检查结果已丢弃");

        const eventType = result === SUBSCRIPTION_CHECK_STATUS.created
          ? SUBSCRIPTION_EVENTS.created
          : result === SUBSCRIPTION_CHECK_STATUS.unchanged
            ? SUBSCRIPTION_EVENTS.unchanged
            : SUBSCRIPTION_EVENTS.updated;
        emit?.({
          type: eventType,
          subscriptionId: id,
          url: current.url,
          result,
          counts: applied.counts ?? diff.counts,
          checkedAt,
        });
        return { id, result, counts: applied.counts ?? diff.counts, checkedAt };
      } catch (error) {
        if (error instanceof SubscriptionError && ["SUBSCRIPTION_REMOVED", "SUBSCRIPTION_STALE", "SUBSCRIPTION_DISABLED"].includes(error.code)) throw error;
        const checkedAt = now();
        const message = toSubscriptionErrorMessage(error);
        const failed = failCheck(id, {
          error: message,
          checkedAt,
          expectedRevision: subscription.revision ?? 0,
          expectedGeneration: subscription.generation,
          expectedUrl: subscription.url,
        });
        if (failed) {
          emit?.({
            type: SUBSCRIPTION_EVENTS.error,
            subscriptionId: id,
            url: subscription.url,
            error: message,
            checkedAt,
          });
        }
        if (error instanceof SubscriptionError && ["SUBSCRIPTION_REMOVED", "SUBSCRIPTION_STALE", "SUBSCRIPTION_DISABLED"].includes(error.code)) throw error;
        return { id, result: SUBSCRIPTION_CHECK_STATUS.error, error: message, checkedAt };
      } finally {
        if (inFlight.get(id) === entry) inFlight.delete(id);
      }
    })();
    entry.promise = task;

    inFlight.set(id, entry);
    return task;
  }

  async function checkAllSubscriptions() {
    const pending = listSubscriptions().filter((subscription) => subscription.enabled);
    const results = [];
    let cursor = 0;
    const workerCount = Math.min(concurrency, pending.length);
    const workers = Array.from({ length: workerCount }, async () => {
      while (cursor < pending.length) {
        const index = cursor;
        cursor += 1;
        const subscription = pending[index];
        try {
          results[index] = await checkSubscription(subscription.id);
        } catch (error) {
          if (["SUBSCRIPTION_NOT_FOUND", "SUBSCRIPTION_STALE", "SUBSCRIPTION_REMOVED", "SUBSCRIPTION_DISABLED"].includes(error?.code)) {
            results[index] = { id: subscription.id, result: "skipped", reason: error.code };
          } else {
            results[index] = {
              id: subscription.id,
              result: SUBSCRIPTION_CHECK_STATUS.error,
              error: toSubscriptionErrorMessage(error),
            };
          }
        }
      }
    });
    await Promise.all(workers);
    return results.filter(Boolean);
  }

  function pendingCount() {
    return inFlight.size;
  }

  function clear() {
    inFlight.clear();
  }

  return { checkSubscription, checkAllSubscriptions, pendingCount, loadWithRetry };
}
