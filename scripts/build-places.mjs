// Makes site/data: the place names, map and time zones the page carries with
// it, so a photo's position never has to be sent anywhere. Rarely run again:
//   mkdir /tmp/places && cd /tmp/places
//   npm install all-the-cities@3.1.0 world-atlas@2.0.2 us-atlas@3.0.1 tz-lookup@6.1.25
//   node <this repo>/scripts/build-places.mjs /tmp/places
// Sources: GeoNames (CC BY 4.0), Natural Earth and the US Census (public
// domain), timezone-boundary-builder through tz-lookup (CC0).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const from = createRequire(path.join(path.resolve(process.argv[2] ?? "."), "x.js"));
const out = new URL("../site/data/", import.meta.url);
const json = (name) => JSON.parse(fs.readFileSync(from.resolve(name), "utf8"));

// Towns: "name|state (US and Canada)|population in hundreds|lat|lng", in hundredths of a degree,
// grouped by country ("=FR"). Smaller ones where towns are far apart.
const PROVINCES = { "01": "AB", "02": "BC", "03": "MB", "04": "NB", "05": "NL", "07": "NS", "08": "ON", "09": "PE", 10: "QC", 11: "SK", 12: "YT", 13: "NT", 14: "NU" };
const sparse = new Set(["US", "CA", "AU", "NZ", "IS", "NO", "SE", "FI"]);
const seen = new Set(), countries = {};
for (const c of from("all-the-cities")) {
  if (["PPLX", "PPLQ", "PPLH", "PPLW", "PPLCH"].includes(c.featureCode)) continue; // parts of cities, and places that are gone
  const capital = c.featureCode === "PPLC";
  if (!capital && c.population < (sparse.has(c.country) ? 1000 : 5000)) continue;
  const [lng, lat] = c.loc.coordinates.map((v) => Math.round(v * 100));
  const state = c.country === "US" ? c.adminCode : c.country === "CA" ? PROVINCES[c.adminCode] ?? "" : "";
  const line = [c.name.replace(/[|\n]/g, " "), state, Math.max(1, Math.round(c.population / 100)), lat, lng].join("|");
  const key = `${c.country} ${c.name} ${lat} ${lng}`;
  if (seen.has(key)) continue;
  seen.add(key);
  (countries[c.country] ??= []).push(line);
}
fs.writeFileSync(new URL("towns.txt", out), Object.keys(countries).sort().map((cc) => `=${cc}\n${countries[cc].join("\n")}`).join("\n"));

// The map: land outlines to fill, and borders to draw, each a list of points
// in 25ths of a degree: x, y, then the steps to each next point.
const STEP = 25;
function arcsOf(t) {
  const { scale: [kx, ky], translate: [dx, dy] } = t.transform;
  return t.arcs.map((arc) => { let x = 0, y = 0; return arc.map(([a, b]) => { x += a; y += b; return [x * kx + dx, y * ky + dy]; }); });
}
function pack(points) {
  const line = [];
  let px = null, py = null;
  for (const [lng, lat] of points) {
    const x = Math.round(lng * STEP), y = Math.round(lat * STEP);
    if (px === null) line.push(x, y); else if (x !== px || y !== py) line.push(x - px, y - py); else continue;
    px = x; py = y;
  }
  return line;
}
function rings(t, object) {
  const arcs = arcsOf(t), found = [];
  const walk = (o) => {
    if (o.geometries) return o.geometries.forEach(walk);
    const polygons = o.type === "Polygon" ? [o.arcs] : o.type === "MultiPolygon" ? o.arcs : [];
    for (const polygon of polygons) for (const ring of polygon) {
      const line = pack(ring.flatMap((i) => (i < 0 ? [...arcs[~i]].reverse() : arcs[i])));
      if (line.length > 6) found.push(line);
    }
  };
  walk(object);
  return found;
}
/** Lines with a different place on each side: borders, not coasts. */
function borders(t, object) {
  const arcs = arcsOf(t), sides = new Map();
  object.geometries.forEach((g, i) => (g.arcs ?? []).flat(Infinity).forEach((a) => { const k = a < 0 ? ~a : a; sides.set(k, (sides.get(k) ?? new Set()).add(i)); }));
  return [...sides].filter(([, s]) => s.size > 1).map(([k]) => pack(arcs[k])).filter((l) => l.length > 2);
}
const land = json("world-atlas/land-50m.json"), nations = json("world-atlas/countries-50m.json"), us = json("us-atlas/states-10m.json");
fs.writeFileSync(new URL("map.json", out), JSON.stringify({
  step: STEP, land: rings(land, land.objects.land), borders: borders(nations, nations.objects.countries), states: borders(us, us.objects.states),
}));

fs.writeFileSync(new URL("timezones.js", out),
  `// tz-lookup 6.1.25, CC0 (public domain): github.com/darkskyapp/tz-lookup\n${fs.readFileSync(from.resolve("tz-lookup"), "utf8").trim()}\nexport default tzlookup;\n`);
