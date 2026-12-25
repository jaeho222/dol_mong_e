import type { components } from "./schema";

type S = components["schemas"];
export type Report = S["Report"];
export type RegionResult = S["RegionResult"];
export type Conditions = S["ConditionsOut"];
export type Mentioned = S["MentionedConditions"];
export type Factor = Conditions["priorities"][number];
export type Evidence = S["Evidence"];
export type BudgetAlternatives = S["BudgetAlternatives"];
export type Rehearsal = S["Rehearsal"];
export type Method = S["Method"];
export type Ops = S["Ops"];
export type Health = S["Health"];
export type Proposal = S["Proposal"];
export type QuickReply = S["QuickReply"];
export type ConsultStep = S["ConsultStep"];
export type ConsultDone = S["ConsultDone"];
export type ConsultEvent =
  | ConsultStep
  | ConsultDone
  | S["ConsultLine"]
  | S["ConsultReset"]
  | S["ConsultProposal"]
  | S["ConsultError"];

/** 서버 컴포넌트 전용. 브라우저는 app/api 프록시를 거친다. */
export async function fromApi<T>(path: string, body?: unknown): Promise<T> {
  const base = process.env.API_URL ?? "http://localhost:8000";
  const res = await fetch(`${base}/api${path}`, {
    cache: "no-store",
    ...(body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) throw new Error(`API ${path} ${res.status}`);
  return res.json() as Promise<T>;
}

/** 브라우저에서 부른다. 실패하면 화면에 그대로 보여 줄 수 있는 문장을 담아 던진다. */
export async function post<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("인터넷 연결을 확인하고 다시 시도해 주세요.");
  }
  if (res.ok) return res.json() as Promise<T>;
  const detail = await res.json().then((b) => b.detail, () => null);
  throw new Error(typeof detail === "string" ? detail : "계산하지 못했어요. 조건을 확인하고 다시 시도해 주세요.");
}
