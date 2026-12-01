# La Galette Bretonne

Application de gestion d'une crêperie bretonne **en temps réel** : les clients réservent, le manager organise l'équipe et la salle, les serveurs installent les clients et prennent les commandes, les cuisiniers préparent les plats. Chaque écran se met à jour tout seul, sans recharger la page.

- **Front** : Angular (servi par nginx)
- **Back** : NestJS + Prisma
- **Base de données** : PostgreSQL
- **Shared** : schémas, types et règles métier communs au front et au back

---

## 1. Lancer l'application

### Prérequis

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (avec Docker Compose), démarré.

### Étapes

1. **Créer le fichier `.env` à la racine du projet** (il n'est pas versionné) à partir de l'exemple fourni :

   ```bash
   cp .env.example .env
   ```

   Les valeurs de `.env.example` suffisent pour une démonstration en local.

2. **Construire et démarrer** :

   ```bash
   docker compose up -d --build
   ```

3. **Ouvrir** <http://localhost:27380>.

Au premier démarrage, le back applique les migrations puis crée les données de départ (`back/prisma/seed-data.ts`) :

- le menu complet de la crêperie, avec les ingrédients ;
- l'équipe : 4 serveurs et 5 cuisiniers avec leurs postes ;
- la salle : 8 tables réparties dans les zones des serveurs ;
- les mots bannis du chat.

Ces données ne sont créées que si la base est vide : un redémarrage n'écrase jamais les modifications faites dans l'application.

### Ports

| Service | Adresse par défaut | Variable `.env` |
| --- | --- | --- |
| Application (front + API via `/api`) | <http://localhost:27380> | `FRONT_HOST_PORT` |
| API en direct | <http://localhost:27381> | `API_HOST_PORT` |
| PostgreSQL | `localhost:27382` | `DB_HOST_PORT` |

Les ports habituels (80, 4181, 5432) sont souvent déjà pris par un autre serveur web, un autre projet Docker ou réservés par Windows (Hyper-V). Le projet utilise donc par défaut des ports peu courants, entre 1024 et 49151 et hors des plages réservées par Windows.

**Erreur `port is already allocated` au démarrage ?** Un autre programme utilise déjà ce port. Choisir un autre port libre (entre 1024 et 49151) dans `.env`, par exemple `FRONT_HOST_PORT=28080`, puis relancer `docker compose up -d`. Pour trouver le programme en cause (PowerShell) :

```powershell
netstat -ano | findstr :27380                             # PID dans la dernière colonne
netsh interface ipv4 show excludedportrange protocol=tcp  # plages réservées par Windows
```

Seuls les ports côté machine changent : à l'intérieur de Docker, le back écoute toujours sur 4181 et nginx sur 80. Le reste de l'application n'est donc pas impacté.

### Commandes utiles

```bash
docker compose logs -f back   # suivre les logs du back
docker compose down           # arrêter
docker compose down -v        # arrêter ET effacer toutes les données
```

### Premiers pas conseillés

1. **Manager** : ajouter des serveurs et des cuisiniers, attribuer les tables aux serveurs et les types de plats aux cuisiniers.
2. **Client** : faire une réservation.
3. **Serveur** : choisir son profil, installer les clients, prendre la commande.
4. **Cuisinier** : choisir son profil, préparer et marquer les plats prêts.

---

## 2. Pas d'authentification : un choix assumé

L'application n'a **pas de connexion par mot de passe**. C'est volontaire :

- **Pour l'usage et la démonstration** : on passe d'un rôle à l'autre en un clic (boutons en haut de l'écran), sans simuler à chaque fois une connexion / déconnexion. On peut ainsi ouvrir plusieurs onglets — un client, un serveur, un cuisinier — et voir le temps réel fonctionner entre eux.
- **Dans le cadre de l'exercice**, il n'y a pas de moyens de récupération des données d'un compte (mot de passe oublié, e-mail de réinitialisation…) : une authentification n'apporterait donc pas de vraie sécurité supplémentaire.

À la place, le serveur et le cuisinier **sélectionnent leur profil** (enregistré par le manager) en arrivant sur leur board. Ce choix est mémorisé dans le navigateur.

---

## 3. Utilisation par rôle

On change de rôle avec les boutons **Client / Serveur / Cuisinier / Manager** en haut. Le **logo** ramène à l'écran d'accueil.

### Client

- Renseigner son nom, son prénom, le nombre de personnes, la date et l'heure.
- La **disponibilité des tables s'affiche en direct** pendant le choix du créneau : si une table se libère ou est prise par quelqu'un d'autre, l'information change immédiatement.
- Valider : la réservation est confirmée avec une référence. Les tables sont attribuées automatiquement.

### Manager

- **Personnel** : ajouter / supprimer des serveurs et des cuisiniers (prénom, nom, rôle). Un cuisinier est assigné à un ou plusieurs types de plats (entrées, plats, desserts, boissons). Quand un serveur est supprimé, ses tables sont réparties entre les autres.
- **Salle** : ajouter / supprimer des tables, régler leur nombre de places et choisir le serveur responsable (zones fixes). Une table qui a encore des réservations ne peut pas être supprimée : elle passe « en retrait » et n'accepte plus de nouvelles réservations.
- **Mots bannis** : les mots ajoutés sont masqués (`***`) dans le chat de l'équipe, y compris dans les anciens messages.
- **Menu** : un plat par ligne, avec ses ingrédients après « : » (`Galette complète : jambon, emmental, œuf`).

### Serveur

Choisir d'abord son profil (« Qui regarde ce board ? »), puis :

- **Salle** : ses tables en premier, le reste de la salle en dessous (repliable). Chaque table est *libre*, *réservée bientôt* (30 min avant) ou *occupée*.
  - **Installer** une réservation à l'arrivée des clients (absente automatiquement après 1 h de retard).
  - Installer des **clients sans réservation** sur des tables libres.
  - **Libérer** la table au départ des clients.
- **Commandes** : choisir la réservation, puis commander en étapes — *boissons & entrées*, *plats*, *desserts*, *récapitulatif* — en retirant des ingrédients si besoin (allergies). Suivre l'avancement en cuisine et marquer **Servi** quand un plat est prêt (un badge signale les plats prêts).
- **Réservations du jour / Toutes les réservations** : liste avec tables, serveur et statut.
  - **Modifier** une réservation confirmée (nom, prénom, nombre de personnes, date, heure). La disponibilité du nouveau créneau s'affiche en direct, sans compter les tables que la réservation occupe déjà ; les tables sont réattribuées uniquement si la date, l'heure ou le nombre de personnes change. Si aucune table n'est libre, la modification est refusée et la réservation reste inchangée.
  - **Annuler** une réservation confirmée : ses tables redeviennent disponibles pour ce créneau.
  - Une réservation installée, terminée ou absente ne peut plus être modifiée ni annulée (on utilise *Libérer* au départ des clients). Le client, lui, ne peut ni modifier ni annuler sa réservation.
- **Chat** (en bas à droite) : discuter avec les cuisiniers. La fenêtre se réduit ou passe en plein écran.

### Cuisinier

Choisir d'abord son profil, puis :

- Le board affiche une colonne par type de plat qui lui est assigné, avec les tickets à préparer (table, quantité, ingrédients retirés).
- **Commencer** puis **Prêt** : le serveur est prévenu immédiatement.
- Le board se rafraîchit toutes les 30 secondes (bouton *Rafraîchir* pour forcer).
- **Chat** avec les serveurs, en bas à droite.

---

## 4. Le temps réel dans l'application

| Technique | Utilisation |
| --- | --- |
| **SSE** (Server-Sent Events) | Réservations, tables, personnel et avancement des commandes poussés vers les boards |
| **Long polling** | Disponibilité des tables pendant la réservation du client et pendant la modification d'une réservation par un serveur |
| **Short polling** | Board cuisinier, toutes les 30 secondes |
| **WebSocket** | Chat entre serveurs et cuisiniers |

Fonctionnement commun :

- les événements sont émis **après** l'enregistrement en base (jamais pour une écriture annulée) ;
- après une coupure, chaque flux SSE se reconnecte seul et recharge ses données ; le chat se reconnecte avec un délai croissant (1 à 15 s) ; le long polling relance après 3 s en cas d'erreur ;
- les connexions sont partagées entre les composants d'un même onglet et fermées quand plus aucun écran ne les utilise.

Limites connues :

- un onglet serveur ouvre **4 flux SSE** ; les navigateurs limitent à 6 les connexions HTTP/1.1 vers un même hôte, tous onglets confondus. Avec beaucoup d'onglets ouverts en même temps, certains écrans peuvent rester bloqués : fermer des onglets ou utiliser plusieurs navigateurs ;
- une nouvelle commande peut mettre jusqu'à 30 s à apparaître sur le board cuisinier (short polling) ;
- les événements sont gérés en mémoire par le back : une seule instance du back est prévue.

---

## 5. Organisation du projet

```
back/     API NestJS, schéma Prisma, migrations et données de départ (prisma/seed.ts)
front/    Application Angular et configuration nginx
shared/   Schémas Zod, types et règles métier partagés (front + back)
```

Tests : `npm test` dans `back/`, `npx ng test` dans `front/`.

---

## 6. Audit technique

Un audit complet du projet (spécifications, architecture, temps réel, absence d'authentification, bugs, qualité) est disponible dans [`AUDIT.md`](AUDIT.md).

### Résultat des vérifications

| Vérification | Résultat |
| --- | --- |
| Tests back (`npx jest`) | ✅ 12 suites, 52 tests passés |
| Tests front (`npx ng test --watch=false`) | ✅ 9 fichiers, 12 tests passés |
| Typage back et front (`tsc --noEmit`), build Angular | ✅ aucune erreur |
| Lint back (`npx eslint "src/**/*.ts"`) | ❌ 8 erreurs restantes (formatage Prettier / CRLF dans `prisma`, `restaurant`, et un retour `any` dans `zod-validation.pipe.ts`) |

### Limites de l'absence d'authentification

Le choix décrit en section 2 convient à une **démonstration en local**. Toute l'API (REST, SSE, WebSocket) est publique : n'importe quel poste du réseau peut modifier le personnel, les tables, le menu ou les réservations, ou écrire dans le chat au nom d'un profil. Les ports de l'API (`27381`) et de PostgreSQL (`27382`) sont exposés sur la machine. Pour un déploiement accessible, il faudrait au minimum une connexion du personnel (code PIN par profil), des contrôles de rôle côté back et la fermeture de ces ports.

### Corrections prioritaires identifiées

1. Regrouper les flux SSE en un seul flux pour éviter la saturation des connexions du navigateur.
2. Empêcher de libérer une table tant qu'il reste des plats non servis (sinon la commande reste affichée en cuisine).
3. Rendre atomiques le passage automatique en « absente » et le changement de statut des plats.
4. Rendre le build Docker du front reproductible (`npm ci`) et ne plus exposer les ports de l'API et de la base.
5. Corriger les erreurs de lint restantes.

Déjà corrigé depuis l'audit : la modification et l'annulation d'une réservation sont réservées aux réservations confirmées (plus de tables restées occupées par erreur), une réservation ne peut plus être déplacée dans le passé, et le code inutilisé a été supprimé (module `auth`, pages et composants vides, routes en double, dépendances `class-validator` / `class-transformer` / `supertest`, test e2e « Hello World »).
