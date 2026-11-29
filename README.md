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

1. **Créer un fichier `.env` à la racine du projet** (il n'est pas versionné) :

   ```env
   DB_USER=galette
   DB_PASSWORD=change-moi
   DB_NAME=galette
   ```

2. **Construire et démarrer** :

   ```bash
   docker compose up -d --build
   ```

3. **Ouvrir** <http://localhost>.

Au premier démarrage, le back applique les migrations puis crée les données de départ (`back/prisma/seed-data.ts`) :

- le menu complet de la crêperie, avec les ingrédients ;
- l'équipe : 4 serveurs et 5 cuisiniers avec leurs postes ;
- la salle : 8 tables réparties dans les zones des serveurs ;
- les mots bannis du chat.

Ces données ne sont créées que si la base est vide : un redémarrage n'écrase jamais les modifications faites dans l'application.

### Ports

| Service | Adresse |
| --- | --- |
| Application (front + API via `/api`) | <http://localhost> |
| API en direct | <http://localhost:4181> |
| PostgreSQL | `localhost:15432` (modifiable avec `DB_HOST_PORT` dans `.env`) |

> PostgreSQL n'est pas exposé sur 5432 car ce port est souvent réservé par Windows (Hyper-V).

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
| **Long polling** | Disponibilité des tables pendant la réservation du client |
| **Short polling** | Board cuisinier, toutes les 30 secondes |
| **WebSocket** | Chat entre serveurs et cuisiniers |

---

## 5. Organisation du projet

```
back/     API NestJS, schéma Prisma, migrations et données de départ (prisma/seed.ts)
front/    Application Angular et configuration nginx
shared/   Schémas Zod, types et règles métier partagés (front + back)
```

Tests : `npm test` dans `back/`, `npx ng test` dans `front/`.
