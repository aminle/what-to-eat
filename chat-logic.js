
import { dishes } from "./recipes.js";
import { ingredientKey, ingredientName, ingredientsIn, normalize } from "./ingredients.js";

export const questionLimit = 500;

const estimates = {
  "nasi-lemak": 45,
  "char-kway-teow": 20,
  "rendang": 120,
  "nasi-kandar": 50,
  "laksa-sarawak": 55,
  "cendol": 15,
  "roti-canai": 90,
  "satay-ayam": 55,
  "ayam-masak-merah": 45,
  "ayam-buttermilk": 35,
  "ayam-masak-lemak": 40,
  "hokkien-mee": 20,
  "assam-laksa": 45,
  "chicken-rice": 50,
  "gulai-ikan-patin": 30,
  "bubur-lambuk": 55
};

const spicyDishes = new Set([
  "nasi-lemak", "rendang", "nasi-kandar", "laksa-sarawak", "ayam-masak-merah",
  "ayam-buttermilk", "ayam-masak-lemak", "assam-laksa", "gulai-ikan-patin"
]);
const seafood = ["Prawns", "Dried anchovies", "Mackerel", "Catfish"];
const preferences = new Set(["any", "spicy", "mild", "sweet", "savory"]);

function uniqueNames(names) {
  return [...new Map(names.map((name) => [ingredientKey(name), ingredientName(name)])).values()];
}

function cleanList(input) {
  if (!Array.isArray(input)) return [];
  return uniqueNames(input.filter((name) => typeof name === "string" && name.length <= 70 && normalize(name)))
    .slice(0, 16);
}

export function cleanIntent(value = {}) {
  const input = value && typeof value === "object" ? value : {};
  return {
    ingredients: cleanList(input.ingredients),
    excluded: cleanList(input.excluded),
    preference: preferences.has(input.preference) ? input.preference : "any",
    maxMinutes: Number.isInteger(input.maxMinutes) && input.maxMinutes >= 0 && input.maxMinutes <= 360
      ? input.maxMinutes : null,
    dish: typeof input.dish === "string" ? input.dish.trim().slice(0, 90) : "",
    usePantry: input.usePantry === true
  };
}

function getSpicePreference(text, previous) {
  if (/\b(?:not spicy|non spicy|no spicy food|no spice|mild|tahan pedas|tak nak pedas|tak pedas|tidak pedas|kurang pedas)\b/.test(text)) return "mild";
  if (/\b(?:spicy|spicier|pedas)\b/.test(text)) return "spicy";
  if (/\b(?:sweet|dessert|manis|pencuci mulut)\b/.test(text)) return "sweet";
  if (/\b(?:savoury|savory|masin)\b/.test(text)) return "savory";
  return previous;
}

export function namedDish(text) {
  const padded = " " + text + " ";
  return dishes.map((dish) => [dish, [dish.name, ...dish.searchTerms].map(normalize)])
    .flatMap(([dish, names]) => names.map((name) => ({ dish, name })))
    .filter(({ name }) => name.length >= 5 && padded.includes(" " + name + " "))
    .sort((first, second) => second.name.length - first.name.length)[0] || null;
}

export function readQuestion(question, last = {}) {
  const prior = cleanIntent(last);
  const text = normalize(question);
  const askForAnyDish = /\b(?:another dish|something else|different dish|any dish|resepi lain|menu lain)\b/.test(text);
  const title = namedDish(text);
  const afterTitle = title
    ? (" " + text + " ").replace(" " + title.name + " ", " ").trim()
    : text;
  const timed = text.match(/\b(\d{1,3})\s*(?:minutes?|mins?|minit|min)\b/);
  let maxMinutes = prior.maxMinutes;
  if (/\b(?:any time|no time limit|tak kisah masa)\b/.test(text)) maxMinutes = null;
  else if (timed) maxMinutes = Number(timed[1]);
  else if (/\b(?:quick|cepat)\b/.test(text)) maxMinutes = 25;

  const exclusionPattern = /\b(?:without|avoid|exclude|no|skip|don t eat|dont eat|cannot eat|allergic to|tanpa|jangan|tak nak|tidak mahu|tak makan)\b/;
  const included = [];
  const excluded = [];
  for (const clause of afterTitle.split(/\b(?:but|tapi|but i have|with|saya ada|i have|saya guna|saya pakai|using)\b/)) {
    const marker = exclusionPattern.exec(clause);
    if (!marker) {
      included.push(...ingredientsIn(clause));
      continue;
    }
    included.push(...ingredientsIn(clause.slice(0, marker.index)));
    const restriction = clause.slice(marker.index + marker[0].length);
    excluded.push(...ingredientsIn(restriction));
    if (/\b(?:seafood|makanan laut)\b/.test(restriction)) excluded.push(...seafood);
  }

  const addMore = /\b(?:also have|also got|also|tambah|ada juga|dan ada|plus)\b/.test(text);
  const ingredientList = included.length
    ? (addMore ? [...prior.ingredients, ...included] : included)
    : prior.ingredients;
  return cleanIntent({
    ingredients: ingredientList,
    excluded: [...prior.excluded, ...excluded],
    maxMinutes,
    preference: getSpicePreference(text, prior.preference),
    dish: title?.dish.name ?? (askForAnyDish ? "" : prior.dish),
    usePantry: /\b(?:pantry|saved ingredients|bahan saya|bahan yang disimpan|ingredient list)\b/.test(text) ||
      (prior.usePantry && included.length === 0)
  });
}

function matchesDishQuery(dish, query) {
  if (!query) return true;
  const space = normalize([dish.name, ...dish.searchTerms].join(" "));
  return normalize(query).split(" ").every((word) => space.includes(word));
}

function matchesTaste(dish, preference) {
  if (preference === "spicy") return spicyDishes.has(dish.id);
  if (preference === "mild") return !spicyDishes.has(dish.id);
  if (preference === "sweet") return dish.id === "cendol";
  if (preference === "savory") return dish.id !== "cendol";
  return true;
}

export function recommendRecipes(rawIntent, pantry = []) {
  const intent = cleanIntent(rawIntent);
  const available = uniqueNames(intent.usePantry ? [...intent.ingredients, ...pantry] : intent.ingredients);
  const stocked = new Set(available.map(ingredientKey));
  const excluded = new Set(intent.excluded.map(ingredientKey));
  const matches = [];

  for (const dish of dishes) {
    const minutes = estimates[dish.id];
    if (intent.maxMinutes !== null && minutes > intent.maxMinutes) continue;
    if (!matchesTaste(dish, intent.preference) || !matchesDishQuery(dish, intent.dish)) continue;
    if (dish.ingredients.some((ingredient) => excluded.has(ingredientKey(ingredient)))) continue;
    const missing = dish.ingredients.filter((ingredient) => !stocked.has(ingredientKey(ingredient)));
    const matched = dish.ingredients.length - missing.length;
    if (stocked.size && !matched && !intent.dish) continue;
    matches.push({ dish, minutes, matched, missing });
  }

  matches.sort((a, b) => {
    if (stocked.size) {
      const coverage = b.matched / b.dish.ingredients.length - a.matched / a.dish.ingredients.length;
      if (coverage !== 0) return coverage;
      if (a.matched !== b.matched) return b.matched - a.matched;
    }
    return intent.maxMinutes !== null ? a.minutes - b.minutes : 0;
  });
  return { available, matches: matches.slice(0, 3) };
}

export function summarizeIntent(rawIntent, available) {
  const intent = cleanIntent(rawIntent);
  const labels = [];
  if (available.length) labels.push(available.join(", "));
  if (intent.maxMinutes !== null) labels.push("up to " + intent.maxMinutes + " min");
  if (intent.preference !== "any") labels.push(intent.preference === "savory" ? "savoury" : intent.preference);
  if (intent.excluded.length) labels.push("without " + intent.excluded.join(", "));
  return labels.join(" · ");
}
