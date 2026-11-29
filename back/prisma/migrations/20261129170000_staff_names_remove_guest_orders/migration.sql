-- Les commandes par couvert ne font plus partie de la réservation
ALTER TABLE "Reservation" DROP COLUMN "guestOrders";

-- Le personnel est enregistré avec son prénom et son nom
DELETE FROM "User" WHERE NOT EXISTS (SELECT 1 FROM "Order" WHERE "Order"."userId" = "User"."id");
ALTER TABLE "User" DROP COLUMN "name",
ADD COLUMN "firstName" TEXT NOT NULL DEFAULT '',
ADD COLUMN "lastName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "User" ALTER COLUMN "firstName" DROP DEFAULT,
ALTER COLUMN "lastName" DROP DEFAULT;
