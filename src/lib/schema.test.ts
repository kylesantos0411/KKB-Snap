import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const migration = readFileSync(
  join(process.cwd(), "supabase", "migrations", "20260615133000_create_kkb_snap_schema.sql"),
  "utf8",
);
const lifecycleMigration = readFileSync(
  join(process.cwd(), "supabase", "migrations", "20260615150000_add_auth_and_tab_lifecycle.sql"),
  "utf8",
);
const exclusiveClaimsMigration = readFileSync(
  join(process.cwd(), "supabase", "migrations", "20260620191000_enforce_exclusive_item_claims.sql"),
  "utf8",
);

test("schema includes the planned MVP tables", () => {
  for (const tableName of [
    "tabs",
    "participants",
    "receipt_items",
    "item_claims",
    "payment_profiles",
    "payment_requests",
  ]) {
    assert.match(migration, new RegExp(`create table if not exists public\\.${tableName}`));
  }
});

test("schema enables RLS and realtime for collaborative tables", () => {
  assert.match(migration, /enable row level security/);
  assert.match(migration, /create or replace function public\.join_tab_by_code/);

  for (const tableName of ["tabs", "participants", "receipt_items", "item_claims", "payment_requests"]) {
    assert.match(migration, new RegExp(`alter publication supabase_realtime add table public\\.${tableName}`));
  }
});

test("lifecycle migration adds auth, locking, payment confirmation, and private QR storage", () => {
  assert.match(lifecycleMigration, /create table if not exists public\.profiles/);
  assert.match(lifecycleMigration, /create or replace function public\.preview_tab_by_code/);
  assert.match(lifecycleMigration, /create or replace function public\.finalize_tab/);
  assert.match(lifecycleMigration, /create or replace function public\.mark_payment_sent/);
  assert.match(lifecycleMigration, /create or replace function public\.confirm_payment_received/);
  assert.match(lifecycleMigration, /values \('wallet-qrs', 'wallet-qrs', false\)/);
});

test("exclusive claims migration allows only one participant per item", () => {
  assert.match(exclusiveClaimsMigration, /delete from public\.item_claims/);
  assert.match(
    exclusiveClaimsMigration,
    /create unique index if not exists item_claims_one_participant_per_item\s+on public\.item_claims \(item_id\)/,
  );
});
