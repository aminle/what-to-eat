
import { aliases, dishes } from "./recipes.js";

export function normalize(text) {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

const canonical = new Map();
for (const dish of dishes) {
  for (const ingredient of dish.ingredients) canonical.set(normalize(ingredient), ingredient);
}
for (const [ingredient, variants] of Object.entries(aliases)) {
  for (const variant of [ingredient, ...variants]) canonical.set(normalize(variant), ingredient);
}

const ingredientPattern = new RegExp(
  "\\b(?:" + [...canonical.keys()].sort((a, b) => b.length - a.length)
    .map((word) => word.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&")).join("|") + ")\\b",
  "g"
);

export function ingredientName(text) {
  return canonical.get(normalize(text)) || text.trim();
}

export function ingredientKey(text) {
  return normalize(ingredientName(text));
}

export function ingredientsIn(text) {
  return [...new Set((normalize(text).match(ingredientPattern) || []).map((key) => canonical.get(key)))];
}
