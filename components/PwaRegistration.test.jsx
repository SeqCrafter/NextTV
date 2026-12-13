import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { Window } from "happy-dom";

const originalNodeEnv = process.env.NODE_ENV;
const originalDescriptors = new Map();
let testWindow;
let registerMock;
let warnMock;
let React;
let act;
let createRoot;
let PwaRegistration;

async function renderRegistration() {
  const container = testWindow.document.createElement("div");
  testWindow.document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(<PwaRegistration />));
  return root;
}

beforeEach(async () => {
  testWindow = new Window({ url: "https://nexttv.test/" });
  registerMock = mock(async () => ({}));
  warnMock = mock(() => {});

  Object.defineProperty(testWindow, "isSecureContext", { configurable: true, value: true });
  const serviceWorker = { register: registerMock };
  Object.defineProperty(testWindow.navigator, "serviceWorker", {
    configurable: true,
    value: serviceWorker,
  });

  const globals = {
    window: testWindow,
    document: testWindow.document,
    navigator: testWindow.navigator,
    IS_REACT_ACT_ENVIRONMENT: true,
    console: { ...console, warn: warnMock },
  };
  for (const [name, value] of Object.entries(globals)) {
    originalDescriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  }

  React = await import("react");
  ({ act } = await import("react"));
  ({ createRoot } = await import("react-dom/client"));
  ({ PwaRegistration } = await import("./PwaRegistration"));
});

afterEach(async () => {
  process.env.NODE_ENV = originalNodeEnv;
  await testWindow.happyDOM.abort();
  for (const [name, descriptor] of originalDescriptors) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
  originalDescriptors.clear();
});

describe("PwaRegistration", () => {
  test("registers the production service worker after load", async () => {
    process.env.NODE_ENV = "production";
    Object.defineProperty(testWindow.document, "readyState", { configurable: true, value: "complete" });
    const root = await renderRegistration();

    expect(registerMock).toHaveBeenCalledTimes(1);
    expect(registerMock).toHaveBeenCalledWith("/serwist/sw.js", {
      scope: "/",
      updateViaCache: "none",
    });
    await act(async () => root.unmount());
  });

  test("does not register in development", async () => {
    process.env.NODE_ENV = "development";
    Object.defineProperty(testWindow.document, "readyState", { configurable: true, value: "complete" });
    const root = await renderRegistration();

    expect(registerMock).not.toHaveBeenCalled();
    await act(async () => root.unmount());
  });

  test("does not register in an insecure context", async () => {
    process.env.NODE_ENV = "production";
    Object.defineProperty(testWindow, "isSecureContext", { configurable: true, value: false });
    const root = await renderRegistration();

    expect(registerMock).not.toHaveBeenCalled();
    await act(async () => root.unmount());
  });

  test("captures registration failures without breaking the page", async () => {
    process.env.NODE_ENV = "production";
    registerMock.mockRejectedValue(new Error("blocked"));
    Object.defineProperty(testWindow.document, "readyState", { configurable: true, value: "complete" });
    const root = await renderRegistration();
    await act(async () => Promise.resolve());

    expect(warnMock).toHaveBeenCalledTimes(1);
    await act(async () => root.unmount());
  });
});
