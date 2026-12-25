import type { NextRequest } from "next/server";

// 브라우저는 같은 도메인만 부르고 백엔드는 밖에 열지 않는다. 상담 답은 받는 대로 흘려보낸다.
async function proxy(req: NextRequest) {
  const base = process.env.API_URL ?? "http://localhost:8000";
  const ip = req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "unknown";
  try {
    const res = await fetch(`${base}${req.nextUrl.pathname}${req.nextUrl.search}`, {
      method: req.method,
      headers: { "content-type": "application/json", "x-client-ip": ip },
      body: req.method === "POST" ? await req.text() : undefined,
      cache: "no-store",
      signal: req.signal, // 사용자가 창을 닫으면 백엔드의 모델 호출도 멈춘다
    });
    return new Response(res.body, {
      status: res.status,
      headers: { "content-type": res.headers.get("content-type") ?? "application/json", "cache-control": "no-store, no-transform" },
    });
  } catch {
    return Response.json({ detail: "계산 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요." }, { status: 502 });
  }
}

export { proxy as GET, proxy as POST };
