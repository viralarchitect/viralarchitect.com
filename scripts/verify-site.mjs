import { verifyCrawlFiles, verifyRobots } from "./verify-robots.mjs";
import assert from "node:assert/strict";

const base = process.argv[2] || "http://127.0.0.1:3000";
const mode =
  process.argv[3] ??
  (["viralarchitect.com", "www.viralarchitect.com"].includes(new URL(base).hostname) ||
  process.env.VERCEL_ENV === "production"
    ? "production"
    : "preview");
assert.ok(mode === "production" || mode === "preview", "Choose production or preview");
const production = mode === "production";
const response = await fetch(base);
assert.equal(response.status, 200);
const html = await response.text();
const scriptPolicy = response.headers
  .get("content-security-policy")
  ?.split(";")
  .find((item) => item.trim().startsWith("script-src"));
const nonce = scriptPolicy?.match(/'nonce-([^']+)'/)?.[1];
assert.ok(
  nonce && !scriptPolicy.includes("'unsafe-inline'"),
  "Expected a nonce-based script policy",
);
const inlineScripts = [...html.matchAll(/<script\b([^>]*)>/gi)].filter(
  ([, attrs]) => !attrs.includes("src="),
);
assert.ok(
  inlineScripts.length &&
    inlineScripts.every(([, attrs]) => attrs.includes('nonce="' + nonce + '"')),
  "Inline scripts must use the response nonce",
);

assert.match(html, /Nicholas King \| Systems &amp; Reliability Engineer/);
assert.match(html, /<link rel="canonical" href="https:\/\/www\.viralarchitect\.com\/?"/);
verifyRobots(html, response.headers, production);
assert.match(html, /name="twitter:card" content="summary_large_image"/);
assert.match(html, /property="og:image"/);
assert.doesNotMatch(html, /placehold\.co/);
const person = JSON.parse(
  html.match(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/s)[1],
);
assert.equal(person["@type"], "Person");
assert.equal(person.name, "Nicholas King");
assert.equal(person.jobTitle, "Systems & Reliability Engineer");
assert.match(html, /href="https:\/\/github.com\/viralarchitect"/);
assert.match(html, /href="https:\/\/github.com\/Columbia-Cloudworks-LLC"/);
assert.equal((html.match(/<summary/g) || []).length, 21);
assert.match(html, /Read the demo features/);
assert.match(html, /https:\/\/equipqr\.app\/releases/);
assert.match(html, /mailto:viral\.architect@gmail\.com/);
assert.match(html, /availability SLO · EquipQR core workflows/);
assert.match(html, /Data protection &amp; recovery/);
assert.match(html, /Specification-driven compliance with PowerShell/);
const crawl = await Promise.all(
  ["robots.txt", "sitemap.xml"].map(async (route) => {
    const result = await fetch(new URL(route, base));
    assert.equal(result.status, 200);
    assert.match(
      result.headers.get("content-type") || "",
      route === "robots.txt" ? /^text\/plain/ : /xml/,
    );
    return result.text();
  }),
);
verifyCrawlFiles(crawl[0], crawl[1], production);
const og = await fetch(new URL("opengraph-image", base));
assert.equal(og.status, 200);
assert.match(og.headers.get("content-type"), /image\/png/);
const bytes = Buffer.from(await og.arrayBuffer());
assert.equal(bytes.readUInt32BE(16), 1200);
assert.equal(bytes.readUInt32BE(20), 630);
console.log(
  `Verified ${base}: ${production ? "production" : "preview"} indexing, metadata, content, 21 disclosures, robots, sitemap, 1200x630 social image.`,
);
