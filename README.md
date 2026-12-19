# VELA · Bloc 2 · 2.0.0

Deux usages séparés. Le terminal Next.js utilise une base Supabase et une authentification par code e-mail. La démonstration compilée séparément emploie la même interface et le même moteur de règles sur des données locales fictives. Elle permet de jouer tous les rôles, sans boîte mail, paiement ou PDF.

## Démarrage

Node.js 24 et npm. Exécuter depuis la racine du dossier.

~~~sh
npm ci
npm test
npm run contract
npm run build
~~~

### Exercice local

~~~sh
npm run demo
python3 -m http.server 4180 --bind 127.0.0.1 -d dist
~~~

Ouvrir http://127.0.0.1:4180. La démo conserve les simulations dans le stockage local du navigateur. N'y saisir aucune donnée personnelle ou réelle. Le choix du rôle simule une session, sans authentification. La flèche circulaire à droite du sélecteur permet de repartir du cas F80 et supprime toutes les simulations locales après confirmation.

1. Descendre à « Prochaine action ». Proposer le contrôle simultané. Le consentement antérieur du vendeur est invalidé.
2. Choisir Acheteur puis Vendeur dans le bandeau. Accepter le protocole dans chaque rôle.
3. Choisir Tiers vérificateur. Saisir deux références inventées comme TEST-123 et TEST-456, cocher chaque confirmation fictive et attester les contrôles.
4. Revenir à Organisateur. Autoriser la mise en relation. Passer côté acheteur et consulter les documents et coordonnées désormais ouverts.
5. Revenir au tiers et retirer une attestation. Les contacts et pièces finales disparaissent au prochain accès. Pour rouvrir, une nouvelle attestation et une autorisation de l'organisateur sont nécessaires.

Pour tester les honoraires, avant les deux validations, aller dans Accords côté organisateur et proposer un texte au vendeur. Les deux signataires doivent l'accepter. Un contre-protocole invalide aussi ces acceptations. Pour la marque blanche, cliquer sur Transactions puis sur l'icône de paramètres.

## Application Next.js et Supabase

1. Créer une base Supabase dédiée **neuve**. Les tables V1 ne sont pas migrées. Exécuter db/schema.sql une seule fois après initialisation de Supabase Auth et Storage. La base fournit les rôles et les tables auth.users et storage.objects. Conserver les deux projets séparés.
2. Activer Auth par courriel. Configurer les modèles de confirmation d'inscription et de lien magique pour afficher {{ .Token }}. Prévoir un SMTP opérationnel pour les invités externes et configurer les limites de requêtes.
3. Copier .env.example en .env.local, renseigner SITE_URL (origine canonique sans chemin), SUPABASE_URL, SUPABASE_ANON_KEY et SUPABASE_SERVICE_ROLE_KEY. Aucun de ces secrets ne doit être placé dans public, dist, le dépôt ou une variable NEXT_PUBLIC. Lancer npm run dev. Utiliser localhost:3000 avec la configuration d'exemple.
4. Se connecter comme organisateur et configurer le nom, le monogramme et la couleur de la maison. Un compte organisateur par maison. Pour les essais sans paiement, après vérification de l’UUID du compte, exécuter dans SQL Editor en remplaçant le paramètre.

~~~sql
insert into public.admins(user_id)
select id from auth.users where id='UUID_ORGANISATEUR' and email_confirmed_at is not null;
~~~

L'exemption vaut uniquement pour les dossiers créés ensuite. Elle ne donne aucun droit sur les autres maisons.
5. Créer un dossier avec un NDA adapté. Le titre, le résumé, le prix seuil et les pièces de niveau 1 sont visibles avant acceptation du NDA pour les invités concernés. Ne pas y mettre de données sensibles. Le montant EUR et le texte du NDA sont figés, la simulation privée du net est distincte.
6. Inviter manuellement une adresse vérifiée par rôle. Copier les liens et les transmettre séparément. La génération n'envoie pas de courriel. Chaque invité reçoit son code de connexion en le demandant sur place. Un nouveau code est nécessaire à l'expiration du JWT. Tester avec quatre adresses et profils de navigateur différents.
7. Le tiers est désigné par l'organisateur et accepté par les parties. Confirmer sa qualité et son adresse hors plateforme. Les parties voient son identité déclarée, son adresse et le protocole avant de confirmer. Une fois les deux consentements et les accords obtenus, le tiers peut joindre les parties. Le logiciel n'effectue ni contrôle bancaire ni KYC autonome. Le tiers consigne le résultat après examen externe des pièces. Seule l'empreinte de la référence, avec la portée, le type et les dates du contrôle, est conservée. Aucune preuve de fonds brute à téléverser.
8. En environnement Vercel, activer les variables système, définir les variables d'environnement sur l'origine HTTPS exacte et configurer le projet pour Next.js avec npm run build. L'adresse IP des consentements provient de x-vercel-forwarded-for sur Vercel. Elle est simulée à 127.0.0.1 en développement. En production hors Vercel les acceptations sont refusées sans adaptation de l'extraction d'IP à un proxy de confiance. Pour un domaine personnalisé, vérifier la maîtrise du domaine et configurer DNS, HTTPS et routage vers le même projet. Ensuite seulement, renseigner firms.domain via SQL avec l'hôte en minuscules sans protocole. Les accès invités restent attachés à la bonne maison. Les e-mails OTP dépendent des modèles du projet Supabase. L'administration reste sur SITE_URL.
9. Si la facturation V1 est activée, renseigner STRIPE_SECRET_KEY et STRIPE_WEBHOOK_SECRET en mode test, endpoint POST /api/stripe, événement checkout.session.completed. Vérifier la redirection, la signature et l'activation après webhook, puis actualiser le dossier. Une activation logicielle de 49 EUR par transaction hors exemption. Aucun abonnement ou encaissement de fonds du véhicule. Vérifier les sessions expirées ou en attente auprès de Stripe avant toute nouvelle tentative.
10. Avant exploitation, valider la sécurité, les conditions contractuelles, les durées de conservation, la suppression des pièces, les sauvegardes et le traitement des données avec les responsables compétents. Tester SMTP, stockage, webhook, routage et accès avec données fictives. En cas d'échec de purge du stockage après retrait, contrôler les objets orphelins.

## Comportements à connaître

- lib/contracts.ts définit les commandes Zod. npm run contract génère openapi.json. lib/engine.ts calcule les droits à chaque lecture et commande. Les routes API n'acceptent ni rôle d'exécution ni identité fournis par le client. Les invités n'ont aucun SELECT sur les dossiers des autres via les politiques RLS. Le créateur voit ses propres participants et les états des attestations. La confidentialité réciproque concerne les parties entre elles. Le tiers reçoit les contacts des deux camps dès que les contrôles sont autorisés.
- Les apports sont saisis par l'organisateur. Un rang maximal de zéro interdit les apporteurs additionnels. L'outil ne détecte pas les relais hors plateforme ni plusieurs adresses appartenant à la même personne. Toute modification du protocole ou de la chaîne impose de nouvelles acceptations. Un accord caduc doit être archivé explicitement puis réémis si nécessaire. Les engagements éventuellement déjà signés hors ligne restent à traiter séparément.
- Les accords complémentaires sont optionnels. Les définir avant les deux consentements, ou rouvrir la négociation. Le clic est enregistré avec date, IP et empreinte. Les liens externes ne remontent pas de preuve de signature. Une copie PDF invitée comporte un filigrane. Conserver l'original signé, la copie modifiée ne préserve pas la signature cryptographique. Seul l'organisateur dépose des PDF de confiance, 3 Mio et 200 pages maximum. Les liens externes et les copies déjà distribuées restent hors du contrôle de VELA. L'accès serveur est revérifié sur chaque requête. Une vue déjà chargée doit être actualisée.
- Les consultations des invités dans l'interface et les téléchargements enregistrés correspondent à des requêtes. Le journal ne constitue pas une preuve de lecture. Les mutations et leur événement sont validés en une transaction PostgreSQL avec contrôle de version. Les dernières données et les empreintes des états antérieurs sont conservées. Pas de reconstitution intégrale de chaque ancien état. En cas de conflit, actualiser la page et vérifier la dernière action avant de la répéter.
- Enregistrer séparément l'empreinte affichée dans Journal puis exporter le JSON. Vérifier avec npm run ledger -- chemin/journal.json EMPREINTE. L'empreinte finale doit être conservée dans un emplacement indépendant pour repérer les troncatures. Le chaînage SHA-256 et les permissions PostgreSQL ne protègent pas contre un administrateur qui réécrirait simultanément toute la base et la référence. Aucun ancrage externe automatique.
- Bloc 2 uniquement. Aucun service bancaire, dépôt séquestre, archivage qualifié, contrôle fiscal, vérification de statut professionnel ou exécution de transaction. Les tests locaux ne remplacent pas une recette avec les fournisseurs configurés.
