const form = document.getElementById("signup");
const errorBox = document.getElementById("signup-error");
const done = document.getElementById("signup-done");
const button = form.querySelector("button[type=submit]");
const label = button.textContent;

function fail(message, field) {
  errorBox.textContent = message;
  errorBox.hidden = false;
  if (field) field.focus();
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (button.disabled) return;
  const data = new FormData(form);
  const email = String(data.get("email") || "").trim();
  if (!email) return fail("Please enter your email address.", form.elements.email);
  if (!data.get("role")) {
    return fail("Please choose whether you're a senior, a caregiver, or other.", form.querySelector("input[name=role]"));
  }
  errorBox.hidden = true;
  button.disabled = true;
  button.textContent = "Sending…";
  try {
    const response = await fetch("/api/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        phone: data.get("phone"),
        role: data.get("role"),
        situation: data.get("situation"),
        website: data.get("website"),
        source: form.dataset.source,
      }),
    });
    const result = await response.json().catch(() => null);
    if (response.ok && result && result.ok) {
      document.getElementById("signup-done-email").textContent = email;
      form.hidden = true;
      done.hidden = false;
      done.focus();
      return;
    }
    fail((result && result.error) || "Something went wrong on our side. Please try again in a moment.");
  } catch {
    fail("We couldn't reach Grace just now. Please check your connection and try again.");
  }
  button.disabled = false;
  button.textContent = label;
});
