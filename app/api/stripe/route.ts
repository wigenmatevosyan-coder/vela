import Stripe from "stripe";
import { z } from "zod";
import { settle } from "../../../lib/server";
import { PRICE, PRODUCT } from "../../../lib/media";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const { STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET } = process.env;
  if (!STRIPE_SECRET_KEY || !STRIPE_WEBHOOK_SECRET)
    return new Response(null, { status: 503 });
  let event: Stripe.Event;
  try {
    const stripe = new Stripe(STRIPE_SECRET_KEY);
    event = stripe.webhooks.constructEvent(
      Buffer.from(await req.arrayBuffer()),
      req.headers.get("stripe-signature") || "",
      STRIPE_WEBHOOK_SECRET,
    );
  } catch {
    return new Response(null, { status: 400 });
  }

  if (event.type === "checkout.session.completed") {
    const s = event.data.object;
    if (s.metadata?.product !== PRODUCT)
      return new Response(null, { status: 204 });
    const room = z.uuid().safeParse(s.metadata.room);
    if (
      !room.success ||
      s.client_reference_id !== room.data ||
      !s.id?.startsWith("cs_") ||
      s.payment_status !== "paid" ||
      s.mode !== "payment" ||
      s.amount_total !== PRICE ||
      s.currency !== "eur" ||
      s.livemode !== event.livemode
    )
      return new Response(null, { status: 400 });
    try {
      // The service deduplicates checkout IDs atomically with activation.
      await settle(room.data, s.id);
    } catch {
      return new Response(null, { status: 503 });
    }
  }
  return Response.json({ received: true });
}
