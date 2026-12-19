import {
  principal,
  project,
  apply,
  start,
  verify,
  type Actor,
  type RecordSet,
  type Firm,
} from "../lib/engine";
import { firmInput } from "../lib/contracts";
import type { Snapshot } from "../lib/shared";
export const identity = {
  role: "owner",
  email: "direction@maison.example",
  uid: "aba6bbfe-2a44-4196-8173-7ec50e2c9672",
} as const;
const brand: Firm = {
  id: "8ff970d6-3146-4cee-ad2d-4c9248623a40",
  name: "Maison Valère",
  logo: "MV",
  accent: "#145649",
  domain: null,
};
export const conditions =
  "Exercice fictif. Je m’engage à garder les informations de cette vente confidentielles et à ne pas les diffuser sans l’accord écrit de l’organisateur. Je confirme intervenir dans le rôle déclaré.";
export function fixture() {
  let time = Date.now() - 1_000_000;
  let r = start(
    {
      title: "Ferrari F80",
      teaser: "Nero · Véhicule neuf · Export",
      price: 6400000,
      direct: true,
      maxRank: 0,
      nda: conditions,
    },
    brand.id,
    identity,
    true,
    time,
  );
  function enter(cmd: unknown, a: Actor = identity) {
    r = apply(r, a, cmd, "127.0.0.1", (time += 60000));
  }
  enter({
    type: "money",
    price: 6400000,
    percent: false,
    commission: 100000,
    rebate: 0,
    fees: 0,
  });
  for (const [role, name, email] of [
    ["seller", "Camille V.", "vendeur@maison.example"],
    ["buyer", "Alex M.", "acheteur@collection.example"],
    ["verifier", "Cabinet Orme", "tiers@orme.example"],
  ] as const) {
    enter({ type: "invite", role, email });
    const invite = r.deal.invites.at(-1)!;
    enter(
      {
        type: "join",
        name,
        capacity: role === "buyer" ? "private" : role,
        rank: 0,
        consent: true,
      },
      { uid: crypto.randomUUID(), role, email, inviteId: invite.id },
    );
  }
  enter({
    type: "add",
    item: {
      level: 2,
      title: "Conditions de présentation",
      body: "Inspection sur rendez-vous après contrôle des deux parties. Exemple fictif.",
      to: "buyer",
    },
  });
  enter({
    type: "add",
    item: {
      level: 3,
      title: "Rendez-vous privé",
      body: "Créneau à convenir directement entre acquéreur et vendeur. Simulation sans rendez-vous réel.",
      to: "both",
    },
  });
  enter(
    { type: "approve", revision: r.deal.revision },
    {
      uid: r.deal.invites[0].join!.by,
      role: "seller",
      email: r.deal.invites[0].email,
      inviteId: r.deal.invites[0].id,
    },
  );
  return r;
}
type Cache = { firm: Firm; records: RecordSet[]; key: string; as: string };
function init(): Cache {
  const r = fixture();
  return { firm: brand, records: [r], key: r.deal.id, as: "" };
}
const slot = "vela-sandbox-2";
function state(): Cache {
  try {
    const s = localStorage.getItem(slot);
    if (s) {
      const c: Cache = JSON.parse(s);
      if (c.records.every(verify)) return c;
    }
  } catch {}
  return init();
}
export function simulate(
  cmd?: any,
): Snapshot & { choices: { value: string; name: string }[]; as: string } {
  const c = cmd?.type === "reset" ? init() : state();
  if (cmd?.type === "brand") Object.assign(c.firm, firmInput.parse(cmd.data));
  if (cmd?.type === "list") {
    c.key = "";
    c.as = "";
  }
  if (cmd?.type === "create") {
    const r = start(cmd.data, c.firm.id, identity, true);
    c.key = r.deal.id;
    c.as = "";
    c.records.unshift(r);
  }
  if (cmd?.type === "open") {
    c.key = cmd.id;
    c.as = "";
  }
  if (cmd?.type === "switch") c.as = cmd.value;
  const k = c.records.findIndex((x) => x.deal.id === c.key);
  let r = c.records[k];
  const info = { firm: c.firm, base: "", email: identity.email };
  if (k < 0) {
    localStorage.setItem(slot, JSON.stringify(c));
    return {
      ...info,
      choices: [],
      as: "",
      rooms: c.records.map((x) => ({
        id: x.deal.id,
        title: x.deal.title,
        created: x.deal.created,
        closed: x.deal.closed,
      })),
    };
  }
  if (c.as && ["seller", "buyer", "verifier"].includes(c.as))
    c.as =
      r.deal.invites.find(
        (i) => i.role === c.as && !i.revoked && i.expires > Date.now(),
      )?.id || "";
  const i = r.deal.invites.find((i) => i.id === c.as);
  if (i && (i.expires <= Date.now() || i.revoked)) {
    c.as = "";
    localStorage.setItem(slot, JSON.stringify(c));
    return simulate({ type: "reload" });
  }
  const a = principal(
    r,
    i ? { uid: i.join?.by || crypto.randomUUID(), email: i.email } : identity,
    i?.id,
  );
  if (
    cmd &&
    !["reset", "switch", "list", "create", "open", "reload", "brand"].includes(
      cmd.type,
    )
  ) {
    r = apply(r, a, cmd, "127.0.0.1");
    c.records[k] = r;
  }
  const view = project(r, a);
  localStorage.setItem(slot, JSON.stringify(c));
  return {
    ...info,
    view,
    as: c.as,
    choices: view.closed
      ? []
      : r.deal.invites
          .filter((i) => !i.revoked && i.expires > Date.now())
          .map((i) => ({ value: i.id, name: i.role + "|" + i.email })),
  };
}
