"use client";
import React, {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type CSSProperties,
} from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowLeft,
  Check,
  LockKeyhole,
  ShieldCheck,
  CheckCircle2,
  FileText,
  Clock3,
  Plus,
  ChevronRight,
  LogOut,
  UsersRound,
  ScrollText,
  Wallet,
  History,
  Settings2,
  PanelTop,
  Link2,
  AlertCircle,
  RotateCcw,
  Eye,
  RefreshCw,
  Copy,
  Download,
  ChevronDown,
  X,
  Layers,
  Scale,
  KeyRound,
  UserRoundCheck,
} from "lucide-react";
import { net, type View } from "../lib/engine";
import {
  labels,
  channels,
  methods,
  orders,
  type Role,
  type Money,
  type Procedure,
} from "../lib/contracts";
import { blank, type Snapshot, type Send } from "../lib/shared";
type State = Snapshot & {
  choices?: { value: string; name: string }[];
  as?: string;
};
type Pane =
  | "Protocole"
  | "Participants"
  | "Accords"
  | "Documents"
  | "Rémunération"
  | "Journal";
type Props = {
  v: View;
  send: Send;
  demo: boolean;
  state: State;
  tab: (t: Pane) => void;
};
const panes = {
  Protocole: Layers,
  Participants: UsersRound,
  Accords: ScrollText,
  Documents: FileText,
  Rémunération: Wallet,
  Journal: History,
};
const fmt = (n: number) =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(n);
const date = (n: number) =>
  new Date(n).toLocaleString("fr-FR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Europe/Paris",
  });
const field = (f: FormData, k: string) => String(f.get(k) || "").trim();
const form =
  (run: (f: FormData) => unknown) => (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    run(new FormData(e.currentTarget));
  };
function Note({ children }: { children: React.ReactNode }) {
  return (
    <div className="note">
      <AlertCircle size={17} />
      <span>{children}</span>
    </div>
  );
}
function Badge({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <span className={"badge " + (ok ? "good" : "")}>
      {ok ? <Check size={14} /> : <Clock3 size={14} />}
      {children}
    </span>
  );
}
function action(v: View, send: Send) {
  return (role: Role | "") =>
    send({
      type: "switch",
      value: role
        ? v.invites.find((i) => i.role === role && i.live)?.id || role
        : "",
    });
}
function Login({ setup, send }: { setup?: boolean; send: Send }) {
  const [code, set] = useState(false);
  return (
    <section className="panel slim">
      <div className="kicker">Accès confidentiel</div>
      <h1>{setup ? "Configuration requise" : "Bienvenue"}</h1>
      {setup ? (
        <p>
          Configurez Supabase et SITE_URL, puis redémarrez le serveur. La
          simulation séparée se lance avec npm run demo.
        </p>
      ) : (
        <form
          onSubmit={form(async (f) => {
            if (
              await send({
                type: "login",
                data: code
                  ? { code: field(f, "code") }
                  : { email: field(f, "email") },
              })
            )
              set(true);
          })}
        >
          {code ? (
            <label>
              Code reçu par e-mail
              <input
                name="code"
                autoComplete="one-time-code"
                inputMode="numeric"
                required
              />
            </label>
          ) : (
            <label>
              Adresse e-mail de connexion
              <input type="email" name="email" required />
            </label>
          )}
          <button>
            {code ? "Valider le code" : "Recevoir un code"} <ArrowRight />
          </button>
          {code && (
            <button type="button" className="ghost" onClick={() => set(false)}>
              Changer d’adresse
            </button>
          )}
        </form>
      )}
    </section>
  );
}
function Setup({
  s,
  brand,
  send,
  back,
}: {
  s: State;
  brand: boolean;
  send: Send;
  back: () => void;
}) {
  return (
    <section className="panel slim">
      <button className="plain" onClick={back}>
        <ArrowLeft /> Retour
      </button>
      <h1>{brand ? "Identité de la maison" : "Nouvelle transaction"}</h1>
      {brand ? (
        <form
          onSubmit={form(async (f) => {
            if (await send({ type: "brand", data: Object.fromEntries(f) }))
              back();
          })}
        >
          <label>
            Maison
            <input
              name="name"
              required
              minLength={2}
              defaultValue={s.firm.id ? s.firm.name : ""}
            />
          </label>
          <div className="pair">
            <label>
              Monogramme
              <input name="logo" maxLength={5} defaultValue={s.firm.logo} />
            </label>
            <label>
              Couleur
              <input name="accent" type="color" defaultValue={s.firm.accent} />
            </label>
          </div>
          <p>Domaine vérifié · {s.firm.domain || "Non configuré"}</p>
          <button>Enregistrer</button>
        </form>
      ) : (
        <form
          onSubmit={form(async (f) => {
            if (
              await send({
                type: "create",
                data: {
                  title: field(f, "title"),
                  price: Number(f.get("price")),
                  maxRank: Number(f.get("maxRank")),
                  direct: f.has("direct"),
                  nda: field(f, "nda"),
                  teaser: field(f, "teaser"),
                },
              })
            )
              back();
          })}
        >
          <label>
            Véhicule
            <input
              name="title"
              placeholder="Marque et modèle"
              minLength={2}
              maxLength={120}
              required
            />
          </label>
          <label>
            Présentation avant NDA
            <textarea name="teaser" maxLength={2000} />
          </label>
          <div className="pair">
            <label>
              Seuil à vérifier (€)
              <input name="price" type="number" step=".01" min=".01" required />
            </label>
            <label>
              Rang maximal autorisé
              <input
                name="maxRank"
                type="number"
                min="0"
                max="4"
                defaultValue="0"
                required
              />
            </label>
          </div>
          <label className="check">
            <input type="checkbox" name="direct" defaultChecked /> Acquéreur
            privé final uniquement
          </label>
          <label>
            Texte intégral du NDA
            <textarea
              name="nda"
              minLength={10}
              maxLength={12000}
              rows={6}
              required
            />
          </label>
          <Note>
            Le titre, la présentation, le seuil et le NDA seront visibles par
            les invités dès la connexion. Le seuil et le NDA sont figés à la
            création.
          </Note>
          <button>
            Créer la transaction <ArrowRight />
          </button>
        </form>
      )}
    </section>
  );
}
function Join({ v, send }: Props) {
  return (
    <section className="panel slim">
      <div className="kicker">Invitation · {labels[v.role]}</div>
      <h2>Engagement de confidentialité</h2>
      <p className="paper">{v.nda}</p>
      <form
        onSubmit={form((f) =>
          send({
            type: "join",
            capacity: field(f, "capacity") as "private",
            name: field(f, "name"),
            rank: Number(f.get("rank")),
            consent: true,
          }),
        )}
      >
        <label>
          Nom complet
          <input name="name" minLength={2} maxLength={120} required />
        </label>
        {v.role === "buyer" ? (
          <label>
            Vous intervenez comme
            <select name="capacity" required defaultValue="">
              <option disabled value="">
                Choisir…
              </option>
              <option value="private">Acheteur privé final</option>
              <option value="dealer">Marchand</option>
              <option value="agent">Représentant</option>
            </select>
          </label>
        ) : (
          <input name="capacity" type="hidden" value={v.role} />
        )}
        <label>
          Nombre d’intermédiaires déclarés
          <input
            type="number"
            name="rank"
            min={0}
            max={12}
            defaultValue={0}
            required
          />
        </label>
        <label className="check">
          <input type="checkbox" required /> Je confirme mon rôle et j’accepte
          le NDA. L’organisateur conserve la date, mon identité et mon adresse
          IP.
        </label>
        <button>
          Accepter le NDA <ArrowRight />
        </button>
      </form>
      <Items v={v} send={send} demo={false} />
    </section>
  );
}
function Protocol(p: Props) {
  const { v, send, demo, tab } = p;
  const [edit, set] = useState(false);
  const party = v.role === "buyer" || v.role === "seller" ? v.role : null;
  const own = v.role === "owner",
    third = v.role === "verifier";
  const next = !v.approvals.buyer
    ? "buyer"
    : !v.approvals.seller
      ? "seller"
      : !v.canOpen
        ? "verifier"
        : "";
  const demoRole = action(v, send);
  const pending = v.agreements.find((g) => !g.accepted);
  const checked = v.certificates;
  const steps = [
    ["Rôles déclarés", v.ready],
    ["Protocole commun", v.consented],
    ["Accords finalisés", v.canCheck],
    ["Contrôles réciproques", v.canOpen],
    ["Mise en relation", v.level === 3],
  ] as const;
  const rows = [
    [
      "Acquéreur",
      v.direct ? "Particulier en direct" : "Professionnels admis",
      v.conflict ? "À revoir" : v.ready ? "Déclaré" : "En attente",
      v.ready,
    ],
    [
      "Intermédiaires",
      v.depth === 0 && v.maxRank === 0
        ? "Aucun autorisé"
        : "Rang " + v.depth + " · maximum " + v.maxRank,
      v.conflict ? "À revoir" : "Conforme",
      !v.conflict,
    ],
    [
      "Preuve de fonds",
      methods[v.procedure.method],
      v.canOpen ? "Attestée" : v.consented ? "Convenue" : "Proposée",
      v.consented,
    ],
    [
      "Ordre des contrôles",
      orders[v.procedure.order],
      v.consented ? "Convenu" : "À valider",
      v.consented,
    ],
    [
      "Tiers vérificateur",
      v.reviewer?.name || "À désigner",
      v.reviewer ? "Déclaré" : "En attente",
      !!v.reviewer,
    ],
  ] as const;
  return (
    <div className="columns">
      <div>
        <section className="panel">
          <div className="between">
            <h2>Conditions de vente</h2>
            <span className="muted">Version {v.revision}</span>
          </div>
          <div className="conditions">
            {rows.map(([name, detail, badge, ok]) => (
              <div key={name}>
                <span>{name}</span>
                <b>{detail}</b>
                <Badge ok={ok}>{badge}</Badge>
              </div>
            ))}
          </div>
          {v.consented && own && (
            <button
              className="outline"
              onClick={() =>
                confirm(
                  "Revenir au niveau 1 et demander de nouvelles acceptations et attestations ?",
                ) && send({ type: "reopen" })
              }
            >
              Rouvrir la négociation
            </button>
          )}
          {v.reviewer && (
            <p className="fine">Vérificateur proposé · {v.reviewer.email}</p>
          )}
          {(own || party) && !v.consented && (
            <>
              <button className="outline" onClick={() => set(!edit)}>
                <Settings2 /> {edit ? "Annuler" : "Modifier le protocole"}
              </button>
              {edit && (
                <form
                  className="inset"
                  onSubmit={form(async (f) => {
                    if (
                      await send({
                        type: "propose",
                        method: field(f, "method") as Procedure["method"],
                        order: field(f, "order") as Procedure["order"],
                      })
                    )
                      set(false);
                  })}
                >
                  <label>
                    Justificatif accepté
                    <select defaultValue={v.procedure.method} name="method">
                      {Object.entries(methods).map(([k, x]) => (
                        <option key={k} value={k}>
                          {x}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Ordre de validation
                    <select defaultValue={v.procedure.order} name="order">
                      {Object.entries(orders).map(([k, x]) => (
                        <option key={k} value={k}>
                          {x}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Note>
                    Une modification réinitialise les acceptations du protocole
                    et des accords annexes.
                  </Note>
                  <button>Soumettre cette version</button>
                </form>
              )}
            </>
          )}
        </section>
        {third && v.canCheck && <Verification {...p} />}
        <section className="panel">
          <div className="between">
            <h2>Accord des parties</h2>
            <Scale />
          </div>
          {(["seller", "buyer"] as const).map((x) => (
            <div key={x} className="between line">
              <span>{labels[x]}</span>
              <Badge ok={v.approvals[x]}>
                {v.approvals[x] ? "Accepté" : "À confirmer"}
              </Badge>
            </div>
          ))}
          {party && !v.approvals[party] && v.ready && (
            <p>
              En acceptant, vous confirmez le tiers choisi, le seuil et l’ordre
              des vérifications. Le tiers pourra vous joindre pour les
              contrôles.
            </p>
          )}
        </section>
        {checked.length > 0 && (
          <section className="panel">
            <h2>Attestations actives</h2>
            {checked.map((c) => (
              <article key={c.side}>
                <b>{c.scope}</b>
                <p>
                  {c.issuer} · {channels[c.channel as keyof typeof channels]}
                </p>
                <small>
                  Émise le {date(c.issued)} · Expire le {date(c.until)}
                </small>
              </article>
            ))}
          </section>
        )}
        {v.contacts.length > 0 && (
          <section className="panel">
            <h2>Présentation directe</h2>
            {v.contacts.map((c) => (
              <article key={c.role}>
                <b>{c.name}</b>
                <p>
                  {labels[c.role]} · <a href={"mailto:" + c.email}>{c.email}</a>
                </p>
              </article>
            ))}
          </section>
        )}
      </div>
      <aside>
        <section className="panel">
          <div className="between">
            <h2>Avancement</h2>
            <b>{steps.filter((x) => x[1]).length} / 5</b>
          </div>
          <div className="steps">
            {steps.map(([name, done], i) => (
              <div
                className={
                  done ? "done" : !i || steps[i - 1][1] ? "current" : ""
                }
                key={name}
              >
                <span>{done ? <Check size={14} /> : i + 1}</span>
                {name}
              </div>
            ))}
          </div>
        </section>
        <section className="panel call">
          <div className="kicker">Prochaine action</div>
          {!v.active ? (
            <>
              <h3>Activer la transaction</h3>
              <button onClick={() => send({ type: "pay" })}>
                Activer · 49 €
              </button>
            </>
          ) : !v.ready ? (
            <>
              <h3>{v.blockers[0]}</h3>
              {own && (
                <button onClick={() => tab("Participants")}>
                  Gérer les invitations <ArrowRight />
                </button>
              )}
            </>
          ) : pending ? (
            <>
              <h3>Un accord vous attend</h3>
              <button onClick={() => tab("Accords")}>Examiner</button>
            </>
          ) : party && !v.approvals[party] ? (
            <>
              <h3>Valider la version {v.revision}</h3>
              <p>
                Le tiers indiqué pourra recevoir vos coordonnées après accord
                mutuel.
              </p>
              <button
                onClick={() => send({ type: "approve", revision: v.revision })}
              >
                Accepter le protocole <Check />
              </button>
            </>
          ) : !v.consented ? (
            <>
              <h3>
                {next === "buyer"
                  ? "Accord de l’acheteur"
                  : "Accord du vendeur"}
              </h3>
              {demo && own && v.procedure.order === "buyerFirst" ? (
                <>
                  <p>
                    Dans cet exercice, l’acheteur souhaite une vérification
                    simultanée par un conseil.
                  </p>
                  <button
                    onClick={() =>
                      send({
                        type: "propose",
                        method: "counsel",
                        order: "parallel",
                      })
                    }
                  >
                    Proposer le contrôle simultané <ArrowRight />
                  </button>
                </>
              ) : (
                <p>
                  Chaque partie valide la même version avant l’examen des
                  preuves.
                </p>
              )}
            </>
          ) : !v.signed ? (
            <>
              <h3>Accords en attente</h3>
              <button onClick={() => tab("Accords")}>Voir les accords</button>
            </>
          ) : !v.canOpen ? (
            <>
              <h3>Contrôles en cours</h3>
              <p>
                {third
                  ? "Consignez le résultat des contrôles effectués hors plateforme."
                  : "Le tiers contrôle les pièces en dehors de la room. Aucun relevé bancaire à déposer."}
              </p>
            </>
          ) : v.level !== 3 ? (
            <>
              <h3>Les deux contrôles sont valides</h3>
              {own ? (
                <button onClick={() => send({ type: "publish", level: 3 })}>
                  Autoriser la mise en relation
                </button>
              ) : (
                <p>Ouverture manuelle par l’organisateur.</p>
              )}
            </>
          ) : (
            <>
              <h3>Mise en relation ouverte</h3>
              <p>Consultez les documents autorisés.</p>
            </>
          )}
          {demo &&
            v.ready &&
            v.level !== 3 &&
            v.signed &&
            (next || !own) &&
            next !== v.role && (
              <button
                className="outline"
                onClick={() => demoRole(next as Role | "")}
              >
                Simuler · {labels[next || "owner"]} <ArrowRight />
              </button>
            )}
        </section>
        {own && (
          <section className="panel">
            <h3>Divulgation</h3>
            {(
              ["Présentation", "Dossier technique", "Contacts directs"] as const
            ).map((text, index) => (
              <button
                className={"level " + (v.level === index + 1 ? "sel" : "")}
                key={text}
                disabled={
                  v.level === index + 1 ||
                  (index === 2 && !v.canOpen) ||
                  (index === 1 && !v.canCheck)
                }
                onClick={() =>
                  send({ type: "publish", level: (index + 1) as 1 | 2 | 3 })
                }
              >
                {index + 1} · {text}
                {v.level === index + 1 ? (
                  <Eye />
                ) : (index === 2 && !v.canOpen) ||
                  (index === 1 && !v.canCheck) ? (
                  <LockKeyhole />
                ) : (
                  <ChevronRight />
                )}
              </button>
            ))}
            <details>
              <summary>Conditions restantes</summary>
              {v.blockers.length
                ? v.blockers.map((x) => <p key={x}>{x}</p>)
                : "Toutes remplies"}
            </details>
          </section>
        )}
      </aside>
    </div>
  );
}
function Verification({ v, send, demo }: Props) {
  const pHolder = (role: string) =>
    demo ? "Exemple · TEST-" + role.toUpperCase() : "Réf. du contrôle";
  return (
    <section className="panel">
      <h2>Vérifications externes</h2>
      <Note>
        Contrôlez les justificatifs hors plateforme. Seule l’empreinte de la
        référence est conservée.
      </Note>
      {v.subjects.map((s) => {
        const cert = v.certificates.find((c) => c.side === s.role);
        const disabled =
          (v.procedure.order === "buyerFirst" && s.role === "seller") ||
          (v.procedure.order === "sellerFirst" && s.role === "buyer");
        const opts =
          s.role === "buyer"
            ? v.procedure.method === "either"
              ? ["bank", "counsel"]
              : [v.procedure.method]
            : ["mandate", "ownership"];
        return (
          <article key={s.role}>
            <h3>
              {labels[s.role]} · {s.name}
            </h3>
            <p>{s.email}</p>
            {cert ? (
              <button
                className="danger"
                onClick={() => send({ type: "withdraw", side: s.role })}
              >
                Retirer l’attestation
              </button>
            ) : disabled && v.certificates.length === 0 ? (
              <p>En attente du premier contrôle.</p>
            ) : (
              <form
                onSubmit={form((f) =>
                  send({
                    type: "attest",
                    side: s.role,
                    reference: field(f, "ref"),
                    days: Number(f.get("days")),
                    channel: field(f, "channel") as "bank",
                    confirmed: true,
                  }),
                )}
              >
                <label>
                  Type de preuve
                  <select name="channel">
                    {opts.map((k) => (
                      <option key={k} value={k}>
                        {channels[k as keyof typeof channels]}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="pair">
                  <label>
                    Référence interne
                    <input
                      required
                      name="ref"
                      minLength={2}
                      maxLength={120}
                      placeholder={pHolder(s.role)}
                    />
                  </label>
                  <label>
                    Validité en jours
                    <input
                      type="number"
                      min={1}
                      max={90}
                      required
                      name="days"
                      defaultValue={7}
                    />
                  </label>
                </div>
                <label className="check">
                  <input required type="checkbox" /> J’ai contrôlé l’identité et{" "}
                  {s.role === "buyer"
                    ? "les fonds disponibles à hauteur de " + fmt(v.price)
                    : "le droit de présenter ce véhicule"}
                  .
                </label>
                <button>Attester · {labels[s.role]}</button>
              </form>
            )}
          </article>
        );
      })}
    </section>
  );
}
function Guests({ v, send, state, demo }: Props) {
  const [copy, set] = useState("");
  return (
    <div className="columns">
      <section className="panel">
        <h2>Chaîne déclarée</h2>
        <p>
          Le rang tient compte des liens créés ici et des déclarations. Une
          relation extérieure non déclarée reste indétectable.
        </p>
        {!v.invites.length && <p>Aucun participant invité.</p>}
        {v.invites.map((i) => (
          <article key={i.id} style={{ paddingLeft: i.depth * 12 }}>
            <div className="between">
              <b>
                {labels[i.role]} · {i.email}
              </b>
              <Badge ok={!!i.join && i.live}>
                {!i.live ? "Accès fermé" : i.join ? "NDA accepté" : "Invité"}
              </Badge>
            </div>
            <p>
              Rang {Math.max(i.depth, i.join?.rank || 0)}{" "}
              {i.parent
                ? "via " + v.invites.find((x) => x.id === i.parent)?.email
                : ""}{" "}
              · {i.join?.name || "En attente"}{" "}
              {i.join
                ? " · " +
                  {
                    private: "Acheteur privé",
                    agent: "Représentant",
                    dealer: "Marchand",
                    seller: "Vendeur",
                    verifier: "Tiers",
                    introducer: "Apporteur",
                  }[i.join.capacity]
                : ""}
            </p>
            <small>Expiration · {date(i.expires)}</small>
            {!i.revoked && (
              <div className="actions">
                {i.live &&
                  (demo ? (
                    <button
                      className="outline"
                      onClick={() => send({ type: "switch", value: i.id })}
                    >
                      Simuler ce rôle
                    </button>
                  ) : (
                    <button
                      className="outline"
                      onClick={async () => {
                        const link =
                          state.base + "/?id=" + v.id + "&token=" + i.id;
                        try {
                          await navigator.clipboard.writeText(link);
                          set(i.id);
                        } catch {
                          prompt("Copiez le lien", link);
                        }
                      }}
                    >
                      <Copy />
                      {copy === i.id ? "Copié" : "Copier le lien"}
                    </button>
                  ))}
                <button
                  className="danger"
                  onClick={() =>
                    confirm(
                      "Fermer cet accès et ceux qui en dépendent ? Les accords devront être revus.",
                    ) && send({ type: "revoke", target: i.id })
                  }
                >
                  Révoquer
                </button>
              </div>
            )}
          </article>
        ))}
      </section>
      <aside>
        <section className="panel">
          <h2>Nouvel accès</h2>
          {v.active ? (
            <form
              onSubmit={form((f) =>
                send({
                  type: "invite",
                  email: field(f, "email"),
                  role: field(f, "role") as Role,
                  parent: field(f, "parent") || undefined,
                }),
              )}
            >
              <label>
                Fonction
                <select name="role">
                  {(
                    ["buyer", "seller", "verifier", "introducer"] as Role[]
                  ).map((k) => (
                    <option key={k} value={k}>
                      {labels[k]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                E-mail nominatif
                <input
                  type="email"
                  name="email"
                  placeholder="nom@maison.example"
                  required
                />
              </label>
              <label>
                Présenté par
                <select name="parent">
                  <option value="">Accès direct</option>
                  {v.invites
                    .filter((x) => x.live && x.join && x.role === "introducer")
                    .map((x) => (
                      <option value={x.id} key={x.id}>
                        {x.email}
                      </option>
                    ))}
                </select>
              </label>
              <Note>
                Tout changement de participant exige un nouvel accord des
                parties. Vérifiez le tiers et son adresse hors plateforme.
              </Note>
              <button>
                <Link2 />
                {demo ? "Créer l’invitation fictive" : "Créer le lien privé"}
              </button>
              <small>
                Accès nominatif valable 30 jours. Aucun envoi automatique.
              </small>
            </form>
          ) : (
            <button onClick={() => send({ type: "pay" })}>
              Activer · 49 €
            </button>
          )}
        </section>
      </aside>
    </div>
  );
}
function Agreements({ v, send }: Props) {
  return (
    <div className="columns">
      <section className="panel">
        <h2>Engagements</h2>
        <details>
          <summary>Accord de confidentialité</summary>
          <p className="paper">{v.nda}</p>
        </details>
        {v.agreements.length === 0 && (
          <p>Aucun accord complémentaire à votre attention.</p>
        )}
        {v.agreements.map((g) => (
          <article key={g.id}>
            <h3>{g.kind === "fee" ? "Honoraires" : "Non-contournement"}</h3>
            <p className="paper">{g.text}</p>
            {g.link && (
              <a target="_blank" rel="noopener noreferrer" href={g.link}>
                Ouvrir la signature externe ↗
              </a>
            )}
            <p>
              {g.count} / {g.total} acceptations · version {v.revision}
            </p>
            {g.orphan ? (
              <>
                <Note>
                  Un signataire a quitté la transaction. L’accord précédent
                  reste archivé. Pour proposer de nouveaux termes, archivez
                  cette version.
                </Note>
                {v.role === "owner" && (
                  <button
                    className="danger"
                    onClick={() =>
                      confirm(
                        "Archiver cet accord caduc et redemander les validations ?",
                      ) && send({ type: "archive", agreement: g.id })
                    }
                  >
                    Archiver la version caduque
                  </button>
                )}
              </>
            ) : g.accepted ? (
              <Badge ok>Accepté par vous</Badge>
            ) : (
              <button
                onClick={() =>
                  confirm(
                    "Accepter le texte affiché et enregistrer votre adresse IP et la date ?",
                  ) && send({ type: "sign", agreement: g.id })
                }
              >
                Accepter cet accord
              </button>
            )}
          </article>
        ))}
      </section>
      <aside>
        <section className="panel">
          <h3>
            {v.role === "owner"
              ? "Proposer un accord"
              : "Acceptation horodatée"}
          </h3>
          {v.role === "owner" && !v.consented ? (
            <form
              onSubmit={form((f) =>
                send({
                  type: "agreement",
                  kind: field(f, "kind") as "fee" | "ncnda",
                  text: field(f, "text"),
                  parties: f.getAll("parties").map(String),
                  link: field(f, "link") || undefined,
                }),
              )}
            >
              <select aria-label="Accord" name="kind">
                <option value="fee">Honoraires</option>
                <option value="ncnda">Non-contournement</option>
              </select>
              <label>
                Texte complet
                <textarea minLength={8} required name="text" rows={6} />
              </label>
              <label>
                Signature externe facultative
                <input type="url" name="link" placeholder="https://…" />
              </label>
              <b>Signataires en plus de vous</b>
              {v.invites
                .filter((i) => i.live && i.role !== "verifier")
                .map((i) => (
                  <label key={i.id} className="check">
                    <input name="parties" type="checkbox" value={i.id} />
                    {i.email}
                  </label>
                ))}
              <Note>
                Visible uniquement par les signataires. Tout ajout réinitialise
                les acceptations.
              </Note>
              <button>Proposer l’accord</button>
            </form>
          ) : (
            <p>
              Le clic enregistre un consentement daté et son empreinte. Les
              signatures externes sont à vérifier séparément.
            </p>
          )}
        </section>
      </aside>
    </div>
  );
}
function Items({ v, send, demo }: Pick<Props, "v" | "send" | "demo">) {
  return (
    <>
      {v.items.map((item) => (
        <article key={item.id}>
          <small>
            NIVEAU {item.level} ·{" "}
            {item.to === "both" ? "Deux parties" : labels[item.to]}
          </small>
          <h3>{item.title}</h3>
          {item.outdated && (
            <Note>
              Destinataire remplacé. Retirez et recréez cet élément pour son
              successeur.
            </Note>
          )}
          {item.body && <p className="paper">{item.body}</p>}
          {item.link && (
            <a target="_blank" href={item.link} rel="noreferrer">
              Ouvrir {new URL(item.link).hostname} ↗
            </a>
          )}
          {item.pdf && !demo && (
            <a
              href={
                "/api/document" + window.location.search + "&item=" + item.id
              }
            >
              Télécharger le PDF ↓
            </a>
          )}
          {v.role === "owner" && (
            <button
              className="danger"
              onClick={() =>
                confirm("Retirer cet élément de la room ?") &&
                send({ type: "remove", item: item.id })
              }
            >
              Retirer
            </button>
          )}
        </article>
      ))}
    </>
  );
}
function Docs(p: Props) {
  const { v, send, demo } = p;
  return (
    <div className="columns">
      <section className="panel">
        <h2>Pièces et présentations</h2>
        {!v.items.length && <p>Aucun document accessible à ce niveau.</p>}
        <Items {...p} />
      </section>
      <aside>
        <section className="panel">
          <h3>Divulgation · niveau {v.level}</h3>
          {v.role === "owner" ? (
            <form
              onSubmit={form((f) => {
                let file = f.get("file") as File | null;
                return send(
                  {
                    type: "add",
                    item: {
                      title: field(f, "title"),
                      level: Number(f.get("level")) as 1 | 2 | 3,
                      to: field(f, "to") as "buyer" | "seller" | "both",
                      body: field(f, "body") || undefined,
                      link: field(f, "link") || undefined,
                    },
                  },
                  file?.size ? file : undefined,
                );
              })}
            >
              <label>
                Titre
                <input name="title" minLength={2} required />
              </label>
              <label>
                Destinataire
                <select name="to">
                  <option value="buyer">Acheteur</option>
                  <option value="seller">Vendeur</option>
                  <option value="both">Deux parties</option>
                </select>
              </label>
              <label>
                Accès dès
                <select name="level" defaultValue="3">
                  <option value="1">1 · Avant NDA</option>
                  <option value="2">2 · Dossier technique</option>
                  <option value="3">3 · Mise en relation</option>
                </select>
              </label>
              <b>Un seul contenu par ajout</b>
              <textarea name="body" placeholder="Texte à communiquer" />
              <input type="url" name="link" placeholder="https://…" />
              {!demo && (
                <label>
                  PDF signé ou fiche technique
                  <input type="file" accept="application/pdf" name="file" />
                </label>
              )}
              <Note>
                Visible immédiatement si le niveau est ouvert. Aucun relevé
                bancaire.{" "}
                {demo
                  ? "PDF désactivés dans la simulation."
                  : "PDF de 3 Mo maximum."}
              </Note>
              <button>Ajouter au dossier</button>
            </form>
          ) : (
            <p>
              Les documents sont mis à disposition par l’organisateur selon
              votre autorisation.
            </p>
          )}
        </section>
      </aside>
    </div>
  );
}
function Economics({ v, send }: Props) {
  const [m, set] = useState<Money>(v.money!);
  const entry = (k: Exclude<keyof Money, "percent">, label: string) => (
    <label>
      {label}
      <input
        type="number"
        step=".01"
        min={0}
        required
        max={k === "commission" && m.percent ? 100 : 99999999999}
        defaultValue={m[k]}
        onChange={(e) => set({ ...m, [k]: Number(e.target.value) })}
      />
    </label>
  );
  return (
    <div className="columns">
      <section className="panel">
        <h2>Calcul des honoraires</h2>
        <form onSubmit={form(() => send({ type: "money", ...m }))}>
          {entry("price", "Prix simulé (€)")}
          <div className="pair">
            <label>
              Mode de calcul
              <select
                value={m.percent ? "rate" : "fix"}
                onChange={(e) =>
                  set({ ...m, percent: e.target.value === "rate" })
                }
              >
                <option value="fix">Montant fixe</option>
                <option value="rate">Pourcentage</option>
              </select>
            </label>
            {entry(
              "commission",
              m.percent ? "Commission (%)" : "Commission (€)",
            )}
          </div>
          <div className="pair">
            {entry("rebate", "Rétrocession (€)")}
            {entry("fees", "Frais (€)")}
          </div>
          <Note>
            Simulation privée. Les modifications ne changent ni le seuil de
            vérification ni les accords.
          </Note>
          <button>Enregistrer le calcul</button>
        </form>
      </section>
      <aside>
        <section className="panel call">
          <div className="kicker">
            <LockKeyhole /> Privé
          </div>
          <h1>{fmt(net(m))}</h1>
          <p>Net estimé avant impôts et cotisations</p>
        </section>
      </aside>
    </div>
  );
}
function Ledger({ v, send }: Props) {
  return (
    <section className="panel">
      <div className="between">
        <h2>Journal de la transaction</h2>
        <Badge ok>Chaîne SHA-256 vérifiée</Badge>
      </div>
      <p>Heure de Paris · Empreinte du dernier événement</p>
      <code>{v.events.at(-1)?.hash}</code>
      <div className="actions">
        <button
          className="outline"
          onClick={() => {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(
              new Blob([JSON.stringify(v.events, null, 2)], {
                type: "application/json",
              }),
            );
            a.download = "journal-" + v.id + ".json";
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
          }}
        >
          <Download />
          Exporter le journal
        </button>
        {!v.closed && (
          <button
            className="danger"
            onClick={() =>
              confirm(
                "Fermer définitivement cette transaction et bloquer tous les accès invités ?",
              ) && send({ type: "close" })
            }
          >
            Fermer définitivement
          </button>
        )}
      </div>
      {v.events
        .slice()
        .reverse()
        .map((e) => (
          <details key={e.seq}>
            <summary>
              {date(e.at)}　·　{labels[e.role]}　·　{e.action}
            </summary>
            <p>{e.detail}</p>
            <code>{e.hash}</code>
          </details>
        ))}
    </section>
  );
}
const content = {
  Protocole: Protocol,
  Participants: Guests,
  Accords: Agreements,
  Documents: Docs,
  Rémunération: Economics,
  Journal: Ledger,
};
export default function App({
  simulate,
}: {
  simulate?: (cmd?: unknown) => State;
}) {
  const [state, set] = useState<State>({ firm: blank, base: "" }),
    [tab, go] = useState<Pane>("Protocole"),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [mode, show] = useState(""),
    [success, msg] = useState("");
  const lock = useRef(false),
    demo = !!simulate;
  const v = state.view,
    firm = state.firm;
  const send: Send = async (cmd, file) => {
    if (lock.current) return false;
    lock.current = true;
    wait(true);
    fail("");
    msg("");
    try {
      const nav = [
        "switch",
        "open",
        "reset",
        "list",
        "create",
        "brand",
      ].includes(cmd.type);
      let result: State;
      if (simulate) result = simulate(cmd);
      else {
        if (cmd.type === "login" || cmd.type === "logout") {
          const resp = await fetch("/api/auth", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(
              cmd.type === "logout" ? { logout: true } : cmd.data,
            ),
          });
          if (!resp.ok) throw Error((await resp.json()).error);
          if (cmd.type === "logout" || (cmd.data as any).code)
            location.reload();
          return true;
        }
        if (cmd.type === "list") {
          location.assign("/");
          return true;
        }
        if (cmd.type === "open") {
          location.assign("/?id=" + cmd.id);
          return true;
        }
        const json = JSON.stringify({ cmd, version: v?.version });
        const formData = new FormData();
        if (file) {
          formData.set("file", file);
          formData.set("body", json);
        }
        let response = await fetch(
          "/api/terminal" + location.search,
          cmd.type === "reload"
            ? { cache: "no-store" }
            : {
                method: "POST",
                headers: file ? {} : { "Content-Type": "application/json" },
                body: file ? formData : json,
              },
        );
        const data = await response.json();
        if (!response.ok) {
          if (cmd.type === "reload") set({ firm: blank, base: "" });
          throw Error(data.error || "Échec de la requête");
        }
        if (data.redirect) {
          location.assign(data.redirect);
          return true;
        }
        result = data;
        if (cmd.type === "reload" && result.view && !result.view.closed) {
          response = await fetch("/api/terminal" + location.search, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              cmd: { type: "visit" },
              version: result.view.version,
            }),
          });
          if (!response.ok) throw Error("Le dossier a changé. Actualisez.");
          result = await response.json();
        }
      }
      if (
        nav ||
        cmd.type === "join" ||
        cmd.type === "close" ||
        cmd.type === "reload"
      ) {
        go("Protocole");
        show("");
        window.scrollTo(0, 0);
      }
      set(result);
      if (!nav && cmd.type !== "reload") {
        msg("Mise à jour enregistrée");
        setTimeout(() => msg(""), 2200);
      }
      return true;
    } catch (e) {
      const text = e instanceof Error ? e.message : "Erreur de traitement";
      fail(
        text.startsWith("[")
          ? "Vérifiez les champs. Un seul contenu par pièce et au moins un signataire par accord."
          : text,
      );
      return false;
    } finally {
      wait(false);
      lock.current = false;
    }
  };
  useEffect(() => {
    void send({ type: "reload" });
  }, []);
  const owner = v?.role === "owner";
  const Screen = content[tab];
  const opt = (k: string) => {
    const [key, address] = k.split("|");
    return labels[key as Role] + " · " + address.split("@")[0];
  };
  return (
    <div style={{ "--accent": firm.accent } as CSSProperties}>
      {demo && (
        <div className="demo">
          <div className="wrap between">
            <span>
              <span className="dot" /> Simulation privée · Données fictives
              uniquement
            </span>
            <div className="actions">
              <select
                aria-label="Simuler un rôle"
                value={state.as || ""}
                onChange={(e) =>
                  send({ type: "switch", value: e.target.value })
                }
              >
                <option value="">Organisateur</option>
                {state.choices?.map((c) => (
                  <option value={c.value} key={c.value}>
                    {opt(c.name)}
                  </option>
                ))}
              </select>
              <button
                title="Recommencer"
                aria-label="Recommencer"
                onClick={() =>
                  confirm(
                    "Effacer les simulations locales et rejouer le cas F80 ?",
                  ) && send({ type: "reset" })
                }
              >
                <RotateCcw />
              </button>
            </div>
          </div>
        </div>
      )}
      <header>
        <div className="wrap between">
          <div className="house">
            <span>{firm.logo || firm.name.slice(0, 2)}</span>
            {firm.name}
          </div>
          <div className="actions">
            {(owner || state.rooms) && (
              <button
                className="plain"
                onClick={() => {
                  show("");
                  send({ type: "list" });
                }}
              >
                <PanelTop /> Transactions
              </button>
            )}
            {state.rooms && (
              <button
                className="plain"
                aria-label="Marque blanche"
                onClick={() => show("brand")}
              >
                <Settings2 />
              </button>
            )}
            {v && (
              <button
                title="Actualiser"
                aria-label="Actualiser"
                className="plain"
                onClick={() => send({ type: "reload" })}
              >
                <RefreshCw />
              </button>
            )}
            {!demo && state.email && (
              <button
                className="plain"
                title="Déconnexion"
                onClick={() => send({ type: "logout" })}
              >
                <LogOut />
              </button>
            )}
          </div>
        </div>
      </header>
      <main className="wrap" aria-busy={busy}>
        {error && (
          <div role="alert">
            {error}
            <button onClick={() => location.reload()}>Actualiser</button>
            <button aria-label="Fermer" onClick={() => fail("")}>
              <X />
            </button>
          </div>
        )}
        {success && (
          <div role="status">
            <CheckCircle2 />
            {success}
          </div>
        )}
        {state.setup || state.login ? (
          <Login setup={state.setup} send={send} />
        ) : mode || (state.rooms && !firm.id) ? (
          <Setup
            s={state}
            brand={mode === "brand" || !firm.id}
            send={send}
            back={() => show("")}
          />
        ) : state.rooms ? (
          <>
            <div className="between">
              <h1>Transactions</h1>
              <button onClick={() => show("new")}>
                <Plus /> Nouvelle transaction
              </button>
            </div>
            <section className="panel">
              {state.rooms.map((x) => (
                <button
                  className="room"
                  key={x.id}
                  onClick={() => send({ type: "open", id: x.id })}
                >
                  <b>{x.title}</b>
                  <span>{x.closed ? "Fermée" : date(x.created)}</span>
                  <ArrowUpRight />
                </button>
              ))}
              {state.rooms.length === 0 && (
                <p>Vous n’avez aucune transaction en cours.</p>
              )}
            </section>
          </>
        ) : v ? (
          <div key={v.id + "-" + v.role + "-" + state.as}>
            <div className="crumb">
              <span>
                <LockKeyhole /> Vente privée
              </span>
              <ChevronRight />
              Dossier {v.id.slice(0, 8).toUpperCase()}
              <span className="right">{labels[v.role]}</span>
            </div>
            <section className="hero">
              <div>
                <div className="kicker">
                  <i />
                  {v.closed
                    ? "Fermée"
                    : !v.active
                      ? "Brouillon"
                      : v.level === 3
                        ? "Présentation ouverte"
                        : v.conflict
                          ? "Chaîne à revoir"
                          : v.canCheck
                            ? "Vérifications"
                            : "Qualification"}
                </div>
                <h1>{v.title}</h1>
                <p>{v.teaser}</p>
                <div className="price">
                  {fmt(v.price)} <small>Seuil de vérification</small>
                </div>
              </div>
              {demo && v.title === "Ferrari F80" ? (
                <img src="./profile.svg" alt="" />
              ) : (
                <div className="seal">
                  <ShieldCheck size={90} />
                </div>
              )}
            </section>
            {v.closed ? (
              <Ledger v={v} state={state} tab={go} send={send} demo={demo} />
            ) : !v.joined ? (
              <Join v={v} state={state} tab={go} send={send} demo={demo} />
            ) : (
              <>
                <nav>
                  {(Object.keys(panes) as Pane[])
                    .filter(
                      (k) =>
                        owner ||
                        k === "Protocole" ||
                        k === "Accords" ||
                        (k === "Documents" &&
                          (v.role === "buyer" || v.role === "seller")),
                    )
                    .map((k) => {
                      const Icon = panes[k];
                      return (
                        <button
                          key={k}
                          className={tab === k ? "active" : ""}
                          onClick={() => go(k)}
                        >
                          <Icon />
                          {k}
                        </button>
                      );
                    })}
                </nav>
                <Screen v={v} state={state} tab={go} send={send} demo={demo} />
              </>
            )}
          </div>
        ) : (
          <p>
            {busy
              ? "Ouverture…"
              : "Accès indisponible. Vérifiez le compte et le lien."}
          </p>
        )}
      </main>
    </div>
  );
}
