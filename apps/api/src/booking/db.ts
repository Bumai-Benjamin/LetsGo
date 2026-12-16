import type { SQL } from "drizzle-orm";
import type { Database } from "../database/database.module.js";

/** The database, or a transaction on it. */
export type Executor = Pick<Database, "execute">;

/** Runs a query and returns its rows. */
export async function rows<T>(executor: Executor, query: SQL): Promise<T[]> {
  const result = await executor.execute(query);
  return result.rows as T[];
}

/** pg returns timestamps as Date and numerics as strings; the API speaks ISO strings and numbers. */
export const iso = (value: Date | string): string =>
  value instanceof Date ? value.toISOString() : new Date(value).toISOString();
