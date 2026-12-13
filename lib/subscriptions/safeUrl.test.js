import { describe, expect, test } from "bun:test";
import { assertSafeSubscriptionUrl, isBlockedIp } from "./safeUrl";

const publicLookup = async () => [{ address: "93.184.216.34", family: 4 }];
const privateLookup = async () => [{ address: "192.168.1.10", family: 4 }];

describe("subscription URL safety", () => {
  test.each([
    ["127.0.0.1", true],
    ["10.2.3.4", true],
    ["172.16.0.1", true],
    ["172.31.255.255", true],
    ["192.168.1.1", true],
    ["169.254.169.254", true],
    ["100.64.0.1", true],
    ["0.0.0.0", true],
    ["93.184.216.34", false],
    ["::1", true],
    ["fc00::1", true],
    ["fe80::1", true],
    ["::ffff:127.0.0.1", true],
    ["::ffff:7f00:1", true],
    ["0:0:0:0:0:ffff:a9fe:a9fe", true],
    ["64:ff9b::8.8.8.8", true],
    ["::127.0.0.1", true],
    ["fec0::1", true],
    ["2001:db8::1", true],
    ["2606:4700:4700::1111", false],
  ])("classifies %s as blocked=%p", (address, expected) => {
    expect(isBlockedIp(address)).toBe(expected);
  });

  test("marks temporary DNS failures retryable but NXDOMAIN deterministic", async () => {
    const again = async () => { throw Object.assign(new Error("try again"), { code: "EAI_AGAIN" }); };
    const missing = async () => { throw Object.assign(new Error("not found"), { code: "ENOTFOUND" }); };
    await expect(assertSafeSubscriptionUrl("https://public.example/config", { lookup: again }))
      .rejects.toMatchObject({ code: "DNS_FAILED", retryable: true });
    await expect(assertSafeSubscriptionUrl("https://public.example/config", { lookup: missing }))
      .rejects.toMatchObject({ code: "DNS_FAILED", retryable: false });
  });

  test("accepts public host after DNS resolution", async () => {
    const url = await assertSafeSubscriptionUrl("https://public.example/config", { lookup: publicLookup });
    expect(url.hostname).toBe("public.example");
  });

  test("rejects localhost, credentials, and private DNS results", async () => {
    await expect(assertSafeSubscriptionUrl("http://localhost/config", { lookup: publicLookup })).rejects.toThrow("本地主机");
    await expect(assertSafeSubscriptionUrl("https://user:pass@public.example/config", { lookup: publicLookup })).rejects.toThrow("用户名或密码");
    await expect(assertSafeSubscriptionUrl("https://rebind.example/config", { lookup: privateLookup })).rejects.toThrow("不允许的地址");
  });
});
