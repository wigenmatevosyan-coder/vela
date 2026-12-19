import { PGlite } from "@electric-sql/pglite";
import { randomUUID, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const db = new PGlite();
const run = (sql, args = []) => db.query(sql, args);
const scalar = async (sql, args = []) =>
  Object.values((await run(sql, args)).rows[0])[0];
const reject = (op, code) => assert.rejects(op, { code });
const id = randomUUID(),
  other = randomUUID(),
  firm = randomUUID(),
  outside = randomUUID();
const alice = randomUUID(),
  bob = randomUUID(),
  guest = randomUUID();
const zeros = "0".repeat(64);
const hash = (s) => createHash("sha256").update(s).digest("hex");
const event = (seq, prev = zeros) => ({
  seq,
  prev,
  hash: hash(prev + "|" + seq),
});
const first = event(1),
  second = event(2, first.hash);
function commit(expected, e, company = firm, key = id, extra = {}) {
  const payload = { id: key, firmId: company, marker: expected, ...extra };
  return scalar("select public.commit_deal($1,$2,$3,$4,$5)", [
    key,
    company,
    expected,
    payload,
    e,
  ]);
}
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
    grant usage on schema auth to authenticated;
    create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
    create table storage.objects(bucket_id text);
    grant usage on schema storage to anon,authenticated;
    grant all on storage.objects to anon,authenticated;
    alter table storage.objects enable row level security;
    create policy otherwise_permissive on storage.objects for all using(true) with check(true);
    insert into storage.objects values('room-pdfs'), ('other');
    alter default privileges in schema public grant all on tables to authenticated,anon,service_role;
    alter default privileges in schema public grant execute on functions to authenticated,anon,service_role;
  `);
  await db.exec(
    readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"),
  );
  await run("insert into auth.users values($1), ($2), ($3)", [
    alice,
    bob,
    guest,
  ]);
  await run("insert into admins values($1)", [alice]);
  assert.equal(
    await scalar("select public from storage.buckets where id='room-pdfs'"),
    false,
  );
  await run("set role service_role");
  await run(
    "insert into firms(id,owner_id,name) values ($1,$2,'A'),($3,$4,'B')",
    [firm, alice, outside, bob],
  );
  await run("update firms set accent='#253342' where id=$1", [firm]);
  await reject(run("update firms set domain='foreign.test'"), "42501");
  await reject(run("insert into admins values($1)", [bob]), "42501");
  await reject(commit(0, { ...first, prev: first.hash }), "23514");
  assert.equal(await scalar("select count(*)::int from deals"), 0);
  assert.equal(await commit(0, first), 1);
  assert.equal(await commit(0, first, outside, other), 1);
  await reject(commit(0, first), "40001");
  await reject(commit(1, second, outside), "40001");
  await reject(commit(1, second, firm, id, { firmId: outside }), "23514");
  await reject(commit(1, second, firm, id, { id: other }), "23514");
  for (const broken of [
    event(2),
    { ...second, seq: 4 },
    { ...second, hash: "invalid" },
    { ...second, hash: null },
  ])
    await reject(commit(1, broken), "23514");
  assert.equal(await scalar("select version from deals where id=$1", [id]), 1);
  assert.equal(
    await scalar("select payload->'marker' from deals where id=$1", [id]),
    0,
  );
  assert.equal(await commit(1, second), 2);
  await reject(commit(1, second), "40001");
  assert.equal(
    await scalar("select count(*)::int from ledger where deal_id=$1", [id]),
    2,
  );
  for (const sql of [
    "update deals set version=7",
    "delete from ledger",
    "truncate ledger",
    "insert into ledger default values",
  ])
    await reject(run(sql), "42501");
  await db.exec("reset role");
  for (const sql of [
    "update ledger set event=event",
    "delete from ledger",
    "truncate ledger",
  ])
    await reject(run(sql), "55000");

  for (const role of ["anon", "authenticated"]) {
    await db.exec("set role " + role);
    await reject(commit(2, event(3, second.hash)), "42501");
    for (const table of ["firms", "deals", "ledger", "admins"]) {
      if (role === "anon") await reject(run("select * from " + table), "42501");
      for (const sql of [
        "delete from " + table,
        "insert into " + table + " default values",
        "truncate " + table,
      ])
        await reject(run(sql), "42501");
    }
    await reject(run("update firms set name='forgery'"), "42501");
    await reject(run("update deals set version=99"), "42501");
    assert.equal(
      await scalar("select bucket_id from storage.objects"),
      "other",
    );
    assert.equal(await scalar("select count(*)::int from storage.objects"), 1);
    await reject(
      run("insert into storage.objects values('room-pdfs')"),
      "42501",
    );
    if (role === "authenticated") {
      for (const [who, expected, deal, company] of [
        [alice, [1, 1, 2, 1], id, firm],
        [bob, [1, 1, 1, 0], other, outside],
        [guest, [0, 0, 0, 0]],
      ]) {
        await run("select set_config('test.uid',$1,false)", [who]);
        for (const [i, t] of ["firms", "deals", "ledger", "admins"].entries()) {
          assert.equal(
            await scalar("select count(*)::int from " + t),
            expected[i],
          );
        }
        if (deal) {
          assert.equal(await scalar("select id from deals"), deal);
          assert.equal(await scalar("select id from firms"), company);
          assert.equal(
            await scalar("select deal_id from ledger limit 1"),
            deal,
          );
        }
      }
    }
    await db.exec("reset role");
  }
  console.log(
    "PASS SQL • tenant isolation, RPC permissions, version conflicts, ledger head, rollback, private PDFs",
  );
} finally {
  await db.close();
}
