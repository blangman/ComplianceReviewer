import assert from "node:assert/strict";
import { test } from "node:test";
import { adsFromCsv, MAX_BATCH, parseCsv, toChannel } from "./batch";

test("parseCsv handles quotes, escaped quotes, commas and line breaks inside fields, CRLF", () => {
  const rows = parseCsv('a,b\r\n"x, y","say ""hi""\nline 2"\r\n\r\n');
  assert.deepEqual(rows, [
    ["a", "b"],
    ["x, y", 'say "hi"\nline 2'],
  ]);
});

test("toChannel accepts values, labels and common spellings", () => {
  assert.equal(toChannel("Landing page"), "landing_page");
  assert.equal(toChannel("landing-page"), "landing_page");
  assert.equal(toChannel("EMAIL"), "email");
  assert.equal(toChannel("Text message"), "sms");
  assert.equal(toChannel("billboard"), null);
});

test("adsFromCsv maps columns by header name in any order", () => {
  const { ads, errors } = adsFromCsv(
    'Copy,Channel,Title\n"Subject: Hi\n\nPersonal loans, fast.",Email,Spring email\nShort SMS copy here ok,sms,Spring SMS',
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(ads, [
    { title: "Spring email", channel: "email", content: "Subject: Hi\n\nPersonal loans, fast." },
    { title: "Spring SMS", channel: "sms", content: "Short SMS copy here ok" },
  ]);
});

test("adsFromCsv keeps rows with unknown channels blank and says which row", () => {
  const { ads, errors } = adsFromCsv("title,channel,content\nBoard,billboard,Some copy");
  assert.equal(ads[0].channel, "");
  assert.match(errors[0], /Row 2: unknown channel "billboard"/);
});

test("adsFromCsv needs the three columns and caps the batch size", () => {
  assert.match(adsFromCsv("title,content\nx,y").errors[0], /title, channel, content/);
  const many = [
    "title,channel,content",
    ...Array.from({ length: 30 }, (_, i) => `Ad ${i},email,copy`),
  ];
  const { ads, errors } = adsFromCsv(many.join("\n"));
  assert.equal(ads.length, MAX_BATCH);
  assert.match(errors[0], /first 25/);
});
