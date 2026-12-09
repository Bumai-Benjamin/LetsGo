// Fails when src/database/schema.ts no longer matches the migrated database, so a
// migration can never be merged without updating the API's table definitions.
import { is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "../src/database/schema.js";

const databaseUrl = process.env.TEST_DATABASE_URL;

/** Makes Drizzle's and PostgreSQL's spelling of a type comparable. */
function normaliseType(type: string): string {
  return type
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/^(extensions|public)\./, "")
    .replace(/^charactervarying/, "varchar")
    .replace(/^timewithouttimezone$/, "time")
    .replace(/"/g, "");
}

describe.skipIf(!databaseUrl)("Drizzle schema matches the database", () => {
  let db: pg.Client;
  let columns: Map<string, Map<string, { type: string; notNull: boolean }>>;

  beforeAll(async () => {
    db = new pg.Client({ connectionString: databaseUrl });
    await db.connect();
    const { rows } = await db.query<{
      table: string;
      column: string;
      type: string;
      not_null: boolean;
    }>(`
      select c.relname as table, a.attname as column,
             format_type(a.atttypid, a.atttypmod) as type, a.attnotnull as not_null
      from pg_attribute a
      join pg_class c on c.oid = a.attrelid
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition
        and a.attnum > 0 and not a.attisdropped
    `);
    columns = new Map();
    for (const row of rows) {
      if (!columns.has(row.table)) columns.set(row.table, new Map());
      columns
        .get(row.table)!
        .set(row.column, { type: row.type, notNull: row.not_null });
    }
  });

  afterAll(async () => {
    await db?.end();
  });

  const tables = (Object.values(schema) as unknown[]).filter(
    (value): value is PgTable => is(value, PgTable),
  );

  it("covers every table in the database", () => {
    const defined = tables.map((table) => getTableConfig(table).name).sort();
    expect(defined).toEqual([...columns.keys()].sort());
  });

  it.each(tables.map((table) => [getTableConfig(table).name, table] as const))(
    "%s has the same columns, types and required fields",
    (name, table) => {
      const actual = columns.get(name);
      expect(
        actual,
        `table ${name} is missing from the database`,
      ).toBeDefined();
      const { columns: defined } = getTableConfig(table);
      expect(defined.map((c) => c.name).sort()).toEqual(
        [...actual!.keys()].sort(),
      );
      for (const column of defined) {
        const db = actual!.get(column.name)!;
        expect(
          normaliseType(column.getSQLType()),
          `${name}.${column.name} type`,
        ).toBe(normaliseType(db.type));
        expect(column.notNull, `${name}.${column.name} required`).toBe(
          db.notNull,
        );
      }
    },
  );
});
