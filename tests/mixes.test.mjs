// Run with: node --test tests/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { Feed, homeOf, isThisWeekInEarlierYear, matches, parts, shares, whereFrom, withoutTwins } from "../site/mixes.js";

const photos = (prefix, n, more = {}) => Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i}`, ...more }));
const album = (id) => ({ id, title: id });

test("several albums shuffle together, and nothing repeats until each has had its turn", () => {
  const lists = { a: photos("a", 40), b: photos("b", 40), c: photos("c", 40) };
  const feed = new Feed({ listOf: (id) => lists[id] });
  const choice = parts("albums", [album("a"), album("b"), album("c")], album("fav"));
  const shown = Array.from({ length: 30 }, () => feed.next(choice));
  assert.deepEqual([...new Set(shown.map((s) => s.source.id))].sort(), ["a", "b", "c"]);
  assert.equal(new Set(shown.map((s) => s.photo.id)).size, 30);
});

test("only the chosen albums play", () => {
  const lists = { a: photos("a", 5), b: photos("b", 5) };
  const feed = new Feed({ listOf: (id) => lists[id] ?? [] });
  for (let i = 0; i < 20; i++) assert.equal(feed.next(parts("albums", [album("b")], album("fav"))).source.id, "b");
});

test("a big album gets more turns, by the square root of its size", () => {
  const [big, small] = shares([{ mix: null, photos: photos("x", 1600) }, { mix: null, photos: photos("y", 100) }]);
  assert.ok(Math.abs(big / small - 4) < 1e-9);
});

test("each mix in Life on Shuffle takes an equal share", () => {
  const s = shares([{ mix: "week", photos: photos("w", 9) }, { mix: "longago", photos: photos("l", 9000) }]);
  assert.deepEqual(s, [0.5, 0.5]);
});

test("a small album plays round without repeating the last photo, and hidden photos never show", () => {
  const lists = { a: photos("a", 4) };
  const feed = new Feed({ listOf: (id) => lists[id], isHidden: (p) => p.id === "a0" });
  const choice = parts("albums", [album("a")], album("fav"));
  let last = null;
  for (let i = 0; i < 60; i++) {
    const { photo } = feed.next(choice);
    assert.notEqual(photo.id, "a0");
    assert.notEqual(photo.id, last);
    last = photo.id;
  }
});

test("an album whose photos are all hidden is passed over", () => {
  const lists = { a: photos("a", 2), b: photos("b", 2) };
  const feed = new Feed({ listOf: (id) => lists[id], isHidden: (p) => p.id.startsWith("a") });
  assert.equal(feed.next(parts("albums", [album("a"), album("b")], album("fav"))).source.id, "b");
  assert.equal(feed.next(parts("albums", [album("a")], album("fav"))), null);
});

test("a list that grows while it's being read is used straight away", () => {
  const list = [];
  const feed = new Feed({ listOf: () => list });
  const choice = [{ source: album("special:cameraroll"), mix: "lately" }];
  assert.equal(feed.next(choice), null);
  list.push({ id: "new", t: Date.now() / 1000 - 3600 });
  assert.equal(feed.next(choice).photo.id, "new");
});

test("this week, years ago: 3 days either side, across New Year, never this year", () => {
  const now = new Date(2026, 0, 2, 15);
  assert.ok(isThisWeekInEarlierYear(new Date(2020, 11, 30, 9), now));
  assert.ok(isThisWeekInEarlierYear(new Date(2021, 0, 5, 23), now));
  assert.ok(!isThisWeekInEarlierYear(new Date(2021, 0, 6), now));
  assert.ok(!isThisWeekInEarlierYear(new Date(2020, 11, 29, 23), now));
  assert.ok(!isThisWeekInEarlierYear(new Date(2026, 0, 2), now));
});

test("lately, long ago and away from home", () => {
  const now = new Date(2026, 5, 15);
  const at = (...d) => ({ t: new Date(...d) / 1000 });
  assert.ok(matches("lately", at(2026, 4, 1), null, now) && !matches("lately", at(2026, 0, 1), null, now));
  assert.ok(matches("longago", at(2021, 5, 14), null, now) && !matches("longago", at(2021, 5, 16), null, now));
  assert.ok(!matches("longago", {}, null, now));
  const home = homeOf([...photos("h", 25, { lat: 47.6, lng: -122.3 }), { id: "p", lat: 48.86, lng: 2.35 }]);
  assert.ok(matches("away", { lat: 48.86, lng: 2.35 }, home) && !matches("away", { lat: 47.7, lng: -122.2 }, home));
  assert.equal(homeOf(photos("h", 5, { lat: 1, lng: 1 })), null);
});

test("a photo in both OneDrive and Apple Photos counts once", () => {
  const apple = { id: "icloud.x.1", t: 1.5e9, w: 2048, h: 1536, lat: 47.5, lng: -122.25 };
  const copy = { ...apple, id: "A", t: apple.t - 7 * 3600, w: 3024, h: 4032 };
  const ids = (...photos) => withoutTwins(photos).map((p) => p.id);
  assert.deepEqual(ids(apple, copy), ["icloud.x.1"]);
  assert.deepEqual(ids(copy, apple), ["A"]);
  assert.deepEqual(ids(copy, { ...copy, id: "B" }), ["A", "B"]); // both in OneDrive
  assert.deepEqual(ids(apple, { ...copy, t: copy.t + 60 }), ["icloud.x.1", "A"]);
  assert.deepEqual(ids(apple, { ...copy, lat: undefined }), ["icloud.x.1", "A"]); // no place, hours apart
});

test("the More from… buttons say where their photos are", () => {
  const apple = photos("icloud.", 3), oneDrive = photos("o", 12);
  assert.equal(whereFrom([...oneDrive, ...apple]), "3 in Apple Photos, 12 on OneDrive");
  assert.equal(whereFrom(oneDrive), "12 on OneDrive");
  assert.equal(whereFrom(apple), "3 in Apple Photos");
});
