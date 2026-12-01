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

export const TABLE_ERROR_CODES = {
  HAS_RESERVATIONS: 'TABLE_HAS_RESERVATIONS',
  NUMBER_TAKEN: 'TABLE_NUMBER_TAKEN',
} as const;

export const TABLE_ERROR_MESSAGES = {
  HAS_RESERVATIONS:
    'Cette table a des réservations à venir : elle est mise en retrait (plus de nouvelles réservations) et pourra être supprimée ensuite.',
  NUMBER_TAKEN: 'Ce numéro de table existe déjà.',
} as const;

/** Une table de la salle. */
export const tableSchema = z.object({
  id: z.string(),
  number: z.number().int().positive(),
  maxNumberOfGuests: z.number().int().positive(),
  occupied: z.boolean(),
  /** Serveur responsable de la table (zone fixe), ou null. */
  waiterId: z.string().nullable(),
  /** Table à retirer : elle n'accepte plus de nouvelles réservations. */
  retiring: z.boolean(),
});

export const tableListSchema = z.array(tableSchema);

export const tableDeletedSchema = z.object({ id: z.string() });

export const createTableSchema = z.object({
  number: z.number().int().positive(),
  maxNumberOfGuests: z.number().int().positive().max(20),
  waiterId: z.string().nullable().optional(),
});

export const updateTableSchema = z.object({
  maxNumberOfGuests: z.number().int().positive().max(20).optional(),
  waiterId: z.string().nullable().optional(),
  retiring: z.boolean().optional(),
});

/** Événements SSE émis sur GET /tables/events. */
export const TABLE_EVENTS = {
  CREATED: 'table-created',
  UPDATED: 'table-updated',
  DELETED: 'table-deleted',
} as const;

export const tableAvailabilityQuerySchema = z.object({
  date: z.coerce.date(),
  howMany: z.coerce.number().int().positive(),
  version: z.string().optional(),
  /** Réservation en cours de modification : ses propres tables comptent comme libres. */
  excludeReservationId: z.string().optional(),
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

export type TableDto = z.infer<typeof tableSchema>;
export type CreateTableDto = z.infer<typeof createTableSchema>;
export type UpdateTableDto = z.infer<typeof updateTableSchema>;
export type TableAvailabilityQuery = z.output<typeof tableAvailabilityQuerySchema>;
export type AvailableTableDto = z.infer<typeof availableTableSchema>;
export type TableAvailabilityDto = z.output<typeof tableAvailabilitySchema>;

/** Critères d'une recherche de disponibilité (créneau + taille du groupe). */
export interface AvailabilityCriteria {
  date: Date;
  howMany: number;
  /** Réservation modifiée, à ne pas compter comme bloquante. */
  excludeReservationId?: string;
}

/** Capacité d'une table, utilisée pour choisir les tables d'une réservation. */
export type TableCapacity = AvailableTableDto;

/** Table candidate à une réservation, avec le serveur de sa zone. */
export interface AllocatableTable extends TableCapacity {
  waiterId: string | null;
}

/** Résultat de l'attribution : tables choisies et serveur responsable. */
export interface TableAllocation {
  tables: AllocatableTable[];
  waiterId: string | null;
}

/** État d'une table sur le plan de salle du serveur. */
export type TableFloorState = 'free' | 'occupied' | 'reserved-soon';
