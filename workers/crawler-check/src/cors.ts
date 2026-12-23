import type { Env } from "./types";

const STATIC_ALLOW = new Set(["https://www.runbloom.ai", "https://runbloom.ai"]);

function previewAllowed(origin: string): boolean {
  try {
    const url = new URL(origin);
    if (url.protocol !== "https:") return false;
    const host = url.hostname;
    if (/^bloom-landing.*\.vercel\.app$/i.test(host)) return true;
    if (/^.+-calebsattler12s-projects\.vercel\.app$/i.test(host)) return true;
    return false;
  } catch {
    return false;
  }
}

export function corsHeaders(request: Request, env: Env): HeadersInit {
  const origin = request.headers.get("Origin") || "";
  const allowPreview = env.ALLOW_VERCEL_PREVIEW_CORS === "true";
  const allowed =
    STATIC_ALLOW.has(origin) || (allowPreview && origin && previewAllowed(origin));

  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
  if (allowed) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

export function jsonResponse(
  request: Request,
  env: Env,
  status: number,
  body: unknown
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders(request, env),
    },
  });
}
