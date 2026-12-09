
import { aliases, dishes } from "./recipes.js";

const $ = (selector) => document.querySelector(selector);
const dishByID = new Map(dishes.map((dish) => [dish.id, dish]));
const categories = ["All", "Rice", "Noodles", "Mains", "Snacks & sweets"];
const pages = new Set(["discover", "ingredients", "nearby", "history"]);
const normalize = (text) => text.toLowerCase().normalize("NFD")
  .replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const canonical = new Map();
for (const dish of dishes) {
  for (const ingredient of dish.ingredients) canonical.set(normalize(ingredient), ingredient);
}
for (const [ingredient, variants] of Object.entries(aliases)) {
  for (const variant of [ingredient, ...variants]) canonical.set(normalize(variant), ingredient);
}
const ingredientName = (text) => canonical.get(normalize(text)) || text.trim();
const ingredientKey = (text) => normalize(ingredientName(text));
const tokenPattern = new RegExp(
  "\\b(?:" + [...canonical.keys()]
    .sort((a, b) => b.length - a.length)
    .map((word) => word.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&"))
    .join("|") + ")\\b",
  "g"
);

const pantryKey = "what-to-eat.pantry";
const mealKey = "what-to-eat.meals";
const dateFormat = new Intl.DateTimeFormat("en-MY", { dateStyle: "medium", timeStyle: "short" });
const photoInputs = [$("#take-photo"), $("#choose-photo")];

function loadList(key, validate, failure) {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (!Array.isArray(value)) throw new Error("Invalid saved data");
    return value.filter(validate);
  } catch {
    failure();
    return [];
  }
}

let pantry = loadList(pantryKey, (value) => typeof value === "string", () => {
  $("#pantry-status").textContent = "Couldn’t open saved ingredients. You can still add ingredients for this visit.";
});
let historyUnavailable = false;
let meals = loadList(
  mealKey,
  (meal) => meal && typeof meal.id === "string" && typeof meal.name === "string" &&
    typeof meal.dish === "string" && typeof meal.date === "string" && Number.isFinite(Date.parse(meal.date)),
  () => {
    historyUnavailable = true;
    $("#history-status").textContent = "Couldn’t open saved meal history. Check that Safari or your browser allows site storage.";
  }
);
let category = "All";
let currentDish = null;
let editingIndex = null;
let locatingRequest = 0;
let ocrLoad;

function element(tag, text = "", className = "") {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function dishPhoto(dish) {
  const image = element("img");
  image.src = "./assets/" + dish.id + ".webp";
  image.alt = "";
  image.loading = "lazy";
  image.decoding = "async";
  return image;
}

function showPage() {
  const hash = location.hash.slice(1);
  const page = pages.has(hash) ? hash : "discover";
  for (const name of pages) {
    document.getElementById(name).hidden = name !== page;
    const link = document.querySelector('nav a[href="#' + name + '"]');
    if (name === page) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  if ($("#dish-dialog").open) $("#dish-dialog").close();
  window.scrollTo(0, 0);
}

function renderDiscover() {
  const words = normalize($("#dish-search").value).split(" ").filter(Boolean);
  const found = dishes.filter((dish) => {
    if (category !== "All" && dish.category !== category) return false;
    const searchSpace = normalize([dish.name, dish.description, ...dish.searchTerms].join(" "));
    return words.every((word) => searchSpace.includes(word));
  });
  $("#dish-count").textContent = found.length === 1 ? "1 recipe" : found.length + " recipes";
  $("#dish-empty").hidden = found.length > 0;
  $("#dish-grid").replaceChildren(...found.map((dish) => {
    const card = element("button", "", "card");
    card.type = "button";
    const copy = element("span", "", "card-copy");
    copy.append(element("span", dish.category, "tag"), element("span", dish.name, "card-title"));
    card.append(dishPhoto(dish), copy);
    card.addEventListener("click", () => openDish(dish));
    return card;
  }));
}

function renderFilters() {
  const filters = categories.map((name) => {
    const filter = element("button", name, "filter");
    filter.type = "button";
    filter.setAttribute("aria-pressed", String(name === category));
    filter.addEventListener("click", () => {
      category = name;
      for (const button of $("#dish-filters").children) {
        button.setAttribute("aria-pressed", String(button === filter));
      }
      renderDiscover();
    });
    return filter;
  });
  $("#dish-filters").replaceChildren(...filters);
}

function openDish(dish, missing = null) {
  currentDish = dish;
  $("#recipe-title").textContent = dish.name;
  $("#recipe-category").textContent = dish.category;
  $("#recipe-description").textContent = dish.description;
  $("#recipe-photo").src = "./assets/" + dish.id + ".webp";
  const missingText = $("#recipe-missing");
  missingText.hidden = missing === null;
  missingText.textContent = missing?.length
    ? "You still need " + missing.join(", ") + "."
    : "You have all the ingredients.";
  $("#recipe-ingredients").replaceChildren(...dish.ingredients.map((item) => element("li", item)));
  $("#recipe-steps").replaceChildren(...dish.steps.map((item) => element("li", item)));
  $("#recipe-status").textContent = "";
  $("#log-meal").textContent = "I ate this";
  $("#log-meal").disabled = false;
  const dialog = $("#dish-dialog");
  dialog.showModal();
  dialog.scrollTop = 0;
}

function savePantry() {
  try {
    localStorage.setItem(pantryKey, JSON.stringify(pantry));
    return true;
  } catch {
    return false;
  }
}

function setPantryMessage(text) {
  $("#pantry-status").textContent = savePantry()
    ? text : "Ingredients are available for this visit. Browser storage is unavailable.";
}

function stopEditing() {
  editingIndex = null;
  $("#ingredient-form button").textContent = "Add";
}

function renderPantry() {
  $("#pantry").replaceChildren(...pantry.map((name, index) => {
    const chip = element("li");
    const edit = element("button", name);
    edit.type = "button";
    edit.setAttribute("aria-label", "Edit " + name);
    edit.addEventListener("click", () => {
      editingIndex = index;
      $("#ingredient-input").value = name;
      $("#ingredient-form button").textContent = "Save edit";
      $("#ingredient-input").focus();
      $("#ingredient-input").select();
    });
    const remove = element("button", "×");
    remove.type = "button";
    remove.setAttribute("aria-label", "Remove " + name);
    remove.addEventListener("click", () => {
      pantry.splice(index, 1);
      setPantryMessage(name + " removed.");
      if (editingIndex === index) $("#ingredient-input").value = "";
      stopEditing();
      renderPantry();
      const next = $("#pantry").children[index]?.querySelector("button") || $("#ingredient-input");
      next.focus();
    });
    chip.append(edit, remove);
    return chip;
  }));
  renderMatches();
}

function addIngredients(names) {
  const known = new Set(pantry.map(ingredientKey));
  let added = 0;
  for (const input of names) {
    const name = ingredientName(input).slice(0, 90);
    const key = ingredientKey(name);
    if (!key || known.has(key) || pantry.length >= 100) continue;
    known.add(key);
    pantry.push(name);
    added++;
  }
  setPantryMessage(added ? "Ingredients updated." : "No new ingredients to add.");
  renderPantry();
}

function renderMatches() {
  const stocked = new Set(pantry.map(ingredientKey));
  const matches = dishes.map((dish) => {
    const missing = dish.ingredients.filter((item) => !stocked.has(ingredientKey(item)));
    const matched = dish.ingredients.length - missing.length;
    return { dish, missing, matched, coverage: matched / dish.ingredients.length };
  }).filter((result) => result.matched > 0);
  matches.sort((first, second) => second.coverage - first.coverage ||
    second.matched - first.matched || first.dish.name.localeCompare(second.dish.name));
  const empty = $("#matches-empty");
  empty.hidden = matches.length > 0;
  empty.textContent = pantry.length
    ? "No recipes match these ingredients. Try a different ingredient name or add another ingredient."
    : "Add an ingredient to see recipe matches.";
  $("#matches-list").replaceChildren(...matches.map(({ dish, matched, missing }) => {
    const result = element("button", "", "result result-open");
    result.type = "button";
    const copy = element("span", "", "result-copy");
    copy.append(
      element("strong", dish.name),
      element("span", matched + " of " + dish.ingredients.length + " ingredients matched"),
      element("span", missing.length ? "You still need " + missing.join(", ") + "." : "You have all the ingredients.", "missing")
    );
    result.append(dishPhoto(dish), copy);
    result.addEventListener("click", () => openDish(dish, missing));
    return result;
  }));
}

function loadOCR() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (ocrLoad) return ocrLoad;
  ocrLoad = new Promise((resolve, reject) => {
    const source = element("script");
    const timer = window.setTimeout(() => {
      source.remove();
      reject(new Error("Scanner download timed out"));
    }, 16000);
    source.src = "https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js";
    source.addEventListener("load", () => {
      clearTimeout(timer);
      if (window.Tesseract?.createWorker) resolve(window.Tesseract);
      else reject(new Error("Scanner failed to start"));
    }, { once: true });
    source.addEventListener("error", () => {
      clearTimeout(timer);
      source.remove();
      reject(new Error("Scanner download failed"));
    }, { once: true });
    document.head.append(source);
  }).catch((error) => {
    ocrLoad = undefined;
    throw error;
  });
  return ocrLoad;
}

function scanImage(file) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      try {
        const scale = Math.min(1, 1800 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = element("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext("2d");
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas);
      } catch (error) {
        reject(error);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("This image format could not be opened"));
    };
    image.src = url;
  });
}

function clearScan() {
  $("#review-form").hidden = true;
  $("#scan-suggestions").replaceChildren();
}

async function readLabel(file) {
  const status = $("#scan-status");
  clearScan();
  if (file.size > 20 * 1024 * 1024) {
    status.textContent = "Choose a photo smaller than 20 MB, or enter ingredients manually.";
    return;
  }

  let worker;
  let timeout;
  let stopped = false;
  for (const input of photoInputs) input.disabled = true;
  status.textContent = "Preparing the label reader…";

  try {
    const canvas = await scanImage(file);
    const engine = await loadOCR();
    const recognize = async () => {
      worker = await engine.createWorker("eng", 1);
      if (stopped) {
        await worker.terminate();
        return "";
      }
      status.textContent = "Reading your photo…";
      const result = await worker.recognize(canvas);
      return result.data.text;
    };
    const limit = new Promise((_, reject) => {
      timeout = window.setTimeout(() => reject(new Error("Reading timed out")), 45000);
    });
    const text = await Promise.race([recognize(), limit]);
    const names = [...new Set((normalize(text).match(tokenPattern) || []).map((item) => canonical.get(item)))].sort();
    if (!names.length) {
      status.textContent = "No known ingredients found. Try a clearer label or enter them manually.";
      return;
    }
    $("#scan-suggestions").replaceChildren(...names.map((name) => {
      const label = element("label");
      const check = element("input");
      check.type = "checkbox";
      check.value = name;
      check.checked = true;
      check.addEventListener("change", () => {
        $("#review-form button[type='submit']").disabled = !$("#scan-suggestions input:checked");
      });
      label.append(check, document.createTextNode(name));
      return label;
    }));
    $("#review-form button[type='submit']").disabled = false;
    $("#review-form").hidden = false;
    status.textContent = "Review the suggestions below.";
  } catch {
    status.textContent = "Couldn’t read the photo. Try a clearer JPG or PNG while online, or enter the ingredients manually.";
  } finally {
    stopped = true;
    window.clearTimeout(timeout);
    if (worker) worker.terminate().catch(() => {});
    for (const input of photoInputs) input.disabled = false;
  }
}

function showMapsSearch(place) {
  const term = $("#nearby-term").value.trim() || "restaurants and cafés";
  const link = $("#maps-link");
  const mapsURL = new URL("https://www.google.com/maps/search/");
  mapsURL.search = new URLSearchParams({ api: "1", query: term + " near " + place }).toString();
  link.href = mapsURL.href;
  link.hidden = false;
  $("#nearby-status").textContent = "Search ready for " + place + ".";
}

function renderHistory() {
  $("#history-empty").hidden = meals.length > 0 || historyUnavailable;
  $("#history-list").replaceChildren(...meals.map((meal) => {
    const row = element("article", "", "result");
    const dish = dishByID.get(meal.dish);
    if (dish) row.append(dishPhoto(dish));
    const detail = element("div", "", "result-copy");
    const date = element("time", dateFormat.format(new Date(meal.date)));
    date.dateTime = meal.date;
    detail.append(element("strong", meal.name), date);
    const remove = element("button", "Delete", "button danger");
    remove.type = "button";
    remove.setAttribute("aria-label", "Delete " + meal.name + " from history");
    remove.addEventListener("click", () => {
      const status = $("#history-status");
      if (saveHistory(meals.filter((item) => item.id !== meal.id))) {
        status.textContent = meal.name + " removed from history.";
        status.tabIndex = -1;
        status.focus();
      } else {
        status.textContent = "Couldn’t delete this meal. Check browser storage and try again.";
      }
    });
    row.append(detail, remove);
    return row;
  }));
}

function saveHistory(next) {
  if (historyUnavailable) return false;
  try {
    localStorage.setItem(mealKey, JSON.stringify(next));
    meals = next;
    renderHistory();
    return true;
  } catch {
    return false;
  }
}

window.addEventListener("hashchange", showPage);
$("#dish-search").addEventListener("input", renderDiscover);

$("#ingredient-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = $("#ingredient-input");
  if (editingIndex !== null) {
    const name = ingredientName(input.value);
    const key = ingredientKey(name);
    if (!key || name.length > 90) {
      $("#pantry-status").textContent = "Enter an ingredient name up to 90 characters.";
      return;
    }
    if (pantry.some((item, index) => index !== editingIndex && ingredientKey(item) === key)) {
      $("#pantry-status").textContent = name + " is already in your list.";
      return;
    }
    pantry[editingIndex] = name;
    setPantryMessage("Ingredient updated.");
    stopEditing();
    renderPantry();
  } else {
    if (!ingredientKey(input.value)) return;
    addIngredients(input.value.split(/[,;\n]+/));
  }
  input.value = "";
});

for (const input of photoInputs) {
  input.addEventListener("change", () => {
    const file = input.files[0];
    input.value = "";
    if (file) readLabel(file);
  });
}
$("#review-form").addEventListener("submit", (event) => {
  event.preventDefault();
  addIngredients([...$("#scan-suggestions").querySelectorAll("input:checked")].map((item) => item.value));
  clearScan();
  $("#scan-status").textContent = "";
});
$("#dismiss-scan").addEventListener("click", () => {
  clearScan();
  $("#scan-status").textContent = "";
  $("#choose-photo").focus();
});

$("#nearby-form").addEventListener("submit", (event) => {
  event.preventDefault();
  locatingRequest++;
  $("#use-location").disabled = false;
  const area = $("#nearby-area").value.trim();
  if (!area) {
    $("#maps-link").hidden = true;
    $("#nearby-status").textContent = "Enter a town or area to search.";
    $("#nearby-area").focus();
    return;
  }
  showMapsSearch(area);
});
$("#use-location").addEventListener("click", () => {
  const request = ++locatingRequest;
  const status = $("#nearby-status");
  const button = $("#use-location");
  $("#maps-link").hidden = true;
  if (!navigator.geolocation) {
    status.textContent = "Location is unavailable. You can search by town or area.";
    return;
  }
  status.textContent = "Getting your location…";
  button.disabled = true;
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    if (request !== locatingRequest) return;
    button.disabled = false;
    showMapsSearch(coords.latitude.toFixed(5) + ", " + coords.longitude.toFixed(5));
    status.textContent = "Search ready for your location.";
  }, (error) => {
    if (request !== locatingRequest) return;
    button.disabled = false;
    status.textContent = error.code === 1
      ? "Location access was denied. Enter a town or area to continue."
      : "Couldn’t get your location. Enter a town or area or try again.";
  }, { timeout: 8000, maximumAge: 60000 });
});
$("#nearby-form").addEventListener("input", () => {
  locatingRequest++;
  $("#use-location").disabled = false;
  $("#maps-link").hidden = true;
  $("#nearby-status").textContent = "";
});

$("#log-meal").addEventListener("click", () => {
  if (!currentDish) return;
  const meal = {
    id: crypto.randomUUID?.() ?? Date.now() + "-" + Math.random().toString(36).slice(2),
    dish: currentDish.id,
    name: currentDish.name,
    date: new Date().toISOString()
  };
  if (saveHistory([meal, ...meals])) {
    $("#recipe-status").textContent = "Saved to History.";
    $("#log-meal").textContent = "Added to History";
    $("#log-meal").disabled = true;
    $("#history-status").textContent = "";
  } else {
    $("#recipe-status").textContent = "Couldn’t save this meal. Check browser storage and try again.";
  }
});

showPage();
renderFilters();
renderDiscover();
renderPantry();
renderHistory();

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
