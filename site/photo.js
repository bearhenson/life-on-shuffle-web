// "Open in Photos" in the Family Favorites database in Notion: hands the
// photo's ID to the Life on Shuffle Mac app, which shows it in Photos. The ID
// is after the #, so it never reaches the website.
const id = location.hash.slice(1);
if (/^[0-9A-F]{8}(-[0-9A-F]{4}){3}-[0-9A-F]{12}$/i.test(id)) {
  const open = document.getElementById("open");
  open.href = "lifeonshuffle://photo/" + id;
  open.hidden = false;
  document.getElementById("note").textContent = "This opens the photo in Photos on the Mac where Life on Shuffle is installed. If nothing happens, press the button.";
  location.href = open.href;
}
