
import { assistantEndpoint } from "./chat-config.js";
import { cleanIntent, questionLimit, readQuestion, recommendRecipes, summarizeIntent } from "./chat-logic.js?v=5";
import { buildMapsSearch, cleanPlaceSearch, readPlaceQuestion } from "./place-search.js";

function element(tag, text = "", className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function showMessage(log, role, message, details = "") {
  const item = element("article", "", "chat-message " + (role === "You" ? "chat-user" : "chat-assistant"));
  item.append(element("p", role, "chat-speaker"), element("p", message));
  if (details) item.append(element("p", details, "chat-filters-used"));
  log.append(item);
  return item;
}

function recipeCard({ dish, matched, missing, minutes }, available, openDish) {
  const card = element("button", "", "chat-recipe");
  card.type = "button";
  card.append(element("strong", dish.name), element("span", "About " + minutes + " min"));
  if (available.length) {
    card.append(element("span", matched + " of " + dish.ingredients.length + " ingredients matched"));
    card.append(element("span", missing.length ? "You still need " + missing.join(", ") + "." : "You have all the ingredients."));
  }
  card.addEventListener("click", () => openDish(dish, available.length ? missing : null));
  return card;
}

function showPlaceReply(log, place, source, prepareNearby) {
  if (!place.area) {
    const message = showMessage(log, source, place.nearby
      ? "Use Nearby to search with your current location."
      : "Which town or area should I search near?");
    if (place.nearby) {
      const nearby = element("a", "Open Nearby", "button secondary chat-map");
      nearby.href = "#nearby";
      nearby.addEventListener("click", () => prepareNearby(place.food));
      message.append(nearby);
    }
    return;
  }

  const message = showMessage(log, source, "Search for " + place.food + " near " + place.area + ".");
  const link = element("a", "Open results in Google Maps", "button primary chat-map");
  link.href = buildMapsSearch(place.food, place.area);
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  message.append(link);
}

async function askAI(question, previous, place, accessCode) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(assistantEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + accessCode },
      body: JSON.stringify({ question, previous, place }),
      signal: controller.signal
    });

    if (response.status === 401) return { notice: "The AI access code was declined. Used the browser assistant for this reply." };
    if (response.status === 429) return { notice: "The AI is busy or has reached its usage limit. Used the browser assistant for this reply." };
    if (!response.ok) throw new Error("AI mode unavailable");

    const result = await response.json();
    if (result.provider !== "workers-ai" || !result.intent || typeof result.intent !== "object") {
      throw new Error("Invalid recipe filters");
    }
    return { intent: cleanIntent(result.intent), place: cleanPlaceSearch(result.place) };
  } catch {
    return { notice: "The AI is unavailable. Used the browser assistant for this reply." };
  } finally {
    clearTimeout(timer);
  }
}

export function initRecipeChat({ getPantry, openDish, prepareNearby }) {
  const container = document.getElementById("ask");
  const log = container.querySelector("#chat-log");
  const form = container.querySelector("#chat-form");
  const input = container.querySelector("#chat-question");
  const send = container.querySelector("#chat-send");
  const reset = container.querySelector("#chat-reset");
  const mode = container.querySelector("#chat-mode");
  const loading = container.querySelector("#chat-status");
  const aiSettings = container.querySelector("#chat-ai");
  const aiDialog = document.getElementById("chat-ai-dialog");
  const accessForm = aiDialog.querySelector("#chat-access-form");
  const accessInput = aiDialog.querySelector("#chat-access-code");
  const clearAccess = aiDialog.querySelector("#chat-access-clear");
  const exampleButtons = [...container.querySelectorAll("[data-chat-question]")];

  let previous = cleanIntent();
  let previousPlace = null;
  let code = "";
  let pending = false;

  function resetChat() {
    previous = cleanIntent();
    previousPlace = null;
    log.replaceChildren();
    showMessage(log, "Recipe assistant", "Apa nak makan? Ask what to cook or where to find a dish.");
    loading.textContent = "";
  }

  function showMode() {
    mode.textContent = code ? "Cloudflare AI selected" : "Browser mode";
    clearAccess.hidden = !code;
  }

  async function sendQuestion(question) {
    const text = question.trim();
    if (pending || !text || text.length > questionLimit) return;

    pending = true;
    input.value = "";
    send.disabled = true;
    reset.disabled = true;
    for (const example of exampleButtons) example.disabled = true;

    showMessage(log, "You", text);
    log.scrollTop = log.scrollHeight;
    loading.textContent = "Finding a match…";

    try {
      const localPlace = readPlaceQuestion(text, previousPlace);
      const canSearchLocally = localPlace?.area || localPlace?.nearby;
      const remote = canSearchLocally || !assistantEndpoint || !code
        ? {} : await askAI(text, previous, previousPlace, code);
      const place = canSearchLocally ? localPlace : remote.place ?? localPlace;

      if (place) {
        previousPlace = place;
        showPlaceReply(log, place, remote.place ? "Cloudflare AI" : "Recipe assistant", prepareNearby);
        return;
      }

      previousPlace = null;
      previous = remote.intent ?? readQuestion(text, previous);

      const { available, matches } = recommendRecipes(previous, getPantry());
      const summary = summarizeIntent(previous, available);
      if (remote.notice) showMessage(log, "Recipe assistant", remote.notice);
      const recipeCount = matches.length;
      const intro = recipeCount
        ? (recipeCount === 1 ? "Here’s a recipe that fits." : "Here are a few recipes to try.")
        : "I couldn’t find a match in our recipes. Try giving me more time, loosening an ingredient restriction, or asking for a different dish.";
      const response = showMessage(log, remote.intent ? "Cloudflare AI" : "Recipe assistant", intro, summary);
      if (recipeCount) {
        const cards = element("div", "", "chat-recipes");
        cards.append(...matches.map((match) => recipeCard(match, available, openDish)));
        response.append(cards);
      }
    } finally {
      loading.textContent = "";
      pending = false;
      send.disabled = false;
      reset.disabled = false;
      for (const example of exampleButtons) example.disabled = false;
      log.scrollTop = log.scrollHeight;
    }
  }

  input.maxLength = questionLimit;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    sendQuestion(input.value);
  });
  for (const example of exampleButtons) {
    example.addEventListener("click", () => sendQuestion(example.dataset.chatQuestion));
  }

  reset.addEventListener("click", () => {
    resetChat();
    input.value = "";
    input.focus();
  });

  aiSettings.hidden = !assistantEndpoint;
  aiSettings.addEventListener("click", () => aiDialog.showModal());
  aiDialog.addEventListener("close", () => {
    accessInput.value = "";
  });
  accessForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const nextCode = accessInput.value.trim();
    if (!nextCode) return;
    code = nextCode;
    showMode();
    aiDialog.close();
  });
  clearAccess.addEventListener("click", () => {
    code = "";
    showMode();
    aiDialog.close();
  });

  showMode();
  resetChat();
}
