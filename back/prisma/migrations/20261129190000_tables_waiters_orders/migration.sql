-- Tables / serveurs (zones fixes), statut des réservations, commandes par ligne

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('CONFIRMED', 'SEATED', 'COMPLETED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "OrderItemStatus" AS ENUM ('TODO', 'IN_PROGRESS', 'READY', 'SERVED');

-- DropForeignKey
ALTER TABLE "Order" DROP CONSTRAINT "Order_tableId_fkey";

-- DropForeignKey
ALTER TABLE "Order" DROP CONSTRAINT "Order_userId_fkey";

-- DropForeignKey
ALTER TABLE "_MealToOrder" DROP CONSTRAINT "_MealToOrder_A_fkey";

-- DropForeignKey
ALTER TABLE "_MealToOrder" DROP CONSTRAINT "_MealToOrder_B_fkey";

-- Anciennes commandes (modèle Meal abandonné) : non reprises
DELETE FROM "Order";

-- AlterTable
ALTER TABLE "Order" DROP COLUMN "date",
DROP COLUMN "state",
DROP COLUMN "tableId",
DROP COLUMN "userId",
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "reservationId" TEXT NOT NULL,
ADD COLUMN     "waiterId" TEXT,
ADD COLUMN     "waiterName" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Reservation" ADD COLUMN     "seatedAt" TIMESTAMP(3),
ADD COLUMN     "status" "ReservationStatus" NOT NULL DEFAULT 'CONFIRMED',
ADD COLUMN     "waiterId" TEXT;

-- AlterTable
ALTER TABLE "Table" ADD COLUMN     "number" INTEGER,
ADD COLUMN     "retiring" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "waiterId" TEXT;

-- Numérotation des tables existantes : 1, 2, 3... (par capacité)
UPDATE "Table" t SET "number" = n.rn
FROM (SELECT "id", ROW_NUMBER() OVER (ORDER BY "maxNumberOfGuests", "id") AS rn FROM "Table") n
WHERE t."id" = n."id";
ALTER TABLE "Table" ALTER COLUMN "number" SET NOT NULL;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "categories" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- DropTable
DROP TABLE "Meal";

-- DropTable
DROP TABLE "_MealToOrder";

-- DropEnum
DROP TYPE "OrderState";

-- CreateTable
CREATE TABLE "OrderItem" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "removedIngredients" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "OrderItemStatus" NOT NULL DEFAULT 'TODO',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OrderItem_status_idx" ON "OrderItem"("status");

-- CreateIndex
CREATE INDEX "Order_createdAt_idx" ON "Order"("createdAt");

-- CreateIndex
CREATE INDEX "Reservation_date_idx" ON "Reservation"("date");

-- CreateIndex
CREATE UNIQUE INDEX "Table_number_key" ON "Table"("number");

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "Reservation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_waiterId_fkey" FOREIGN KEY ("waiterId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_waiterId_fkey" FOREIGN KEY ("waiterId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Table" ADD CONSTRAINT "Table_waiterId_fkey" FOREIGN KEY ("waiterId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

