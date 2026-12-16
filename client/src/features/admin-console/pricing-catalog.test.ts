import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

import { PRICE_CATALOG, describeAction, money, perUnit, priceHealth, usd } from "./pricing-catalog.ts";

const migrations = new URL("../../../../server/migrations/", import.meta.url);

test("every action the server prices has a plain name and says what the customer gets", () => {
  const priced = new Set<string>();
  for (const name of readdirSync(migrations).filter((file) => file.endsWith(".sql"))) {
    const sql = readFileSync(new URL(name, migrations), "utf8");
    for (const block of sql.split(/insert into public\.action_prices/iu).slice(1)) {
      const values = block.split(";")[0] ?? "";
      for (const row of values.matchAll(/\(\s*'([a-z0-9_:]+)',\s*'(\w+)'/gu)) {
        if (row[2] !== "heygen") priced.add(row[1] ?? "");
      }
    }
  }
  assert.ok(priced.size >= 10, `found only ${priced.size} priced actions`);
  const missing = [...priced].filter((action) => !PRICE_CATALOG[action]);
  assert.deepEqual(missing, [], "add these to PRICE_CATALOG with a plain name");
  for (const entry of Object.values(PRICE_CATALOG)) {
    assert.doesNotMatch(entry.name, /_/u, `${entry.name} reads like code`);
    assert.ok(entry.gets.length > 0, `${entry.name} needs a line on what the customer gets`);
  }
});

test("an action without an entry still shows, in plain words, under Other", () => {
  assert.deepEqual(describeAction("new_thing:5"), { group: "Other", name: "new thing 5", gets: "" });
});

test("the three numbers on a row add up", () => {
  const row = money(2, 0.03);
  assert.equal(row.pays.toFixed(2), "0.10");
  assert.equal(row.keeps.toFixed(2), "0.07");
  assert.equal(usd(-0.004), "$0.004");
  assert.equal(usd(0), "$0.00");
  assert.equal(usd(0.05), "$0.05");
  assert.equal(usd(0.048), "$0.048");
  assert.equal(usd(1.2), "$1.20");
  assert.equal(perUnit("second"), "per second of video");
  assert.equal(perUnit("picture"), "per picture");
});

test("the health line counts only switched-on actions and names the ones losing money", () => {
  const health = priceHealth([
    { action: "a", credits: 2, costUsd: 0.03, enabled: true },
    { action: "b", credits: 0, costUsd: 0.02, enabled: true },
    { action: "c", credits: 0, costUsd: 0.5, enabled: false },
  ]);
  assert.deepEqual(health, { on: 2, losing: ["b"] });
});
