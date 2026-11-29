import { z } from 'zod';

/**
 * Long polling de la disponibilité des tables.
 *
 * Le client envoie la date/heure souhaitée, le nombre de personnes et la
 * dernière `version` reçue. Le serveur garde la requête ouverte tant que la
 * disponibilité ne change pas (ou jusqu'au timeout), puis répond avec l'état
 * courant. Le client relance immédiatement une requête avec la nouvelle version.
 */
export const TABLE_AVAILABILITY_LONG_POLL_TIMEOUT_MS = 25_000;

export const tableAvailabilityQuerySchema = z.object({
  date: z.coerce.date(),
  howMany: z.coerce.number().int().positive(),
  version: z.string().optional(),
});

export const availableTableSchema = z.object({
  id: z.string(),
  maxNumberOfGuests: z.number().int().positive(),
});

export const tableAvailabilitySchema = z.object({
  date: z.coerce.date(),
  howMany: z.number().int().positive(),
  /** Une combinaison de tables (max 3) peut accueillir le groupe. */
  available: z.boolean(),
  /** Tables libres sur le créneau. */
  freeTables: z.array(availableTableSchema),
  /** Total des places libres sur le créneau. */
  freeSeats: z.number().int().nonnegative(),
  /** Tables qui seraient attribuées si la réservation était faite maintenant. */
  suggestedTables: z.array(availableTableSchema).nullable(),
  /** Empreinte de l'état : change uniquement quand la disponibilité change. */
  version: z.string(),
});

export type TableAvailabilityQuery = z.output<typeof tableAvailabilityQuerySchema>;
export type AvailableTableDto = z.infer<typeof availableTableSchema>;
export type TableAvailabilityDto = z.output<typeof tableAvailabilitySchema>;

/** Critères d'une recherche de disponibilité (créneau + taille du groupe). */
export interface AvailabilityCriteria {
  date: Date;
  howMany: number;
}

/** Capacité d'une table, utilisée pour choisir les tables d'une réservation. */
export type TableCapacity = AvailableTableDto;
