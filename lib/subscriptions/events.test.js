import { describe, expect, test, mock } from "bun:test";
import { createSubscriptionEventBus } from "./events";

describe("subscription event bus", () => {
  test("delivers events, supports unsubscribe and isolates listener errors", () => {
    const onError = mock(() => {});
    const bus = createSubscriptionEventBus({ onError });
    const received = [];
    const unsubscribe = bus.subscribe((event) => received.push(event.type));
    bus.subscribe(() => { throw new Error("listener failed"); });
    const otherUnsubscribe = bus.subscribe((event) => received.push(`${event.type}:other`));

    bus.emit({ type: "one" });
    expect(received).toEqual(["one", "one:other"]);
    expect(onError).toHaveBeenCalledTimes(1);

    unsubscribe();
    unsubscribe();
    bus.emit({ type: "two" });
    expect(received).toEqual(["one", "one:other", "two:other"]);
    expect(bus.size()).toBe(2);

    otherUnsubscribe();
    expect(bus.size()).toBe(1);
    bus.clear();
    expect(bus.size()).toBe(0);
  });

  test("rejects non-function listeners", () => {
    const bus = createSubscriptionEventBus();
    expect(() => bus.subscribe(null)).toThrow(TypeError);
  });
});
