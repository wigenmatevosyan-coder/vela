import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { z } from "zod";
import { access, persist, service } from "../../../lib/server";
import { project } from "../../../lib/engine";
import { MAX_PDF } from "../../../lib/media";

export const runtime = "nodejs";
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};
const deny = () => new Response(null, { status: 404, headers });

async function copy(original: ArrayBuffer, email: string) {
  const doc = await PDFDocument.load(original, {
    throwOnInvalidObject: true,
    updateMetadata: false,
  });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const stamp =
    "COPIE  /  " +
    email.replace(/[^ -~]/g, "?") +
    "  /  " +
    new Date().toISOString();
  for (const page of doc.getPages()) {
    const { x, y, width, height } = page.getCropBox();
    const size = Math.min(
      9,
      (width * 0.91) / font.widthOfTextAtSize(stamp, 1),
      height * 0.04,
    );
    const style = { font, size, x: x + width * 0.04, y: y + height * 0.035 };
    page.drawRectangle({
      ...style,
      x: style.x - 1,
      y: style.y - size * 0.25,
      width: font.widthOfTextAtSize(stamp, size) + 2,
      height: size * 1.25,
      color: rgb(1, 1, 1),
      opacity: 0.86,
    });
    page.drawText(stamp, { ...style, color: rgb(0.46, 0.13, 0.08) });
  }
  return new Uint8Array(await doc.save());
}

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const id = z.uuid().safeParse(q.get("id")),
    item = z.uuid().safeParse(q.get("item"));
  if (!id.success || !item.success) return deny();
  try {
    const { record, actor } = await access(req, id.data);
    if (!project(record, actor).items.some((x) => x.id === item.data))
      return deny();
    const doc = record.deal.items.find((x) => x.id === item.data);
    if (!doc?.key || !z.uuid().safeParse(doc.key).success) return deny();
    const { data, error } = await service()
      .storage.from("room-pdfs")
      .download(doc.key);
    if (error || !data || data.size > MAX_PDF) return deny();
    const original = await data.arrayBuffer();
    const guest = actor.role !== "owner";
    const bytes = guest ? await copy(original, actor.email) : original;
    // Do not release bytes when authorization changes or the audit write fails.
    await persist(record, actor, { type: "download", item: item.data });
    return new Response(bytes, {
      headers: {
        ...headers,
        "Content-Type": "application/pdf",
        "Content-Disposition": guest
          ? 'attachment; filename="copie.pdf"'
          : 'attachment; filename="original.pdf"',
      },
    });
  } catch {
    return deny();
  }
}
