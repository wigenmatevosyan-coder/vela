import "server-only";
import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  type RecordSet,
  type Actor,
  type Firm,
  apply,
  principal,
  verify,
  paid,
} from "./engine";
export const service = () =>
  createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
export const anon = () =>
  createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
export function guard(ok: unknown, msg = "Accès indisponible"): asserts ok {
  if (!ok) throw Error(msg);
}
export async function identity() {
  const token = (await cookies()).get("vela")?.value;
  if (!token) return null;
  const {
    data: { user },
  } = await anon().auth.getUser(token);
  if (!user?.email_confirmed_at || !user.email) return null;
  return { uid: user.id, email: user.email.toLowerCase() };
}
export async function getRecord(id: string) {
  const s = service(),
    result = await s
      .from("deals")
      .select("version,payload")
      .eq("id", z.uuid().parse(id))
      .single();
  guard(result.data);
  const events: RecordSet["events"] = [];
  while (events.length < result.data.version) {
    const page = await s
      .from("ledger")
      .select("event")
      .eq("deal_id", id)
      .gt("version", events.length)
      .lte("version", result.data.version)
      .order("version")
      .limit(500);
    guard(page.data?.length);
    events.push(...page.data.map((x) => x.event));
  }
  const r: RecordSet = { deal: result.data.payload, events };
  guard(verify(r), "Intégrité du journal non vérifiée");
  return r;
}
export function host(req: Request) {
  return new URL(req.url).hostname.toLowerCase();
}
export function baseHost(req: Request) {
  return new URL(process.env.SITE_URL!).hostname === host(req);
}
export async function access(req: Request, id: string) {
  const u = await identity();
  guard(u);
  const record = await getRecord(id);
  const token = new URL(req.url).searchParams.get("token") || undefined;
  const actor = principal(record, u, token);
  const { data: f } = await service()
    .from("firms")
    .select("id,name,accent,logo,domain,owner_id")
    .eq("id", record.deal.firmId)
    .single();
  guard(
    f &&
      f.owner_id === record.deal.owner &&
      (baseHost(req) || f.domain === host(req)),
  );
  const { owner_id, ...firm } = f;
  return { record, actor, firm: firm as Firm };
}
export async function commit(r: RecordSet) {
  const { error } = await service().rpc("commit_deal", {
    p_id: r.deal.id,
    p_firm: r.deal.firmId,
    p_expected: r.events.length - 1,
    p_payload: r.deal,
    p_event: r.events.at(-1),
  });
  if (error)
    throw Error(
      error.code === "40001"
        ? "Version modifiée. Actualisez la page."
        : "Écriture impossible.",
    );
}
export async function persist(r: RecordSet, a: Actor, cmd: unknown, ip = "") {
  await commit(apply(r, a, cmd, ip));
}
export async function settle(id: string, session: string) {
  const r = await getRecord(id);
  if (r.deal.payment === session) return;
  await commit(paid(r, session));
}
export function sameOrigin(req: Request) {
  guard(req.headers.get("origin") === new URL(req.url).origin);
}
