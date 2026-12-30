// The weather in the corner, from Open-Meteo (free, no key), as in Pale Blue
// · Web. Only the town typed in Settings is sent: never anything from a photo.

export const usesFahrenheit = () => ["US", "LR", "MM", "BS", "BZ", "KY", "PW", "FM", "MH"].includes((navigator.language.split("-")[1] ?? "").toUpperCase());

const SKY = {
  0: ["☀️", "Clear"], 1: ["🌤️", "Mostly clear"], 2: ["⛅️", "Partly cloudy"], 3: ["☁️", "Cloudy"], 45: ["🌫️", "Fog"], 48: ["🌫️", "Fog"],
  51: ["🌦️", "Drizzle"], 53: ["🌦️", "Drizzle"], 55: ["🌦️", "Drizzle"], 56: ["🌧️", "Freezing rain"], 57: ["🌧️", "Freezing rain"],
  61: ["🌧️", "Rain"], 63: ["🌧️", "Rain"], 65: ["🌧️", "Heavy rain"], 66: ["🌧️", "Freezing rain"], 67: ["🌧️", "Freezing rain"],
  71: ["🌨️", "Snow"], 73: ["🌨️", "Snow"], 75: ["🌨️", "Snow"], 77: ["🌨️", "Snow"], 80: ["🌦️", "Showers"], 81: ["🌦️", "Showers"], 82: ["🌧️", "Heavy showers"],
  85: ["🌨️", "Snow showers"], 86: ["🌨️", "Snow showers"], 95: ["⛈️", "Thunderstorm"], 96: ["⛈️", "Thunderstorm, hail"], 99: ["⛈️", "Thunderstorm, hail"],
};

/** "☁️ 48°F Drizzle" */
export function weatherText({ celsius, code, day }, fahrenheit, withSky) {
  let [icon, words] = SKY[code] ?? ["🌡️", ""];
  if (!day && code < 3) icon = code < 2 ? "🌙" : "☁️";
  const degrees = Math.round(fahrenheit ? celsius * 9 / 5 + 32 : celsius) || 0; // never "-0"
  return `${icon} ${degrees}°${fahrenheit ? "F" : "C"}${withSky && words ? ` ${words}` : ""}`;
}

async function ask(url, fields) {
  const r = await fetch(`${url}?${new URLSearchParams(fields)}`, { signal: AbortSignal.timeout(20e3) });
  if (!r.ok) throw new Error();
  return r.json();
}

/** A town by name; anything after a comma picks among those with the same
 *  name ("Portland, Maine"). Null when there's none. */
export async function findTown(text) {
  const [name, ...rest] = text.split(",").map((s) => s.trim()).filter(Boolean);
  if (!name) return null;
  const { results = [] } = await ask("https://geocoding-api.open-meteo.com/v1/search", { name, count: "10", language: "en", format: "json" });
  const hints = rest.join(" ").toLowerCase().split(/\s+/).filter(Boolean);
  const pick = results.find((x) => {
    const where = [x.admin1, x.admin2, x.country, x.country_code].join(" ").toLowerCase();
    return hints.every((h) => where.includes(h));
  });
  return pick ? { name: [...new Set([pick.name, pick.admin1, pick.country].filter(Boolean))].join(", "), lat: pick.latitude, lng: pick.longitude } : null;
}

export async function weatherAt({ lat, lng }) {
  const { current } = await ask("https://api.open-meteo.com/v1/forecast", { latitude: lat.toFixed(2), longitude: lng.toFixed(2), current: "temperature_2m,weather_code,is_day" });
  if (typeof current?.temperature_2m !== "number") throw new Error();
  return { celsius: current.temperature_2m, code: current.weather_code, day: current.is_day !== 0 };
}

/** AccuWeather's forecast page for the town; opened only when tapped. */
export const forecastURL = ({ lat, lng }) => `https://www.accuweather.com/en/search-locations?query=${lat.toFixed(4)},${lng.toFixed(4)}`;
