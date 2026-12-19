import { cookies } from "next/headers";
import {
  anon,
  guard,
  baseHost,
  sameOrigin,
  service,
  host,
} from "../../../lib/server";
import { z } from "zod";
export async function POST(req: Request) {
  try {
    sameOrigin(req);
    const jar = await cookies(),
      x = await req.json();
    if (x.logout) {
      jar.delete("vela");
      jar.delete("pending");
      return Response.json({});
    }
    if (!baseHost(req))
      guard(
        (
          await service()
            .from("firms")
            .select("id")
            .eq("domain", host(req))
            .maybeSingle()
        ).data,
      );
    const opts = {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax" as const,
      path: "/",
    };
    if (x.code) {
      const email = jar.get("pending")?.value;
      guard(email);
      const { data, error } = await anon().auth.verifyOtp({
        email,
        token: z
          .string()
          .regex(/^\d{6,10}$/)
          .parse(x.code),
        type: "email",
      });
      guard(!error && data.session);
      jar.set("vela", data.session.access_token, {
        ...opts,
        maxAge: data.session.expires_in,
      });
      jar.delete("pending");
    } else {
      const email = z.email().parse(x.email).toLowerCase();
      guard(!(await anon().auth.signInWithOtp({ email })).error);
      jar.set("pending", email, { ...opts, maxAge: 600 });
    }
    return Response.json({ ok: true });
  } catch {
    return Response.json(
      {
        error: "Connexion impossible. Vérifiez le code ou réessayez plus tard.",
      },
      { status: 400 },
    );
  }
}
