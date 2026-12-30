import test from "node:test";
import assert from "node:assert/strict";
globalThis.localStorage ??= { getItem: () => null };
await import("../site/onedrive.js");
const { albumID, albumTitle, imageURL, albumURL, isOldLink, readAlbum } = await import("../site/icloud.js");

const CODE = "0AbC-dEf_GhIjKlMnOpQrStUv", ID = `icloud.${CODE}`;
const field = (value) => ({ value });
const copy = (size, type, w, h) => ({ [`res${size}FileType`]: field(type), [`res${size}Width`]: field(w), [`res${size}Height`]: field(h),
  [`res${size}Res`]: field({ downloadURL: `https://cvws.icloud-content.com/${size}/\${f}?e=1` }) });
const master = (recordName, fields) => ({ recordType: "CPLMaster", recordName, fields });
const asset = (recordName, of, fields = {}) => ({ recordType: "CPLAsset", recordName, fields: { masterRef: field({ recordName: of }), assetDate: field(1.5e12), ...fields } });
const sizes = { ...copy("Original", "public.heic", 4000, 3000), ...copy("JPEGFull", "public.jpeg", 4000, 3000), ...copy("JPEGMed", "public.jpeg", 2048, 1536), ...copy("JPEGThumb", "public.jpeg", 480, 360) };
// A made-up place, 47.5, -122.25, written the way Apple writes one.
const PLACE = "YnBsaXN0MDDYAQIDBAUGBwgJCgsMDQoOD1NhbHRWY291cnNlV2hvcnpBY2NTbGF0U2xvblVzcGVlZFl0aW1lc3RhbXBXdmVydEFjYyNAKQAAAAAAACO/8AAAAAAAACNAFAAAAAAAACNAR8AAAAAAACPAXpAAAAAAADNBwd4MQAAAACNACAAAAAAAAAgZHSQsMDQ6RExVXmdweYIAAAAAAAABAQAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAiw==";
const PAGES = [
  // The first photo's other record is on the next page.
  { records: [asset("a1", "m/1+=", { captionEnc: field(btoa("Lake day")), locationEnc: field(PLACE) }), master("m2", sizes), asset("a2", "m2", copy("JPEGFull", "public.jpeg", 3000, 3000))], continuationMarker: "more" },
  { records: [master("m/1+=", sizes), master("m3", { ...sizes, resOriginalFileType: field("com.apple.quicktime-movie") }), asset("a3", "m3"),
    master("m4", copy("JPEGFull", "public.jpeg", 640, 480)), asset("a4", "m4")] },
];
let passes = 0, shared = true;
globalThis.fetch = async (url, { body }) => {
  const sent = JSON.parse(body), answer = (o, status = 200) => new Response(JSON.stringify(o), { status });
  if (url.includes("/resolve")) {
    return answer({ results: [shared ? { zoneID: { zoneName: "z" }, share: { fields: { "cloudkit.title": field("Lake") } },
      anonymousPublicAccess: { token: `pass${++passes}`, databasePartition: "https://p1-ckdatabasews.icloud.com:443" } } : { serverErrorCode: "NOT_FOUND" }] });
  }
  if (url.includes("pass1&") || url.endsWith("pass1")) return answer({}, 401); // the first pass has run out
  if (url.includes("/lookup")) return answer({ records: PAGES.flatMap((p) => p.records).filter((r) => r.recordName === sent.records[0].recordName) });
  return answer(PAGES[sent.continuationMarker ? 1 : 0]);
};

test("only the new kind of album link is taken", () => {
  assert.equal(albumID(` https://photos.icloud.com/shared/album/${CODE}#Lake `), ID);
  assert.equal(albumID(`https://www.icloud.com/photos/#/sc,${CODE}/`), ID);
  assert.equal(albumID(`https://evil.example/shared/album/${CODE}`), null);
  assert.equal(albumURL(`${ID}.m/1+=`), `https://photos.icloud.com/shared/album/${CODE}`);
  assert.ok(isOldLink("https://www.icloud.com/sharedalbum/#B0abc"));
});

test("an album gives its photos, without videos or tiny pictures", async () => {
  const photos = [];
  await readAlbum(ID, (some) => photos.push(...some), () => false);
  assert.equal(passes, 2);
  assert.deepEqual(photos, [
    { id: `${ID}.a2`, w: 3000, h: 3000, t: 1.5e9 }, // edited: its own copy
    { id: `${ID}.m/1+=`, w: 4000, h: 3000, t: 1.5e9, lat: 47.5, lng: -122.25, about: "Lake day" },
  ]);
});

test("an image link is the smallest that fills the screen, and never HEIC", async () => {
  const id = `${ID}.m/1+=`;
  assert.equal(await imageURL(id, 1600), "https://cvws.icloud-content.com/JPEGMed/photo.jpg?e=1");
  assert.equal(await imageURL(id, Infinity), "https://cvws.icloud-content.com/JPEGFull/photo.jpg?e=1");
  await assert.rejects(imageURL(`${ID}.gone`, 1600));
});

test("an album that isn't open to anyone with the link says so", async () => {
  shared = false;
  await assert.rejects(albumTitle(ID), (await import("../site/onedrive.js")).Missing);
});
