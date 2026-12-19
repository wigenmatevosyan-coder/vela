import "server-only";
import { randomUUID } from "node:crypto";
import { PDFDocument } from "pdf-lib";
import Stripe from "stripe";
import { z } from "zod";
import { service } from "./server";

export const MAX_PDF = 3 * 1024 * 1024;
export const PRICE = 4900;
export const PRODUCT = "vela2";

/** Only application-generated object names may enter a deal. Preserve signed original bytes. */
export async function upload(file: File): Promise<string> {
  if (
    !file.size ||
    file.size > MAX_PDF ||
    (file.type && file.type !== "application/pdf")
  )
    throw new Error("Choisissez un PDF de 3 Mo maximum.");
  const bytes = await file.arrayBuffer();
  if (Buffer.from(bytes).subarray(0, 5).toString("ascii") !== "%PDF-")
    throw new Error("Ce fichier ne porte pas la signature PDF.");
  try {
    const pdf = await PDFDocument.load(bytes, {
      throwOnInvalidObject: true,
      updateMetadata: false,
    });
    if (pdf.getPageCount() < 1 || pdf.getPageCount() > 200) throw new Error();
  } catch {
    throw new Error("PDF illisible, chiffré ou comportant plus de 200 pages.");
  }
  const key = randomUUID();
  const { error } = await service()
    .storage.from("room-pdfs")
    .upload(key, bytes, { contentType: "application/pdf", upsert: false });
  if (error) throw new Error("Dépôt du document impossible.");
  return key;
}

/** One-off VELA software access. Never takes custody of vehicle funds. */
export async function checkout(id: string): Promise<string> {
  z.uuid().parse(id);
  const { SITE_URL, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET } = process.env;
  if (!SITE_URL || !STRIPE_SECRET_KEY || !STRIPE_WEBHOOK_SECRET)
    throw new Error("Paiement non configuré.");
  const site = new URL(SITE_URL);
  if (
    site.protocol !== "https:" &&
    !(
      site.protocol === "http:" &&
      ["127.0.0.1", "localhost"].includes(site.hostname)
    )
  )
    throw new Error("URL du site non valide.");
  const back = site.origin + "/?id=" + id;
  const stripe = new Stripe(STRIPE_SECRET_KEY);
  const session = await stripe.checkout.sessions.create(
    {
      mode: "payment",
      payment_method_types: ["card"],
      client_reference_id: id,
      metadata: { room: id, product: PRODUCT },
      line_items: [
        {
          price_data: {
            currency: "eur",
            unit_amount: PRICE,
            product_data: { name: "Activation d’une transaction privée" },
          },
          quantity: 1,
        },
      ],
      success_url: back,
      cancel_url: back,
    },
    { idempotencyKey: "vela2-room-" + id },
  );
  if (!session.url) throw new Error("Lien de paiement indisponible.");
  return session.url;
}
