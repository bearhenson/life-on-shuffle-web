import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
globalThis.localStorage ??= { getItem: () => null };
const { photo } = await import("../site/onedrive.js");
const { hasWords, isThisTimeOfYear, parts, plain, CAMERA_ROLL } = await import("../site/mixes.js");
const { placeOf, readTowns, timeThere } = await import("../site/places.js");
const { weatherText } = await import("../site/weather.js");

test("a photo keeps its date, place, folder, description and camera", () => {
  const p = photo({ id: "a!1", name: "IMG_1.jpg", description: " Grandma’s 80th ", file: { mimeType: "image/jpeg" }, image: { width: 4000, height: 3000 },
    photo: { takenDateTime: "2019-06-03T12:00:00Z", cameraMake: "Apple", cameraModel: "iPhone 12", fNumber: 1.6, exposureNumerator: 1, exposureDenominator: 120, iso: 50, focalLength: 4.2 },
    location: { latitude: 47.6, longitude: -122.3 } }, "Party");
  assert.equal(p.camera, "Apple iPhone 12 · f/1.6 · 1/120 s · ISO 50 · 4.2 mm");
  assert.deepEqual([p.about, p.in, p.lat], ["Grandma’s 80th", "Party", 47.6]);
  assert.equal(photo({ id: "b", file: { mimeType: "image/png" }, photo: {} }).camera, undefined);
  assert.equal(photo({ id: "c", file: { mimeType: "image/jpeg" }, photo: { cameraMake: "Canon", cameraModel: "Canon EOS R5", iso: 0 } }).camera, "Canon EOS R5");
});

test("searches match the start of words, without accents or capitals", () => {
  const text = plain("Near Náxos, Greece Summer 2019");
  assert.ok(hasWords(text, plain("naxos 2019")));
  assert.ok(!hasWords(text, plain("axos")));
  assert.ok(!hasWords(text, plain("  ")));
});

test("right now is the six weeks either side of today, across New Year", () => {
  const now = new Date(2026, 11, 30);
  assert.ok(isThisTimeOfYear(new Date(2015, 0, 20), now));
  assert.ok(!isThisTimeOfYear(new Date(2015, 6, 1), now));
});

test("an album ticked twice over plays once in a mix", () => {
  const favorites = { id: "favorites" };
  assert.deepEqual(parts("best", [favorites, { id: "a" }], favorites).map((c) => c.source.id), ["favorites", "a"]);
  assert.equal(parts("now", [CAMERA_ROLL], favorites).length, 1);
});

test("places are named from the page's own list of towns", () => {
  readTowns(fs.readFileSync(new URL("../site/data/towns.txt", import.meta.url), "utf8"));
  assert.equal(placeOf(47.62, -122.35).name, "Seattle, WA");
  assert.equal(placeOf(48.858, 2.294).name, "Paris, France");
  assert.equal(placeOf(-16.8, -179.99).name, "Near Labasa, Fiji"); // across the date line
  assert.equal(placeOf(30, -150), null); // at sea
  assert.equal(timeThere(0, 0), ""); // before the time zones are read
});

test("weather reads naturally", () => {
  assert.equal(weatherText({ celsius: -0.3, code: 51, day: true }, false, true), "🌦️ 0°C Drizzle");
  assert.equal(weatherText({ celsius: 10, code: 0, day: false }, true, false), "🌙 50°F");
});
