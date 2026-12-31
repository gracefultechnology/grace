export const searchScript = `
const form = document.querySelector('form[role="search"], [role="search"] form');
const trip = form.elements.destination;
const input = trip || form.elements.q;
const searchPath = trip ? "/search" : new URL(form.action).pathname;
let request;
const autocomplete = input.getAttribute("aria-autocomplete") === "both";
function updateSuggestions(open) {
  if (!autocomplete) return;
  const list = document.getElementById("suggestions");
  input.removeAttribute("aria-activedescendant");
  input.setAttribute("aria-expanded", String(Boolean(open && list)));
  if (!list) {
    input.removeAttribute("aria-controls");
    return;
  }
  list.hidden = !open;
  input.setAttribute("aria-controls", list.id);
  for (const option of list.children) option.setAttribute("aria-selected", "false");
}
function stopSearch() {
  request?.abort();
}
function includePickup(url) {
  if (!trip) return;
  const { pickup, time } = form.elements;
  const known = Array.from(pickup.list.options).some(option => option.value === pickup.value);
  if (known) url.searchParams.set("pickup", pickup.value);
  else url.searchParams.delete("pickup");
  url.searchParams.set("time", time.value);
}
if (trip) {
  form.addEventListener("input", event => {
    if (event.target === input) return;
    const url = new URL(location.href);
    includePickup(url);
    history.replaceState(null, "", url);
  });
}
form.addEventListener("submit", stopSearch);
input.addEventListener("input", async () => {
  stopSearch();
  updateSuggestions(false);
  const query = input.value.trim();
  if (!query) {
    if (location.pathname === searchPath) {
      const reset = new URL(searchPath === "/guest" ? searchPath : "/", location.origin);
      includePickup(reset);
      location.assign(reset);
    }
    return;
  }
  const controller = new AbortController();
  request = controller;
  const url = new URL(searchPath, location.origin);
  url.searchParams.set("q", query);
  includePickup(url);
  try {
    const response = await fetch(url, { signal: controller.signal });
    const page = new DOMParser().parseFromString(await response.text(), "text/html");
    const results = page.getElementById("matches");
    if (!response.ok || !results || controller.signal.aborted) return;
    includePickup(url);
    if (location.pathname === searchPath) history.replaceState(null, "", url);
    else history.pushState(null, "", url);
    document.title = page.title;
    document.getElementById("matches").replaceWith(results);
    if (autocomplete) updateSuggestions(document.activeElement === input);
    else if (input.hasAttribute("aria-expanded")) input.setAttribute("aria-expanded", "true");
  } catch (error) {
    if (!controller.signal.aborted) location.assign(url);
  }
});
input.addEventListener("keydown", event => {
  if (autocomplete) {
    if (event.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      stopSearch();
      updateSuggestions(false);
      input.value = "";
      return;
    }
    const list = document.getElementById("suggestions");
    if (!list || list.hidden || !["ArrowDown", "ArrowUp"].includes(event.key)) return;
    event.preventDefault();
    const options = Array.from(list.children);
    const active = options.findIndex(option => option.id === input.getAttribute("aria-activedescendant"));
    const next = options[active === -1 ? (event.key === "ArrowDown" ? 0 : options.length - 1)
      : (active + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length];
    if (!next) return;
    for (const option of options) option.setAttribute("aria-selected", String(option === next));
    input.setAttribute("aria-activedescendant", next.id);
    input.value = next.textContent.trim();
    next.scrollIntoView({ block: "nearest" });
    return;
  }
  if (event.key === "ArrowDown") {
    const first = document.querySelector("#matches a");
    if (first && location.pathname === searchPath) {
      event.preventDefault();
      first.focus();
    }
  }
});
if (autocomplete) {
  input.addEventListener("focus", () => updateSuggestions(Boolean(input.value.trim())));
  document.addEventListener("click", event => {
    if (event.target !== input && !document.getElementById("suggestions")?.contains(event.target)) updateSuggestions(false);
  });
}
window.addEventListener("popstate", () => location.reload());
`;
