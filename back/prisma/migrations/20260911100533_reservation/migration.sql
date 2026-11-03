-- CreateTable
CREATE TABLE "Reservation" (
    "id" TEXT NOT NULL,
    "nameBooker" TEXT NOT NULL,
    "howMany" INTEGER NOT NULL,

    CONSTRAINT "Reservation_pkey" PRIMARY KEY ("id")
);
