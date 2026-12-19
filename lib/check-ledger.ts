import { readFileSync } from "node:fs";
import { digest } from "./engine";
import { z } from "zod";
const [path, head] = process.argv.slice(2);
if (!path)
  throw Error(
    "Usage: npm run ledger -- <journal.json> [empreinte attendue du dernier événement]",
  );
const events = z
  .array(
    z.strictObject({
      hash: z.string(),
      prev: z.string(),
      seq: z.number(),
      role: z.string(),
      by: z.string(),
      action: z.string(),
      detail: z.string(),
      at: z.number(),
      state: z.string(),
    }),
  )
  .min(1)
  .parse(JSON.parse(readFileSync(path, "utf8")));
let prev = "0".repeat(64);
for (const [i, { hash, ...body }] of events.entries()) {
  if (body.seq !== i + 1 || body.prev !== prev || digest(body) !== hash)
    throw Error("Rupture au rang " + (i + 1));
  prev = hash;
}
if (head && head !== prev)
  throw Error(
    "L’empreinte de référence ne correspond pas au dernier événement.",
  );
console.log(events.length, "événements cohérents. Empreinte finale", prev);
if (!head)
  console.log(
    "Sans empreinte externe, la cohérence interne ne prouve pas l’exhaustivité.",
  );
