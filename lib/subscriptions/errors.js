export class SubscriptionError extends Error {
  constructor(code, message, options = {}) {
    super(message, options);
    this.name = "SubscriptionError";
    this.code = code;
    this.status = options.status;
    this.retryable = Boolean(options.retryable);
  }
}

export function subscriptionError(code, message, options) {
  return new SubscriptionError(code, message, options);
}

export function toSubscriptionErrorMessage(error) {
  if (error instanceof SubscriptionError) return error.message;
  if (error?.name === "AbortError" || error?.code === "TIMEOUT") {
    return "检查超时，请稍后重试";
  }
  return "检查失败，请确认订阅地址可访问后重试";
}
