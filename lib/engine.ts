import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { z } from "zod";
import {
  command,
  newDeal,
  agreement,
  document,
  labels,
  methods,
  orders,
  type Actor,
  type Role,
  type Money,
  type Procedure,
} from "./contracts";
export type { Actor, Firm } from "./contracts";
type Capacity = Extract<z.infer<typeof command>, { type: "join" }>["capacity"];
type Side = "buyer" | "seller";
type Receipt = { by: string; at: number; ip: string; digest: string };
export type Invite = {
  id: string;
  email: string;
  role: Role;
  parent?: string;
  depth: number;
  expires: number;
  revoked?: number;
  join?: Receipt & { name: string; capacity: Capacity; rank: number };
};
type Certificate = {
  side: Side;
  ref: string;
  issuer: string;
  issued: number;
  until: number;
  revision: number;
  channel: string;
  subject: string;
  scope: string;
  withdrawn?: number;
};
type Terms = z.infer<typeof agreement> & {
  id: string;
  revision: number;
  signatures: Receipt[];
};
type Item = z.infer<typeof document> & {
  id: string;
  recipients: Partial<Record<Side, string>>;
};
export type Deal = z.infer<typeof newDeal> & {
  id: string;
  firmId: string;
  owner: string;
  ownerEmail: string;
  created: number;
  payment?: string;
  revision: number;
  published: 1 | 2 | 3;
  closed?: number;
  invites: Invite[];
  items: Item[];
  economics: Money;
  procedure: Procedure;
  approvals: Partial<Record<Side, Receipt>>;
  certificates: Certificate[];
  agreements: Terms[];
};
export type Entry = {
  seq: number;
  prev: string;
  at: number;
  role: Actor["role"];
  by: string;
  action: string;
  detail: string;
  state: string;
  hash: string;
};
export type RecordSet = { deal: Deal; events: Entry[] };
const ZERO = "0".repeat(64),
  day = 86400000;
function canonical(x: unknown): string {
  if (Array.isArray(x)) return "[" + x.map(canonical).join(",") + "]";
  if (x && typeof x === "object") {
    const o = x as Record<string, unknown>;
    return (
      "{" +
      Object.keys(o)
        .sort()
        .filter((k) => o[k] !== undefined)
        .map((k) => JSON.stringify(k) + ":" + canonical(o[k]))
        .join(",") +
      "}"
    );
  }
  return JSON.stringify(x);
}
export const digest = (x: unknown) =>
  bytesToHex(sha256(utf8ToBytes(canonical(x))));
function check(ok: unknown, msg = "Accès refusé"): asserts ok {
  if (!ok) throw new Error(msg);
}
export function verify(r: RecordSet) {
  let prev = ZERO;
  for (const [i, { hash, ...e }] of r.events.entries()) {
    if (e.seq !== i + 1 || e.prev !== prev || digest(e) !== hash) return false;
    prev = hash;
  }
  return !!r.events.length && r.events.at(-1)?.state === digest(r.deal);
}
function record(
  d: Deal,
  events: Entry[],
  a: Actor,
  action: string,
  detail: string,
  at: number,
): RecordSet {
  const e = {
    seq: events.length + 1,
    prev: events.at(-1)?.hash || ZERO,
    at,
    role: a.role,
    by: a.uid,
    action,
    detail,
    state: digest(d),
  };
  return { deal: d, events: [...events, { ...e, hash: digest(e) }] };
}
export function start(
  input: unknown,
  firmId: string,
  owner: Actor,
  free: boolean,
  at = Date.now(),
): RecordSet {
  check(owner.role === "owner");
  const data = newDeal.parse(input);
  const d: Deal = {
    ...data,
    id: crypto.randomUUID(),
    firmId,
    owner: owner.uid,
    ownerEmail: owner.email,
    created: at,
    payment: free ? "exempt" : undefined,
    revision: 1,
    published: 1,
    invites: [],
    items: [],
    agreements: [],
    approvals: {},
    certificates: [],
    procedure: { method: "bank", order: "buyerFirst" },
    economics: {
      price: data.price,
      percent: false,
      commission: 0,
      rebate: 0,
      fees: 0,
    },
  };
  return record(d, [], owner, "Ouverture de la transaction", data.title, at);
}
export function paid(r: RecordSet, session: string) {
  check(verify(r) && !r.deal.payment && session.startsWith("cs_"));
  return record(
    { ...r.deal, payment: session },
    r.events,
    { role: "owner", email: "", uid: "stripe" },
    "Activation Stripe",
    "49 EUR",
    Date.now(),
  );
}
export function net(m: Money) {
  const c = (x: number) => BigInt(Math.round(x * 100));
  const gross = m.percent
    ? (c(m.price) * c(m.commission) + BigInt(5000)) / BigInt(10000)
    : c(m.commission);
  return Number(gross - c(m.rebate) - c(m.fees)) / 100;
}
function live(d: Deal, i: Invite | undefined, t: number): i is Invite {
  if (!i || i.revoked || t >= i.expires) return false;
  if (!i.parent) return true;
  const parent = d.invites.find((x) => x.id === i.parent);
  return (
    !!parent &&
    parent.role === "introducer" &&
    parent.depth + (i.role === "introducer" ? 1 : 0) === i.depth &&
    live(d, parent, t)
  );
}
function active(d: Deal, role: Role, t: number) {
  return d.invites.find((i) => i.role === role && live(d, i, t));
}
export function principal(
  r: RecordSet,
  u: { uid: string; email: string },
  token?: string,
  t = Date.now(),
): Actor {
  const d = r.deal;
  if (!token) {
    check(u.uid === d.owner);
    return { ...u, role: "owner" };
  }
  const i = d.invites.find((x) => x.id === token);
  check(
    !d.closed &&
      d.payment &&
      live(d, i, t) &&
      i.email === u.email.toLowerCase() &&
      (!i.join || i.join.by === u.uid),
  );
  check(
    u.uid !== d.owner &&
      !d.invites.some(
        (x) => x.id !== token && x.join?.by === u.uid && live(d, x, t),
      ),
  );
  return { ...u, role: i.role, inviteId: i.id };
}
function participant(d: Deal, side: Side, t: number) {
  const i = active(d, side, t);
  return i?.join ? i : undefined;
}
function okRole(d: Deal, i: Invite | undefined, t: number) {
  if (!i?.join || !live(d, i, t) || Math.max(i.depth, i.join.rank) > d.maxRank)
    return false;
  if (i.role === "buyer" && d.direct && i.join.capacity !== "private")
    return false;
  if (i.parent && !d.invites.find((x) => x.id === i.parent)?.join) return false;
  return true;
}
const sides: Side[] = ["buyer", "seller"];
function status(d: Deal, t: number) {
  const b = participant(d, "buyer", t),
    s = participant(d, "seller", t),
    v = active(d, "verifier", t);
  const blockers: string[] = [];
  if (!d.payment) blockers.push("Activer la room");
  if (!b) blockers.push("Attendre l’adhésion de l’acheteur");
  if (!s) blockers.push("Attendre l’adhésion du vendeur");
  if (!v?.join) blockers.push("Identifier le tiers vérificateur");
  const conflict =
    (!!b && !okRole(d, b, t)) ||
    (!!s && !okRole(d, s, t)) ||
    d.invites.some(
      (i) =>
        i.role === "introducer" && !i.revoked && (!i.join || !okRole(d, i, t)),
    );
  if (conflict) blockers.push("Corriger la chaîne ou le rôle déclaré");
  const ready = !blockers.length;
  for (const side of sides)
    if (!d.approvals[side]) blockers.push("Accord requis · " + labels[side]);
  const consented = !blockers.length;
  const terms = d.agreements.filter((a) => a.revision === d.revision);
  const signed = terms.every(
    (a) =>
      a.signatures.length === a.parties.length &&
      a.parties.every(
        (id) =>
          id === d.owner ||
          live(
            d,
            d.invites.find((i) => i.id === id),
            t,
          ),
      ),
  );
  if (!signed) blockers.push("Finaliser les accords complémentaires");
  const canCheck = !blockers.length;
  function valid(side: Side) {
    const x = d.certificates.findLast(
      (c) => c.side === side && c.revision === d.revision,
    );
    return x &&
      !x.withdrawn &&
      t < x.until &&
      x.issuer === v?.id &&
      x.subject === active(d, side, t)?.id
      ? x
      : undefined;
  }
  const buyer = valid("buyer"),
    seller = valid("seller");
  if (!buyer) blockers.push("Vérifier la capacité financière");
  if (!seller) blockers.push("Vérifier l’accès au véhicule");
  const canOpen = !blockers.length && !d.closed;
  const level = d.closed
    ? 0
    : canOpen
      ? d.published
      : canCheck && d.published === 2
        ? 2
        : 1;
  return {
    blockers,
    conflict,
    ready,
    consented,
    signed,
    canCheck,
    canOpen,
    level,
    buyer,
    seller,
  };
}
function receipt(a: Actor, at: number, ip: string, value: unknown) {
  check(ip.length > 0, "Trace IP absente");
  return { by: a.uid, at, ip, digest: digest(value) };
}
function bump(d: Deal) {
  const old = d.agreements.filter((x) => x.revision === d.revision);
  d.revision++;
  d.approvals = {};
  d.published = 1;
  for (const x of old)
    d.agreements.push({
      ...x,
      id: crypto.randomUUID(),
      revision: d.revision,
      signatures: [],
    });
}
function termsOf(d: Deal) {
  return {
    deal: d.id,
    revision: d.revision,
    procedure: d.procedure,
    price: d.price,
    maxRank: d.maxRank,
    direct: d.direct,
    chain: d.invites.map((i) => i.id),
    agreements: d.agreements
      .filter((x) => x.revision === d.revision)
      .map((x) => x.id),
  };
}
export function apply(
  r: RecordSet,
  who: Actor,
  input: unknown,
  ip = "",
  t = Date.now(),
) {
  check(verify(r), "Journal incohérent");
  const a = principal(r, { uid: who.uid, email: who.email }, who.inviteId, t);
  check(a.role === who.role);
  const cmd = command.parse(input),
    d = structuredClone(r.deal),
    own = a.role === "owner",
    side = a.role === "buyer" || a.role === "seller" ? a.role : null;
  check(!d.closed, "Transaction fermée");
  const i = d.invites.find((x) => x.id === a.inviteId);
  const st = status(d, t);
  let action = "",
    detail = "";
  switch (cmd.type) {
    case "invite": {
      check(own && d.payment);
      check(
        cmd.email !== d.ownerEmail &&
          !d.invites.some((x) => x.email === cmd.email && live(d, x, t)),
        "Adresse déjà utilisée",
      );
      check(
        cmd.role === "introducer" || !active(d, cmd.role, t),
        "Révoquez le précédent accès pour ce rôle.",
      );
      const parent = d.invites.find((x) => x.id === cmd.parent);
      if (cmd.parent)
        check(
          live(d, parent, t) &&
            parent.role === "introducer" &&
            !!parent.join &&
            ["introducer", "buyer"].includes(cmd.role),
          "Parrain non admissible",
        );
      const depth = (parent?.depth || 0) + (cmd.role === "introducer" ? 1 : 0);
      check(depth <= d.maxRank, "Rang maximal dépassé");
      d.invites.push({
        id: crypto.randomUUID(),
        role: cmd.role,
        email: cmd.email,
        parent: cmd.parent,
        depth,
        expires: t + 30 * day,
      });
      if (cmd.role === "buyer" || cmd.role === "seller")
        for (const doc of d.items) {
          if (doc.to === cmd.role || doc.to === "both")
            doc.recipients[cmd.role] ??= d.invites.at(-1)!.id;
        }
      bump(d);
      action = "Invitation · " + labels[cmd.role];
      detail = "Rang " + depth;
      break;
    }
    case "revoke": {
      const x = d.invites.find((v) => v.id === cmd.target);
      check(own && x && !x.revoked);
      x.revoked = t;
      for (const child of d.invites)
        if (
          child.parent &&
          d.invites.find((v) => v.id === child.parent)?.revoked
        )
          child.revoked ??= t;
      bump(d);
      action = "Révocation · " + labels[x.role];
      detail = "Accès descendants suspendus";
      break;
    }
    case "join": {
      check(i && !i.join);
      check(
        side === "buyer"
          ? ["private", "agent", "dealer"].includes(cmd.capacity)
          : cmd.capacity === a.role,
      );
      i.join = {
        ...receipt(a, t, ip, d.nda),
        name: cmd.name,
        capacity: cmd.capacity,
        rank: cmd.rank,
      };
      action = "NDA accepté";
      detail = cmd.capacity + " · rang " + cmd.rank;
      break;
    }
    case "propose": {
      check(
        (own || (side && i?.join)) && !st.consented,
        "Protocole déjà adopté",
      );
      check(
        cmd.method !== d.procedure.method || cmd.order !== d.procedure.order,
        "Proposition inchangée",
      );
      d.procedure = { method: cmd.method, order: cmd.order };
      bump(d);
      action = "Contre-proposition";
      detail = methods[cmd.method] + " · " + orders[cmd.order];
      break;
    }
    case "approve": {
      check(
        side && st.ready && cmd.revision === d.revision && !d.approvals[side],
        "Protocole incomplet ou modifié",
      );
      d.approvals[side] = receipt(a, t, ip, termsOf(d));
      action = "Protocole accepté";
      detail = "Version " + d.revision;
      break;
    }
    case "agreement": {
      check(
        own &&
          !st.consented &&
          new Set(cmd.parties).size === cmd.parties.length,
        "Protocole déjà adopté ou signataires invalides",
      );
      for (const x of cmd.parties)
        check(
          live(
            d,
            d.invites.find((v) => v.id === x && v.role !== "verifier"),
            t,
          ),
          "Signataire non admissible",
        );
      bump(d);
      d.agreements.push({
        kind: cmd.kind,
        link: cmd.link,
        text: cmd.text,
        parties: [d.owner, ...cmd.parties],
        revision: d.revision,
        id: crypto.randomUUID(),
        signatures: [],
      });
      action = "Accord proposé";
      detail = cmd.kind === "fee" ? "Honoraires" : "Non-contournement";
      break;
    }
    case "archive": {
      const x = d.agreements.find(
        (x) => x.id === cmd.agreement && x.revision === d.revision,
      );
      check(
        own &&
          x &&
          x.parties.some(
            (p) =>
              p !== d.owner &&
              !live(
                d,
                d.invites.find((i) => i.id === p),
                t,
              ),
          ),
      );
      bump(d);
      const remove = d.agreements
        .filter((v) => v.revision === d.revision - 1)
        .indexOf(x);
      d.agreements.splice(
        d.agreements.findIndex((v) => v.revision === d.revision) + remove,
        1,
      );
      action = "Accord caduc archivé";
      detail = x.id;
      break;
    }
    case "sign": {
      const x = d.agreements.find(
        (x) => x.id === cmd.agreement && x.revision === d.revision,
      );
      check(
        x &&
          (own || i?.join) &&
          x.parties.includes(i?.id || a.uid) &&
          !x.signatures.some((s) => s.by === a.uid),
      );
      x.signatures.push(receipt(a, t, ip, { ...x, signatures: [] }));
      action = "Accord accepté";
      detail = x.kind;
      break;
    }
    case "attest": {
      check(a.role === "verifier" && i?.join && st.canCheck && !st[cmd.side]);
      const funds = cmd.side === "buyer";
      check(
        funds
          ? ["bank", "counsel"].includes(cmd.channel) &&
              (d.procedure.method === "either" ||
                cmd.channel === d.procedure.method)
          : ["mandate", "ownership"].includes(cmd.channel),
        "Justificatif incompatible",
      );
      if (d.procedure.order === "buyerFirst" && !funds)
        check(st.buyer, "Fonds requis en premier");
      if (d.procedure.order === "sellerFirst" && funds)
        check(st.seller, "Accès requis en premier");
      d.certificates.push({
        side: cmd.side,
        ref: digest(cmd.reference),
        issuer: i.id,
        issued: t,
        until: t + day * cmd.days,
        revision: d.revision,
        channel: cmd.channel,
        subject: active(d, cmd.side, t)!.id,
        scope: funds
          ? "Identité et fonds ≥ " + d.price + " EUR"
          : "Identité et droit de présenter le véhicule",
      });
      d.published = 1;
      action = "Attestation · " + labels[cmd.side];
      detail = cmd.channel;
      break;
    }
    case "withdraw": {
      const c = st[cmd.side];
      check(a.role === "verifier" && c && c.issuer === a.inviteId);
      c.withdrawn = t;
      d.published = 1;
      action = "Attestation retirée";
      detail = labels[cmd.side];
      break;
    }
    case "publish": {
      check(
        own &&
          (cmd.level === 1 ||
            (cmd.level === 2 && st.canCheck) ||
            (cmd.level === 3 && st.canOpen)),
        "Conditions de divulgation incomplètes",
      );
      d.published = cmd.level;
      action = "Divulgation · niveau " + cmd.level;
      break;
    }
    case "add":
      check(own);
      d.items.push({
        ...cmd.item,
        id: crypto.randomUUID(),
        recipients: {
          seller: active(d, "seller", t)?.id,
          buyer: active(d, "buyer", t)?.id,
        },
      });
      action = "Ajout · niveau " + cmd.item.level;
      detail = cmd.item.title;
      break;
    case "remove":
      check(own && d.items.some((v) => v.id === cmd.item));
      d.items = d.items.filter((v) => v.id !== cmd.item);
      action = "Retrait de pièce";
      detail = cmd.item;
      break;
    case "money": {
      check(
        own && (!cmd.percent || cmd.commission <= 100),
        "Taux supérieur à 100 %",
      );
      const { type, ...m } = cmd;
      d.economics = m;
      action = "Simulation privée enregistrée";
      break;
    }
    case "reopen":
      check(own && st.consented);
      bump(d);
      action = "Réouverture de la négociation";
      break;
    case "close":
      check(own);
      d.closed = t;
      action = "Transaction fermée";
      break;
    case "visit":
      action = "Consultation";
      detail = "Niveau " + st.level;
      break;
    case "download":
      check(project(r, a, t).items.some((x) => x.id === cmd.item && x.pdf));
      action = "Téléchargement";
      detail = cmd.item;
      break;
  }
  return record(d, r.events, a, action, detail, t);
}
export function project(r: RecordSet, actor: Actor, t = Date.now()) {
  check(verify(r), "Journal incohérent");
  const a = principal(
    r,
    { uid: actor.uid, email: actor.email },
    actor.inviteId,
    t,
  );
  check(a.role === actor.role);
  const d = r.deal,
    s = status(d, t),
    own = a.role === "owner",
    third = a.role === "verifier";
  const me = d.invites.find((i) => i.id === a.inviteId);
  const joined = own || !!me?.join;
  const privileged = joined && (a.role === "seller" || a.role === "buyer");
  const items = d.items
    .filter(
      (x) =>
        own ||
        ((x.to === "both" || x.to === a.role) &&
          (a.role === "seller" || a.role === "buyer") &&
          x.recipients[a.role] === a.inviteId &&
          x.level <= s.level &&
          (x.level === 1 || joined)),
    )
    .map(({ key, recipients, ...rest }) => ({
      ...rest,
      pdf: !!key,
      outdated:
        own &&
        sides.some(
          (side) =>
            (rest.to === "both" || rest.to === side) &&
            recipients[side] &&
            recipients[side] !== active(d, side, t)?.id,
        ),
    }));
  const agreements = d.agreements
    .filter(
      (x) =>
        x.revision === d.revision &&
        joined &&
        (own || x.parties.includes(a.inviteId!)),
    )
    .map((x) => ({
      id: x.id,
      kind: x.kind,
      text: x.text,
      link: x.link,
      count: x.signatures.length,
      total: x.parties.length,
      accepted: x.signatures.some((y) => y.by === a.uid),
      receipts: own ? x.signatures : [],
      orphan: x.parties.some(
        (p) =>
          p !== d.owner &&
          !live(
            d,
            d.invites.find((i) => i.id === p),
            t,
          ),
      ),
    }));
  const contacts =
    s.level === 3 && (privileged || own)
      ? sides
          .filter((side) => side !== a.role)
          .map((side) => {
            const i = active(d, side, t)!;
            return { role: side, name: i.join!.name, email: i.email };
          })
      : [];
  const issuer = active(d, "verifier", t);
  const certificates =
    own || (third && joined) || (privileged && s.buyer && s.seller)
      ? [s.buyer, s.seller].flatMap((c) =>
          c
            ? [
                {
                  side: c.side,
                  issued: c.issued,
                  until: c.until,
                  channel: c.channel,
                  scope: c.scope,
                  issuer: issuer?.join?.name,
                  ref: third ? c.ref : undefined,
                },
              ]
            : [],
        )
      : [];
  const outcome = s.blockers.filter(
    (x) => !(!own && !third && x.startsWith("Vérifier")),
  );
  if (!own && !third && s.canCheck && !s.canOpen)
    outcome.push("Vérification réciproque en cours");
  return {
    depth: joined
      ? Math.max(
          0,
          ...d.invites
            .filter((x) => live(d, x, t))
            .map((x) => Math.max(x.depth, x.join?.rank || 0)),
        )
      : 0,
    id: d.id,
    title: d.title,
    teaser: d.teaser,
    price: d.price,
    nda: d.nda,
    created: d.created,
    direct: d.direct,
    maxRank: d.maxRank,
    role: a.role,
    revision: d.revision,
    active: !!d.payment,
    closed: !!d.closed,
    joined,
    version: r.events.length,
    level: s.level,
    items,
    agreements,
    contacts,
    certificates,
    reviewer:
      joined && issuer?.join
        ? { name: issuer.join.name, email: issuer.email }
        : null,
    subjects:
      third && s.canCheck
        ? sides.map((role) => {
            const x = active(d, role, t)!;
            return { role, name: x.join!.name, email: x.email };
          })
        : [],
    invites: own ? d.invites.map((x) => ({ ...x, live: live(d, x, t) })) : [],
    money: own ? d.economics : null,
    events: own ? r.events : [],
    procedure: d.procedure,
    approvals: { buyer: !!d.approvals.buyer, seller: !!d.approvals.seller },
    ready: s.ready,
    conflict: s.conflict,
    consented: s.consented,
    canCheck: s.canCheck,
    canOpen: s.canOpen,
    blockers: joined ? outcome : [],
    signed: s.signed,
  };
}
export type View = ReturnType<typeof project>;
