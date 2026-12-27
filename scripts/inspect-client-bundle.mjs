import { readFile, readdir } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import assert from "node:assert/strict";

const base =
  process.argv.slice(2).find((argument) => !argument.startsWith("--")) || "http://127.0.0.1:3000";
const page = await fetch(base);
assert.equal(page.status, 200);
assert.match(page.headers.get("content-type") ?? "", /text\/html/);
const html = await page.text();
const paths = [
  ...new Set(
    [...html.matchAll(/<script[^>]+src="([^"]+)"/g)]
      .map((m) => m[1])
      .filter((p) => p.startsWith("/_next/")),
  ),
];
assert.ok(paths.length, "No initial Next.js client scripts found");
let raw = 0,
  gzip = 0;
for (const path of paths) {
  const response = await fetch(new URL(path, base));
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /javascript/);
  const buffer = Buffer.from(await response.arrayBuffer());
  assert.ok(buffer.length, path);
  raw += buffer.length;
  gzip += gzipSync(buffer).length;
  assert.doesNotMatch(
    buffer.toString(),
    /GSAP 3\.|MorphSVGPlugin|GreenSock/,
    "Animation runtime leaked into initial script set",
  );
}
console.log(JSON.stringify({ base, initialScripts: paths.length, rawBytes: raw, gzipBytes: gzip }));
if (process.argv.includes("--local-chunks")) {
  const files = (await readdir(".next/static/chunks")).filter((f) => f.endsWith(".js"));
  const initial = new Set(paths.map((p) => new URL(p, base).pathname.split("/").pop()));
  const remaining = files.filter((f) => !initial.has(f));
  let lazyRaw = 0,
    lazyGzip = 0;
  for (const file of remaining) {
    const buffer = await readFile(".next/static/chunks/" + file);
    lazyRaw += buffer.length;
    lazyGzip += gzipSync(buffer).length;
  }
  console.log(
    JSON.stringify({
      nonInitialChunks: remaining.length,
      rawBytes: lazyRaw,
      gzipBytes: lazyGzip,
    }),
  );
}
