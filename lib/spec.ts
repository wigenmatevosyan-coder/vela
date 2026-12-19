import { z } from "zod";
import { command, newDeal, firmInput } from "./contracts";
import { writeFileSync } from "node:fs";
const schema = (v: z.ZodType) =>
  z.toJSONSchema(v, {
    io: "input",
    target: "draft-2020-12",
    unrepresentable: "any",
  });
const json = (v: z.ZodType) => ({ "application/json": { schema: schema(v) } });
const responses = {
  "200": {
    description:
      "Projection limitée au rôle, ou indicateur de connexion, ou URL de redirection.",
  },
  "400": { description: "Commande invalide, accès refusé ou version périmée." },
};
const parameters = ["id", "token"].map((name) => ({
  name,
  in: "query",
  required: false,
  schema: { type: "string", format: "uuid" },
}));
const cmd = z.union([
  command,
  z.strictObject({ type: z.literal("create"), data: newDeal }),
  z.strictObject({ type: z.literal("brand"), data: firmInput }),
  z.strictObject({ type: z.literal("pay") }),
]);
const body = z.strictObject({
  version: z.number().int().positive().optional(),
  cmd,
});
const api = {
  openapi: "3.1.0",
  info: { title: "VELA Terminal", version: "2.0.0" },
  components: {
    securitySchemes: {
      session: { type: "apiKey", in: "cookie", name: "vela" },
    },
  },
  security: [{ session: [] }],
  paths: {
    "/api/terminal": {
      get: { parameters, responses },
      post: {
        parameters,
        description:
          "Version requise pour un dossier existant. download réservé au serveur. key généré sur le serveur pour un fichier multipart. Même origine obligatoire.",
        requestBody: {
          required: true,
          content: {
            ...json(body),
            "multipart/form-data": {
              schema: {
                type: "object",
                properties: {
                  file: { type: "string", format: "binary" },
                  body: {
                    type: "string",
                    description: "Requête JSON add sans clé, texte ni lien.",
                  },
                },
              },
            },
          },
        },
        responses,
      },
    },
    "/api/auth": {
      post: {
        security: [],
        requestBody: {
          required: true,
          content: json(
            z.union([
              z.object({ email: z.email() }),
              z.object({ code: z.string() }),
              z.object({ logout: z.literal(true) }),
            ]),
          ),
        },
        responses,
      },
    },
    "/api/document": {
      get: {
        parameters: [
          ...parameters,
          {
            name: "item",
            in: "query",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        responses: {
          "200": { description: "PDF original ou copie personnalisée" },
          "404": { description: "Accès indisponible" },
        },
      },
    },
    "/api/stripe": {
      post: {
        security: [],
        parameters: [
          {
            name: "stripe-signature",
            in: "header",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": { description: "Événement traité" },
          "400": { description: "Signature ou montant invalide" },
          "503": { description: "Réessayer ultérieurement" },
        },
      },
    },
  },
};
writeFileSync("openapi.json", JSON.stringify(api, null, 2));
