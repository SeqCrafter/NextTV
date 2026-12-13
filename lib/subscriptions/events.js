export function createSubscriptionEventBus({ onError } = {}) {
  const listeners = new Set();

  function subscribe(listener) {
    if (typeof listener !== "function") throw new TypeError("事件监听器必须是函数");
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function emit(event) {
    for (const listener of [...listeners]) {
      try {
        listener(event);
      } catch (error) {
        onError?.(error, listener);
      }
    }
  }

  function clear() {
    listeners.clear();
  }

  function size() {
    return listeners.size;
  }

  return { subscribe, emit, clear, size };
}

export const subscriptionEvents = createSubscriptionEventBus();

export function subscribeToSubscriptionEvents(listener) {
  return subscriptionEvents.subscribe(listener);
}
