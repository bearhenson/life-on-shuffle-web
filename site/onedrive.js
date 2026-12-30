// OneDrive, read only, straight from this browser to Microsoft Graph.
//
// Signing in goes to Microsoft's own page and comes back with a one-time code
// (the "authorization code flow with PKCE" for single-page apps), so this page
// never sees a password and there's no server in between. The sign-in is kept
// in this browser. Microsoft ends a web page's sign-in after 24 hours; then
// the page asks again by itself (prompt=none), which needs no typing while
// the browser is still signed in to Microsoft.
//
// Each album's or folder's photo list (names, dates and places; no images) is
// read once a day and kept in this browser (IndexedDB). Images are
// screen-sized copies OneDrive makes, and are never stored by this page.

import * as ICloud from "./icloud.js"; // shared albums, kept in the same lists

const AUTHORITY = "https://login.microsoftonline.com/consumers/oauth2/v2.0";
const GRAPH = "https://graph.microsoft.com/v1.0";
const SCOPES = "Files.Read offline_access openid profile";
const STORE = "life-on-shuffle-web";
const TOKEN = STORE + "-signin";    // { refresh, name, user }
const PENDING = STORE + "-pending"; // the sign-in under way
const DAY = 86400e3;
const LIST_VERSION = 2; // goes up when more is kept of each photo
const MAX_REQUESTS = 400, MAX_PHOTOS = 50000;

export class SignedOut extends Error {}
export class Offline extends Error {}
export class Missing extends Error {}

const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
let signin = read(TOKEN);
let clientID = "";
let access = null, accessUntil = 0, renewing = null;
let run = 0; // goes up on signing out, so reading in progress stops

export const setClientID = (id) => { clientID = id; };
export const isSignedIn = () => !!signin;
export const accountName = () => signin?.name ?? "";

// --- Signing in -------------------------------------------------------------

const redirectURI = () => location.origin + location.pathname.replace(/index\.html$/, "");
const base64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)))
  .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const randomText = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

/** Leaves for Microsoft's sign-in page. `quiet` comes straight back, signed in
 *  if the browser still is, or with nothing changed. */
export async function signIn({ quiet = false } = {}) {
  const verifier = randomText(), state = randomText();
  const challenge = base64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  localStorage.setItem(PENDING, JSON.stringify({ verifier, state, quiet }));
  const q = new URLSearchParams({
    client_id: clientID, response_type: "code", response_mode: "query", redirect_uri: redirectURI(),
    scope: SCOPES, state, code_challenge: challenge, code_challenge_method: "S256",
    prompt: quiet ? "none" : "select_account",
  });
  if (quiet && signin?.user) q.set("login_hint", signin.user);
  location.assign(`${AUTHORITY}/authorize?${q}`);
}

/** Back from Microsoft's page: finishes signing in. Returns null when this
 *  isn't such a visit, otherwise { ok, quiet, message }. */
export async function finishSignIn() {
  const q = new URLSearchParams(location.search);
  if (!q.has("state") || !(q.has("code") || q.has("error"))) return null;
  history.replaceState(null, "", redirectURI()); // the code out of the address bar
  const pending = read(PENDING);
  localStorage.removeItem(PENDING);
  if (!pending || pending.state !== q.get("state")) return { ok: false, message: "That sign-in had gone stale. Please try again." };
  const { quiet, verifier } = pending;
  if (q.has("error")) {
    return { ok: false, quiet, message: q.get("error") === "access_denied" ? "Sign-in was cancelled." : "Microsoft couldn’t sign you in. Please try again." };
  }
  try {
    const answer = await tokenRequest({
      grant_type: "authorization_code", code: q.get("code"), redirect_uri: redirectURI(), code_verifier: verifier,
    });
    const before = signin?.user;
    keep(answer);
    if (before && before !== signin.user) await clearLists(); // another account's photos
    return { ok: true, quiet };
  } catch (e) {
    return { ok: false, quiet, message: e instanceof Offline ? "Couldn’t reach Microsoft. Check your connection and try again." : "Microsoft couldn’t finish signing you in. Please try again." };
  }
}

export async function signOut() {
  run++;
  signin = access = null;
  accessUntil = 0;
  localStorage.removeItem(TOKEN);
  await clearLists();
}

async function tokenRequest(fields) {
  let r;
  try {
    r = await fetch(`${AUTHORITY}/token`, { method: "POST", signal: AbortSignal.timeout(30e3), body: new URLSearchParams({ client_id: clientID, scope: SCOPES, ...fields }) });
  } catch { throw new Offline(); }
  const answer = await r.json().catch(() => ({}));
  if (r.ok && answer.access_token) return answer;
  if (r.status >= 500 || r.status === 429) throw new Offline();
  throw new SignedOut(answer.error);
}

function keep(answer) {
  access = answer.access_token;
  accessUntil = Date.now() + (answer.expires_in ?? 3600) * 1000;
  let who = {};
  try {
    const part = answer.id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    who = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), (c) => c.charCodeAt(0))));
  } catch { /* no name to show */ }
  signin = {
    refresh: answer.refresh_token ?? signin?.refresh,
    name: who.name || who.preferred_username || signin?.name || "",
    user: who.preferred_username || signin?.user || "",
  };
  localStorage.setItem(TOKEN, JSON.stringify(signin));
}

/** A current access token, renewed when needed (once, however many ask). */
async function token() {
  if (access && accessUntil - Date.now() > 120e3) return access;
  if (!signin?.refresh) throw new SignedOut();
  const mine = run;
  renewing ??= tokenRequest({ grant_type: "refresh_token", refresh_token: signin.refresh })
    .then((answer) => { if (mine === run) keep(answer); })
    .finally(() => { renewing = null; });
  await renewing;
  if (!access) throw new SignedOut();
  return access;
}

// --- Requests ---------------------------------------------------------------

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** A Graph request, as JSON. The sign-in only ever goes to Graph itself. */
async function get(path) {
  const url = path.startsWith("https://") ? path : GRAPH + path;
  if (!url.startsWith(GRAPH + "/")) throw new Missing();
  for (let attempt = 0; ; attempt++) {
    const bearer = await token();
    let r;
    try { r = await fetch(url, { headers: { Authorization: `Bearer ${bearer}` }, signal: AbortSignal.timeout(30e3) }); } catch { throw new Offline(); }
    if (r.ok) return r.json();
    if (r.status === 401 && attempt === 0) { access = null; continue; }
    if (r.status === 401) throw new SignedOut();
    if (r.status === 429 || r.status >= 500) {
      throw Object.assign(new Offline(), { after: Number(r.headers.get("Retry-After")) || 0 });
    }
    throw new Missing(); // gone, or not one we may read
  }
}

/** The path of an album's or folder's contents. */
function contents(id) {
  return id.startsWith("special:") ? `/me/drive/special/${id.slice(8)}/children`
    : `/me/drive/items/${encodeURIComponent(id)}/children`;
}

/** Every page of a listing. */
async function all(path) {
  const items = [];
  for (let next = path, n = 0; next && n < 20; n++) {
    const page = await get(next);
    items.push(...(page.value ?? []));
    next = page["@odata.nextLink"];
  }
  return items;
}

// --- Albums and folders to choose from --------------------------------------

// Where the Mac app puts the iCloud albums it copies: a folder for each album.
const FROM_MAC = "/me/drive/root:/Apps/Life%20on%20Shuffle/Albums:/children";
const byTitle = (a, b) => a.title.localeCompare(b.title, undefined, { numeric: true });

/** The albums to choose from, [{ id, title, count }]: those the Mac app
 *  copied, then OneDrive's own. Not filtered to those marked as albums, since
 *  OneDrive doesn't always mark them. */
export async function albums() {
  const none = (e) => { if (e instanceof Missing) return []; throw e; };
  const [mac, own] = await Promise.all([
    foldersAt(FROM_MAC).catch(none),
    all("/me/drive/bundles?$top=200").catch(none),
  ]);
  return [...mac, ...own
    .map((b) => ({ id: b.id, title: b.name, count: b.bundle?.childCount }))
    .filter((a) => a.id && a.title).sort(byTitle)];
}

/** The folders inside a folder ("" = the top of OneDrive). */
export const folders = (id = "") => foldersAt(id ? contents(id) : "/me/drive/root/children");
async function foldersAt(path) {
  return (await all(`${path}?$top=200&$select=id,name,folder`))
    .filter((f) => f.folder)
    .map((f) => ({ id: f.id, title: f.name, count: f.folder.childCount }))
    .sort(byTitle);
}

// --- Photo lists ------------------------------------------------------------

const lists = new Map(); // id -> { photos, state: "reading" | "done" | "failed", error, built }

/** What's known of a list so far; photos are added while it's being read. */
export const listOf = (id) => lists.get(id)?.photos ?? [];
export const listState = (id) => lists.get(id);
/** Every photo in the lists read so far, once each. */
export function knownPhotos() {
  const found = new Map();
  for (const { photos } of lists.values()) for (const p of photos) if (!found.has(p.id)) found.set(p.id, p);
  return [...found.values()];
}
/** Changes whenever the lists do. */
export const listsStamp = () => [...lists].map(([id, l]) => `${id} ${l.photos.length} ${l.built}`).join("|");

/** Reads a source's list unless it's in hand and less than a day old. Calls
 *  `changed` when photos arrive and when it's finished. */
export async function loadList(id, changed = () => {}) {
  const known = lists.get(id);
  if (known?.state === "reading" || (known && Date.now() - known.built < DAY)) return;
  // While a new list is read, the old one keeps playing.
  const list = { photos: known?.photos ?? [], state: "reading", error: null, built: 0 };
  lists.set(id, list);
  const mine = run;
  const saved = known ? null : await savedList(id);
  if (mine !== run) return;
  if (saved) {
    list.photos = saved.photos;
    changed();
    if (saved.version === LIST_VERSION && Date.now() - saved.built < DAY) { list.state = "done"; list.built = saved.built; return changed(); }
  }
  await build(id, list, changed, () => mine !== run);
}

/** Reads a folder and its subfolders, three requests at a time, in random
 *  order, so the first photos come from all over a big one. */
async function build(id, list, changed, stopped) {
  const select = "$top=200&$select=id,name,description,file,image,photo,location,webUrl,fileSystemInfo,folder";
  // Each request remembers the subfolder it's for ("" = the top).
  let pending = [[`${contents(id)}?${select}`, ""]], requests = 0, failures = 0;
  const found = [], ids = new Set();
  const replacing = list.photos.length > 0;
  if (!replacing) list.photos = found;
  if (ICloud.isICloud(id)) {
    pending = [];
    const add = (photos) => {
      for (const p of photos) if (!ids.has(p.id)) { ids.add(p.id); found.push(p); }
      if (!replacing) changed();
    };
    // An album that's gone or no longer shared is empty, like a folder that's gone.
    try { await ICloud.readAlbum(id, add, stopped); } catch (e) { if (!(e instanceof Missing)) list.error = e; }
    if (stopped()) return;
  }
  while (pending.length && requests < MAX_REQUESTS && found.length < MAX_PHOTOS && !list.error) {
    const batch = [];
    while (batch.length < 3 && pending.length) batch.push(pending.splice(Math.floor(Math.random() * pending.length), 1)[0]);
    requests += batch.length;
    let pause = 0;
    await Promise.all(batch.map(async ([path, folder]) => {
      let page;
      try { page = await get(path); } catch (e) {
        if (e instanceof Missing) return; // a folder that's gone: skip it
        if (e instanceof SignedOut || ++failures > (found.length ? 8 : 2)) { list.error = e; return; }
        pending.push([path, folder]);
        pause = Math.max(pause, e.after ?? 0, Math.min(30, 2 * failures));
        return;
      }
      for (const item of page.value ?? []) {
        if (item.folder) pending.push([`${contents(item.id)}?${select}`, item.name]);
        else {
          const p = photo(item, folder);
          if (p && !ids.has(p.id)) { ids.add(p.id); found.push(p); }
        }
      }
      if (page["@odata.nextLink"]) pending.push([page["@odata.nextLink"], folder]);
    }));
    if (stopped()) return;
    if (!replacing) changed();
    if (pause) await wait(pause * 1000);
    if (stopped()) return;
  }
  if (!list.error || !replacing) list.photos = found;
  list.state = list.error && !list.photos.length ? "failed" : "done";
  // One that couldn't be finished is read again in an hour, or in a minute
  // when it has nothing.
  list.built = Date.now() - (!list.error ? 0 : DAY - (list.photos.length ? 3600e3 : 60e3));
  if (!list.error) await saveList(id, { photos: list.photos, built: list.built, version: LIST_VERSION });
  changed();
}

/** Lists that failed are tried again straight away. */
export function forgetFailures() {
  for (const [id, l] of lists) if (l.state === "failed") lists.delete(id);
}

/** What's kept of a photo, or null for videos, other files and photos too
 *  small for a screen. */
export function photo(item, folder = "") {
  const type = item.file?.mimeType ?? "";
  if (!item.file || type.startsWith("video/") || !(type.startsWith("image/") || item.image || item.photo)) return null;
  const w = item.image?.width ?? 0, h = item.image?.height ?? 0;
  if (w && h && Math.max(w, h) < 1000) return null;
  const p = { id: item.id, w, h, name: item.name };
  const taken = Date.parse(item.photo?.takenDateTime ?? item.fileSystemInfo?.createdDateTime ?? "");
  if (!Number.isNaN(taken)) p.t = taken / 1000;
  const { latitude: lat, longitude: lng } = item.location ?? {};
  if (typeof lat === "number" && typeof lng === "number" && (lat || lng)) Object.assign(p, { lat, lng });
  if (item.webUrl?.startsWith("https://")) p.web = item.webUrl;
  if (folder) p.in = folder;
  if (item.description?.trim()) p.about = item.description.trim().slice(0, 400);
  const shot = camera(item.photo ?? {});
  if (shot) p.camera = shot;
  return p;
}

/** "Apple iPhone 12 · f/1.6 · 1/120 s · ISO 50", as much as is known. */
function camera({ cameraMake: make = "", cameraModel: model = "", fNumber: f, exposureNumerator: n, exposureDenominator: d, iso, focalLength }) {
  const brand = make?.trim() ?? "", name = model?.trim() ?? "";
  const seconds = n > 0 && d > 0 ? n / d : 0;
  const tidy = (x) => String(Math.round(x * 10) / 10);
  return [
    name.toLowerCase().startsWith(brand.split(" ")[0].toLowerCase()) ? name : `${brand} ${name}`.trim(),
    f > 0 && `f/${tidy(f)}`,
    seconds && (seconds < 0.4 ? `1/${Math.round(1 / seconds)} s` : `${tidy(seconds)} s`),
    iso > 0 && `ISO ${iso}`,
    focalLength > 0 && `${tidy(focalLength)} mm`,
  ].filter(Boolean).join(" · ");
}

// --- Images -----------------------------------------------------------------

/** A link to a screen-sized copy (`size` pixels on its longest side), or to
 *  the original when OneDrive has no copy. Links work for about an hour. */
export async function imageURL(id, size) {
  if (ICloud.isICloud(id)) return ICloud.imageURL(id, size);
  const name = `c${size}x${size}`;
  try {
    const set = await get(`/me/drive/items/${encodeURIComponent(id)}/thumbnails?select=${name}`);
    const url = set.value?.[0]?.[name]?.url;
    if (url?.startsWith("https://")) return url;
  } catch (e) { if (!(e instanceof Missing)) throw e; }
  return originalURL(id);
}
/** A link to OneDrive's small copy, for judging its colour. */
export async function smallURL(id) {
  if (ICloud.isICloud(id)) return ICloud.imageURL(id, 1);
  return (await get(`/me/drive/items/${encodeURIComponent(id)}/thumbnails/0/small`)).url ?? "";
}
export async function originalURL(id) {
  if (ICloud.isICloud(id)) return ICloud.imageURL(id, Infinity);
  const url = (await get(`/me/drive/items/${encodeURIComponent(id)}?select=id,@microsoft.graph.downloadUrl`))["@microsoft.graph.downloadUrl"];
  if (!url?.startsWith("https://")) throw new Missing();
  return url;
}

// --- Lists kept in this browser (IndexedDB) ---------------------------------

let db;
function open() {
  return db ??= new Promise((resolve, reject) => {
    const r = indexedDB.open(STORE, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("lists");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function idb(mode, act) {
  try {
    const store = (await open()).transaction("lists", mode).objectStore("lists");
    return await new Promise((resolve, reject) => {
      const r = act(store);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  } catch { return null; } // private browsing or full: read again next time
}
const savedList = (id) => idb("readonly", (s) => s.get(id));
const saveList = (id, value) => idb("readwrite", (s) => s.put(value, id));
async function clearLists() {
  lists.clear();
  await idb("readwrite", (s) => s.clear());
}
