import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql from "mysql2/promise";
import { afterAll, beforeAll, describe, expect, it, inject } from "vitest";

/**
 * Migration 0020 (a partner owns each row, several partners can share a stream), run the way production will meet it:
 * on a database that is at migration 0019 and already has a partner with streams, countries and money. Every old row
 * must end up with the partner who ran its stream, rows the partner could not see before must stay with nobody, and
 * the new keys must let a second partner onto the same stream.
 */
const root = path.resolve(import.meta.dirname, "../../drizzle");
let conn: mysql.Connection;
let admin: mysql.Connection;
let name: string;
const q = async (sql: string, params: unknown[] = []) => (await conn.query(sql, params))[0] as Array<Record<string, unknown>>;

beforeAll(async () => {
  const base = inject("mysqlUrl");
  name = `t_${randomBytes(6).toString("hex")}`;
  admin = await mysql.createConnection({ uri: base });
  await admin.query(`CREATE DATABASE \`${name}\``);

  // a copy of the migrations folder that stops at 0019
  const upTo19 = mkdtempSync(path.join(tmpdir(), "cn-mig19-"));
  mkdirSync(path.join(upTo19, "meta"));
  const journal = JSON.parse(readFileSync(path.join(root, "meta/_journal.json"), "utf8"));
  const kept = journal.entries.filter((e: { idx: number }) => e.idx <= 19);
  writeFileSync(path.join(upTo19, "meta/_journal.json"), JSON.stringify({ ...journal, entries: kept }));
  for (const e of kept) cpSync(path.join(root, `${e.tag}.sql`), path.join(upTo19, `${e.tag}.sql`));

  conn = await mysql.createConnection({ uri: `${base}/${name}`, timezone: "Z", multipleStatements: false });
  await migrate(drizzle(conn), { migrationsFolder: upTo19 });
  // the test rows only fill the columns that matter here, so let MySQL fill the rest (the migration itself runs under the same mode)
  await conn.query("set session sql_mode = ''");
});

afterAll(async () => {
  await conn?.end();
  await admin?.query(`DROP DATABASE IF EXISTS \`${name}\``);
  await admin?.end();
});

describe("migration 0020", () => {
  const ids = { a: crypto.randomUUID(), owner: crypto.randomUUID() };
  const rows: Record<string, string> = {};

  it("gives every old row to the partner who ran its stream, and leaves what they could not see with nobody", async () => {
    const user = (id: string, email: string) => q("insert into users (id, email, status) values (?, ?, 'active')", [id, email]);
    await user(ids.owner, "owner@example.test");
    await user(ids.a, "a@example.test");
    const [up] = await q("select id from streams order by id limit 1");
    const [fiverr] = await q("select id from streams order by id limit 1 offset 1");
    const upwork = up.id as number;
    const other = fiverr.id as number;
    await q("insert into stream_partner_streams (stream_id, user_id) values (?, ?)", [upwork, ids.a]);
    await q("insert into stream_partner_countries (user_id, country_code) values (?, 'GB')", [ids.a]);

    const money = { amount_minor: 1000, currency: "AUD", fx_rate_to_base: "1" };
    const income = async (key: string, streamId: number, country: string | null) => {
      rows[key] = crypto.randomUUID();
      await q("insert into income_entries (id, entry_date, stream_id, country_code, amount_minor, currency, fx_rate_to_base, created_by) values (?, '2026-01-02', ?, ?, ?, ?, ?, ?)", [rows[key], streamId, country, money.amount_minor, money.currency, money.fx_rate_to_base, ids.owner]);
    };
    await income("incomeVisible", upwork, "GB");
    await income("incomeWrongCountry", upwork, "AU");
    await income("incomeOtherStream", other, "GB");

    rows.expense = crypto.randomUUID();
    await q("insert into expenses (id, expense_date, category, amount_minor, currency, fx_rate_to_base, stream_id, country_code, created_by) values (?, '2026-01-02', 'Software', 100, 'AUD', '1', ?, 'GB', ?)", [rows.expense, upwork, ids.owner]);
    rows.projectUp = crypto.randomUUID();
    rows.projectOther = crypto.randomUUID();
    await q("insert into projects (id, stream_id, name, created_by) values (?, ?, 'Mine', ?), (?, ?, 'Theirs', ?)", [rows.projectUp, upwork, ids.owner, rows.projectOther, other, ids.owner]);
    rows.task = crypto.randomUUID();
    await q("insert into tasks (id, title, stream_id, created_by) values (?, 'T', ?, ?)", [rows.task, upwork, ids.owner]);

    // run migration 0020 exactly as the app's migrator would, statement by statement
    const file = readFileSync(path.join(root, "0020_partner_owner_many_per_stream.sql"), "utf8");
    for (const stmt of file.split("--> statement-breakpoint")) if (stmt.replace(/--.*$/gm, "").trim()) await conn.query(stmt);

    const owner = async (table: string, id: string) => (await q(`select partner_id as p from ${table} where id = ?`, [id]))[0].p;
    expect(await owner("income_entries", rows.incomeVisible)).toBe(ids.a);
    expect(await owner("income_entries", rows.incomeWrongCountry)).toBeNull();
    expect(await owner("income_entries", rows.incomeOtherStream)).toBeNull();
    expect(await owner("expenses", rows.expense)).toBe(ids.a);
    expect(await owner("projects", rows.projectUp)).toBe(ids.a);
    expect(await owner("projects", rows.projectOther)).toBeNull();
    expect(await owner("tasks", rows.task)).toBe(ids.a);
    // the generated key column follows it
    expect((await q("select partner_key as k from projects where id = ?", [rows.projectUp]))[0].k).toBe(ids.a);
    expect((await q("select partner_key as k from projects where id = ?", [rows.projectOther]))[0].k).toBe("");
  });

  it("lets a second partner onto the same stream, and the same project name under each partner, but not twice for one partner", async () => {
    const b = crypto.randomUUID();
    await q("insert into users (id, email, status) values (?, 'b@example.test', 'active')", [b]);
    const [s] = await q("select stream_id as s from stream_partner_streams where user_id = ?", [ids.a]);
    await q("insert into stream_partner_streams (stream_id, user_id) values (?, ?)", [s.s, b]);
    await expect(q("insert into stream_partner_streams (stream_id, user_id) values (?, ?)", [s.s, b])).rejects.toThrow();
    // project names are unique per partner within a stream
    await q("insert into projects (id, stream_id, name, partner_id, created_by) values (?, ?, 'Mine', ?, ?)", [crypto.randomUUID(), s.s, b, ids.owner]);
    await expect(q("insert into projects (id, stream_id, name, partner_id, created_by) values (?, ?, 'Mine', ?, ?)", [crypto.randomUUID(), s.s, b, ids.owner])).rejects.toThrow();
    await expect(q("insert into projects (id, stream_id, name, partner_id, created_by) values (?, ?, 'Mine', ?, ?)", [crypto.randomUUID(), s.s, ids.a, ids.owner])).rejects.toThrow();
  });
});
