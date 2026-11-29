import assert from "node:assert/strict";
import test from "node:test";

import { COUNTRIES } from "./countries.ts";

const names = COUNTRIES.map((country) => country.value);

test("Singapore comes first, then its Southeast Asian neighbours, then the rest of Asia", () => {
  assert.equal(names[0], "Singapore");
  assert.deepEqual(names.slice(1, 6), ["Malaysia", "Indonesia", "Thailand", "Philippines", "Vietnam"]);
  const lastAsian = Math.max(...["Japan", "India", "Pakistan"].map((name) => names.indexOf(name)));
  assert.ok(lastAsian < names.indexOf("Argentina"), "every Asian country comes before the rest of the world");
});

test("no country is listed twice and none of the earlier ones went missing", () => {
  assert.equal(new Set(names).size, names.length);
  for (const name of ["United States", "United Kingdom", "Nigeria", "Australia", "Hong Kong", "South Korea"]) assert.ok(names.includes(name), `${name} is missing`);
});
