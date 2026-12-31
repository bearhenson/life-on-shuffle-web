// Life on Shuffle · Web: a full-screen slideshow of your own OneDrive photos,
// with as many albums and folders as you like shuffled together. The
// slideshow comes from Pale Blue · Web and the mixes from the Mac app.
//   onedrive.js  signing in, albums, folders, photo lists and images
//   icloud.js    Apple Photos, from iCloud shared albums added by their link
//   mixes.js     what plays: mixes, fair shares, and dealing the photos
//   places.js    town names, the small map and local times, worked out here
//   sound.js     Zen mode's sound     weather.js   the weather in the corner

import * as OneDrive from "./onedrive.js";
import { albumID, albumTitle, albumURL, isICloud, isOldLink } from "./icloud.js";
import * as Sound from "./sound.js";
import { CAMERA_ROLL, Feed, hasWords, kilometres, MIXES, mixTitle, parts, plain, whereFrom, withoutTwins } from "./mixes.js";
import { drawMap, loadPlaces, placeOf, timeThere } from "./places.js";
import { findTown, forecastURL, usesFahrenheit, weatherAt, weatherText } from "./weather.js";

const $ = (id) => document.getElementById(id);
const stage = $("stage");
const STORE = "life-on-shuffle-web";
const CREDIT_SECONDS = 8, LINGER_SECONDS = 2.5, NEARBY_KM = 25, HISTORY = 50, FAVORITES_KEEP = 1000, DETOUR_MOST = 200;
const FAVORITES = { id: "favorites", title: "♥ Favorites" };
const PICTURES = { id: "special:photos", title: "Pictures" };
const STEPS = [10, 15, 20, 30, 45, 60, 90, 120, 180, 300, 600, 900, 1800];
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const touch = matchMedia("(hover: none)").matches || navigator.maxTouchPoints > 1;
const CONTROLS_SECONDS = touch ? 5 : 3.5;
const AWAKE = [[0, "While photos play"], [5, "5 minutes"], [10, "10 minutes"], [15, "15 minutes"], [20, "20 minutes"], [30, "30 minutes"], [45, "45 minutes"], [60, "1 hour"], [120, "2 hours"], [240, "4 hours"]];
const FITS = [["fill", "Fill the screen"], ["original", "Original shape"]];
const MATTES = [["green", "Green felt"], ["purple", "Purple felt"], ["black", "Black felt"], ["red", "Red felt"]];
const TRANSITIONS = [["crossFade", "Cross-fade"], ["fadeToBlack", "Fade to Black"], ["slide", "Slide"], ["push", "Push"], ["zoom", "Zoom"]];
const FILTERS = {
  original: ["Original", ""],
  anselAdams: ["Ansel Adams", "grayscale(1) contrast(1.35) brightness(1.04)"],
  sepia: ["Sepia", "sepia(0.85) contrast(1.05)"],
  moody: ["Moody", "contrast(1.18) saturate(0.72) brightness(0.86)"],
  fadedFilm: ["Faded Film", "contrast(0.86) saturate(0.7) brightness(1.07) sepia(0.15)"],
  vintage: ["Vintage", "sepia(0.42) saturate(1.2) contrast(1.08) hue-rotate(-8deg)"],
};
const NIGHTS = [["off", "Off"], ["21-7", "9 PM to 7 AM"], ["22-6", "10 PM to 6 AM"], ["23-7", "11 PM to 7 AM"], ["always", "Always"]];

// --- Kept in this browser ---------------------------------------------------

const load = (key, otherwise) => { try { return JSON.parse(localStorage.getItem(`${STORE}-${key}`)) ?? otherwise; } catch { return otherwise; } };
const save = (key, value) => { try { localStorage.setItem(`${STORE}-${key}`, JSON.stringify(value)); } catch { /* storage full */ } };

// albums: the ones ticked, [{ id, title }]; mix: one of MIXES; searches: words
// added in Settings; shared: iCloud albums added by link, [{ id, title }];
// removed: ids taken off the list of albums.
const settings = {
  mix: "shuffle", albums: [], searches: [], shared: [], removed: [], seconds: 15, transition: "crossFade", filter: "original", fit: "fill", matte: "green",
  zen: false, zenSound: "ocean", zenVolume: 0.5, soundAlways: false, muted: false,
  awake: 0, clock: "off", weather: "off", town: null, fahrenheit: usesFahrenheit(), cornerFade: false, cornerSeconds: 10,
  night: "off", sleep: false, sleepFrom: "22:00", sleepTo: "07:00", ...load("settings", {}),
};
const saveSettings = () => save("settings", settings);
let favorites = load("favorites", []);   // the photos' details, newest first
let hidden = new Set(load("hidden", [])); // ids
let hiddenDays = new Set(load("hidden-days", [])); // from when 👎 could hide a whole day
const dayOf = (photo) => (photo.t == null ? "" : new Date(photo.t * 1000).toDateString());
const isHidden = (photo) => hidden.has(photo.id) || (hiddenDays.size > 0 && hiddenDays.has(dayOf(photo)));

/** Where a photo lives, by name: Apple and Microsoft license their logos. */
const cameFrom = (photo) => (isICloud(photo.id) ? "Apple Photos" : "OneDrive");
/** The photo in OneDrive, or its shared album: Apple gives no link to one photo. */
const original = (photo) => (isICloud(photo.id) ? albumURL(photo.id) : photo.web);

const isSearch = (id) => id.startsWith("search:");
const searchSource = (words) => ({ id: `search:${words}`, title: `🔍 ${words}` });
const listOf = (id) => (id === FAVORITES.id ? favorites : isSearch(id) ? searched(id.slice(7)) : OneDrive.listOf(id));
const feed = new Feed({ listOf, isHidden, seen: load("seen", []) });
const choice = () => parts(settings.mix, settings.albums, FAVORITES);
/** The OneDrive lists the choice needs; a search looks through the main ones. */
const sources = () => [...new Set(choice().flatMap(({ source: { id } }) => (id === FAVORITES.id ? [] : isSearch(id) ? [CAMERA_ROLL.id, PICTURES.id] : [id])))];

// --- Your own searches: by place, date, folder, camera or description --------

let texts = new WeakMap(), found = new Map(); // photo -> its words; search -> { stamp, photos }
const SEASONS = ["winter", "spring", "summer", "autumn fall"];
function wordsOf(p) {
  let text = texts.get(p);
  if (text === undefined) {
    const date = p.t != null && new Date(p.t * 1000);
    const when = date ? [date.getFullYear(), date.toLocaleDateString("en", { month: "long" }), date.toLocaleDateString(undefined, { month: "long" }),
      SEASONS[(Math.floor(((date.getMonth() + 1) % 12) / 3) + (p.lat < 0 ? 2 : 0)) % 4]] : [];
    // A file name's numbers aren't years.
    texts.set(p, text = plain([p.name?.replace(/\.\w+$/, "").replace(/\d+/g, " "), p.in, p.about, p.camera, p.lat != null && placeOf(p.lat, p.lng)?.words, ...when].filter(Boolean).join(" ")));
  }
  return text;
}
function searched(words) {
  const stamp = OneDrive.listsStamp();
  let f = found.get(words);
  if (f?.stamp !== stamp) {
    const wanted = plain(words);
    found.set(words, f = { stamp, photos: OneDrive.knownPhotos().filter((p) => hasWords(wordsOf(p), wanted)) });
  }
  return f.photos;
}

// --- Finding photos ---------------------------------------------------------

let current = null;     // { photo, source, mix, el, src }
let history = [], forward = [];
let upcoming = null;    // { item, loaded: { img, src }, done: a promise }
let detour = null;      // { title, photos }: more from a day or a place, played next
let sleeping = false;
let busy = false, again = false, paused = false, hungry = false, timer = null;

function loadLists() {
  // The Camera Roll and shared albums are read even when they aren't playing, for "More from…".
  const ids = new Set([...sources(), CAMERA_ROLL.id, ...settings.shared.map((s) => s.id)]);
  for (const id of ids) OneDrive.loadList(id, listChanged).catch(() => {});
}
function listChanged() {
  if (hungry) advance(); // was waiting for the first photo
  if (settingsOpen()) showChosen();
}

/** Screen-sized, in a few steps so OneDrive often has the copy ready. */
function imageSize() {
  const need = Math.max(innerWidth, innerHeight) * Math.min(devicePixelRatio || 1, 2) * 1.12;
  return [1600, 2048, 2560].find((s) => s >= need) ?? 3200;
}

async function loadImage(src) {
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  // Never wait forever on a connection that stalls.
  await Promise.race([img.decode(), new Promise((_, stop) => setTimeout(stop, 45e3))]);
  return img;
}
async function fetchImage(item) {
  // Going back reuses the copy the browser already has, while its link works.
  if (item.src) try { return { img: await loadImage(item.src), src: item.src }; } catch { /* the link ran out */ }
  let src = await OneDrive.imageURL(item.photo.id, imageSize());
  let img;
  try { img = await loadImage(src); } catch {
    if (!navigator.onLine) throw new OneDrive.Offline();
    src = await OneDrive.originalURL(item.photo.id);
    try { img = await loadImage(src); } catch { throw new OneDrive.Missing(); }
  }
  return { img, src };
}

/** The next photo to show: from a detour while there is one. */
function nextItem() {
  while (detour) {
    const photo = detour.photos.shift();
    if (!photo) { detour = null; if (current) note("That’s all of them. Back to the shuffle."); }
    else if (!isHidden(photo)) return { photo, source: { title: detour.title }, mix: null };
  }
  return feed.next(choice());
}
/** Zen mode passes over dark or loud red photos, and night mode over bright
 *  ones, when the photo's colour can be told. */
async function pickItem() {
  for (let tries = 0; ; tries++) {
    const looking = !detour && tries < 6 && (settings.zen || nightNow());
    const item = nextItem();
    if (!item || !looking || suits(await colourOf(item.photo))) return item;
  }
}
function lineUp() {
  const u = { item: null, loaded: null };
  u.done = (async () => {
    u.item = await pickItem();
    if (u.item) u.loaded = await fetchImage(u.item).catch(() => null);
  })();
  return u;
}
function prepareNext() {
  if (!upcoming && !forward.length && !sleeping) upcoming = lineUp();
}

const colours = new Map(); // photo id -> [red, green, blue], 0 to 1, or null
let colourMisses = 0;
/** The average colour of OneDrive's small copy. Stops asking when this
 *  browser isn't allowed to look at the copies. */
async function colourOf({ id }) {
  if (colours.has(id)) return colours.get(id);
  if (colourMisses > 2) return null;
  let colour = null;
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = await OneDrive.smallURL(id);
    await Promise.race([img.decode(), new Promise((_, stop) => setTimeout(stop, 8000))]);
    const canvas = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }), c = canvas.getContext("2d");
    c.imageSmoothingQuality = "high";
    c.drawImage(img, 0, 0, 1, 1);
    colour = [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255);
    colourMisses = 0;
  } catch { colourMisses++; }
  colours.set(id, colour);
  return colour;
}
function suits(colour) {
  if (!colour) return true;
  const [r, g, b] = colour;
  if (nightNow() && 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45) return false;
  if (!settings.zen) return true;
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  if (max < 0.12) return false;
  const hue = !d ? 0 : 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
  return !(d / max > 0.5 && max > 0.3 && (hue < 25 || hue > 290));
}

async function advance(opts = {}) {
  if (busy && opts.now) again = true; // a new choice: as soon as this one's up
  if (busy || sleeping || !OneDrive.isSignedIn()) return;
  if (dialogOpen()) return schedule(5);
  loadLists(); // read again once a day
  busy = true;
  hungry = false;
  let problem = null;
  try {
    for (let tries = 0; tries < 8; tries++) {
      let item, ready = null;
      if (forward.length) item = forward.pop();
      else {
        const early = !!upcoming, u = upcoming ?? lineUp();
        upcoming = null;
        await u.done;
        if (!u.item && early) continue; // nothing then: there may be now
        ({ item, loaded: ready } = u);
      }
      if (!item) return nothingToShow();
      if (isHidden(item.photo)) continue;
      try {
        ready ??= await fetchImage(item);
        await present(item, ready, opts);
        return;
      } catch (e) {
        problem = e;
        if (!(e instanceof OneDrive.Missing)) break; // a deleted photo: try another
      }
    }
    trouble(problem);
  } finally {
    busy = false;
    if (again) { again = false; advance(); }
  }
}

async function goBack(opts = {}) {
  if (busy || sleeping || !history.length) return;
  busy = true;
  const item = history.pop();
  try {
    const ready = await fetchImage(item);
    if (!isHidden(current.photo)) forward.push(strip(current));
    await present(item, ready, { ...opts, backward: true });
  } catch (e) {
    clearPeek();
    $("prev").disabled = !history.length;
    if (e instanceof OneDrive.Missing) { current.el.style.transform = ""; note("That photo isn’t there any more."); }
    else { history.push(item); trouble(e); }
  } finally { busy = false; }
}
const strip = ({ photo, source, mix, src }) => ({ photo, source, mix, src });

/** No photo to deal: still looking, or none in what's chosen. */
function nothingToShow() {
  hungry = true;
  const states = sources().map((id) => OneDrive.listState(id));
  const failure = states.find((s) => s?.state === "failed")?.error;
  if (states.some((s) => !s || s.state === "reading")) {
    if (!current) status("Finding your photos…", "This can take a little while the first time.");
    schedule(5);
  } else if (failure) {
    trouble(failure);
  } else if (settings.mix === "albums" && !settings.albums.length) {
    status("Choose your albums", "Tick as many as you like, and they’ll be shuffled together.", "Choose albums", openSettings);
  } else {
    status("No photos here", `None of your photos fit “${mixTitle(settings.mix)}” yet. Try another choice.`, "Open Settings", openSettings);
  }
}

/** Something went wrong: keep the photo that's up, and try again. */
function trouble(e) {
  if (current?.el) current.el.style.transform = "";
  clearPeek();
  if (e instanceof OneDrive.SignedOut) return renewSignIn();
  OneDrive.forgetFailures();
  if (current) { note("Can’t reach your photos. Trying again soon."); return schedule(60); }
  hungry = true;
  status("Can’t reach your photos", "Check your connection. It keeps trying, too.", "Try again", () => advance());
  schedule(60);
}

/** Microsoft ends a web page's sign-in after a day: ask again without a
 *  click, at most every 10 minutes, and show the button if that fails. */
function renewSignIn() {
  if (Date.now() - load("renewed", 0) > 600e3 && navigator.onLine) {
    save("renewed", Date.now());
    return OneDrive.signIn({ quiet: true });
  }
  welcome("Please sign in again", "Microsoft asks again now and then. Your albums and settings are still here.");
}

// --- The slideshow ----------------------------------------------------------

async function present(item, { img, src }, { backward = false, swipe = null, quick = false } = {}) {
  status(null);
  const el = document.createElement("div");
  el.className = "slide";
  img.alt = caption(item).join(", ");
  el.append(img);
  frame(el, img);
  $("stage").append(el);
  clearPeek();
  drift(img);
  if (paused) img.getAnimations().forEach((a) => a.pause());
  const old = current;
  await transition(old?.el, el, backward, swipe, quick);
  old?.el.remove();
  if (old && !backward && !isHidden(old.photo)) history = [...history, strip(old)].slice(-HISTORY);
  current = { ...item, el, src };
  save("seen", [...feed.seen]);
  $("prev").disabled = !history.length;
  showCaption();
  flashCorner();
  schedule();
  if (!old) { keepAwake(); updateSound(); flashHint(); if (!load("guided", false)) setTimeout(showGuide, 2500); }
  prepareNext();
}

/** Fills the screen edge to edge with the photo, cropping what doesn't fit, or
 *  sets it whole in its matte (Settings › Photo size). */
function frame(el, img) {
  el.style.setProperty("--shape", img.naturalWidth / img.naturalHeight || 1);
  el.classList.toggle("matted", settings.fit === "original");
}

/** A slow zoom toward a random point. A wide photo on an upright screen pans
 *  slowly across instead, so the whole scene shows. */
function drift(img) {
  img.getAnimations().forEach((a) => a.cancel());
  img.style.width = img.style.transformOrigin = "";
  if (reduceMotion.matches || img.closest(".matted")) return;
  const shape = (img.naturalWidth / img.naturalHeight) / (innerWidth / innerHeight);
  const timing = { duration: (photoSeconds() + 4) * 1000, easing: "linear", fill: "forwards" };
  if (shape > 1.25) {
    img.style.width = `${shape * 100}%`;
    const ends = ["translateX(0%)", `translateX(${-(1 - 1 / shape) * 100}%)`];
    if (Math.random() < 0.5) ends.reverse();
    img.animate(ends.map((transform) => ({ transform })), timing);
  } else {
    img.style.transformOrigin = `${30 + Math.random() * 40}% ${30 + Math.random() * 40}%`;
    const zoom = ["scale(1)", settings.zen ? "scale(1.05)" : "scale(1.09)"];
    if (Math.random() < 0.5) zoom.reverse();
    img.animate(zoom.map((transform) => ({ transform })), timing);
  }
}
// Turning the device: the movement starts again to suit the new shape.
let resizeTimer = null;
addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(reframe, 300);
});
function reframe() {
  const img = current?.el.querySelector("img");
  if (!img) return;
  frame(current.el, img);
  drift(img);
  if (paused) img.getAnimations().forEach((a) => a.pause());
}

function transition(from, to, backward, swipe, quick) {
  if (!from) return to.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reduceMotion.matches ? 0 : 900 }).finished;
  if (reduceMotion.matches) return Promise.resolve();
  const dir = backward ? -1 : 1;
  const play = (el, frames, ms) => el.animate(frames, { duration: quick ? Math.min(ms, 450) : ms, easing: "cubic-bezier(0.45, 0, 0.2, 1)", fill: "both" }).finished;
  const across = (n) => ({ transform: `translateX(${n}%)` });
  if (swipe) { // carry on from where the finger let go
    const w = innerWidth, timing = { duration: 340, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)", fill: "both" };
    from.animate([{ transform: `translateX(${swipe.offset}px)` }, { transform: `translateX(${-dir * w}px)` }], timing);
    return to.animate([{ transform: `translateX(${dir * w + swipe.offset}px)` }, { transform: "none" }], timing).finished;
  }
  if (settings.zen) return play(to, [{ opacity: 0 }, { opacity: 1 }], 4000);
  switch (settings.transition) {
    case "fadeToBlack":
      to.style.opacity = 0;
      return play(from, [{ opacity: 1 }, { opacity: 0 }], 900)
        .then(() => play(to, [{ opacity: 0 }, { opacity: 1 }], 900)).then(() => { to.style.opacity = ""; });
    case "slide": return play(to, [across(100 * dir), across(0)], 1100);
    case "push": play(from, [across(0), across(-100 * dir)], 1100); return play(to, [across(100 * dir), across(0)], 1100);
    case "zoom":
      play(from, [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(1.18)" }], 1400);
      return play(to, [{ opacity: 0, transform: "scale(0.9)" }, { opacity: 1, transform: "scale(1)" }], 1400);
    default: return play(to, [{ opacity: 0 }, { opacity: 1 }], 1600);
  }
}

// While a finger drags the photo, the next or previous one follows beside it.
let peek = null; // { el, dir }
function showPeek(dir, dx) {
  if (peek?.dir !== dir) {
    clearPeek();
    const img = dir > 0 && !forward.length ? upcoming?.loaded?.img.cloneNode() : new Image();
    if (!img) return;
    if (!img.src) img.src = (dir > 0 ? forward : history).at(-1)?.src ?? "";
    const el = Object.assign(document.createElement("div"), { className: "slide" });
    img.alt = "";
    el.append(img);
    frame(el, img);
    img.onload = () => frame(el, img); // an earlier photo's shape is known once it's back
    stage.append(el);
    peek = { el, dir };
  }
  peek.el.style.transform = `translateX(${dir * innerWidth + dx}px)`;
}
function clearPeek() { peek?.el.remove(); peek = null; }

const photoSeconds = () => (settings.zen ? Math.max(30, settings.seconds) : settings.seconds);
let ring = null;
function schedule(seconds = photoSeconds()) {
  clearTimeout(timer);
  ring?.cancel();
  if (paused || sleeping || document.hidden) return;
  timer = setTimeout(() => advance(), seconds * 1000);
  ring = document.querySelector("#playpause .ring circle")
    .animate([{ strokeDashoffset: 232.5 }, { strokeDashoffset: 0 }], { duration: seconds * 1000, fill: "forwards" });
}

let resting = false; // closed with ✕ or swiped up: paused, and silent too
function setPaused(on, rest = false) {
  if (on && !current) return;
  resting = on && (rest || resting);
  updateSound();
  if (paused !== on) {
    paused = on;
    document.body.classList.toggle("paused", on);
    $("playpause").classList.toggle("is-paused", on);
    $("playpause").setAttribute("aria-label", on ? "Play" : "Pause");
    $("paused-pill").textContent = on ? `❚❚  Paused · ${touch ? "tap ▶ to play" : "Space to play"}` : "";
    document.querySelectorAll(".slide img").forEach((i) => i.getAnimations().forEach((a) => (on ? a.pause() : a.play())));
    if (!reduceMotion.matches) {
      $("badge").textContent = on ? "❚❚  Paused" : "▶  Playing";
      $("badge").animate([{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], { duration: 1600 });
    }
    keepAwake();
    schedule();
  }
  showControls();
}

// --- The caption ------------------------------------------------------------

function ago(date) {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / 86400e3);
  const words = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  const text = days < 0 ? "" : days < 7 ? words.format(-days, "day") : days < 31 ? words.format(-Math.floor(days / 7), "week")
    : days < 365 ? words.format(-Math.max(1, Math.floor(days / 30.44)), "month") : words.format(-Math.floor(days / 365.25) || -1, "year");
  return text && text[0].toUpperCase() + text.slice(1);
}
/** [the album or mix, the date taken, where it’s from and how long ago] */
function caption({ photo, source, mix }) {
  const date = photo.t != null && new Date(photo.t * 1000);
  const from = mix ? (mix === "best" ? source.title : mixTitle(mix)) : source.title;
  return [
    photo.in && photo.in !== from ? `${from} · ${photo.in}` : from,
    date ? date.toLocaleDateString(undefined, { dateStyle: "full" }) : (photo.name ?? "A photo").replace(/\.\w+$/, ""),
    [cameFrom(photo), date && ago(date)].filter(Boolean).join(" · "),
  ];
}

let captionTimer = null;
const setLine = (id, text) => { $(id).textContent = text ?? ""; $(id).hidden = !text; };
function showCaption() {
  const { photo } = current;
  [$("kicker").textContent, $("title").textContent, $("byline").textContent] = caption(current);
  setLine("about", photo.about);
  setLine("camera", photo.camera);
  showPlace();
  const links = [];
  if (original(photo)) links.push(link(isICloud(photo.id) ? "Open album in iCloud ↗" : "Open in OneDrive ↗", original(photo)));
  const all = OneDrive.knownPhotos().filter((p) => !isHidden(p));
  const more = (text, title, near) => {
    // A day in order, a place shuffled.
    const day = new Set(near.map(dayOf)).size === 1, order = new Map(near.map((p) => [p.id, day ? p.t : Math.random()]));
    const photos = withoutTwins([photo, ...near.filter((p) => p.id !== photo.id)]).slice(1)
      .sort((a, b) => order.get(a.id) - order.get(b.id)).slice(0, DETOUR_MOST);
    if (!photos.length) return;
    const button = Object.assign(document.createElement("button"), { type: "button", className: "pill-link", textContent: `${text} · ${whereFrom(photos)}` });
    button.onclick = () => takeDetour(title, photos);
    links.push(button);
  };
  if (photo.t != null) more("More from this day", "From one day", all.filter((p) => dayOf(p) === dayOf(photo)));
  if (photo.lat != null) more("More from around here", "From around here", all.filter((p) => p.lat != null && kilometres(p.lat, p.lng, photo.lat, photo.lng) < NEARBY_KM));
  $("links").replaceChildren(...links);
  $("credit").scrollTop = $("links").scrollLeft = 0;
  showHeart();
  document.body.classList.add("credit-on");
  clearTimeout(captionTimer);
  captionTimer = setTimeout(() => document.body.classList.remove("credit-on"), CREDIT_SECONDS * 1000);
}
/** Plays these next, then the shuffle. */
function takeDetour(title, photos) {
  const day = new Set(photos.map(dayOf)).size === 1;
  detour = { title, photos: [...photos] };
  upcoming = null;
  forward = [];
  note(`Next: ${detour.photos.length === 1 ? "1 photo" : `${detour.photos.length} photos`} ${day ? "from this day" : "from around here"}, then back to the shuffle.`);
  setPaused(false);
  advance({ quick: true, now: true });
}
/** The town, the map and the time there, all worked out on this device. Only
 *  a tap on the map sends the position, to Google Maps. */
function showPlace() {
  const { lat, lng } = current.photo;
  $("world").hidden = lat == null;
  if (lat == null) return;
  $("world-map").href = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  const drawn = drawMap($("world-map").querySelector("canvas"), lat, lng, 112, 72);
  $("world-map").classList.toggle("plain", !drawn);
  $("place").textContent = placeOf(lat, lng)?.name ?? "";
  $("world-time").textContent = timeThere(lat, lng);
}
setInterval(() => { if (current && !$("world").hidden) $("world-time").textContent = timeThere(current.photo.lat, current.photo.lng); }, 30e3);
function link(text, href) {
  return Object.assign(document.createElement("a"), { className: "pill-link", textContent: text, href, target: "_blank", rel: "noopener noreferrer" });
}

// --- ♥ Favorites and 👎 Not for me ------------------------------------------

const isFavorite = (photo) => favorites.some((p) => p.id === photo.id);
function showHeart() {
  const on = !!current && isFavorite(current.photo);
  $("favorite").setAttribute("aria-pressed", on);
}
function toggleFavorite() {
  if (!current) return;
  const { photo } = current;
  const on = !isFavorite(photo);
  favorites = on ? [photo, ...favorites].slice(0, FAVORITES_KEEP) : favorites.filter((p) => p.id !== photo.id);
  save("favorites", favorites);
  showHeart();
  note(on ? "Added to ♥ Favorites" : "Removed from ♥ Favorites");
}
function favoriteAt(x, y) {
  if (!current) return;
  if (!isFavorite(current.photo)) toggleFavorite();
  if (reduceMotion.matches) return;
  const heart = document.createElement("div");
  heart.className = "heart-pop";
  heart.append($("favorite").querySelector("svg").cloneNode(true));
  heart.style.left = `${x}px`;
  heart.style.top = `${y}px`;
  document.body.append(heart);
  heart.animate([
    { transform: "translate(-50%, -50%) scale(0.3)", opacity: 0 },
    { transform: "translate(-50%, -50%) scale(1.15)", opacity: 0.95, offset: 0.25 },
    { transform: "translate(-50%, -50%) scale(1)", opacity: 0.95, offset: 0.45 },
    { transform: "translate(-50%, -60%) scale(1.05)", opacity: 0 },
  ], { duration: 950 }).finished.then(() => heart.remove());
}
function hideCurrent() {
  if (!current) return;
  const { photo } = current;
  hidden.add(photo.id);
  save("hidden", [...hidden]);
  favorites = favorites.filter((p) => !isHidden(p));
  save("favorites", favorites);
  history = history.filter((h) => !isHidden(h.photo));
  forward = forward.filter((h) => !isHidden(h.photo));
  note(`You won’t see that photo again. Nothing changed in ${cameFrom(photo)}.`);
  advance({ quick: true });
}

// --- Download: the original from OneDrive, or iCloud's largest copy ----------

async function download() {
  if (!current) return;
  // A tab opened after waiting would be blocked, so on phones it opens first.
  const tab = touch ? open("", "_blank") : null;
  note(`Getting it from ${cameFrom(current.photo)}…`);
  try {
    const url = await OneDrive.originalURL(current.photo.id);
    if (tab) { tab.opener = null; tab.location.replace(url); } else location.assign(url);
  } catch {
    tab?.close();
    note("Couldn’t get the original just now. Please try again.");
  }
}

// --- Share: a copy without the photo's hidden details, to the device's share menu ---

/** Up to 2400 pixels, as in the Mac app. Drawing it again leaves out the
 *  place, date and camera kept inside the file. */
async function copyToShare(id) {
  for (const link of [() => OneDrive.imageURL(id, 2400), () => OneDrive.originalURL(id)]) {
    try {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = await link();
      await Promise.race([img.decode(), new Promise((_, stop) => setTimeout(stop, 45e3))]);
      const { naturalWidth: w, naturalHeight: h } = img, scale = Math.min(1, 2400 / Math.max(w, h));
      const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(w * scale), height: Math.round(h * scale) });
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.85));
      if (blob) return new File([blob], "photo.jpg", { type: "image/jpeg" });
    } catch { /* the browser may not read this copy: try the original */ }
  }
  return null;
}
let sharing = false, toShare = null; // { id, file }: made, but not shared yet
async function share() {
  if (!current || sharing) return;
  sharing = true;
  const { id } = current.photo;
  schedule(120); // the photo stays up meanwhile
  try {
    if (toShare?.id !== id) {
      note("Getting a copy to share…", 60);
      const file = await copyToShare(id);
      if (!file) return note("Couldn’t get a copy to share just now. Please try again.");
      toShare = { id, file };
    }
    $("note").classList.remove("on");
    await navigator.share({ files: [toShare.file] });
    toShare = null;
  } catch (e) {
    // Browsers open the share menu only within seconds of a tap.
    if (e.name === "NotAllowedError") note(`The copy is ready. ${touch ? "Tap" : "Click"} Share again.`, 8);
    else if (e.name === "AbortError") toShare = null; // closed without sharing
    else note("Couldn’t share it just now. Please try again.");
  } finally {
    sharing = false;
    schedule();
  }
}
const canShare = !!navigator.canShare?.({ files: [new File([""], "photo.jpg", { type: "image/jpeg" })] });
$("share").hidden = document.querySelector("[data-icon=share]").hidden = !canShare;

// --- Moving ♥ Favorites to another browser ----------------------------------

const FAVORITES_FORMAT = "life-on-shuffle-favorites";
const favoriteNote = (text) => { $("fav-note").textContent = text; };
function exportFavorites() {
  if (!favorites.length) return favoriteNote("There are no Favorites to export yet.");
  const text = JSON.stringify({ format: FAVORITES_FORMAT, version: 1, favorites }, null, 1);
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  Object.assign(document.createElement("a"), { href: url, download: "Life on Shuffle Favorites.json" }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10e3);
  favoriteNote(`Exported ${favorites.length.toLocaleString()}. Import the file where you’re signed in to the same OneDrive.`);
}
async function importFavorites(file) {
  let list = null;
  try { const data = JSON.parse(await file.text()); if (data.format === FAVORITES_FORMAT) list = data.favorites; } catch { /* not one of ours */ }
  if (!Array.isArray(list)) return favoriteNote("That isn’t a Life on Shuffle Favorites file.");
  const have = new Set(favorites.map((p) => p.id)), added = [];
  for (const p of list) {
    if (typeof p?.id !== "string" || !/^[\w!.+/=-]{1,200}$/.test(p.id) || have.has(p.id)) continue;
    have.add(p.id);
    const clean = { id: p.id };
    for (const key of ["w", "h", "t"]) if (Number.isFinite(p[key])) clean[key] = p[key];
    if (Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180) { clean.lat = Number(p.lat); clean.lng = Number(p.lng); }
    for (const key of ["name", "in", "about", "camera"]) if (typeof p[key] === "string") clean[key] = p[key].slice(0, 400);
    if (/^https:\/\/(onedrive\.live\.com|1drv\.ms|[\w-]+\.sharepoint\.com)[/?]/.test(p.web)) clean.web = p.web;
    added.push(clean);
  }
  favorites = [...favorites, ...added].slice(0, FAVORITES_KEEP);
  save("favorites", favorites);
  showHeart();
  showFavoritesCount();
  favoriteNote(added.length ? `Added ${added.length.toLocaleString()} to ♥ Favorites.` : "Nothing new: those are already in ♥ Favorites.");
}
function showFavoritesCount() { $("favorites-count").textContent = favorites.length ? `${favorites.length.toLocaleString()} saved` : `${touch ? "double-tap" : "double-click"} a photo to add it`; }

// --- Controls, messages and the clock ---------------------------------------

let controlsTimer = null, noteTimer = null, lastUsed = 0;
function showControls() {
  if (dialogOpen()) return;
  if (Date.now() - lastUsed > 30e3) { lastUsed = Date.now(); keepAwake(); } // the time awake starts again
  document.body.classList.add("controls");
  document.body.classList.remove("idle", "nav-off");
  clearTimeout(controlsTimer);
  controlsTimer = setTimeout(hideControls, CONTROLS_SECONDS * 1000);
}
function hideControls() {
  clearTimeout(controlsTimer);
  if (dialogOpen()) return; // or the pointer would vanish over Settings
  // Someone using the keyboard keeps the button they're on.
  if (document.activeElement?.matches("button:focus-visible, a:focus-visible") || !$("status").hidden) { controlsTimer = setTimeout(hideControls, 1000); return; }
  document.body.classList.remove("controls", "credit-on");
  document.body.classList.add("idle");
}
/** A tap or click on the photo: ‹ ❚❚ › go at once, so the caption's links are
 *  free, and the rest follows a moment later. */
function photoTap() {
  const b = document.body.classList;
  if (!b.contains("controls") || b.contains("nav-off") || sleeping) return showControls();
  b.add("nav-off");
  b.remove("credit-on", "hint");
  clearTimeout(controlsTimer);
  controlsTimer = setTimeout(hideControls, LINGER_SECONDS * 1000);
}
function flashHint() {
  $("hint").textContent = touch ? "Swipe for photos · tap for buttons · double-tap for ♥" : "F for full screen · ← → · Space pauses · double-click for ♥";
  document.body.classList.add("hint");
  setTimeout(() => document.body.classList.remove("hint"), 10e3);
}
function note(text, seconds = 4) {
  $("note").textContent = text;
  $("note").classList.add("on");
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => $("note").classList.remove("on"), seconds * 1000);
}
function status(title, message = "", action = "", run = null) {
  $("status").hidden = !title;
  $("status-title").textContent = title ?? "";
  $("status-message").textContent = message;
  $("status-action").hidden = !action;
  $("status-action").textContent = action;
  $("status-action").onclick = run;
  if (title) showControls();
}
function welcome(title = "Life on Shuffle", message = "Your own photos from OneDrive, shuffled: the moments you’ve captured, back every day.") {
  clearTimeout(timer);
  $("gear").hidden = true;
  status(title, message, "Sign in with Microsoft", () => OneDrive.signIn());
}

let clockTimer = null;
function showClock() {
  clearTimeout(clockTimer);
  $("clock").hidden = settings.clock === "off" || sleeping;
  if ($("clock").hidden) return;
  const now = new Date();
  $("clock-time").textContent = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  $("clock-date").textContent = settings.clock === "timeAndDate" ? now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" }) : "";
  clockTimer = setTimeout(showClock, 60050 - (now % 60000));
}

/** The clock and weather can fade a while after each new photo. */
let cornerTimer = null;
function flashCorner() {
  document.body.classList.toggle("corner-fade", settings.cornerFade);
  document.body.classList.add("corner-on");
  clearTimeout(cornerTimer);
  if (settings.cornerFade) cornerTimer = setTimeout(() => document.body.classList.remove("corner-on"), settings.cornerSeconds * 1000);
}
// On an upright screen the caption sits above the clock and weather.
new ResizeObserver(() => {
  const h = $("corner").offsetHeight;
  document.documentElement.style.setProperty("--corner-lift", h ? `${h + 14}px` : "0px");
}).observe($("corner"));
// The shade behind the caption is as tall as the caption.
new ResizeObserver(() => document.documentElement.style.setProperty("--caption", `${$("credit").offsetHeight}px`)).observe($("credit"));

let weatherTimer = null;
function showWeather() {
  const now = load("weather", null), { town } = settings;
  const on = settings.weather !== "off" && town && now?.town === town.name && !sleeping;
  $("weather").hidden = !on;
  if (!on) return;
  $("weather").textContent = weatherText(now, settings.fahrenheit, settings.weather === "tempSky");
  $("weather").href = forecastURL(town);
  $("weather").title = `Weather in ${town.name}. Opens the full forecast on AccuWeather.`;
}
async function updateWeather() {
  clearTimeout(weatherTimer);
  weatherTimer = setTimeout(updateWeather, 300e3);
  showWeather();
  const { town } = settings, last = load("weather", null);
  if (settings.weather === "off" || !town || sleeping || document.hidden) return;
  if (last?.town === town.name && Date.now() - last.at < 1800e3) return;
  try {
    const now = await weatherAt(town);
    save("weather", { ...now, town: town.name, at: Date.now() });
    showWeather();
  } catch { /* keep the last reading */ }
}

// --- Night mode, the filter, and sleeping overnight -------------------------

/** Whether a time of day (in minutes) is between two, across midnight or not. */
const between = (from, to, at = new Date()) => {
  const now = at.getHours() * 60 + at.getMinutes();
  return from > to ? now >= from || now < to : now >= from && now < to;
};
function nightNow() {
  if (settings.night === "always") return true;
  const [from, to] = settings.night.split("-").map(Number);
  return to > 0 && between(from * 60, to * 60);
}
function applyFilter() {
  const filter = FILTERS[settings.filter]?.[1] ?? "", night = nightNow();
  if (filter) stage.style.setProperty("--filter", filter); else stage.style.removeProperty("--filter"); // on the photos, not their matte
  stage.style.filter = night ? "brightness(0.62) saturate(0.85)" : "none";
  $("world-map").querySelector("canvas").style.filter = filter || "none";
  document.body.classList.toggle("night", night);
}

let awakeTonight = false; // "Show photos anyway", until the morning
const minutes = (time) => { const [h, m] = time.split(":").map(Number); return h * 60 + m; };
function checkSleep() {
  const night = settings.sleep && between(minutes(settings.sleepFrom), minutes(settings.sleepTo));
  if (!night) awakeTonight = false;
  const should = night && !awakeTonight && OneDrive.isSignedIn();
  if (should === sleeping) return;
  sleeping = should;
  document.body.classList.toggle("sleeping", sleeping);
  $("sleep").hidden = !sleeping;
  const wake = new Date();
  wake.setHours(0, minutes(settings.sleepTo), 0, 0);
  $("sleep-text").textContent = `Sleeping until ${wake.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.`;
  if (sleeping) { upcoming = null; status(null); schedule(); }
  else advance({ now: true });
  showClock();
  showWeather();
  updateSound();
  keepAwake();
}
function stayAwake() { awakeTonight = true; checkSleep(); }
setInterval(() => { applyFilter(); checkSleep(); }, 30e3);

// --- Zen mode's sound --------------------------------------------------------

const hasSound = () => (settings.zen || settings.soundAlways) && settings.zenSound !== "off";
async function updateSound() {
  $("mute").hidden = !hasSound();
  $("mute").classList.toggle("is-muted", settings.muted);
  $("mute").title = settings.muted ? "Unmute sound" : "Mute sound";
  $("mute").setAttribute("aria-label", $("mute").title);
  const on = hasSound() && current && !sleeping && !resting && !document.hidden;
  const waiting = await Sound.play(on ? { sound: settings.zenSound, volume: settings.zenVolume, muted: settings.muted } : null);
  if (waiting && !settings.muted && !dialogOpen()) note(touch ? "Tap for sound" : "Click or press a key for sound", 6);
}

// --- Keeping the screen on ---------------------------------------------------

// While photos play, or for a time after the last tap or mouse move. Safari
// grants this only in a tap, so it's asked for again on each one.
let wakeLock = null, awakeTimer = null, awakeUntil = Infinity;
async function keepAwake() {
  clearTimeout(awakeTimer);
  awakeUntil = settings.awake ? Date.now() + settings.awake * 60e3 : Infinity;
  if (settings.awake) awakeTimer = setTimeout(() => { wakeLock?.release(); wakeLock = null; }, settings.awake * 60e3);
  if (document.hidden || (!settings.awake && (paused || sleeping))) { wakeLock?.release(); wakeLock = null; return; }
  if (wakeLock || !current || !navigator.wakeLock) return;
  try {
    wakeLock = await navigator.wakeLock.request("screen");
    wakeLock.addEventListener("release", () => { wakeLock = null; });
  } catch { /* not without a tap, or in low power mode */ }
}
for (const type of ["click", "touchend", "keydown"]) addEventListener(type, () => { if (!wakeLock) keepAwake(); }, true);
document.addEventListener("visibilitychange", () => {
  updateSound();
  if (document.hidden) { clearTimeout(timer); return; }
  showClock();
  checkSleep();
  applyFilter();
  updateWeather();
  keepAwake();
  if (current && OneDrive.isSignedIn()) schedule();
});

// --- Full screen -------------------------------------------------------------

const root = document.documentElement;
const fullscreenElement = () => document.fullscreenElement ?? document.webkitFullscreenElement;
const goFullscreen = (document.fullscreenEnabled || document.webkitFullscreenEnabled) && (root.requestFullscreen ?? root.webkitRequestFullscreen);
const isApp = navigator.standalone === true || matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches;
const isMacLike = /Mac|iPhone|iPad/.test(navigator.platform);
const device = /iPhone|iPad/.test(navigator.userAgent) || (isMacLike && navigator.maxTouchPoints > 1) ? "apple" : /Android/.test(navigator.userAgent) ? "android" : "desktop";
function toggleFullscreen() {
  if (fullscreenElement()) return void (document.exitFullscreen ?? document.webkitExitFullscreen).call(document);
  if (!goFullscreen || isApp) return showGuide("tab-full");
  try { goFullscreen.call(root)?.catch?.(() => showGuide("tab-full")); } catch { showGuide("tab-full"); }
}
function showFullscreen() {
  const full = !!fullscreenElement();
  $("fullscreen").hidden = isApp;
  $("close").hidden = !(isApp || full);
  $("full-message").textContent = isApp ? "Life on Shuffle is already open as an app, without the browser’s bars."
    : full ? "Life on Shuffle is in full screen now. To leave, use ✕, or Esc on a keyboard."
    : goFullscreen ? "Open the slideshow full screen here. To leave, show the buttons and use ✕, or press Esc."
    : "This browser can’t open the page full screen, but it can open like an app.";
  $("full-action").hidden = isApp || !(goFullscreen || full);
  $("full-action").textContent = full ? "Leave full screen" : "Enter full screen";
  for (const part of document.querySelectorAll("[data-device]")) part.hidden = isApp || full || part.dataset.device !== device;
}
for (const type of ["fullscreenchange", "webkitfullscreenchange"]) document.addEventListener(type, showFullscreen);
$("full-action").onclick = () => { closeGuide(); toggleFullscreen(); };
/** ✕: rests, then leaves full screen or closes the app's window, where a page can. */
$("close").onclick = () => {
  setPaused(true, true);
  if (fullscreenElement()) return toggleFullscreen();
  close();
  setTimeout(() => note(touch ? "Paused, sound off. To close, swipe up from the bottom of the screen." : "Paused, sound off. You can close this window.", 6), 300);
};

// --- Taps, swipes, the mouse and keys ---------------------------------------
//   Swipe       next or previous        Tap     show or hide the controls
//   Double-tap  add to ♥ Favorites      Hold    Settings
//   Swipe up    pause and stop the sound

let lastTouch = 0, gesture = null, tapTimer = null, lastTap = null;
const fromTouch = () => Date.now() - lastTouch < 800;

stage.addEventListener("touchstart", (e) => {
  lastTouch = Date.now();
  clearTimeout(gesture?.hold);
  if (e.touches.length !== 1) { gesture = null; return; }
  const { clientX: x, clientY: y } = e.touches[0];
  const g = gesture = { x, y, dx: 0, at: Date.now(), dragging: false, off: false };
  g.hold = setTimeout(() => { g.off = g.held = true; if (OneDrive.isSignedIn()) openSettings(); }, 650);
}, { passive: true });
stage.addEventListener("touchmove", (e) => {
  lastTouch = Date.now();
  const g = gesture;
  if (!g) return;
  g.dy = e.touches[0].clientY - g.y;
  if (g.off) return;
  const dx = e.touches[0].clientX - g.x, { dy } = g;
  if (!g.dragging) {
    if (Math.hypot(dx, dy) < 12) return;
    clearTimeout(g.hold);
    if (Math.abs(dx) < Math.abs(dy) || busy || !current || sleeping) { g.off = true; return; }
    g.dragging = true;
  }
  e.preventDefault();
  g.dx = dx > 0 && !history.length ? dx * 0.25 : dx; // nothing to go back to: resist
  current.el.style.transform = `translateX(${g.dx}px)`;
  if (g.dx < 0) showPeek(1, g.dx); else if (history.length) showPeek(-1, g.dx); else clearPeek();
}, { passive: false });
stage.addEventListener("touchend", (e) => {
  lastTouch = Date.now();
  const g = gesture;
  gesture = null;
  clearTimeout(g?.hold);
  if (g?.off && !g.held && g.dy < -90 && current && !sleeping) { setPaused(true, true); note("Paused, sound off. Tap ▶ to carry on."); }
  if (!g || g.off) return;
  if (g.dragging) {
    const flick = Math.abs(g.dx) / (Date.now() - g.at) > 0.45 && Math.abs(g.dx) > 20;
    const far = Math.abs(g.dx) > 60 || flick;
    if (far && g.dx < 0) advance({ swipe: { offset: g.dx } });
    else if (far && history.length) goBack({ swipe: { offset: g.dx } });
    else {
      current.el.animate([{ transform: `translateX(${g.dx}px)` }, { transform: "none" }], { duration: 220, easing: "ease-out" });
      current.el.style.transform = "";
      clearPeek();
    }
    return;
  }
  const { clientX: x, clientY: y } = e.changedTouches[0];
  clearTimeout(tapTimer);
  if (lastTap && Date.now() - lastTap.at < 300 && Math.hypot(x - lastTap.x, y - lastTap.y) < 40) {
    lastTap = null;
    favoriteAt(x, y);
    return;
  }
  lastTap = { x, y, at: Date.now() };
  tapTimer = setTimeout(photoTap, 300);
});
stage.addEventListener("touchcancel", () => {
  clearTimeout(gesture?.hold);
  if (gesture?.dragging && current) current.el.style.transform = "";
  clearPeek();
  gesture = null;
});
stage.addEventListener("click", (e) => {
  if (fromTouch()) return;
  clearTimeout(tapTimer);
  if (e.detail === 1) tapTimer = setTimeout(photoTap, 260);
});
stage.addEventListener("dblclick", (e) => { if (!fromTouch()) favoriteAt(e.clientX, e.clientY); });
addEventListener("mousemove", (e) => {
  if (fromTouch() || !(e.movementX || e.movementY)) return;
  // After a click on the photo, ‹ ❚❚ › stay away while the mouse goes to the caption.
  if (document.body.classList.contains("nav-off") && document.body.classList.contains("controls")) {
    clearTimeout(controlsTimer);
    controlsTimer = setTimeout(hideControls, LINGER_SECONDS * 1000);
  } else showControls();
});
document.addEventListener("focusin", showControls);
addEventListener("keydown", (e) => {
  if (dialogOpen() || e.metaKey || e.ctrlKey || e.altKey) return;
  if ((e.key === " " || e.key === "Enter") && e.target.closest("button, a")) return;
  showControls();
  if (sleeping) { if (e.key === " ") { e.preventDefault(); stayAwake(); } return; }
  if (e.key === " ") { e.preventDefault(); setPaused(!paused); }
  else if (e.key === "ArrowRight") advance({ quick: true });
  else if (e.key === "ArrowLeft") goBack({ quick: true });
  else if (e.key === "l" || e.key === "L") toggleFavorite();
  else if (e.key === "f" || e.key === "F") toggleFullscreen();
  else if (e.key === "?") showGuide();
});
$("next").onclick = () => { showControls(); advance({ quick: true }); };
$("prev").onclick = () => { showControls(); goBack({ quick: true }); };
$("playpause").onclick = () => setPaused(!paused);
$("favorite").onclick = () => { showControls(); toggleFavorite(); };
// The second click of a double-click would hide the next photo too.
$("dislike").onclick = (e) => { showControls(); if (e.detail < 2) hideCurrent(); };
$("download").onclick = download;
$("share").onclick = () => { showControls(); share(); };
$("mute").onclick = () => { settings.muted = !settings.muted; saveSettings(); updateSound(); showControls(); };
$("help").onclick = () => showGuide();
$("wake").onclick = stayAwake;
$("fullscreen").onclick = toggleFullscreen;
$("gear").onclick = openSettings;

// Safari shows a button as pressed only when the page listens for touches.
document.addEventListener("touchstart", () => {}, { passive: true });
// iPhone and iPad show no tips over a button, even with a mouse or trackpad.
if (touch) {
  const tip = Object.assign(document.createElement("div"), { id: "tip", className: "pill", hidden: true });
  document.body.append(tip);
  let tipTimer = null;
  const away = () => { clearTimeout(tipTimer); tip.hidden = true; };
  addEventListener("pointerover", (e) => {
    away();
    const b = e.pointerType === "mouse" && e.target.closest(".round, .edge, #playpause, #weather");
    if (!b || !b.title) return;
    tipTimer = setTimeout(() => {
      tip.textContent = b.title;
      tip.hidden = false;
      const at = b.getBoundingClientRect(), side = at.left > innerWidth * 0.7;
      const x = side ? at.left - tip.offsetWidth - 10 : at.left + at.width / 2 - tip.offsetWidth / 2;
      const y = side ? at.top + at.height / 2 - tip.offsetHeight / 2 : at.top > 80 ? at.top - tip.offsetHeight - 10 : at.bottom + 10;
      tip.style.left = `${Math.max(10, x)}px`;
      tip.style.top = `${y}px`;
    }, 500);
  });
  addEventListener("pointerout", away);
  addEventListener("pointerdown", away);
}

// --- The guide, and the tabs it shares with Settings ------------------------

const dialogOpen = () => !!document.querySelector("dialog[open]");
function bindTabs(dialog) {
  const tabs = [...dialog.querySelectorAll("[role=tab]")];
  const select = (tab) => {
    for (const t of tabs) {
      t.setAttribute("aria-selected", t === tab);
      t.tabIndex = t === tab ? 0 : -1;
      $(t.getAttribute("aria-controls")).hidden = t !== tab;
    }
    dialog.querySelector(".panel-body").scrollTop = 0;
  };
  tabs.forEach((tab, i) => {
    tab.onclick = () => select(tab);
    tab.onkeydown = (e) => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: -1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      const next = tabs.at(to % tabs.length);
      select(next);
      next.focus();
    };
  });
  select(tabs[0]);
}
bindTabs($("settings"));
bindTabs($("guide"));
document.body.classList.toggle("touch", touch);
document.body.classList.toggle("phone", touch && Math.min(screen.width, screen.height) < 700);
for (const item of document.querySelectorAll("#guide-icons li")) { // the real buttons' icons
  const icon = Object.assign(document.createElement("span"), { className: "g" }), words = document.createElement("span");
  words.append(...item.childNodes);
  for (const id of item.dataset.icon.split(" ")) icon.append(...[...$(id).querySelectorAll("svg:not(.ring, .i-play)")].map((svg) => svg.cloneNode(true)));
  item.append(icon, words);
}
$("guide-icloud").append(...[...$("icloud-steps").childNodes].map((n) => n.cloneNode(true)));
function showGuide(tab = "tab-guide") {
  if (dialogOpen()) { if (!load("guided", false)) setTimeout(showGuide, 2500); return; }
  if (typeof tab !== "string") tab = "tab-guide";
  showFullscreen();
  $(tab).click();
  document.body.classList.remove("controls", "idle");
  $("guide").showModal();
  $(tab).focus({ preventScroll: true });
}
function closeGuide() {
  $("guide").close();
  save("guided", true);
  showControls();
}
$("guide-done").onclick = closeGuide;
$("guide").addEventListener("cancel", (e) => { e.preventDefault(); closeGuide(); });
$("guide").addEventListener("click", (e) => { if (e.target === $("guide")) closeGuide(); });

// --- Settings ---------------------------------------------------------------

function settingsOpen() { return $("settings").open; }
let chosenBefore = "";
const choiceKey = () => JSON.stringify([settings.mix, settings.albums.map((a) => a.id)]);

function openSettings() {
  if (dialogOpen()) return;
  chosenBefore = choiceKey();
  $("account").textContent = OneDrive.accountName() ? `Signed in as ${OneDrive.accountName()}` : "Signed in";
  showHidden();
  showFavoritesCount();
  $("tab-photos").click();
  $("find").value = "";
  showMixes();
  showChosen();
  document.body.classList.remove("controls", "idle");
  $("settings").showModal();
  $("done").focus({ preventScroll: true });
  showAlbums();
  showFolders();
}
function closeSettings() {
  $("settings").close();
  $("done").textContent = "Done";
  showControls();
  if (choiceKey() === chosenBefore && current) return;
  // A new choice shows a photo from it right away.
  upcoming = null;
  forward = [];
  loadLists();
  detour = null;
  setPaused(false);
  advance({ now: true });
}
$("done").onclick = closeSettings;
$("settings").addEventListener("cancel", (e) => { e.preventDefault(); closeSettings(); });
$("settings").addEventListener("click", (e) => { if (e.target === $("settings")) closeSettings(); });

function showMixes() {
  $("mixes").replaceChildren(...MIXES.map(([id, title, about]) => {
    const label = document.createElement("label");
    label.className = "choice";
    const radio = Object.assign(document.createElement("input"), { type: "radio", name: "mix", value: id, checked: settings.mix === id });
    radio.onchange = () => { settings.mix = id; saveSettings(); $("albums").hidden = id !== "albums"; loadLists(); };
    const text = document.createElement("span");
    text.append(title, Object.assign(document.createElement("small"), { textContent: about }));
    label.append(radio, text);
    return label;
  }));
  $("albums").hidden = settings.mix !== "albums";
}

const isChosen = (id) => settings.albums.some((a) => a.id === id);
function choose(source, on) {
  settings.albums = settings.albums.filter((a) => a.id !== source.id);
  if (on) settings.albums.push({ id: source.id, title: source.title });
  saveSettings();
  loadLists();
  showChosen();
  document.querySelectorAll("#albums input[type=checkbox]").forEach((box) => { box.checked = isChosen(box.value); });
}
/** How many are ticked in each source's section, shown beside its name. */
function showCounts() {
  const ticked = (apple) => settings.albums.filter((a) => a.id !== FAVORITES.id && !isSearch(a.id) && isICloud(a.id) === apple).length;
  for (const [id, n] of [["apple-count", ticked(true)], ["onedrive-count", ticked(false)]]) $(id).textContent = n ? `${n} ticked` : "";
}
/** What's ticked, wherever it is in the lists; tap one to take it out. */
function showChosen() {
  showCounts();
  const total = settings.albums.length;
  const summary = document.createElement("span");
  summary.textContent = !total ? "None ticked yet." : total === 1 ? "Playing 1 album:" : `Shuffling ${total} albums together:`;
  $("chosen").replaceChildren(summary, ...settings.albums.map((a) => {
    const n = listOf(a.id).length;
    const states = (isSearch(a.id) ? [CAMERA_ROLL.id, PICTURES.id] : a.id === FAVORITES.id ? [] : [a.id]).map((id) => OneDrive.listState(id)?.state);
    const finding = states.some((s) => !s || s === "reading");
    const found = n ? ` (${n.toLocaleString()}${finding ? "+" : ""})` : finding ? " (looking…)" : " (no photos)";
    const chip = Object.assign(document.createElement("button"), { type: "button", className: "chip", textContent: `${a.title}${found} ✕` });
    chip.setAttribute("aria-label", `Remove ${a.title}`);
    chip.onclick = () => { choose(a, false); $("albums-title").focus({ preventScroll: true }); };
    return chip;
  }));
}

/** A row to tick, with an Open button for a folder that may hold others. */
function row(source, open = null) {
  const div = Object.assign(document.createElement("div"), { className: "row" });
  if (editing && !open && source.id !== FAVORITES.id) {
    const button = Object.assign(document.createElement("button"), { type: "button", className: "remove", textContent: "−" });
    button.setAttribute("aria-label", `Take ${source.title} off the list`);
    button.onclick = () => takeOff(source);
    div.append(button, source.title);
    return div;
  }
  const label = document.createElement("label");
  const box = Object.assign(document.createElement("input"), { type: "checkbox", value: source.id, checked: isChosen(source.id) });
  box.onchange = () => choose(source, box.checked);
  const text = document.createElement("span");
  text.append(source.title);
  if (source.count != null) text.append(" ", Object.assign(document.createElement("small"), { textContent: `${source.count.toLocaleString()} ${source.count === 1 ? "item" : "items"}` }));
  label.append(box, text);
  div.append(label);
  if (open && source.count !== 0) {
    const button = Object.assign(document.createElement("button"), { type: "button", className: "quiet", textContent: "Open" });
    button.setAttribute("aria-label", `Open ${source.title}`);
    button.onclick = open;
    div.append(button);
  }
  return div;
}
const message = (text) => Object.assign(document.createElement("p"), { textContent: text });

let editing = false, albumRows = [], folderRows = [], trail = [], albumsNote = "", foldersNote = "", folderRun = 0;
function drawRows() {
  const wanted = $("find").value.trim().toLocaleLowerCase();
  const fits = (s) => s.title.toLocaleLowerCase().includes(wanted);
  const shown = (list) => list.filter((s) => fits(s) && !settings.removed.includes(s.id)).map((s) => row(s)), f = folderRows.filter(fits);
  $("album-list").replaceChildren(...shown([{ ...FAVORITES, count: favorites.length }, ...settings.searches.map(searchSource)]));
  $("apple-list").replaceChildren(...shown(settings.shared));
  $("onedrive-list").replaceChildren(...shown([CAMERA_ROLL, PICTURES, ...albumRows]), ...(albumsNote ? [message(albumsNote)] : []));
  if (wanted) $("apple-section").open = $("onedrive-section").open = true; // a search looks in both
  showCounts();
  $("folder-list").replaceChildren(...f.map((s) => row(s, () => { trail.push(s); $("find").value = ""; showFolders(); $("crumbs").focus({ preventScroll: true }); })),
    ...(foldersNote ? [message(foldersNote)] : !f.length ? [message(wanted ? "No folder here has that name." : "No folders in here.")] : []));
  $("crumbs").replaceChildren(...[{ title: "OneDrive" }, ...trail].flatMap((c, i) => {
    const button = Object.assign(document.createElement("button"), { type: "button", textContent: c.title, disabled: i === trail.length });
    button.onclick = () => { trail = trail.slice(0, i); showFolders(); $("crumbs").focus({ preventScroll: true }); };
    return i ? ["›", button] : [button];
  }));
}
$("find").oninput = drawRows;

/** Edit list: albums never used leave the list; a search or link is forgotten. */
function takeOff(source) {
  if (isSearch(source.id)) settings.searches = settings.searches.filter((w) => searchSource(w).id !== source.id);
  else if (isICloud(source.id)) settings.shared = settings.shared.filter((s) => s.id !== source.id);
  else settings.removed.push(source.id);
  choose(source, false);
  showEditing();
}
function showEditing() {
  $("edit-list").textContent = editing ? "Done editing" : "Edit list";
  $("edit-list").setAttribute("aria-pressed", editing);
  $("restore").hidden = !editing || !settings.removed.length;
  $("restore").textContent = `Bring back ${settings.removed.length} removed`;
  drawRows();
}
$("edit-list").onclick = () => { editing = !editing; showEditing(); };
$("restore").onclick = () => { settings.removed = []; saveSettings(); showEditing(); };

$("search-form").onsubmit = (e) => {
  e.preventDefault();
  const words = $("search-words").value.trim().replace(/\s+/g, " ").slice(0, 60);
  if (!plain(words).trim()) return;
  $("search-words").value = "";
  const same = settings.searches.find((w) => plain(w) === plain(words)) ?? words;
  settings.searches = [same, ...settings.searches.filter((w) => w !== same)].slice(0, 8);
  // One that no longer fits in the list stops playing, too.
  settings.albums = settings.albums.filter((a) => !isSearch(a.id) || settings.searches.some((w) => searchSource(w).id === a.id));
  choose(searchSource(same), true);
  drawRows();
  $("search-note").textContent = `Added ${same}. It fills up as your photos are read.`;
};

$("icloud-form").onsubmit = async (e) => {
  e.preventDefault();
  const link = $("icloud-link").value, id = albumID(link), say = (words) => { $("icloud-note").textContent = words; };
  if (!link.trim()) return;
  if (!id) {
    $("icloud-how").open = true;
    return say(isOldLink(link) ? "That’s an older shared album, which can’t play here yet. Upgrade it in Photos, then copy its new link. The steps are below."
      : "That isn’t a shared album link. It starts with photos.icloud.com/shared/album/. The steps are below.");
  }
  say("Opening the album…");
  try {
    const source = { id, title: await albumTitle(id) };
    settings.shared = [source, ...settings.shared.filter((s) => s.id !== id)];
    choose(source, true);
    drawRows();
    $("icloud-link").value = "";
    say(`Added ${source.title}. It fills up as its photos are found.`);
  } catch (e) {
    if (e instanceof OneDrive.Missing) $("icloud-how").open = true;
    say(e instanceof OneDrive.Missing ? "Apple says that album isn’t open to anyone with the link. Check its sharing options in Photos, then try again. The steps are below." : "Couldn’t reach iCloud just now. Please try again.");
  }
};

const why = (e) => (e instanceof OneDrive.SignedOut ? "Your sign-in ran out. Press Done to sign in again." : "Couldn’t reach OneDrive just now.");
async function showAlbums() {
  albumsNote = "Looking for your albums…";
  drawRows();
  try {
    const found = await OneDrive.albums();
    albumRows = found;
    albumsNote = found.length ? "" : "OneDrive didn’t list any albums. You can tick folders below instead.";
  } catch (e) {
    albumsNote = why(e);
  }
  drawRows();
}
async function showFolders() {
  const mine = ++folderRun;
  folderRows = [];
  foldersNote = "Opening…";
  drawRows();
  let rows = [], problem = "";
  try { rows = await OneDrive.folders(trail.at(-1)?.id); } catch (e) { problem = why(e); }
  if (mine !== folderRun) return; // another folder was opened meanwhile
  folderRows = rows;
  foldersNote = problem;
  drawRows();
}

const secondsText = (s) => (s < 60 ? `${s} seconds` : s === 60 ? "1 minute" : `${s / 60} minutes`.replace(".5", "½"));
$("seconds").max = STEPS.length - 1;
$("seconds").value = Math.max(0, STEPS.indexOf(settings.seconds));
$("seconds-label").textContent = secondsText(settings.seconds);
$("seconds").oninput = () => {
  settings.seconds = STEPS[$("seconds").value];
  $("seconds-label").textContent = secondsText(settings.seconds);
  $("seconds").setAttribute("aria-valuetext", secondsText(settings.seconds));
  saveSettings();
  schedule();
};
/** A menu, box or slider that keeps one setting. */
function menu(id, items, key, changed = () => {}) {
  $(id).replaceChildren(...items.map(([value, title]) => new Option(title, value)));
  const at = items.findIndex(([value]) => value === settings[key]);
  $(id).selectedIndex = Math.max(0, at);
  $(id).onchange = () => { settings[key] = items[$(id).selectedIndex][0]; saveSettings(); changed(); };
}
function tick(id, key, changed) {
  $(id).checked = settings[key];
  $(id).onchange = () => { settings[key] = $(id).checked; saveSettings(); changed(); };
}
menu("transition", TRANSITIONS, "transition");
menu("filter", Object.entries(FILTERS).map(([id, [title]]) => [id, title]), "filter", applyFilter);
function applyMatte() {
  stage.dataset.matte = settings.matte;
  $("matte-line").hidden = settings.fit !== "original";
}
menu("fit", FITS, "fit", () => { applyMatte(); reframe(); });
menu("matte", MATTES, "matte", applyMatte);
applyMatte();
menu("zen-sound", Sound.SOUNDS, "zenSound", updateSound);
menu("awake", AWAKE, "awake", keepAwake);
menu("clock-style", [["off", "Off"], ["time", "Time"], ["timeAndDate", "Time and date"]], "clock", showClock);
menu("weather-style", [["off", "Off"], ["temp", "Temperature"], ["tempSky", "Temperature and sky"]], "weather", updateWeather);
menu("night", NIGHTS, "night", applyFilter);
tick("zen", "zen", () => { upcoming = null; updateSound(); });
tick("sound-always", "soundAlways", updateSound);
tick("corner-fade", "cornerFade", flashCorner);
tick("sleep-on", "sleep", () => { awakeTonight = false; checkSleep(); });
$("zen-volume").value = settings.zenVolume;
$("zen-volume").oninput = () => { settings.zenVolume = Number($("zen-volume").value); saveSettings(); updateSound(); };
$("corner-seconds").value = settings.cornerSeconds;
$("corner-seconds").onchange = () => {
  settings.cornerSeconds = Math.min(600, Math.max(1, Math.round(Number($("corner-seconds").value)) || 10));
  settings.cornerFade = $("corner-fade").checked = true; // a number means fading is wanted
  $("corner-seconds").value = settings.cornerSeconds;
  saveSettings();
  flashCorner();
};
for (const [id, key] of [["sleep-from", "sleepFrom"], ["sleep-to", "sleepTo"]]) {
  $(id).value = settings[key];
  $(id).onchange = () => { settings[key] = $(id).value || settings[key]; $(id).value = settings[key]; saveSettings(); awakeTonight = false; checkSleep(); };
}
$("weather-unit").value = settings.fahrenheit ? "f" : "c";
$("weather-unit").onchange = () => { settings.fahrenheit = $("weather-unit").value === "f"; saveSettings(); showWeather(); };
$("weather-place").value = settings.town?.name ?? "";
$("weather-note").textContent = "Only the town you type is sent, to Open-Meteo. Nothing from your photos is.";
$("weather-form").onsubmit = async (e) => {
  e.preventDefault();
  const typed = $("weather-place").value.trim(), say = (text) => { $("weather-note").textContent = text; };
  if (!typed) return say("Type a town first.");
  say("Looking it up…");
  try {
    const town = await findTown(typed);
    if (!town) return say(`Couldn’t find “${typed}”. Try adding the state or country after a comma.`);
    settings.town = town;
    if (settings.weather === "off") $("weather-style").value = settings.weather = "tempSky";
    saveSettings();
    $("weather-place").value = town.name;
    say(`Showing the weather for ${town.name}.`);
    updateWeather();
  } catch { say("Couldn’t reach the weather service. Please try again."); }
};
$("fav-export").onclick = exportFavorites;
$("fav-import").onclick = () => $("fav-file").click();
$("fav-file").onchange = () => { const [file] = $("fav-file").files; if (file) importFavorites(file); $("fav-file").value = ""; };
function showHidden() {
  const count = (n, one, many) => (n ? [`${n.toLocaleString()} ${n === 1 ? one : many}`] : []);
  $("hidden-summary").textContent = [...count(hidden.size, "photo", "photos"), ...count(hiddenDays.size, "whole day", "whole days")].join(" and ") || "Nothing hidden";
  $("unhide").hidden = !hidden.size && !hiddenDays.size;
}
$("unhide").onclick = () => {
  hidden.clear();
  hiddenDays.clear();
  save("hidden", []);
  save("hidden-days", []);
  showHidden();
};
$("sign-out").onclick = async () => {
  await OneDrive.signOut();
  // Everything about the photos goes; how the slideshow looks and sounds stays.
  for (const key of ["seen", "favorites", "hidden", "hidden-days"]) localStorage.removeItem(`${STORE}-${key}`);
  Object.assign(settings, { mix: "shuffle", albums: [], searches: [], shared: [], removed: [] });
  saveSettings();
  location.reload();
};

// --- Start ------------------------------------------------------------------

async function start() {
  showClock();
  applyFilter();
  showFullscreen();
  updateWeather();
  const { CLIENT_ID = "" } = await import("./config.js").catch(() => ({}));
  if (!CLIENT_ID) return status("Almost ready", "This page still needs its Microsoft app ID. The README says how to add it.");
  OneDrive.setClientID(CLIENT_ID);
  const back = await OneDrive.finishSignIn();
  if (back && !back.ok) return welcome(back.quiet ? "Please sign in again" : "Life on Shuffle", back.quiet ? "Microsoft asks again now and then. Your albums and settings are still here." : back.message);
  if (!OneDrive.isSignedIn()) return welcome();
  loadLists();
  loadPlaces().then((ok) => {
    if (!ok) return;
    texts = new WeakMap(); // searches can go by place now
    found.clear();
    if (current) showPlace();
  });
  checkSleep();
  if (back && !back.quiet && !load("started", false)) {
    // The first time: choose what to show before anything plays.
    save("started", true);
    $("done").textContent = "Start";
    return openSettings();
  }
  advance();
}
start();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
