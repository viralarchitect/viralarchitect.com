import assert from "node:assert/strict";

export function verifyRobots(html, headers, production) {
  const tags = html.match(/<meta\b[^>]*\bname=["']robots["'][^>]*>/gi) || [];
  assert.equal(tags.length, 1, "Homepage must emit exactly one robots meta tag");
  const policy = tags[0].match(/\bcontent=["']([^"']*)["']/i)?.[1];
  assert.equal(policy, production ? "index, follow" : "noindex, nofollow");
  if (production) {
    assert.doesNotMatch(
      html,
      /\bnoindex\b|\bnofollow\b/i,
      "Production HTML contains restrictive indexing directives",
    );
    assert.doesNotMatch(headers.get("x-robots-tag") || "", /noindex|nofollow|none/i);
  }
}

export function verifyCrawlFiles(robots, sitemap, production) {
  const entries = robots
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const rules = production
    ? [
        "User-Agent: *",
        "Allow: /",
        "Disallow: /api/",
        "Sitemap: https://www.viralarchitect.com/sitemap.xml",
      ]
    : ["User-Agent: *", "Disallow: /"];
  assert.deepEqual(entries, rules, "Unexpected robots directives");
  const xml = sitemap
    .replace(/^<\?xml[^>]*\?>/, "")
    .replace(/>\s+</g, "><")
    .trim();
  const root = '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';
  assert.equal(
    xml,
    root +
      (production ? "<url><loc>https://www.viralarchitect.com/</loc></url>" : "") +
      "</urlset>",
    "Unexpected sitemap entries",
  );
}
