CREATE TABLE "_ReservationTables" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_ReservationTables_AB_pkey" PRIMARY KEY ("A", "B")
);

CREATE INDEX "_ReservationTables_B_index" ON "_ReservationTables"("B");

ALTER TABLE "_ReservationTables"
ADD CONSTRAINT "_ReservationTables_A_fkey"
FOREIGN KEY ("A") REFERENCES "Reservation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "_ReservationTables"
ADD CONSTRAINT "_ReservationTables_B_fkey"
FOREIGN KEY ("B") REFERENCES "Table"("id") ON DELETE CASCADE ON UPDATE CASCADE;
