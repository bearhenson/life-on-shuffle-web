// Life on Shuffle · Web: a full-screen slideshow of your own OneDrive photos,
// with as many albums and folders as you like shuffled together. The
// slideshow comes from Pale Blue · Web and the mixes from the Mac app.
//   onedrive.js  signing in, albums, folders, photo lists and images
//   mixes.js     what plays: mixes, fair shares, and dealing the photos

import * as OneDrive from "./onedrive.js";
import { CAMERA_ROLL, Feed, MIXES, mixTitle, parts } from "./mixes.js";

const $ = (id) => document.getElementById(id);
const STORE = "life-on-shuffle-web";
const CREDIT_SECONDS = 6, HISTORY = 50, FAVORITES_KEEP = 1000;
const FAVORITES = { id: "favorites", title: "♥ Favorites" };
const PICTURES = { id: "special:photos", title: "Pictures" };
const STEPS = [10, 15, 20, 30, 45, 60, 90, 120, 180, 300, 600, 900, 1800];
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const touch = matchMedia("(hover: none)").matches || navigator.maxTouchPoints > 1;
const CONTROLS_SECONDS = touch ? 5 : 3.5;

// --- Kept in this browser ---------------------------------------------------

const load = (key, otherwise) => { try { return JSON.parse(localStorage.getItem(`${STORE}-${key}`)) ?? otherwise; } catch { return otherwise; } };
const save = (key, value) => { try { localStorage.setItem(`${STORE}-${key}`, JSON.stringify(value)); } catch { /* storage full */ } };

// albums: the ones ticked, [{ id, title }]; mix: one of MIXES.
const settings = { mix: "shuffle", albums: [], seconds: 15, clock: "off", ...load("settings", {}) };
const saveSettings = () => save("settings", settings);
let favorites = load("favorites", []);   // the photos' details, newest first
let hidden = new Set(load("hidden", [])); // ids

const feed = new Feed({
  listOf: (id) => (id === FAVORITES.id ? favorites : OneDrive.listOf(id)),
  isHidden: (id) => hidden.has(id),
  seen: load("seen", []),
});
const choice = () => parts(settings.mix, settings.albums, FAVORITES);
const sources = () => [...new Set(choice().map((c) => c.source.id))].filter((id) => id !== FAVORITES.id);

// --- Finding photos ---------------------------------------------------------

let current = null;     // { photo, source, mix, el, src }
let history = [], forward = [];
let upcoming = null;    // { item, ready: Promise<{ img, src } | null> }
let busy = false, again = false, paused = false, hungry = false, timer = null;

function loadLists() {
  for (const id of sources()) OneDrive.loadList(id, listChanged).catch(() => {});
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

function prepareNext() {
  if (upcoming || forward.length) return;
  const item = feed.next(choice());
  if (item) upcoming = { item, ready: fetchImage(item).catch(() => null) };
}

async function advance(opts = {}) {
  if (busy && opts.now) again = true; // a new choice: as soon as this one's up
  if (busy || !OneDrive.isSignedIn()) return;
  if (settingsOpen()) return schedule(5);
  loadLists(); // read again once a day
  busy = true;
  hungry = false;
  let problem = null;
  try {
    for (let tries = 0; tries < 8; tries++) {
      let item, ready = null;
      if (forward.length) item = forward.pop();
      else if (upcoming) { item = upcoming.item; ready = await upcoming.ready; upcoming = null; }
      else item = feed.next(choice());
      if (!item) return nothingToShow();
      if (hidden.has(item.photo.id)) continue;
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
  if (busy || !history.length) return;
  busy = true;
  const item = history.pop();
  try {
    const ready = await fetchImage(item);
    if (!hidden.has(current.photo.id)) forward.push(strip(current));
    await present(item, ready, { ...opts, backward: true });
  } catch (e) {
    $("prev").disabled = !history.length;
    if (e instanceof OneDrive.Missing) { current.el.style.transform = ""; note("That photo isn’t in OneDrive any more."); }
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
    status("No photos here", `Nothing in OneDrive fits “${mixTitle(settings.mix)}” yet. Try another choice.`, "Open Settings", openSettings);
  }
}

/** Something went wrong: keep the photo that's up, and try again. */
function trouble(e) {
  if (current?.el) current.el.style.transform = "";
  if (e instanceof OneDrive.SignedOut) return renewSignIn();
  OneDrive.forgetFailures();
  if (current) { note("Can’t reach OneDrive. Trying again soon."); return schedule(60); }
  hungry = true;
  status("Can’t reach OneDrive", "Check your connection. It keeps trying, too.", "Try again", () => advance());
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
  const shape = (img.naturalWidth / img.naturalHeight) / (innerWidth / innerHeight);
  if (shape < 0.8) {
    el.classList.add("fit");
    const behind = img.cloneNode();
    behind.className = "behind";
    behind.alt = "";
    el.append(behind);
  }
  el.append(img);
  $("stage").append(el);
  drift(img, shape);
  if (paused) img.getAnimations().forEach((a) => a.pause());
  const old = current;
  await transition(old?.el, el, backward, swipe, quick);
  old?.el.remove();
  if (old && !backward && !hidden.has(old.photo.id)) history = [...history, strip(old)].slice(-HISTORY);
  current = { ...item, el, src };
  save("seen", [...feed.seen]);
  $("prev").disabled = !history.length;
  showCaption();
  schedule();
  keepAwake();
  prepareNext();
}

/** A slow zoom toward a random point. A wide photo on an upright screen pans
 *  slowly across instead, so the whole scene shows. */
function drift(img, shape) {
  if (reduceMotion.matches) return;
  const timing = { duration: (settings.seconds + 4) * 1000, easing: "linear", fill: "forwards" };
  if (shape > 1.25) {
    img.style.width = `${shape * 100}%`;
    const ends = ["translateX(0%)", `translateX(${-(1 - 1 / shape) * 100}%)`];
    if (Math.random() < 0.5) ends.reverse();
    img.animate(ends.map((transform) => ({ transform })), timing);
  } else {
    img.style.transformOrigin = `${30 + Math.random() * 40}% ${30 + Math.random() * 40}%`;
    const zoom = ["scale(1)", shape < 0.8 ? "scale(1.03)" : "scale(1.09)"];
    if (Math.random() < 0.5) zoom.reverse();
    img.animate(zoom.map((transform) => ({ transform })), timing);
  }
}

function transition(from, to, backward, swipe, quick) {
  if (!from) return to.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reduceMotion.matches ? 0 : 900 }).finished;
  if (reduceMotion.matches) return Promise.resolve();
  if (swipe) { // carry on from where the finger let go
    const dir = backward ? -1 : 1, w = innerWidth;
    const timing = { duration: 340, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)", fill: "both" };
    from.animate([{ transform: `translateX(${swipe.offset}px)` }, { transform: `translateX(${-dir * w}px)` }], timing);
    return to.animate([{ transform: `translateX(${dir * w + swipe.offset}px)` }, { transform: "none" }], timing).finished;
  }
  return to.animate([{ opacity: 0 }, { opacity: 1 }], { duration: quick ? 450 : 1600, easing: "ease-in-out" }).finished;
}

let ring = null;
function schedule(seconds = settings.seconds) {
  clearTimeout(timer);
  ring?.cancel();
  if (paused || document.hidden) return;
  timer = setTimeout(() => advance(), seconds * 1000);
  ring = document.querySelector("#playpause .ring circle")
    .animate([{ strokeDashoffset: 232.5 }, { strokeDashoffset: 0 }], { duration: seconds * 1000, fill: "forwards" });
}

function setPaused(on) {
  if (paused === on || (on && !current)) return;
  paused = on;
  document.body.classList.toggle("paused", on);
  $("playpause").classList.toggle("is-paused", on);
  $("playpause").setAttribute("aria-label", on ? "Play" : "Pause");
  $("paused-pill").textContent = on ? "Paused" : "";
  document.querySelectorAll(".slide img").forEach((i) => i.getAnimations().forEach((a) => (on ? a.pause() : a.play())));
  keepAwake();
  schedule();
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
/** [the album or mix, the date taken, how long ago] */
function caption({ photo, source, mix }) {
  const date = photo.t != null && new Date(photo.t * 1000);
  return [
    mix ? (mix === "best" ? source.title : mixTitle(mix)) : source.title,
    date ? date.toLocaleDateString(undefined, { dateStyle: "full" }) : (photo.name ?? "A photo").replace(/\.\w+$/, ""),
    date ? ago(date) : "",
  ];
}

let captionTimer = null;
function showCaption() {
  const { photo } = current;
  [$("kicker").textContent, $("title").textContent, $("byline").textContent] = caption(current);
  $("links").replaceChildren();
  // Only a tap on the link sends the place to Google Maps.
  if (photo.lat != null) $("links").append(link("📍 Where it was taken", `https://www.google.com/maps/search/?api=1&query=${photo.lat},${photo.lng}`));
  if (photo.web) $("links").append(link("Open in OneDrive", photo.web));
  showHeart();
  document.body.classList.add("credit-on");
  clearTimeout(captionTimer);
  captionTimer = setTimeout(() => document.body.classList.remove("credit-on"), CREDIT_SECONDS * 1000);
}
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
  if (!current || busy) return;
  hidden.add(current.photo.id);
  save("hidden", [...hidden]);
  if (isFavorite(current.photo)) { favorites = favorites.filter((p) => p.id !== current.photo.id); save("favorites", favorites); }
  history = history.filter((h) => !hidden.has(h.photo.id));
  note("You won’t see that photo again. Nothing changed in OneDrive.");
  advance();
}

// --- Controls, messages and the clock ---------------------------------------

let controlsTimer = null, noteTimer = null;
function showControls() {
  if (settingsOpen()) return;
  document.body.classList.add("controls");
  document.body.classList.remove("idle");
  clearTimeout(controlsTimer);
  controlsTimer = setTimeout(hideControls, CONTROLS_SECONDS * 1000);
}
function hideControls() {
  clearTimeout(controlsTimer);
  if (settingsOpen()) return; // or the pointer would vanish over Settings
  // Someone using the keyboard keeps the button they're on.
  if (document.activeElement?.matches("button:focus-visible, a:focus-visible") || !$("status").hidden) { controlsTimer = setTimeout(hideControls, 1000); return; }
  document.body.classList.remove("controls", "credit-on");
  document.body.classList.add("idle");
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
  $("clock").hidden = settings.clock === "off";
  if ($("clock").hidden) return;
  const now = new Date();
  $("clock-time").textContent = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  $("clock-date").textContent = settings.clock === "timeAndDate" ? now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" }) : "";
  clockTimer = setTimeout(showClock, 60050 - (now % 60000));
}

// The screen stays on while photos play. Safari grants this only in a tap,
// so it's asked for again on each one.
let wakeLock = null;
async function keepAwake() {
  if (paused || document.hidden) { wakeLock?.release(); wakeLock = null; return; }
  if (wakeLock || !current || !navigator.wakeLock) return;
  try {
    wakeLock = await navigator.wakeLock.request("screen");
    wakeLock.addEventListener("release", () => { wakeLock = null; });
  } catch { /* not without a tap, or in low power mode */ }
}
for (const type of ["click", "touchend", "keydown"]) addEventListener(type, keepAwake, true);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { clearTimeout(timer); return; }
  showClock();
  keepAwake();
  if (current && OneDrive.isSignedIn()) schedule();
});

const fullscreenElement = () => document.fullscreenElement ?? document.webkitFullscreenElement;
const goFullscreen = document.documentElement.requestFullscreen ?? document.documentElement.webkitRequestFullscreen;
$("fullscreen").hidden = !goFullscreen || matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches || navigator.standalone === true;
function toggleFullscreen() {
  if (fullscreenElement()) (document.exitFullscreen ?? document.webkitExitFullscreen).call(document);
  else goFullscreen?.call(document.documentElement)?.catch?.(() => {});
}

// --- Taps, swipes, the mouse and keys ---------------------------------------
//   Swipe       next or previous        Tap     show or hide the controls
//   Double-tap  add to ♥ Favorites      Hold    Settings

let lastTouch = 0, gesture = null, tapTimer = null, lastTap = null;
const fromTouch = () => Date.now() - lastTouch < 800;
const toggleControls = () => (document.body.classList.contains("controls") ? hideControls() : showControls());
const stage = $("stage");

stage.addEventListener("touchstart", (e) => {
  lastTouch = Date.now();
  clearTimeout(gesture?.hold);
  if (e.touches.length !== 1) { gesture = null; return; }
  const { clientX: x, clientY: y } = e.touches[0];
  const g = gesture = { x, y, dx: 0, at: Date.now(), dragging: false, off: false };
  g.hold = setTimeout(() => { g.off = true; if (OneDrive.isSignedIn()) openSettings(); }, 650);
}, { passive: true });
stage.addEventListener("touchmove", (e) => {
  lastTouch = Date.now();
  const g = gesture;
  if (!g || g.off) return;
  const dx = e.touches[0].clientX - g.x, dy = e.touches[0].clientY - g.y;
  if (!g.dragging) {
    if (Math.hypot(dx, dy) < 12) return;
    clearTimeout(g.hold);
    if (Math.abs(dx) < Math.abs(dy) || busy || !current) { g.off = true; return; }
    g.dragging = true;
  }
  e.preventDefault();
  g.dx = dx > 0 && !history.length ? dx * 0.25 : dx; // nothing to go back to: resist
  current.el.style.transform = `translateX(${g.dx}px)`;
}, { passive: false });
stage.addEventListener("touchend", (e) => {
  lastTouch = Date.now();
  const g = gesture;
  gesture = null;
  clearTimeout(g?.hold);
  if (!g || g.off) return;
  if (g.dragging) {
    const flick = Math.abs(g.dx) / (Date.now() - g.at) > 0.45 && Math.abs(g.dx) > 20;
    const far = Math.abs(g.dx) > 60 || flick;
    if (far && g.dx < 0) advance({ swipe: { offset: g.dx } });
    else if (far && history.length) goBack({ swipe: { offset: g.dx } });
    else {
      current.el.animate([{ transform: `translateX(${g.dx}px)` }, { transform: "none" }], { duration: 220, easing: "ease-out" });
      current.el.style.transform = "";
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
  tapTimer = setTimeout(toggleControls, 300);
});
stage.addEventListener("touchcancel", () => {
  clearTimeout(gesture?.hold);
  if (gesture?.dragging && current) current.el.style.transform = "";
  gesture = null;
});
stage.addEventListener("click", (e) => {
  if (fromTouch()) return;
  clearTimeout(tapTimer);
  if (e.detail === 1) tapTimer = setTimeout(toggleControls, 260);
});
stage.addEventListener("dblclick", (e) => { if (!fromTouch()) favoriteAt(e.clientX, e.clientY); });
addEventListener("mousemove", (e) => { if (!fromTouch() && (e.movementX || e.movementY)) showControls(); });
document.addEventListener("focusin", showControls);
addEventListener("keydown", (e) => {
  if (settingsOpen() || e.metaKey || e.ctrlKey || e.altKey) return;
  if ((e.key === " " || e.key === "Enter") && e.target.closest("button, a")) return;
  showControls();
  if (e.key === " ") { e.preventDefault(); setPaused(!paused); }
  else if (e.key === "ArrowRight") advance({ quick: true });
  else if (e.key === "ArrowLeft") goBack({ quick: true });
  else if (e.key === "l" || e.key === "L") toggleFavorite();
  else if (e.key === "f" || e.key === "F") toggleFullscreen();
});
$("next").onclick = () => { showControls(); advance({ quick: true }); };
$("prev").onclick = () => { showControls(); goBack({ quick: true }); };
$("playpause").onclick = () => setPaused(!paused);
$("favorite").onclick = () => { showControls(); toggleFavorite(); };
$("dislike").onclick = hideCurrent;
$("fullscreen").onclick = toggleFullscreen;
$("gear").onclick = openSettings;

// --- Settings ---------------------------------------------------------------

function settingsOpen() { return $("settings").open; }
let chosenBefore = "";
const choiceKey = () => JSON.stringify([settings.mix, settings.albums.map((a) => a.id)]);

function openSettings() {
  if (settingsOpen()) return;
  chosenBefore = choiceKey();
  $("account").textContent = OneDrive.accountName() ? `Signed in as ${OneDrive.accountName()}` : "Signed in";
  $("hidden-summary").textContent = hidden.size ? `${hidden.size} ${hidden.size === 1 ? "photo" : "photos"}` : "Nothing hidden";
  $("unhide").hidden = !hidden.size;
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
/** What's ticked, wherever it is in the lists; tap one to take it out. */
function showChosen() {
  const total = settings.albums.length;
  const summary = document.createElement("span");
  summary.textContent = !total ? "None ticked yet." : total === 1 ? "Playing 1 album:" : `Shuffling ${total} albums together:`;
  $("chosen").replaceChildren(summary, ...settings.albums.map((a) => {
    const list = OneDrive.listState(a.id), n = list?.photos.length;
    const found = n ? ` (${n.toLocaleString()}${list.state === "reading" ? "+" : ""})` : list?.state === "done" ? " (no photos)" : "";
    const chip = Object.assign(document.createElement("button"), { type: "button", className: "chip", textContent: `${a.title}${found} ✕` });
    chip.setAttribute("aria-label", `Remove ${a.title}`);
    chip.onclick = () => { choose(a, false); $("albums-title").focus({ preventScroll: true }); };
    return chip;
  }));
}

/** A row to tick, with an Open button for a folder that may hold others. */
function row(source, open = null) {
  const div = Object.assign(document.createElement("div"), { className: "row" });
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

let albumRows = [CAMERA_ROLL, PICTURES], folderRows = [], trail = [], albumsNote = "", foldersNote = "", folderRun = 0;
function drawRows() {
  const wanted = $("find").value.trim().toLocaleLowerCase();
  const fits = (s) => s.title.toLocaleLowerCase().includes(wanted);
  const a = albumRows.filter(fits), f = folderRows.filter(fits);
  $("album-list").replaceChildren(...a.map((s) => row(s)), ...(albumsNote ? [message(albumsNote)] : []));
  $("folder-list").replaceChildren(...f.map((s) => row(s, () => { trail.push(s); $("find").value = ""; showFolders(); $("crumbs").focus({ preventScroll: true }); })),
    ...(foldersNote ? [message(foldersNote)] : !f.length ? [message(wanted ? "No folder here has that name." : "No folders in here.")] : []));
  $("crumbs").replaceChildren(...[{ title: "OneDrive" }, ...trail].flatMap((c, i) => {
    const button = Object.assign(document.createElement("button"), { type: "button", textContent: c.title, disabled: i === trail.length });
    button.onclick = () => { trail = trail.slice(0, i); showFolders(); $("crumbs").focus({ preventScroll: true }); };
    return i ? ["›", button] : [button];
  }));
}
$("find").oninput = drawRows;

const why = (e) => (e instanceof OneDrive.SignedOut ? "Your sign-in ran out. Press Done to sign in again." : "Couldn’t reach OneDrive just now.");
async function showAlbums() {
  albumsNote = "Looking for your albums…";
  drawRows();
  try {
    const found = await OneDrive.albums();
    albumRows = [CAMERA_ROLL, PICTURES, ...found];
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
$("clock-style").value = settings.clock;
$("clock-style").onchange = () => { settings.clock = $("clock-style").value; saveSettings(); showClock(); };
$("unhide").onclick = () => {
  hidden.clear();
  save("hidden", []);
  $("hidden-summary").textContent = "Nothing hidden";
  $("unhide").hidden = true;
};
$("sign-out").onclick = async () => {
  await OneDrive.signOut();
  // Everything about the photos goes; the time on each photo and the clock stay.
  for (const key of ["seen", "favorites", "hidden"]) localStorage.removeItem(`${STORE}-${key}`);
  Object.assign(settings, { mix: "shuffle", albums: [] });
  saveSettings();
  location.reload();
};

// --- Start ------------------------------------------------------------------

async function start() {
  showClock();
  const { CLIENT_ID = "" } = await import("./config.js").catch(() => ({}));
  if (!CLIENT_ID) return status("Almost ready", "This page still needs its Microsoft app ID. The README says how to add it.");
  OneDrive.setClientID(CLIENT_ID);
  const back = await OneDrive.finishSignIn();
  if (back && !back.ok) return welcome(back.quiet ? "Please sign in again" : "Life on Shuffle", back.quiet ? "Microsoft asks again now and then. Your albums and settings are still here." : back.message);
  if (!OneDrive.isSignedIn()) return welcome();
  loadLists();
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
