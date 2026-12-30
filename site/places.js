// Where a photo was taken: the nearest town, a small map and the local time
// there. It's all worked out here, from files that come with the page
// (site/data, made by scripts/build-places.mjs), so a photo's position is
// never sent anywhere.

import { kilometres } from "./mixes.js";

let tzlookup = null, map = null;
const cells = new Map(); // one-degree squares: "lat,lng" -> towns
const countryNames = new Intl.DisplayNames(undefined, { type: "region" });

const STATES = Object.fromEntries("AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC District of Columbia|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming|AB Alberta|BC British Columbia|MB Manitoba|NB New Brunswick|NL Newfoundland and Labrador|NS Nova Scotia|ON Ontario|PE Prince Edward Island|QC Quebec|SK Saskatchewan|YT Yukon|NT Northwest Territories|NU Nunavut"
  .split("|").map((s) => [s.slice(0, 2), s.slice(3)]));

export function readTowns(text) {
  let country = "";
  for (const line of text.split("\n")) {
    if (line[0] === "=") { country = line.slice(1); continue; }
    const [name, state, people, lat, lng] = line.split("|");
    const town = { name, state, country, reach: Math.sqrt(people * 100) * 0.008, lat: lat / 100, lng: lng / 100 };
    const key = `${Math.floor(town.lat)},${Math.floor(town.lng)}`;
    if (cells.has(key)) cells.get(key).push(town); else cells.set(key, [town]);
  }
}

let loading = null;
/** Reads the files once. Resolves to false when they can't be had. */
export function loadPlaces() {
  return loading ??= Promise.all([
    fetch("data/towns.txt").then((r) => { if (!r.ok) throw 0; return r.text(); }).then(readTowns),
    fetch("data/map.json").then((r) => { if (!r.ok) throw 0; return r.json(); }).then((m) => { map = unpack(m); }),
    import("./data/timezones.js").then((m) => { tzlookup = m.default; }),
  ]).then(() => true, () => { loading = null; return false; });
}

/** The town a photo was taken in or near: { name, words }, or null at sea and
 *  far from anywhere. `words` is what a search can match. */
export function placeOf(lat, lng) {
  let best = null, score = Infinity;
  const wide = Math.min(6, Math.ceil(1 / Math.max(0.17, Math.cos(lat * Math.PI / 180))));
  for (let y = Math.floor(lat) - 1; y <= Math.floor(lat) + 1; y++) {
    for (let x = Math.floor(lng) - wide; x <= Math.floor(lng) + wide; x++) {
      for (const t of cells.get(`${y},${((x + 540) % 360) - 180}`) ?? []) {
        // A big city reaches further than the suburb beside it.
        const km = kilometres(lat, lng, t.lat, t.lng) - t.reach;
        if (km < score) { score = km; best = t; }
      }
    }
  }
  if (!best || score > 80) return null;
  let country = best.country;
  try { country = countryNames.of(best.country); } catch { /* an unusual code */ }
  const name = `${score > 6 ? "Near " : ""}${best.name}, ${best.country === "US" && best.state ? best.state : best.state ? `${best.state}, ${country}` : country}`;
  return { name, words: [best.name, STATES[best.state] ?? "", country, best.country === "US" ? "USA" : ""].join(" ") };
}

/** "3:12 PM there · 6 hours ahead", or "" when it isn't known. */
export function timeThere(lat, lng, now = new Date()) {
  if (!tzlookup) return "";
  try {
    const zone = tzlookup(lat, lng);
    const there = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", timeZone: zone });
    const wall = (timeZone) => new Date(now.toLocaleString("en-US", { timeZone }));
    const ahead = Math.round((wall(zone) - wall(undefined)) / 900000) / 4; // hours, to the quarter
    if (!ahead) return `${there} there · same time as here`;
    const n = Math.abs(ahead), whole = Math.floor(n), part = { 0: "", 0.25: "¼", 0.5: "½", 0.75: "¾" }[n - whole];
    return `${there} there · ${whole || ""}${part} ${n <= 1 ? "hour" : "hours"} ${ahead > 0 ? "ahead" : "behind"}`;
  } catch { return ""; }
}

// --- The map ----------------------------------------------------------------

function unpack({ step, land, borders, states }) {
  const lines = (list) => list.map((line) => {
    const points = new Float32Array(line.length);
    let x = 0, y = 0, west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
    for (let i = 0; i < line.length; i += 2) {
      x += line[i]; y += line[i + 1];
      const lng = points[i] = x / step, lat = points[i + 1] = y / step;
      west = Math.min(west, lng); east = Math.max(east, lng); south = Math.min(south, lat); north = Math.max(north, lat);
    }
    return { points, west, east, south, north };
  });
  return { land: lines(land), borders: lines(borders), states: lines(states) };
}

const mercator = (lat) => Math.log(Math.tan(Math.PI / 4 + Math.max(-85, Math.min(85, lat)) * Math.PI / 360)) * 180 / Math.PI;

/** Draws the part of the world around a place. False when there's no map. */
export function drawMap(canvas, lat, lng, width, height) {
  if (!map) return false;
  const sharp = Math.min(devicePixelRatio || 1, 3), PER_DEGREE = 7;
  canvas.width = Math.round(width * sharp);
  canvas.height = Math.round(height * sharp);
  const c = canvas.getContext("2d");
  c.scale(sharp, sharp);
  c.fillStyle = "#a9cfe0";
  c.fillRect(0, 0, width, height);
  const top = mercator(lat), w = width / PER_DEGREE / 2 + 1, h = height / PER_DEGREE / 2 + 1;
  const trace = (lines, close) => {
    c.beginPath();
    for (const l of lines) for (const turn of [-360, 0, 360]) { // across the date line, too
      if (l.east + turn < lng - w || l.west + turn > lng + w || mercator(l.north) < top - h || mercator(l.south) > top + h) continue;
      for (let i = 0; i < l.points.length; i += 2) {
        const x = (l.points[i] + turn - lng) * PER_DEGREE + width / 2, y = (top - mercator(l.points[i + 1])) * PER_DEGREE + height / 2;
        if (i) c.lineTo(x, y); else c.moveTo(x, y);
      }
      if (close) c.closePath();
    }
  };
  trace(map.land, true);
  c.fillStyle = "#f1ecdd";
  c.fill("evenodd");
  c.strokeStyle = "#7d9aa6"; c.lineWidth = 0.6; c.stroke();
  trace(map.states, false);
  c.strokeStyle = "#cfc6b2"; c.stroke();
  trace(map.borders, false);
  c.strokeStyle = "#a08f78"; c.lineWidth = 0.9; c.stroke();
  return true;
}
