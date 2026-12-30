// Apple Photos, from iCloud shared albums that anyone with the link can open.
// The browser asks Apple's servers itself, the way Apple's own album page
// does, with no Apple sign-in and no server in between.
//
// Apple doesn't document this, so it may change. Albums made before iOS 27
// don't work: Apple lets only its own site read those.
//
// An album's id is "icloud.<the code in its link>", and a photo's adds
// ".<Apple's name for its record>", enough to ask for a new image link.

import { Missing, Offline } from "./onedrive.js";

const RESOLVER = "https://ckdatabasews.icloud.com";
const DATABASE = "/database/1/com.apple.photos.cloud/production";
const PREFIX = "icloud.";
const PAGE = 200, MAX_PAGES = 400; // two records to a photo

/** Whether an album or a photo comes from here. */
export const isICloud = (id) => id.startsWith(PREFIX);

/** An album's id from the link Photos copies, or the address its page shows. */
export function albumID(link) {
  const code = link.trim().match(/^(?:https:\/\/)?(?:photos|www)\.icloud\.com\/(?:shared\/album\/|photos\/?#\/sc,)([\w-]{10,60})\/?(?:[?#].*)?$/i)?.[1];
  return code ? PREFIX + code : null;
}
/** The address of the album a photo is in. */
export const albumURL = (photoID) => `https://photos.icloud.com/shared/album/${photoID.split(".")[1]}`;
export const isOldLink = (link) => /icloud\.com\/(sharedalbum|photostream)\b/i.test(link);

async function post(url, body) {
  let r;
  // Sent as plain text, so the browser needn't ask permission first.
  try { r = await fetch(url, { method: "POST", body: JSON.stringify(body), signal: AbortSignal.timeout(60e3) }); } catch { throw new Offline(); }
  if (r.ok) return r.json().catch(() => { throw new Offline(); });
  throw r.status === 429 || r.status >= 500 ? new Offline() : new Missing();
}

const opened = new Map(); // album code -> a promise of { title, zone, url }
/** Trades the link's code for Apple's short-lived pass to the album. */
function open(code, again = false) {
  if (again || !opened.has(code)) {
    const opening = resolve(code);
    opened.set(code, opening);
    opening.catch(() => { if (opened.get(code) === opening) opened.delete(code); });
  }
  return opened.get(code);
}
async function resolve(code) {
  const answer = (await post(`${RESOLVER}${DATABASE}/public/records/resolve?remapEnums=true`, { shortGUIDs: [{ value: code }] })).results?.[0];
  const { token, databasePartition } = answer?.anonymousPublicAccess ?? {};
  if (!token || !answer.zoneID) throw new Missing(); // gone, or not open to anyone with the link
  const server = new URL(databasePartition);
  if (server.protocol !== "https:" || !server.hostname.endsWith(".icloud.com")) throw new Missing();
  return {
    title: String(answer.share?.fields?.["cloudkit.title"]?.value || "iCloud album").slice(0, 100),
    zone: answer.zoneID,
    url: (action) => `https://${server.hostname}${DATABASE}/shared/records/${action}?remapEnums=true&publicAccessAuthToken=${encodeURIComponent(token)}`,
  };
}
async function ask(code, action, body) {
  for (let again = false; ; again = true) {
    const { zone, url } = await open(code, again);
    try { return await post(url(action), { ...body, zoneID: zone }); } catch (e) {
      if (again || !(e instanceof Missing)) throw e; // the pass may have run out: once more with a new one
    }
  }
}

export const albumTitle = async (id) => (await open(id.slice(PREFIX.length), true)).title;

/** Reads an album a page at a time, handing `add` each page's photos. */
export async function readAlbum(id, add, stopped) {
  const code = id.slice(PREFIX.length);
  const query = {
    recordType: "CPLAssetAndMasterByAssetDateWithoutHiddenOrDeleted",
    filterBy: [{ fieldName: "direction", comparator: "EQUALS", fieldValue: { value: "ASCENDING", type: "STRING" } }],
  };
  const masters = new Map();
  let waiting = [], continuationMarker;
  for (let n = 0; n < MAX_PAGES && !stopped(); n++) {
    const page = await ask(code, "query", { query, resultsLimit: PAGE, continuationMarker });
    for (const r of page.records ?? []) {
      if (r.recordType === "CPLMaster") masters.set(r.recordName, r);
      else if (r.recordType === "CPLAsset") waiting.push(r);
    }
    // A photo's two records can come on different pages.
    const masterOf = (asset) => masters.get(asset.fields?.masterRef?.value?.recordName);
    add(waiting.filter(masterOf).map((asset) => photo(id, asset, masterOf(asset))).filter(Boolean));
    waiting = waiting.filter((asset) => !masterOf(asset));
    continuationMarker = page.continuationMarker;
    if (!continuationMarker || !page.records?.length) return;
  }
}

const value = (record, name) => record.fields?.[name]?.value;

/** The copies of a picture every browser can show, smallest first. */
function copies(record) {
  return Object.keys(record.fields ?? {}).flatMap((field) => {
    const size = field.match(/^res(.+)Res$/)?.[1];
    const name = size && { "public.jpeg": "photo.jpg", "public.png": "photo.png" }[value(record, `res${size}FileType`)];
    const url = name && value(record, field)?.downloadURL?.replace("${f}", name);
    if (!url || !/^https:\/\/[\w.-]+\.icloud-content\.com[/:]/.test(url)) return [];
    return [{ url, w: value(record, `res${size}Width`) ?? 0, h: value(record, `res${size}Height`) ?? 0 }];
  }).sort((a, b) => Math.max(a.w, a.h) - Math.max(b.w, b.h));
}

/** What's kept of a photo, or null for videos and photos too small for a screen. */
export function photo(id, asset, master) {
  if (value(asset, "duration") || /movie|mpeg|video/.test(value(master, "resOriginalFileType"))) return null;
  // An edited photo has its own copies; the master is the one before the edit.
  const record = copies(asset).length ? asset : master;
  const largest = copies(record).at(-1);
  if (!largest || (largest.w && Math.max(largest.w, largest.h) < 1000)) return null;
  const p = { id: `${id}.${record.recordName}`, w: largest.w, h: largest.h };
  const taken = value(asset, "assetDate");
  if (Number.isFinite(taken)) p.t = taken / 1000;
  Object.assign(p, place(value(asset, "locationEnc")));
  const about = text(value(asset, "captionEnc"));
  if (about) p.about = about.slice(0, 400);
  return p;
}
/** Apple calls these encrypted, but in an album open to anyone they're base64. */
const bytes = (encoded) => Uint8Array.from(atob(encoded ?? ""), (c) => c.charCodeAt(0));
function text(encoded) {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes(encoded)).trim(); } catch { return ""; }
}
/** { lat, lng } from Apple's binary property list, a small dictionary of
 *  numbers, or {}. Its last 32 bytes say where everything is. */
function place(encoded) {
  try {
    const b = bytes(encoded), view = new DataView(b.buffer), end = b.length - 32, found = {};
    const int = (at, size) => b.subarray(at, at + size).reduce((n, x) => n * 256 + x, 0);
    const where = (object) => int(int(end + 24, 8) + object * b[end + 6], b[end + 6]);
    const size = b[end + 7], dictionary = where(int(end + 16, 8)), count = b[dictionary] & 15;
    for (let i = 0; i < count; i++) {
      const key = where(int(dictionary + 1 + i * size, size)), number = where(int(dictionary + 1 + (count + i) * size, size));
      if (b[number] === 0x23) found[String.fromCharCode(...b.subarray(key + 1, key + 1 + (b[key] & 15)))] = view.getFloat64(number + 1);
    }
    const { lat, lon: lng } = found;
    return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng) ? { lat, lng } : {};
  } catch { return {}; }
}

/** A link to a copy at least `size` pixels on its longest side, or the
 *  largest there is. Links work for some minutes. */
export async function imageURL(photoID, size) {
  const [, code, recordName] = photoID.match(/^icloud\.([\w-]+)\.(.+)$/) ?? [];
  if (!code) throw new Missing();
  const [record] = (await ask(code, "lookup", { records: [{ recordName }] })).records ?? [];
  const all = copies(record ?? {});
  const fit = all.find((c) => Math.max(c.w, c.h) >= size) ?? all.at(-1);
  if (!fit) throw new Missing();
  return fit.url;
}
