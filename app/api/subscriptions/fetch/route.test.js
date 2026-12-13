import { beforeEach, describe, expect, test, mock } from "bun:test";
import { SignJWT } from "jose";

const fetchResource = mock();
const { POST } = await import("./route");
const post = (request) => POST(request, { fetchResource });

function request(body = { url: "https://public.example/config" }, token = null) {
  return new Request("http://localhost/api/subscriptions/fetch", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Cookie: `session=${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  process.env.SESSION_SECRET = "subscription-route-test-secret";
  fetchResource.mockReset();
});

describe("POST /api/subscriptions/fetch", () => {
  test("returns 401 without a valid session", async () => {
    const response = await post(request());
    expect(response.status).toBe(401);
    expect(fetchResource).not.toHaveBeenCalled();
  });

  test("returns 401 for a malformed or expired session token", async () => {
    const response = await post(request({}, "not-a-valid-jwt"));
    expect(response.status).toBe(401);
    expect(fetchResource).not.toHaveBeenCalled();
  });

  test("returns only normalized config for an authenticated request", async () => {
    const token = await new SignJWT({ authenticated: true })
      .setProtectedHeader({ alg: "HS256" })
      .sign(new TextEncoder().encode(process.env.SESSION_SECRET));
    fetchResource.mockResolvedValue({
      text: JSON.stringify({ sources: [{ name: "One", url: "https://one.example/api" }], liveSources: [] }),
      etag: '"etag"',
    });
    const response = await post(request({}, token));
    const data = await response.json();
    expect(response.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.config.sourceCount).toBe(1);
    expect(data.config.sources[0].url).toBe("https://one.example/api");
    expect(data.config.liveSources).toBeUndefined();
  });

  test("maps controlled subscription errors without stack traces", async () => {
    const token = await new SignJWT({ authenticated: true })
      .setProtectedHeader({ alg: "HS256" })
      .sign(new TextEncoder().encode(process.env.SESSION_SECRET));
    fetchResource.mockRejectedValue(Object.assign(new Error("不允许访问内网或保留地址"), {
      name: "SubscriptionError",
      code: "BLOCKED_HOST",
      status: 400,
    }));
    const response = await post(request({ url: "http://127.0.0.1" }, token));
    const data = await response.json();
    expect(response.status).toBe(400);
    expect(data.code).toBe("BLOCKED_HOST");
    expect(JSON.stringify(data)).not.toContain("stack");
  });
});
