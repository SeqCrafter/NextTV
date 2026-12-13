import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { Window } from "happy-dom";

let testWindow;
let container;
let root;
let React;
let act;
let createRoot;
let SubscriptionPanel;
let subscriptionsStore;
let settingsStore;
let checkSubscriptionMock;
let checkAllMock;
let subscriptionEvents;
let TestDialog;
const originalGlobalDescriptors = new Map();

beforeAll(async () => {
  testWindow = new Window({ url: "https://nexttv.test/settings" });
  const globals = {
    window: testWindow,
    document: testWindow.document,
    navigator: testWindow.navigator,
    HTMLElement: testWindow.HTMLElement,
    HTMLInputElement: testWindow.HTMLInputElement,
    SVGElement: testWindow.SVGElement,
    Element: testWindow.Element,
    Node: testWindow.Node,
    Event: testWindow.Event,
    MouseEvent: testWindow.MouseEvent,
    localStorage: testWindow.localStorage,
    getComputedStyle: testWindow.getComputedStyle.bind(testWindow),
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  for (const [name, value] of Object.entries(globals)) {
    originalGlobalDescriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  }

  checkSubscriptionMock = mock(async () => ({ result: "unchanged" }));
  checkAllMock = mock(async () => []);
  TestDialog = function TestDialog({ isOpen, label, children }) {
    return isOpen ? <div role="dialog" aria-label={label}>{children}</div> : null;
  };

  React = await import("react");
  ({ act } = await import("react"));
  ({ createRoot } = await import("react-dom/client"));
  ({ SubscriptionPanel } = await import("./SubscriptionPanel"));
  ({ useSubscriptionsStore: subscriptionsStore } = await import("@/store/useSubscriptionsStore"));
  ({ useSettingsStore: settingsStore } = await import("@/store/useSettingsStore"));
  ({ subscriptionEvents } = await import("@/lib/subscriptions/events"));
});

beforeEach(() => {
  subscriptionEvents.clear();
  subscriptionsStore.setState({ subscriptions: [] });
  settingsStore.setState({ videoSources: [] });
  checkSubscriptionMock.mockClear();
  checkAllMock.mockClear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  if (root) await act(async () => root.unmount());
  root = null;
  container.remove();
});

afterAll(async () => {
  await testWindow.happyDOM.abort();
  for (const [name, descriptor] of originalGlobalDescriptors) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
  originalGlobalDescriptors.clear();
});

describe("SubscriptionPanel", () => {
  test("adds a subscription through the accessible form", async () => {
    await act(async () => root.render(<SubscriptionPanel runtime={{ checkSubscription: checkSubscriptionMock, checkAllSubscriptions: checkAllMock }} Dialog={TestDialog} />));
    expect(subscriptionEvents.size()).toBe(1);
    const addButton = [...container.querySelectorAll("button")].find((button) => button.textContent.includes("添加订阅"));
    await act(async () => addButton.dispatchEvent(new MouseEvent("click", { bubbles: true })));

    const input = container.querySelector("#subscription-url");
    const setter = Object.getOwnPropertyDescriptor(testWindow.HTMLInputElement.prototype, "value").set;
    await act(async () => {
      setter.call(input, "https://config.example/json");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const form = container.querySelector("form");
    await act(async () => form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));

    expect(subscriptionsStore.getState().subscriptions).toHaveLength(1);
    expect(container.textContent).toContain("config.example");
  });

  test("checks a subscription and removes it with its sources", async () => {
    subscriptionsStore.getState().addSubscription({ name: "Config", url: "https://config.example" }, { id: "sub_1" });
    settingsStore.setState({
      videoSources: [{ id: "one", url: "https://one.example/api", subscriptionId: "sub_1", sourceKey: "https://one.example/api" }],
    });
    await act(async () => root.render(<SubscriptionPanel runtime={{ checkSubscription: checkSubscriptionMock, checkAllSubscriptions: checkAllMock }} Dialog={TestDialog} />));

    const check = container.querySelector('button[aria-label="检查订阅 Config"]');
    await act(async () => check.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(checkSubscriptionMock).toHaveBeenCalledWith("sub_1");

    const remove = container.querySelector('button[aria-label="取消订阅 Config"]');
    await act(async () => remove.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    const removeSources = [...container.querySelectorAll("button")].find((button) => button.textContent.includes("移除订阅及来源"));
    await act(async () => removeSources.dispatchEvent(new MouseEvent("click", { bubbles: true })));

    expect(subscriptionsStore.getState().subscriptions).toHaveLength(0);
    expect(settingsStore.getState().videoSources).toHaveLength(0);
  });

  test("unsubscribes from global events when unmounted", async () => {
    await act(async () => root.render(<SubscriptionPanel runtime={{ checkSubscription: checkSubscriptionMock, checkAllSubscriptions: checkAllMock }} Dialog={TestDialog} />));
    expect(subscriptionEvents.size()).toBe(1);
    await act(async () => root.unmount());
    expect(subscriptionEvents.size()).toBe(0);
    root = null;
  });
});
