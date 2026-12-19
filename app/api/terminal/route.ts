import { isIP } from "node:net";
import { z } from "zod";
import {
  access,
  baseHost,
  commit,
  guard,
  host,
  identity,
  sameOrigin,
  service,
} from "../../../lib/server";
import { firmInput, command, id } from "../../../lib/contracts";
import { start, apply, project } from "../../../lib/engine";
import { blank } from "../../../lib/shared";
import { upload, checkout } from "../../../lib/media";
const respond = (x: unknown, status = 200) =>
  Response.json(x, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
async function run(req: Request) {
  try {
    const post = req.method === "POST";
    if (post) sameOrigin(req);
    if (
      !process.env.SUPABASE_URL ||
      !process.env.SUPABASE_SERVICE_ROLE_KEY ||
      !process.env.SUPABASE_ANON_KEY ||
      !process.env.SITE_URL
    )
      return respond({ setup: true, firm: blank, base: "" });
    const u = await identity(),
      s = service(),
      base = new URL(process.env.SITE_URL).origin,
      url = new URL(req.url);
    let baseFirm = blank;
    if (!baseHost(req)) {
      const { data } = await s
        .from("firms")
        .select("id,name,accent,logo,domain")
        .eq("domain", host(req))
        .single();
      guard(data);
      baseFirm = data;
    }
    if (!u) return respond({ login: true, firm: baseFirm, base });
    let file: File | undefined, raw;
    if (post) {
      if (req.headers.get("content-type")?.includes("multipart/form-data")) {
        const f = await req.formData();
        raw = JSON.parse(String(f.get("body")));
        const obj = f.get("file");
        guard(obj instanceof File);
        file = obj;
      } else raw = await req.json();
    }
    const cmd = raw?.cmd;
    const key = url.searchParams.get("id");
    if (!key || cmd?.type === "brand" || cmd?.type === "create") {
      guard(baseHost(req));
      let { data: firm } = await s
        .from("firms")
        .select("id,name,accent,logo,domain")
        .eq("owner_id", u.uid)
        .maybeSingle();
      if (cmd?.type === "brand") {
        const val = firmInput.parse(cmd.data);
        const q = firm
          ? s.from("firms").update(val).eq("id", firm.id)
          : s.from("firms").insert({ ...val, owner_id: u.uid });
        const { data } = await q.select("id,name,accent,logo,domain").single();
        guard(data);
        firm = data;
      }
      if (cmd?.type === "create") {
        guard(firm);
        const admin = (
          await s
            .from("admins")
            .select("user_id")
            .eq("user_id", u.uid)
            .maybeSingle()
        ).data;
        const record = start(
          cmd.data,
          firm.id,
          { ...u, role: "owner" },
          !!admin,
        );
        await commit(record);
        return respond({ redirect: "/?id=" + record.deal.id });
      }
      const rooms = firm
        ? (
            await s
              .from("deals")
              .select("id,payload->title,payload->created,payload->closed")
              .eq("firm_id", firm.id)
              .order("updated_at", { ascending: false })
          ).data
        : [];
      guard(rooms);
      return respond({ firm: firm || blank, rooms, email: u.email, base });
    }
    const { actor, record, firm } = await access(req, id.parse(key));
    let next = record;
    if (post) {
      guard(
        raw.version === record.events.length,
        "Le dossier a changé. Actualisez avant de continuer.",
      );
      if (cmd.type === "pay") {
        guard(
          actor.role === "owner" && !record.deal.payment && !record.deal.closed,
        );
        return respond({ redirect: await checkout(key) });
      }
      guard(!cmd?.item?.key && cmd.type !== "download");
      const ip = process.env.VERCEL
        ? req.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim()
        : process.env.NODE_ENV === "development"
          ? "127.0.0.1"
          : undefined;
      let uploaded: string | undefined;
      if (file) {
        guard(actor.role === "owner" && cmd.type === "add");
        uploaded = await upload(file);
        cmd.item.key = uploaded;
      }
      try {
        const parsed = command.parse(cmd);
        next = apply(record, actor, parsed, ip && isIP(ip) ? ip : "");
        await commit(next);
      } catch (e) {
        if (uploaded) await s.storage.from("room-pdfs").remove([uploaded]);
        throw e;
      }
      if (cmd.type === "remove") {
        const k = record.deal.items.find((i) => i.id === cmd.item)?.key;
        if (k) await s.storage.from("room-pdfs").remove([k]);
      }
    }
    return respond({
      firm,
      view: project(next, actor),
      base: firm.domain ? "https://" + firm.domain : base,
      email: u.email,
    });
  } catch (e) {
    return respond(
      {
        error:
          e instanceof z.ZodError
            ? "Vérifiez les champs saisis."
            : e instanceof Error && e.message.length < 115
              ? e.message
              : "Accès indisponible.",
      },
      400,
    );
  }
}
export const GET = run;
export const POST = run;
