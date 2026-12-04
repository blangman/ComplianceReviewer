import { CHANNEL_LABEL } from "./labels";
import { CHANNELS, type Channel } from "./prescreen/types";

export const MAX_BATCH = 25;

export interface BatchAdDraft {
  title: string;
  channel: Channel | "";
  content: string;
}

/** RFC 4180 CSV: quoted fields, "" escapes, commas and line breaks inside quotes, CRLF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^﻿/, ""); // Excel's byte-order mark
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
      } else {
        field += c;
      }
    } else if (c === '"' && field === "") {
      quoted = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += c;
    }
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

const norm = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

/** "Landing page", "landing-page" and "landing_page" all mean landing_page. */
export function toChannel(v: string): Channel | null {
  const n = norm(v);
  return (
    CHANNELS.find((c) => c === n || norm(CHANNEL_LABEL[c]) === n) ??
    (n === "text" || n === "text_message" ? "sms" : null)
  );
}

/**
 * Reads ads from CSV with a header row naming title, channel and content (any order, any case;
 * "copy" or "body" also work for content). Unknown channels come back blank with an error, so
 * the person can pick one instead of losing the row.
 */
export function adsFromCsv(text: string): { ads: BatchAdDraft[]; errors: string[] } {
  const rows = parseCsv(text);
  if (rows.length === 0) return { ads: [], errors: ["The file is empty."] };
  const header = rows[0].map(norm);
  const col = (...names: string[]) => header.findIndex((h) => names.includes(h));
  const t = col("title", "name");
  const ch = col("channel");
  const co = col("content", "copy", "body", "ad_copy", "text");
  if (t < 0 || ch < 0 || co < 0) {
    return {
      ads: [],
      errors: ["The first row must name the columns: title, channel, content."],
    };
  }
  const errors: string[] = [];
  const body = rows.slice(1);
  if (body.length > MAX_BATCH) {
    errors.push(`Only the first ${MAX_BATCH} ads were loaded (a batch holds up to ${MAX_BATCH}).`);
  }
  const ads = body.slice(0, MAX_BATCH).map((r, i): BatchAdDraft => {
    const channel = toChannel(r[ch] ?? "");
    if (!channel && (r[ch] ?? "").trim()) {
      errors.push(`Row ${i + 2}: unknown channel "${r[ch].trim()}". Pick one below.`);
    }
    return { title: (r[t] ?? "").trim(), channel: channel ?? "", content: (r[co] ?? "").trim() };
  });
  return { ads, errors };
}
