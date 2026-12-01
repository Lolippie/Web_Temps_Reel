# Audit technique et fonctionnel — La Galette Bretonne

> Audit réalisé le 01/12/2026 sur le commit `9820d38`, sans modification du code source.
> Aucun cahier des charges n'est présent dans le dépôt : les exigences explicites proviennent du `README.md`, le reste est déduit du code.

## Suivi des corrections

| Élément | État |
|---|---|
| B1 — `PATCH /reservation/:id` sans contrôle de statut | ✅ Corrigé : modification et annulation réservées aux réservations `CONFIRMED`, réattribution des tables seulement si la date ou le nombre de personnes change |
| B3 — date passée | ⚠️ Partiel : refusée lors d'une modification (`RESERVATION_PAST_DATE`), toujours acceptée à la création via l'API |
| B11 — code et dépendances inutilisés | ✅ Supprimés (module `auth`, `AppController`, `loginSchema`, pages `orders` / `users`, `reservation-card`, routes en double, `class-validator`, `class-transformer`, `supertest`, test e2e, `install-log.txt`) |
| §1.2 — modification / annulation sans interface | ✅ Ajoutées au board serveur, avec disponibilité en direct (`excludeReservationId` sur le long polling) |
| Tests front | ✅ 12 tests passés (2 tests obsolètes alignés sur le comportement actuel) |

Le reste du rapport décrit l'état au moment de l'audit.

---

## 1. Spécifications fonctionnelles

### 1.1 Exigences explicites (README)

| Spécification | Implémentation | Statut | Observations |
|---|---|---|---|
| Client : réserver (nom, prénom, nb, date, heure) | `reservation-creation-form.ts:114`, `POST /reservation` | ✅ Conforme | Créneaux 11h–21h30 / 15 min **côté front uniquement** (B3) |
| Disponibilité des tables en direct | Long polling `GET /tables/availability` | ✅ Conforme | Voir §3 |
| Attribution automatique des tables, référence | `allocateTables` (`shared/utils/table-allocation.ts:79`), verrou `FOR UPDATE` | ✅ Conforme | Max 3 tables, zone serveur prioritaire |
| Manager : ajout/suppression personnel, catégories cuisinier | `user.service.ts` | ✅ Conforme | Pas d'édition nom/prénom (non demandé) |
| Redistribution des tables d'un serveur supprimé | `tables.service.ts:144` | ✅ Conforme | Non transactionnel (B9) |
| Manager : tables (places, serveur, suppression / retrait) | `tables.service.ts:64-138` | ⚠️ Partiel | Baisse de capacité non contrôlée vs réservations (B8) |
| Mots bannis masqués, y compris l'historique | `chat.service.ts:124`, `chat.gateway.ts:36` | ✅ Conforme | Censure à la lecture, historique rediffusé |
| Menu « plat : ingrédients » | `shared/utils/menu.ts` | ✅ Conforme | Changement de menu non diffusé (B10) |
| Serveur : profil mémorisé | `profile-selector.ts` (localStorage) | ✅ Conforme | |
| Salle libre / réservée bientôt (30 min) / occupée | `shared/utils/floor.ts` | ✅ Conforme | |
| Installer, absente après 1 h | `seat()`, `markNoShows()` (balayage 60 s) | ✅ Conforme | Course théorique (B4) |
| Sans réservation, libérer | `createWalkIn()`, `complete()` | ✅ Conforme | `complete()` ignore les plats non servis (B2) |
| Commande par étapes, retrait d'ingrédients, Servi, badge | `waiter-orders.ts`, `waiter-dashboard.ts:25` | ✅ Conforme | Revalidation menu/ingrédients côté back (`order.service.ts:160`) |
| Cuisinier : colonnes par catégorie, Commencer → Prêt | `kitchen-board.ts` | ✅ Conforme | Back autorise aussi `todo → ready` (`order.schema.ts:29`) |
| Board cuisinier rafraîchi toutes les 30 s | `timer(0, 30000)` | ✅ Conforme | Choix discutable (§3) |
| Chat serveurs/cuisiniers, réduire / plein écran | WebSocket `ws` | ✅ Conforme | |
| Seed non destructive | `prisma/seed.ts:21` | ✅ Conforme | |

### 1.2 Déduit du code / manquant

| Élément | Constat |
|---|---|
| Modification / annulation de réservation | `PATCH` / `DELETE /reservation/:id` existent (back + service front) mais **aucun écran ne les appelle** ; le manager ne voit pas les réservations. |
| Module `auth` | Squelette Nest généré, non utilisé (`/auth` renvoie des chaînes fixes) ; `loginSchema` inutilisé. |
| Pages `orders`, `users`, route `waiter/reservation`, route `home` en double | Code mort dans `app.routes.ts`. |
| Rôles | `Role.MANAGER` existe en base mais aucun utilisateur ; les rôles front sont de la navigation (§4). |

**Cas limites non gérés** : réservation dans le passé (B3), commande d'une réservation terminée encore en cuisine (B2), capacité réduite sous le nombre de couverts réservés (B8), menu modifié pendant une commande (B10).

---

## 2. Architecture et choix techniques

| Aspect | Constat | Évaluation |
|---|---|---|
| Monorepo workspaces (`back`, `front`, `shared`) | Schémas Zod, DTO, constantes d'événements et règles métier partagés | **Point fort** : source de vérité unique ; le front revalide chaque réponse et chaque événement SSE. |
| Back NestJS par module métier | `reservation`, `tables`, `order`, `user`, `chat`, `restaurant`, `RealtimeModule` global | Découpage clair ; `EventBus` (Subject RxJS) évite les dépendances croisées. |
| Validation | `ZodValidationPipe` sur body/query | Cohérent. `:id` non validés en UUID (404 Prisma, sans gravité). |
| Front Angular standalone + signals | Services `root` avec compteur de consommateurs pour partager une `EventSource` | Simple et efficace. Mélange signals / `markForCheck` (formulaire client, manager). |
| Prisma / PostgreSQL | Enums, index `date` / `createdAt` / `status`, copies `waiterName` / `authorName` | Pertinent. `Table.occupied` **duplique** l'état `SEATED` → risque de divergence (B1, B4). |
| Concurrence | `lockRestaurant()` : `SELECT … FOR UPDATE` (`reservation.service.ts:315`) | Correct pour un restaurant unique. `seat` / `complete` / `remove` / `updateItemStatus` non protégés (B4, B5). |
| Émission après commit | `publish()` appelé après `$transaction` | Correct. |
| Docker | Postgres (healthcheck) → back (`migrate deploy` + seed) → nginx (front + proxy `/api`) | Fonctionnel ; reproductibilité et exposition à revoir (B13, B14). |
| Communication | REST `/api` via nginx (même origine, pas de CORS) | nginx gère `Upgrade`, `proxy_buffering off`, timeouts 1 h. |

**Limite** : état temps réel en mémoire du processus → pas de multi-instances sans broker (Redis, `LISTEN/NOTIFY`). Acceptable pour le périmètre.

---

## 3. Web temps réel

| Fonctionnalité | Technologie | Déclencheur | Destinataires | Justification | Limites |
|---|---|---|---|---|---|
| Réservations | SSE `/reservation/events` | `publish()`, `remove()`, balayage absents, réaffectation serveur | Plan de salle, commandes, listes | Flux serveur → client, reconnexion native | 1 connexion par canal (R1) |
| Tables | SSE `/tables/events` | `TablesService.publish()` | Serveur, manager | Idem | Idem |
| Personnel | SSE `/user/events` | `UserService.publish()` / `remove()` | Sélecteur de profil, manager | Profil supprimé retiré en direct | Idem |
| Commandes | SSE `/order/events` | création, changement de statut | **Serveurs uniquement** | Serveur prévenu dès qu'un plat est prêt | Suppression en cascade non émise (B7) |
| Disponibilité à la réservation | Long polling `?version=` | `TableAvailabilityNotifier.notifyChange()` | Client qui réserve | Requête paramétrée, réponse seulement si l'empreinte change ; timeout 25 s ; `AbortSignal` | N clients en attente = N recalculs en base par changement |
| Board cuisinier | Short polling 30 s | Minuteur + bouton | Cuisinier | Choix documenté | **Jusqu'à 30 s** de retard sur une nouvelle commande alors que le SSE `orders` existe |
| Chat | WebSocket natif, trames `{event,data}` Zod | `chat:join`, `chat:send`, mots bannis | Membres connectés | Bidirectionnel : seul cas justifiant WebSocket | Pas de rate limit, droits figés au `join` |

| Vérification | Constat |
|---|---|
| Synchronisation multi-clients | DTO complet émis à chaque mutation, upsert côté front. ✅ |
| Reconnexion | SSE native + rechargement HTTP ; WebSocket backoff 1→15 s + re-`join` ; long polling retry 3 s. ✅ |
| Libération | `disconnect()` avec compteur, `ngOnDestroy`, `AbortController`, `OnModuleDestroy`. Pas de fuite identifiée. ✅ |
| Perte d'événements au 1er chargement | `load()` et `EventSource` en parallèle, premier `onopen` sans rechargement → fenêtre de perte ou d'écrasement (B12). |
| Duplication | Upsert par id, idempotent. ✅ |
| Cohérence base / événements | Émission post-commit. ✅ (exception voulue : `table-updated` puis 409 lors d'une suppression refusée.) |
| Mécanismes déclarés mais inutilisés | Aucun. |

---

## 4. Non-authentification

**Justification documentée** : démonstration multi-onglets, pas de récupération de compte dans l'exercice.

| Notion | État |
|---|---|
| Authentification | Aucune ; profil choisi dans une liste = identité déclarative. |
| Autorisation | Aucune côté back : REST, 4 flux SSE et WebSocket publics. |
| Rôles | Routes front uniquement ; le back ne fait que des contrôles de cohérence (`waiterId` = serveur, `cookId` = cuisinier, chat réservé au personnel). |

**Conséquences** : tout client du réseau peut modifier personnel, tables, menu, mots bannis, appeler `PATCH` / `DELETE /reservation/:id` ; usurper un profil dans le chat (ids publics via `GET /user`) ; lire les flux SSE (noms des clients). Le port 4181 contourne nginx.

**Acceptable** en local / réseau fermé avec données fictives. **Pour la production** : authentification du personnel (PIN par profil), guards par rôle, endpoints publics limités à la réservation et à la disponibilité (avec rate limit), authentification du handshake WebSocket et des SSE, fermeture des ports 4181 et 15432.

---

## 5. Bugs et risques

### 5.1 Bugs confirmés par le code

| # | Anomalie | Localisation | Scénario | Impact | Criticité | Correction |
|---|---|---|---|---|---|---|
| B1 | `update()` sans contrôle de statut | `reservation.service.ts:98-135` | `PATCH {howMany:6}` sur une réservation `SEATED` | Anciennes tables `occupied=true` jamais libérées, nouvelles non occupées ; `COMPLETED` / `NO_SHOW` modifiables | Moyenne | Refuser hors `CONFIRMED` |
| B2 | `complete()` ignore les plats non servis | `reservation.service.ts:191`, `order.service.ts:95,108` | Libérer une table avec un plat `TODO` | Commande éternelle chez les serveurs et en cuisine | Moyenne | Refuser, ou filtrer les réservations terminées |
| B3 | Date passée acceptée | `shared/schemas/reservation.schema.ts:33` | `POST` avec une date d'hier | Réservation aussitôt absente ; < 1 h : installable | Faible | `.refine()` + plage horaire côté back |
| B6 | Erreurs 500 au lieu de 4xx | `order.service.ts:113,163`, `tables.service.ts:66-74`, suppressions concurrentes | Deux créations simultanées de la même table | 500 générique | Faible | Filtre d'exception Prisma (P2002→409, P2025→404) |
| B7 | Suppression de réservation : cascade sur commandes sans événement, non transactionnel | `schema.prisma`, `reservation.service.ts:137` | Suppression d'une réservation installée | Liste des serveurs périmée | Faible | Transaction + événement, ou refus |
| B8 | Capacité réduite sans contrôle | `tables.service.ts:85-94` | Table de 6 réservée pour 6 → 2 places | Réservation sous-dimensionnée | Faible | Vérifier les réservations actives |
| B10 | Menu chargé une seule fois côté serveur | `waiter-orders.ts:134` | Plat retiré pendant la saisie | 400 incompris | Faible | Événement SSE ou rechargement |
| B11 | Code / dépendances inutilisés | module `auth`, `loginSchema`, `AppController`, `class-validator` / `class-transformer` (front), `install-log.txt` | — | Surface d'API, bruit | Faible | Supprimer |

### 5.2 Bugs potentiels

| # | Anomalie | Localisation | Scénario | Impact | Criticité | Correction |
|---|---|---|---|---|---|---|
| B4 | `markNoShows` : lecture puis écriture sans condition | `reservation.service.ts:268-285` | `seat()` commité juste après le `findMany`, à la limite de l'heure | `SEATED` écrasé en `NO_SHOW`, table bloquée (`complete()` refusé) | Faible | `updateMany({ where: { id, status: CONFIRMED } })` |
| B5 | `updateItemStatus` check-then-act | `order.service.ts:131-157` | Prêt et Commencer simultanés | Retour `READY → IN_PROGRESS` | Faible | `updateMany` conditionné, 409 si `count === 0` |
| B12 | Perte / écrasement au chargement initial SSE | `front/src/app/services/{reservation,tables,staff,orders}.ts` | Événement entre le GET et l'ouverture SSE | État incohérent temporaire | Faible | Ouvrir l'`EventSource` puis `load()` à **chaque** `onopen` |

### 5.3 Risques techniques

| # | Risque | Localisation | Scénario | Impact | Criticité | Correction |
|---|---|---|---|---|---|---|
| R1 | **Limite navigateur de 6 connexions HTTP/1.1 par hôte** | Onglet serveur = 4 `EventSource`, manager 2, cuisinier 1, client 1 long polling ; nginx sans HTTP/2 | Scénario du README (4 onglets) = 8 connexions longues | Requêtes bloquées, boards figés (non testé en navigateur) | Élevée | Un flux SSE multiplexé (`/events?channels=…`) ou HTTP/2 + TLS |
| B9 | Suppression de serveur non transactionnelle | `user.service.ts:75-84` | Erreur entre redistribution et suppression | État partiel | Faible | `$transaction` |
| R2 | Chat : droits figés au `join`, pas de rate limit | `chat.gateway.ts:31,81` | Profil supprimé ; flood | Pollution | Faible | Revalider à l'envoi, limiter |
| B13 | Build front non reproductible | `front/Dockerfile:4,10` | Rebuild ultérieur | Versions différentes | Moyenne | `npm ci` avec le lock |
| B14 | Exposition / config Docker | `docker-compose.yml` (15432, 4181 publics), `.env.example` absent, moteur Prisma en dur (`back/Dockerfile:31`), devDeps en prod | Réseau partagé | Base et API accessibles | Moyenne | Lier à `127.0.0.1` ou retirer, ajouter `.env.example` |
| R3 | État temps réel en mémoire | `EventBus`, `ChatGateway`, notifier | Plusieurs réplicas | Événements non partagés | Faible | `LISTEN/NOTIFY` / Redis si besoin |

---

## 6. Qualité du code et tests

| Vérification exécutée | Résultat |
|---|---|
| `back` — `npx jest` | ✅ 15 suites, 47 tests passés |
| `back` — `npx tsc --noEmit` | ✅ 0 erreur |
| `back` — `npx eslint "src/**/*.ts"` (sans `--fix`) | ❌ 11 erreurs : 8 Prettier (CRLF), 2 variables inutilisées (`auth.service.ts`), 1 `no-unsafe-return` (`zod-validation.pipe.ts:12`) |
| `front` — `tsc` (app + spec) | ✅ 0 erreur |
| `front` — `npx ng test --watch=false` | ⚠️ Non concluant : timeouts des workers Vitest (probablement liés au lecteur réseau, non confirmé) |
| e2e | Non exécuté (base requise) ; ne teste que `GET /` |

| Critère | Évaluation |
|---|---|
| Lisibilité | Bonne : nommage métier cohérent, commentaires utiles. |
| Duplication | Les 4 services SSE front répètent la même logique → une classe générique corrigerait B12 en un seul endroit. |
| Typage | Très bon (types inférés de Zod, mappers typés). |
| Gestion d'erreurs | Codes métier structurés ; pas de filtre Prisma (B6). |
| Tests | Règles d'attribution, fenêtres de blocage, transitions, censure, long polling bien couverts, mais Prisma mocké. |
| Non couvert | Concurrence réelle, `update` / `remove` de réservation, contrôleurs SSE, gateway WebSocket, services temps réel front, e2e avec base. |

---

## 7. Conclusion

- **Points forts** : contrat `shared` unique, 4 techniques temps réel réellement branchées avec reconnexion et nettoyage, attribution sérialisée, émission post-commit, long polling soigné.
- **Faiblesses** : saturation possible des connexions (R1), transitions d'état non verrouillées (B1, B2, B4, B5), lint en échec, build front non reproductible.
- **Conformité** : ~90 % des exigences du README ; écarts sur des cas limites.
- **Temps réel** : choix pertinents ; le short polling cuisine sert la démonstration plus que le besoin métier.
- **Non-authentification** : acceptable en démonstration locale, inadaptée à tout déploiement accessible.

**Corrections prioritaires** : R1 → B1 → B2 → B4 / B5 → B13 / B14 → lint.
**Facultatif** : SSE cuisine (polling en secours), diffusion du menu, filtre Prisma, validation des dates côté back, factorisation des services SSE, suppression du code mort.
