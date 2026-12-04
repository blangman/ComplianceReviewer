import assert from "node:assert/strict";
import { test } from "node:test";
import { toCsv } from "./csv";

test("quotes commas, quotes and line breaks; starts with a BOM; CRLF rows", () => {
  const csv = toCsv(
    ["A", "B"],
    [
      ["x, y", 'say "hi"'],
      ["line\nbreak", 3],
    ],
  );
  assert.equal(csv, '﻿A,B\r\n"x, y","say ""hi"""\r\n"line\nbreak",3\r\n');
});

test("neutralizes cells a spreadsheet would run as a formula", () => {
  const csv = toCsv(["T"], [['=HYPERLINK("http://x")'], ["+1"], ["-cmd"], ["@SUM(A1)"], ["ok"]]);
  assert.deepEqual(csv.slice(1).trim().split("\r\n").slice(1), [
    '"\'=HYPERLINK(""http://x"")"',
    "'+1",
    "'-cmd",
    "'@SUM(A1)",
    "ok",
  ]);
});

test("numbers are left alone (negative scores aren't formulas); empty for null", () => {
  assert.equal(toCsv(["N", "E"], [[-5, null]]), "﻿N,E\r\n-5,\r\n");
});
