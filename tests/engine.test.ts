import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  apply,
  net,
  paid,
  principal,
  project,
  start,
  verify,
  type RecordSet,
} from "../lib/engine";
import { request, type Actor, type Command, type Role } from "../lib/contracts";

const day = 86_400_000;
const initialTime = Date.UTC(2026, 11, 17);
const ip = "192.0.2.3";
const deal = {
  title: "Ferrari F80 • Essai fictif",
  teaser: "Cas pédagogique, véhicule indisponible",
  nda: "Les données de simulation sont confidentielles.",
  price: 6_400_000,
  direct: true,
  maxRank: 0,
};
const funds = {
  type: "attest",
  side: "buyer",
  reference: "CONFIDENTIAL-BUYER-REF",
  days: 2,
  channel: "bank",
  confirmed: true,
} as const;
const mandate = {
  type: "attest",
  side: "seller",
  reference: "CONFIDENTIAL-SELLER-REF",
  days: 4,
  channel: "mandate",
  confirmed: true,
} as const;
const money = {
  type: "money",
  price: deal.price,
  percent: false,
  commission: 100_000,
  rebate: 25_000,
  fees: 2_000,
} as const;
const publish3 = { type: "publish", level: 3 } as const;
const alternative = {
  type: "propose",
  method: "counsel",
  order: "parallel",
} as const;
type Capacity = Extract<Command, { type: "join" }>["capacity"];

// Each action passes through the same parser and principal checks as a server request.
class Case {
  now = initialTime;
  owner: Actor = {
    uid: randomUUID(),
    email: "desk@example.test",
    role: "owner",
  };
  r: RecordSet;
  constructor(maxRank = 0, free = true) {
    this.r = start(
      { ...deal, maxRank },
      randomUUID(),
      this.owner,
      free,
      this.now,
    );
  }
  get d() {
    return this.r.deal;
  }
  send(actor: Actor, cmd: Command) {
    const previous = this.r;
    this.r = apply(this.r, actor, cmd, ip, this.now);
    assert.equal(this.r.events.length, previous.events.length + 1);
    assert.equal(verify(this.r), true);
    assert.equal(verify(previous), true);
  }
  refuse(actor: Actor, cmd: unknown) {
    assert.throws(() => apply(this.r, actor, cmd, ip, this.now));
    assert.ok(verify(this.r));
  }
  view(actor: Actor) {
    return project(this.r, actor, this.now);
  }
  invite(role: Role, parent?: string, email = role + "@example.test") {
    this.send(this.owner, { type: "invite", role, email, parent });
    const link = this.d.invites.at(-1)!;
    return principal(this.r, { uid: randomUUID(), email }, link.id, this.now);
  }
  join(actor: Actor, rank = 0, capacity?: Capacity) {
    const role = actor.role;
    if (role === "owner") throw Error();
    this.send(actor, {
      type: "join",
      name: "Test " + role,
      capacity: capacity ?? (role === "buyer" ? "private" : role),
      rank,
      consent: true,
    });
    return actor;
  }
  approve(actor: Actor) {
    this.send(actor, { type: "approve", revision: this.d.revision });
  }
  participants() {
    const seller = this.join(this.invite("seller"));
    const buyer = this.join(this.invite("buyer"));
    const verifier = this.join(this.invite("verifier"));
    return { buyer, seller, verifier };
  }
  opened() {
    const parties = this.participants();
    this.approve(parties.buyer);
    this.approve(parties.seller);
    this.send(parties.verifier, funds);
    this.send(parties.verifier, mandate);
    this.send(this.owner, publish3);
    return parties;
  }
}

test("F80 • conflit de rôle, révocation, contre-proposition et introduction directe", () => {
  const f = new Case();
  const seller = f.join(f.invite("seller"));
  const agent = f.join(f.invite("buyer"), 0, "agent");
  const verifier = f.join(f.invite("verifier"));
  f.refuse(seller, { type: "approve", revision: f.d.revision });
  f.refuse(f.owner, { type: "publish", level: 2 });
  f.send(f.owner, { type: "revoke", target: agent.inviteId! });
  f.refuse(agent, { type: "visit" });
  const buyer = f.join(f.invite("buyer", undefined, "direct@example.test"));
  f.approve(seller);
  const old = f.d.revision;
  f.send(buyer, alternative);
  assert.ok(f.d.revision > old);
  assert.deepEqual(f.d.approvals, {});
  f.refuse(seller, { type: "approve", revision: old });
  f.approve(buyer);
  f.refuse(verifier, mandate);
  f.approve(seller);
  f.refuse(buyer, { type: "propose", order: "sellerFirst", method: "bank" });
  f.send(f.owner, { type: "publish", level: 2 });
  assert.equal(f.view(buyer).level, 2);
  f.refuse(verifier, funds);
  f.refuse(f.owner, mandate);
  f.refuse(buyer, { ...funds, channel: "counsel" });
  f.send(verifier, mandate);
  assert.deepEqual(f.view(buyer).certificates, []);
  assert.deepEqual(f.view(seller).certificates, []);
  f.refuse(f.owner, publish3);
  f.send(verifier, { ...funds, channel: "counsel" });
  assert.deepEqual(f.view(buyer).contacts, []);
  f.refuse(verifier, publish3);
  f.send(f.owner, publish3);
  assert.equal(f.view(seller).level, 3);
  assert.ok(JSON.stringify(f.view(buyer).contacts).includes(seller.email));
  assert.ok(JSON.stringify(f.view(seller).contacts).includes(buyer.email));
  for (const actor of [buyer, seller, f.owner]) {
    assert.doesNotMatch(
      JSON.stringify(f.view(actor).certificates),
      /CONFIDENTIAL-/,
    );
  }
  for (const actor of [buyer, seller, f.owner]) {
    assert.equal(f.view(actor).certificates.length, 2);
    assert.ok(f.view(actor).certificates.every((c) => c.ref === undefined));
  }
  assert.ok(
    f
      .view(verifier)
      .certificates.every((c) => /^[0-9a-f]{64}$/.test(c.ref ?? "")),
  );
  assert.doesNotMatch(JSON.stringify(f.r), /CONFIDENTIAL-/);
  assert.deepEqual(f.view(verifier).contacts, []);
  f.send(f.owner, { type: "close" });
  f.refuse(buyer, { type: "visit" });
  f.refuse(f.owner, publish3);
});

test("Un accord privé lie tous les signataires et reste exigé après une contre-proposition", () => {
  const f = new Case();
  const { seller, buyer, verifier } = f.participants();
  const text = "Modalités confidentielles entre vendeur et apporteur";
  f.send(f.owner, {
    type: "agreement",
    kind: "fee",
    parties: [seller.inviteId!],
    text,
  });
  const original = f.d.agreements.at(-1)!;
  f.send(seller, { type: "sign", agreement: original.id });
  f.send(buyer, alternative);
  const current = f.d.agreements.find(
    (x) => x.revision === f.d.revision && x.text === text,
  );
  assert.ok(current);
  assert.notEqual(current.id, original.id);
  assert.equal(current.signatures.length, 0);
  assert.doesNotMatch(
    JSON.stringify(f.view(buyer).agreements),
    /Modalités confidentielles/,
  );
  assert.match(
    JSON.stringify(f.view(seller).agreements),
    /Modalités confidentielles/,
  );
  f.refuse(f.owner, { type: "sign", agreement: original.id });
  const sign = { type: "sign", agreement: current.id } as const;
  f.refuse(buyer, sign);
  f.send(f.owner, sign);
  f.refuse(f.owner, sign);
  f.approve(seller);
  f.approve(buyer);
  f.refuse(f.owner, { type: "publish", level: 2 });
  f.refuse(verifier, mandate);
  f.send(seller, sign);
  f.send(verifier, mandate);
});

test("Limite de rang effective, y compris si un intermédiaire déclare un rang inférieur", () => {
  const f = new Case(1);
  const broker = f.join(f.invite("introducer"));
  f.refuse(f.owner, {
    type: "invite",
    email: "second@example.test",
    role: "introducer",
    parent: broker.inviteId,
  });
  const buyer = f.join(f.invite("buyer", broker.inviteId), 0);
  const target = f.d.invites.find((i) => i.id === buyer.inviteId)!;
  assert.equal(target.depth, 1);
  f.send(f.owner, { type: "revoke", target: broker.inviteId! });
  f.refuse(buyer, { type: "visit" });
  assert.throws(() => principal(f.r, buyer, buyer.inviteId, f.now));

  const direct = new Case();
  direct.refuse(direct.owner, {
    type: "invite",
    email: "broker@example.test",
    role: "introducer",
  });
  const party = direct.join(direct.invite("buyer"), 1);
  direct.join(direct.invite("seller"));
  direct.join(direct.invite("verifier"));
  direct.refuse(party, { type: "approve", revision: direct.d.revision });
});

test("Ordre des preuves, retrait, expiration et nouvelle autorisation", () => {
  const f = new Case();
  const { buyer, seller, verifier } = f.participants();
  f.approve(buyer);
  f.approve(seller);
  f.refuse(verifier, mandate);
  f.refuse(verifier, { ...funds, confirmed: false });
  f.refuse(verifier, { ...funds, channel: "ownership" });
  f.send(verifier, funds);
  f.send(verifier, mandate);
  f.send(f.owner, publish3);
  f.refuse(f.owner, { type: "withdraw", side: "buyer" });
  f.send(verifier, { type: "withdraw", side: "buyer" });
  assert.deepEqual(f.view(seller).contacts, []);
  f.refuse(f.owner, publish3);
  f.send(verifier, funds);
  assert.deepEqual(f.view(seller).contacts, []);
  f.send(f.owner, publish3);
  f.now += 2 * day;
  assert.ok(f.view(seller).level < 3);
  assert.deepEqual(f.view(buyer).contacts, []);
  f.refuse(f.owner, publish3);
  f.now += 28 * day;
  f.refuse(verifier, { type: "visit" });
  f.refuse(buyer, { type: "visit" });
});

test("Les accès aux documents dépendent de la cible et du niveau à chaque téléchargement", () => {
  const f = new Case();
  const key = randomUUID();
  f.send(f.owner, {
    type: "add",
    item: { title: "Fiche de test", to: "buyer", level: 3, key },
  });
  const item = f.d.items[0].id;
  const get = { type: "download", item } as const;
  const { buyer, seller, verifier } = f.opened();
  assert.equal(f.view(buyer).items[0].id, item);
  assert.ok(!JSON.stringify(f.view(buyer)).includes(key));
  assert.deepEqual(f.view(seller).items, []);
  f.refuse(seller, get);
  f.refuse(verifier, get);
  f.send(buyer, get);
  f.send(f.owner, { type: "publish", level: 1 });
  f.refuse(buyer, get);
  f.send(f.owner, publish3);
  f.send(f.owner, { type: "remove", item });
  f.refuse(buyer, get);
});

test("Le calcul reste privé et ne modifie pas le seuil des attestations", () => {
  const f = new Case();
  const { seller, buyer, verifier } = f.opened();
  f.send(f.owner, money);
  assert.equal(net(f.d.economics), 73000);
  assert.equal(net({ ...money, percent: true, commission: 1.5 }), 69000);
  assert.equal(
    net({
      ...money,
      percent: true,
      price: 0.1,
      commission: 5,
      rebate: 0,
      fees: 0,
    }),
    0.01,
  );
  assert.equal(net({ ...money, commission: 0 }), -27000);
  assert.equal(f.view(f.owner).money?.commission, 100000);
  f.refuse(f.owner, { ...money, percent: true, commission: 100.01 });
  for (const a of [buyer, seller, verifier]) {
    assert.equal(f.view(a).money, null);
    f.refuse(a, money);
  }
  f.send(f.owner, { ...money, price: 1 });
  assert.equal(f.d.price, deal.price);
});

test("Identité, jeton, horodatage et NDA", () => {
  const f = new Case();
  const buyer = f.invite("buyer");
  assert.throws(() =>
    principal(
      f.r,
      { uid: randomUUID(), email: "stranger@example.test" },
      buyer.inviteId,
      f.now,
    ),
  );
  assert.throws(() =>
    principal(
      f.r,
      { uid: f.owner.uid, email: buyer.email },
      buyer.inviteId,
      f.now,
    ),
  );
  const join = {
    type: "join",
    capacity: "private",
    name: "Direct",
    rank: 0,
    consent: true,
  };
  f.refuse(buyer, { ...join, consent: false });
  assert.throws(() => apply(f.r, buyer, join, "", f.now));
  f.join(buyer);
  const other = { ...buyer, uid: randomUUID() };
  f.refuse(other, { type: "visit" });
  f.refuse({ ...buyer, role: "owner" }, money);
  f.refuse({ ...buyer, inviteId: undefined }, money);
  f.refuse(buyer, join);
  const proof = f.d.invites[0].join!;
  assert.equal(proof.at, initialTime);
  assert.equal(proof.ip, ip);
  assert.equal(proof.by, buyer.uid);
  assert.match(proof.digest, /^[0-9a-f]{64}$/);
});

test("Le journal détecte une modification du contenu, de la séquence ou du dernier état", () => {
  const f = new Case();
  f.opened();
  assert.ok(verify(JSON.parse(JSON.stringify(f.r))));
  for (const alter of [
    (r: RecordSet) => {
      r.events[1].detail = "différent";
    },
    (r: RecordSet) => {
      r.events.splice(2, 1);
    },
    (r: RecordSet) => {
      r.events.pop();
    },
    (r: RecordSet) => {
      r.deal.price = 1;
    },
  ]) {
    const record = structuredClone(f.r);
    alter(record);
    assert.ok(!verify(record));
    assert.throws(() => apply(record, f.owner, money, ip, f.now));
  }
});

test("Activation unique et contrat des requêtes", () => {
  const f = new Case(0, false);
  f.refuse(f.owner, {
    type: "invite",
    role: "buyer",
    email: "direct@example.test",
  });
  assert.throws(() => paid(f.r, "untrusted"));
  f.r = paid(f.r, "cs_test_example");
  assert.ok(verify(f.r));
  assert.throws(() => paid(f.r, "cs_test_example"));
  f.invite("buyer");
  const req = { id: f.d.id, version: f.r.events.length, cmd: money };
  assert.ok(request.safeParse(req).success);
  assert.ok(!request.safeParse({ ...req, version: 0 }).success);
  assert.ok(!request.safeParse({ ...req, actor: "owner" }).success);
});

test("Une invitation remplacée invalide les autorisations et attestations antérieures", () => {
  const f = new Case();
  const { seller, buyer, verifier } = f.opened();
  const oldRevision = f.d.revision;
  f.send(f.owner, { type: "revoke", target: verifier.inviteId! });
  assert.throws(() => f.view(verifier));
  assert.equal(f.view(seller).level, 1);
  assert.deepEqual(f.view(buyer).contacts, []);
  const next = f.join(f.invite("verifier", undefined, "next@example.test"));
  assert.ok(f.d.revision > oldRevision);
  assert.deepEqual(f.view(next).subjects, []);
  f.refuse(next, funds);
  f.approve(seller);
  f.approve(buyer);
  assert.equal(f.view(next).subjects.length, 2);
  assert.deepEqual(f.view(next).certificates, []);
  f.refuse(f.owner, publish3);
  f.send(next, funds);
  f.send(next, mandate);
  f.send(f.owner, publish3);
  assert.equal(f.view(seller).level, 3);
});

test("Un document destiné aux deux parties et un lien de niveau 2 respectent les paliers", () => {
  const f = new Case();
  f.send(f.owner, {
    type: "add",
    item: {
      title: "Présentation",
      to: "both",
      level: 1,
      body: "Description de démonstration",
    },
  });
  f.send(f.owner, {
    type: "add",
    item: {
      title: "Signature externe",
      to: "seller",
      level: 2,
      link: "https://test.example/sign",
    },
  });
  f.refuse(f.owner, {
    type: "add",
    item: {
      title: "Lien non sécurisé",
      to: "both",
      level: 1,
      link: "http://test.example",
    },
  });
  f.refuse(f.owner, {
    type: "add",
    item: {
      title: "Deux contenus",
      to: "both",
      level: 1,
      body: "texte",
      key: randomUUID(),
    },
  });
  const buyer = f.invite("buyer");
  assert.equal(f.view(buyer).items.length, 1);
  f.join(buyer);
  const seller = f.join(f.invite("seller"));
  const verifier = f.join(f.invite("verifier"));
  f.approve(seller);
  f.approve(buyer);
  f.send(f.owner, { type: "publish", level: 2 });
  assert.equal(f.view(seller).items.length, 2);
  assert.equal(f.view(buyer).items.length, 1);
  assert.equal(f.view(verifier).items.length, 0);
});
test("Aucun transfert implicite de pièces après remplacement de l’acquéreur", () => {
  const f = new Case();
  const { buyer } = f.opened();
  f.send(f.owner, {
    type: "add",
    item: {
      title: "Mandat",
      level: 1,
      to: "buyer",
      body: "Lié à la première personne",
    },
  });
  assert.equal(f.view(buyer).items.length, 1);
  f.send(f.owner, { type: "revoke", target: buyer.inviteId! });
  const next = f.join(f.invite("buyer", undefined, "next@example.test"));
  assert.equal(f.view(next).items.length, 0);
  assert.ok(f.view(f.owner).items[0].outdated);
});
test("Le changement de protocole invalide les autorisations et les deux attestations", () => {
  const f = new Case();
  const { buyer, verifier } = f.opened();
  f.refuse(buyer, { type: "reopen" });
  f.send(f.owner, { type: "reopen" });
  assert.equal(f.view(buyer).level, 1);
  assert.equal(f.view(verifier).certificates.length, 0);
  assert.deepEqual(f.view(buyer).contacts, []);
  f.refuse(f.owner, publish3);
});
