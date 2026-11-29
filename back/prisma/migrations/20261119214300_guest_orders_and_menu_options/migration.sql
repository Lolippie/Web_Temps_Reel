ALTER TABLE "Reservation"
ADD COLUMN "firstNameBooker" TEXT NOT NULL DEFAULT '',
ADD COLUMN "guestOrders" JSONB NOT NULL DEFAULT '[]';

ALTER TABLE "Restaurant"
ADD COLUMN "menuOptions" JSONB NOT NULL DEFAULT '{"drink":[],"starter":[],"mainCourse":[],"dessert":[]}';
