import assert from "node:assert/strict";
import { EQUIPMENT_ICONS } from "../components/equipqr/equipment.ts";
const base = process.argv[2] || "http://127.0.0.1:3003";
const page = await fetch(base);
assert.equal(page.status, 200);
const html = await page.text();
assert.match(html, /EquipQR product demonstration/);
assert.match(html, /equipqr-stage/);
assert.equal((html.match(/<h1[ >]/g) || []).length, 1);
assert.doesNotMatch(html, /Get Started Free/);
const assets = ["/equipqr/static-composite.svg", ...EQUIPMENT_ICONS];
assert.equal(new Set(assets).size, 13);
for (const file of assets) {
  const r = await fetch(new URL(file, base));
  assert.equal(r.status, 200, file);
  assert.match(r.headers.get("content-type") ?? "", /image\/svg\+xml/);
  assert.match(await r.text(), /<svg[\s>]/i, file);
}
console.log(
  "Verified model markup, preserved hero, and all " + assets.length + " SVG assets at " + base,
);
