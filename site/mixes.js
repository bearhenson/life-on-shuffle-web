// Choosing what plays: the same mixes as the Mac app (Sources/App/Mix.swift)
// and the same fair shares (Feed.swift). Plain functions with no page or
// network in them, so tests/mixes.test.mjs can check them.
//
// A photo here is what OneDrive's list keeps: { id, w, h, t (seconds since
// 1970), lat, lng, name, web }. A source is a list of photos: an album, a
// folder, the Camera Roll or ♥ Favorites.

export const CAMERA_ROLL = { id: "special:cameraroll", title: "Camera Roll" };

export const MIXES = [
  ["albums", "Albums I choose", "pick as many as you like, shuffled together"],
  ["shuffle", "Life on Shuffle", "a bit of everything below, mixed"],
  ["week", "This week, years ago", "taken within 3 days of today's date, in earlier years"],
  ["best", "The best ones", "your ♥ Favorites, and the albums you chose"],
  ["lately", "Lately", "the last 3 months"],
  ["longago", "Long ago", "more than 5 years ago"],
  ["away", "Away from home", "trips: over 100 km from where most of your photos were taken"],
];
const BLENDED = ["week", "best", "lately", "longago", "away"];
const DAY = 86400;

export function mixTitle(mix) { return MIXES.find(([id]) => id === mix)?.[1] ?? ""; }

/** What a choice plays: [{ source, mix }], where mix is null for a whole album. */
export function parts(mix, albums, favorites) {
  if (mix === "albums") return albums.map((source) => ({ source, mix: null }));
  if (mix === "shuffle") return BLENDED.flatMap((m) => parts(m, albums, favorites));
  const base = mix === "best" ? [favorites, ...albums]
    : [CAMERA_ROLL, ...albums.filter((a) => a.id !== CAMERA_ROLL.id)];
  return base.map((source) => ({ source, mix }));
}

/** Whether a photo belongs in a mix. `home` is only needed for "away". */
export function matches(mix, photo, home, now = new Date()) {
  switch (mix) {
    case "week": return photo.t != null && isThisWeekInEarlierYear(new Date(photo.t * 1000), now);
    case "lately": return photo.t != null && photo.t >= now / 1000 - 90 * DAY;
    case "longago": return photo.t != null && photo.t <= new Date(now).setFullYear(now.getFullYear() - 5) / 1000;
    case "away": return photo.lat != null && !!home && kilometres(photo.lat, photo.lng, ...home) > 100;
    default: return true;
  }
}

/** Within 3 days of today's month and day, in an earlier year (December 30
 *  counts for January 2). */
export function isThisWeekInEarlierYear(date, now = new Date()) {
  const year = date.getFullYear();
  if (year >= now.getFullYear()) return false;
  return [year - 1, year, year + 1].some((y) => {
    const from = new Date(y, now.getMonth(), now.getDate() - 3), to = new Date(y, now.getMonth(), now.getDate() + 4);
    return date >= from && date < to;
  });
}

export function kilometres(lat1, lng1, lat2, lng2) {
  const r = Math.PI / 180;
  const a = Math.sin((lat2 - lat1) * r / 2) ** 2
    + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin((lng2 - lng1) * r / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Home: the middle of the area (about 50 km across) where most photos were
 *  taken, or null with fewer than 20 places to go on. */
export function homeOf(photos) {
  const cells = new Map();
  let places = 0;
  for (const p of photos) {
    if (p.lat == null) continue;
    places++;
    const key = `${Math.round(p.lat * 2)},${Math.round(p.lng * 2)}`;
    const c = cells.get(key) ?? { n: 0, lat: 0, lng: 0 };
    c.n++; c.lat += p.lat; c.lng += p.lng;
    cells.set(key, c);
  }
  if (places < 20) return null;
  const busiest = [...cells.values()].reduce((a, b) => (b.n > a.n ? b : a));
  return [busiest.lat / busiest.n, busiest.lng / busiest.n];
}

/** Each part's share of the photos: by the square root of its size, so a big
 *  album comes up more often than a small one but doesn't drown it, and each
 *  mix in Life on Shuffle takes an equal share. */
export function shares(ready) {
  const totals = {};
  for (const r of ready) totals[r.mix] = (totals[r.mix] ?? 0) + Math.sqrt(r.photos.length);
  const groups = Object.keys(totals).length;
  return ready.map((r) => Math.sqrt(r.photos.length) / totals[r.mix] / groups);
}

/** Deals the photos: random, and none again until the rest of its album has
 *  had a turn. `listOf(id)` gives a source's photos so far. */
export class Feed {
  constructor({ listOf, isHidden = () => false, seen = [], random = Math.random }) {
    Object.assign(this, { listOf, isHidden, random });
    this.seen = new Set(seen); // oldest first
    this.kept = new Map();
  }

  /** The part's photos, worked out again only when its list or the day changes. */
  photosIn({ source, mix }, now = new Date()) {
    const list = this.listOf(source.id);
    if (!mix || mix === "best") return list;
    const key = `${mix} ${source.id}`, stamp = `${list.length} ${now.toDateString()}`;
    let k = this.kept.get(key);
    if (k?.stamp !== stamp || k.list !== list) {
      const home = mix === "away" ? homeOf(list) : null;
      k = { stamp, list, photos: list.filter((p) => matches(mix, p, home, now)) };
      this.kept.set(key, k);
    }
    return k.photos;
  }

  /** The next { photo, source, mix }, or null when nothing's there (yet). */
  next(choice) {
    let ready = choice.map((c) => ({ ...c, photos: this.photosIn(c) })).filter((c) => c.photos.length);
    while (ready.length) {
      const share = shares(ready);
      let roll = this.random() * share.reduce((a, b) => a + b, 0), i = 0;
      while (i < ready.length - 1 && (roll -= share[i]) >= 0) i++;
      const photo = this.pick(ready[i].photos);
      if (photo) {
        this.seen.delete(photo.id);
        this.seen.add(photo.id);
        if (this.seen.size > 5000) this.seen.delete(this.seen.values().next().value);
        return { photo, source: ready[i].source, mix: ready[i].mix };
      }
      ready = ready.filter((_, j) => j !== i); // everything in it is hidden
    }
    return null;
  }

  pick(photos) {
    const any = (list) => list[Math.floor(this.random() * list.length)];
    for (let tries = 0; tries < 30; tries++) {
      const p = any(photos);
      if (!this.seen.has(p.id) && !this.isHidden(p.id)) return p;
    }
    const left = photos.filter((p) => !this.isHidden(p.id));
    const fresh = left.filter((p) => !this.seen.has(p.id));
    if (fresh.length) return any(fresh);
    // All shown: start again, from the half that was shown longest ago.
    const order = new Map([...this.seen].map((id, i) => [id, i]));
    left.sort((a, b) => order.get(a.id) - order.get(b.id));
    return any(left.slice(0, Math.ceil(left.length / 2)));
  }
}
