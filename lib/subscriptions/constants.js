export const SUBSCRIPTION_LIMITS = {
  maxSources: 100,
  maxSubscriptions: 50,
  maxNameLength: 64,
  maxSourceNameLength: 128,
  maxKeyLength: 128,
  maxDescriptionLength: 500,
  maxUrlLength: 2048,
  maxResponseBytes: 512 * 1024,
  requestTimeoutMs: 8000,
  maxRedirects: 5,
  maxAttempts: 3,
  retryBaseDelayMs: 500,
  checkConcurrency: 3,
};

export const SUBSCRIPTION_CHECK_STATUS = {
  idle: "idle",
  created: "created",
  updated: "updated",
  unchanged: "unchanged",
  error: "error",
};

export const SUBSCRIPTION_EVENTS = {
  added: "subscription.added",
  updated: "subscription.updated",
  created: "subscription.created",
  unchanged: "subscription.unchanged",
  error: "subscription.error",
  removed: "subscription.removed",
};
