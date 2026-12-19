import { z } from "zod";
export const id = z.uuid();
const euros = z.number().finite().min(0).max(99999999999).multipleOf(0.01);
const label = z.string().trim().min(2).max(120);
const email = z
  .email()
  .max(254)
  .transform((x) => x.toLowerCase());
export const firmInput = z.strictObject({
  name: label,
  accent: z.string().regex(/^#[0-9a-f]{6}$/i),
  logo: z.string().trim().max(5),
});
export type Firm = z.infer<typeof firmInput> & {
  id: string;
  domain: string | null;
};
export const newDeal = z.strictObject({
  title: label,
  teaser: z.string().trim().max(2000),
  nda: z.string().trim().min(10).max(12000),
  price: euros.positive(),
  direct: z.boolean(),
  maxRank: z.number().int().min(0).max(4),
});
export const roles = z.enum(["buyer", "seller", "verifier", "introducer"]);
export type Role = z.infer<typeof roles>;
export type Actor = {
  uid: string;
  email: string;
  role: Role | "owner";
  inviteId?: string;
};
export const money = z.strictObject({
  price: euros,
  percent: z.boolean(),
  commission: euros,
  rebate: euros,
  fees: euros,
});
export type Money = z.infer<typeof money>;
export const procedure = z.strictObject({
  method: z.enum(["bank", "counsel", "either"]),
  order: z.enum(["buyerFirst", "sellerFirst", "parallel"]),
});
export type Procedure = z.infer<typeof procedure>;
const link = z.url({ protocol: /^https$/ }).max(1200);
export const agreement = z.strictObject({
  kind: z.enum(["ncnda", "fee"]),
  text: z.string().trim().min(8).max(6000),
  link: link.optional(),
  parties: z.array(id).min(1).max(10),
});
export const document = z
  .strictObject({
    title: label,
    level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    to: z.enum(["buyer", "seller", "both"]),
    body: z.string().trim().min(1).max(6000).optional(),
    link: link.optional(),
    key: id.optional(),
  })
  .refine((x) => [x.body, x.link, x.key].filter(Boolean).length === 1);
export const command = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("invite"),
    role: roles,
    email,
    parent: id.optional(),
  }),
  z.strictObject({ type: z.literal("revoke"), target: id }),
  z.strictObject({
    type: z.literal("join"),
    name: label,
    capacity: z.enum([
      "private",
      "agent",
      "dealer",
      "seller",
      "verifier",
      "introducer",
    ]),
    rank: z.number().int().min(0).max(12),
    consent: z.literal(true),
  }),
  z.strictObject({ type: z.literal("propose"), ...procedure.shape }),
  z.strictObject({
    type: z.literal("approve"),
    revision: z.number().int().positive(),
  }),
  z.strictObject({ type: z.literal("agreement"), ...agreement.shape }),
  z.strictObject({ type: z.literal("archive"), agreement: id }),
  z.strictObject({ type: z.literal("sign"), agreement: id }),
  z.strictObject({
    type: z.literal("attest"),
    side: z.enum(["buyer", "seller"]),
    reference: label,
    days: z.number().int().min(1).max(90),
    channel: z.enum(["bank", "counsel", "mandate", "ownership"]),
    confirmed: z.literal(true),
  }),
  z.strictObject({
    type: z.literal("withdraw"),
    side: z.enum(["buyer", "seller"]),
  }),
  z.strictObject({
    type: z.literal("publish"),
    level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  }),
  z.strictObject({ type: z.literal("reopen") }),
  z.strictObject({ type: z.literal("close") }),
  z.strictObject({ type: z.literal("add"), item: document }),
  z.strictObject({ type: z.literal("remove"), item: id }),
  z.strictObject({ type: z.literal("money"), ...money.shape }),
  z.strictObject({ type: z.literal("download"), item: id }),
  z.strictObject({ type: z.literal("visit") }),
]);
export type Command = z.infer<typeof command>;
export const request = z.strictObject({
  id,
  token: id.optional(),
  version: z.number().int().min(1),
  cmd: command,
});
export const labels = {
  owner: "Organisateur",
  seller: "Vendeur",
  buyer: "Acheteur",
  verifier: "Tiers vérificateur",
  introducer: "Apporteur",
};
export const orders = {
  buyerFirst: "Fonds en premier",
  sellerFirst: "Accès au véhicule en premier",
  parallel: "Contrôle simultané",
};
export const methods = {
  bank: "Attestation bancaire",
  counsel: "Attestation par un conseil",
  either: "Banque ou conseil",
};
export const channels = {
  bank: "Banque",
  counsel: "Conseil",
  mandate: "Mandat vérifié",
  ownership: "Propriété vérifiée",
};
