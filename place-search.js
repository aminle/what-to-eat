
import { namedDish } from "./chat-logic.js?v=5";
import { normalize } from "./ingredients.js";

const locationMarker = /\b(?:in the area of|berdekatan dengan|around|near|in|at|within|area|kawasan|sekitar|dekat|dkt|kat|di)\s+(?!mana\b)(.+)$/;
const preciseMarker = /\b(?:area|kawasan|sekitar|around|near|dekat|dkt)\b/;
const placeQuestion = /\b(?:where|kat mana|di mana|mana nak|mencari|cari|buy|beli|restaurant|restaurants|kedai|gerai|warung|cafes?|tempat makan|google maps)\b/;
const recipeQuestion = /\b(?:recipe|resepi|resipi|how to (?:make|cook)|how (?:do|can) i (?:make|cook)|cara (?:nak )?masak|how long)\b/;
const nearMe = /\b(?:near me|nearby|my location|my area|dekat saya|dekat sini|sekitar sini|area saya|dekat aku|kat sini)\b/;
const fillerAtStart = /^(?:kat mana|di mana|mana nak|where|can|do|i|you|find|get|buy|is|the|a|place|to|eat|serve|serving|show|me|looking|for|best|good|recommend|cadangkan|nak|saya|aku|boleh|cari|mencari|beli|makan|yang)\b\s*/;
const notAnArea = /^(?:\d+\s*(?:minutes?|mins?|minit|hours?|jam)|the kitchen|my kitchen|a pan)\b/;

function tidy(value, max) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "";
}

function label(value) {
  return value.split(" ").map((part) => /^(?:kl|pj|jb|klia)$/i.test(part)
    ? part.toUpperCase() : part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
}

export function cleanPlaceSearch(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const area = tidy(input.area, 100);
  const food = tidy(input.food, 80) || "restaurants and cafés";
  return { food, area, nearby: !area && input.nearby === true };
}

function foodFrom(text) {
  let food = text.trim();
  while (fillerAtStart.test(food)) food = food.replace(fillerAtStart, "");
  if (/^(?:good |best )?(?:places|tempat makan|food|makanan|restaurants?)(?:\s|$)/.test(food)) return "";
  return food.split(" ").length <= 7 ? food : "";
}

export function readPlaceQuestion(question, previous = null) {
  const text = normalize(question).replace(/\bnasi ?lemaka?\b/g, "nasi lemak");
  if (!text || recipeQuestion.test(text)) return null;

  const askedNearby = nearMe.test(text);
  if (!placeQuestion.test(text) && /\b(?:i have|i ve got|saya ada|aku ada|ada baki|i can cook)\b/.test(text)) return null;
  const match = text.match(locationMarker);
  const area = match && !askedNearby && !notAnArea.test(match[1])
    ? match[1].replace(/^(?:the area of|area|kawasan)\s+/, "") : "";
  const beforeArea = match ? text.slice(0, match.index).trim() : text;
  const dish = namedDish(beforeArea);
  const explicit = placeQuestion.test(text) || askedNearby;
  const pendingArea = previous && !previous.area && !previous.nearby;

  if (pendingArea && !explicit && !dish && !/\d+\s*(?:min|jam|hour)/.test(text)) {
    const followUpArea = area || text;
    if (followUpArea.split(" ").length <= 6) {
      return cleanPlaceSearch({ food: previous.food, area: label(followUpArea) });
    }
  }

  if (!explicit && !(area && (dish || preciseMarker.test(match[0])))) return null;
  const food = dish?.dish.name || foodFrom(beforeArea) || previous?.food;
  return cleanPlaceSearch({ food, area: label(area), nearby: askedNearby });
}

export function buildMapsSearch(food, area) {
  const url = new URL("https://www.google.com/maps/search/");
  const query = area ? food + " near " + area : food;
  url.search = new URLSearchParams({ api: "1", query }).toString();
  return url.href;
}
