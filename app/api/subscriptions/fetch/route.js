import { NextResponse } from "next/server";
import { decrypt } from "@/lib/session-token";
import { fetchSubscriptionResource } from "@/lib/subscriptions/fetchResource";
import { parseSubscriptionConfig } from "@/lib/subscriptions/parse";
import { SubscriptionError } from "@/lib/subscriptions/errors";

function getSessionToken(request) {
  const cookies = request.headers.get("cookie")?.split(";") ?? [];
  for (const cookie of cookies) {
    const separator = cookie.indexOf("=");
    if (separator === -1 || cookie.slice(0, separator).trim() !== "session") continue;
    try {
      return decodeURIComponent(cookie.slice(separator + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
}

export async function POST(request, options = {}) {
  const fetchResource = options.fetchResource ?? fetchSubscriptionResource;
  const token = getSessionToken(request);
  let session = null;
  try {
    session = token ? await decrypt(token) : null;
  } catch {
    session = null;
  }
  if (!session?.authenticated) {
    return NextResponse.json({ success: false, code: "UNAUTHORIZED", error: "请先登录" }, {
      status: 401,
      headers: { "Cache-Control": "no-store" },
    });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, code: "INVALID_BODY", error: "请求内容必须是 JSON" }, { status: 400 });
  }

  try {
    const resource = await fetchResource(body?.url);
    const config = parseSubscriptionConfig(resource.text);
    return NextResponse.json({
      success: true,
      config: {
        name: config.name,
        format: config.format,
        sources: config.sources,
        sourceCount: config.sourceCount,
      },
      etag: resource.etag,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const known = error instanceof SubscriptionError || (
      typeof error?.code === "string" && Number.isInteger(error?.status)
    );
    const status = known ? error.status ?? 400 : 500;
    const message = known ? error.message : "订阅检查失败";
    return NextResponse.json({
      success: false,
      code: known ? error.code : "SUBSCRIPTION_FETCH_FAILED",
      error: message,
    }, {
      status,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
