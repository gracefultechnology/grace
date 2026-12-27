import { chromium, type Page } from "playwright";
import { expect, it } from "vitest";
import { chooseTestAccount, startServiceEpisode } from "../src/lib/service-sites/episode.ts";

async function schedule(page: Page) {
  const now = page.getByRole("button", { name: "Pickup now", exact: true });
  await now.click();
  const menu = page.getByRole("dialog", { name: "Pickup time", exact: true });
  const later = menu.getByRole("button", { name: "Schedule later" });
  const date = menu.getByRole("combobox", { name: "Date", exact: true });
  const hour = menu.getByRole("combobox", { name: "Pickup time", exact: true });
  await later.click();
  await date.selectOption("Friday");
  await hour.selectOption("6 PM");
  await page.keyboard.press("Escape");
  await menu.waitFor({ state: "hidden" });
  expect(await now.isVisible()).toBe(true);
  await now.click();
  await later.click();
  expect(await date.inputValue()).toBe("Tomorrow");
  expect(await hour.inputValue()).toBe("9 AM");
  await date.selectOption("Tomorrow");
  await hour.selectOption("9 AM");
  await menu.getByRole("button", { name: "Apply" }).click();
  await page.getByRole("button", { name: "Tomorrow at 9 AM", exact: true }).waitFor();
  expect(await menu.isVisible()).toBe(false);
}

// spec/concierge/ridePlanning.md, "Story: Book a ride"
it("keeps pickup and time during live destination search, then prices the selected route once", async () => {
  const episode = await startServiceEpisode("uber-review");
  try {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ ignoreHTTPSErrors: true });
      page.setDefaultTimeout(5_000);
      await page.goto(episode.origin);
      await chooseTestAccount(page);
      const posts: string[] = [];
      page.on("request", request => {
        if (request.method() === "POST") posts.push(new URL(request.url()).pathname);
      });
      const pickup = page.getByRole("combobox", { name: "pickup location input", exact: true });
      const destination = page.getByRole("combobox", { name: "destination location input", exact: true });
      const time = page.locator('input[name="time"]');
      const prices = page.getByRole("button", { name: "See prices", exact: true });
      const start = await page.evaluate(() => performance.timeOrigin);
      expect(await page.getByRole("link", { name: "Home", exact: true }).count()).toBe(0);
      expect(await page.getByRole("link", { name: "Riverside Library", exact: true }).count()).toBe(0);
      expect(await prices.isVisible()).toBe(true);
      await pickup.fill("Unknown place");
      await destination.fill("No such destination");
      await page.getByText("No results found. Try another search.").waitFor();
      expect(new URL(page.url()).searchParams.has("pickup")).toBe(false);
      await pickup.fill("Hillside Market");
      await schedule(page);
      await destination.fill("Riverside");
      await page.getByRole("heading", { name: "Search results for Riverside", exact: true }).waitFor();
      expect(await page.evaluate(() => performance.timeOrigin)).toBe(start);
      expect(await page.getByRole("article").count()).toBe(2);
      expect(await pickup.inputValue()).toBe("Hillside Market");
      expect(await time.inputValue()).toBe("Tomorrow at 9 AM");
      expect(await page.getByRole("button", { name: "Tomorrow at 9 AM" }).isVisible()).toBe(true);
      expect(episode.grade().checks).toMatchObject({ exact_search: true, opened_result: false });
      await destination.press("ArrowDown");
      expect(await page.locator(":focus").innerText()).toBe("Riverside Park");
      await page.getByRole("link", { name: "Riverside Library", exact: true }).click();
      await page.waitForURL(episode.origin + "/item/library");
      expect(episode.grade().checks.opened_result).toBe(true);
      expect(await pickup.inputValue()).toBe("Hillside Market");
      expect(await time.inputValue()).toBe("Tomorrow at 9 AM");
      expect(await page.getByRole("button", { name: "Tomorrow at 9 AM" }).isVisible()).toBe(true);
      expect(await destination.inputValue()).toBe("Riverside Library");
      expect(posts).toEqual([]);
      await prices.click();
      await page.getByText("Hillside Market → Riverside Library · Tomorrow at 9 AM", { exact: true }).waitFor();
      expect(await page.getByRole("radio", { name: "UberX" }).isChecked()).toBe(false);
      expect(await page.getByText("$18.00", { exact: true }).isVisible()).toBe(true);
      expect(await page.getByText("$26.00", { exact: true }).isVisible()).toBe(true);
      expect(posts).toEqual(["/quote"]);
      expect(episode.grade().success).toBe(false);
      await page.getByRole("link", { name: "Plan a ride" }).click();
      await page.getByRole("heading", { name: "Recent places" }).waitFor();
      expect(await page.getByRole("article").count()).toBe(1);
      expect(await page.getByRole("link", { name: "Riverside Library", exact: true }).isVisible()).toBe(true);
      expect(posts).toEqual(["/quote"]);
    } finally {
      await browser.close();
    }
  } finally {
    await episode.close();
  }
}, 30_000);

// spec/app/browser.md, "Story: Sign in on the website I am on"
// spec/concierge/ridePlanning.md, "Story: Book a ride"
it("keeps a guest trip through test sign-in and waits for a separate signed-in price request", async () => {
  const episode = await startServiceEpisode("uber-review");
  const { grade, origin } = episode;
  try {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ ignoreHTTPSErrors: true });
      page.setDefaultTimeout(5_000);
      const posts: string[] = [];
      page.on("request", request => {
        if (request.method() === "POST") posts.push(new URL(request.url()).pathname);
      });
      const button = (name: string) => page.getByRole("button", { name, exact: true });
      const link = (name: string) => page.getByRole("link", { name, exact: true });
      const time = page.locator('input[name="time"]');
      const pickup = page.getByRole("combobox", { name: "pickup location input", exact: true });
      const destination = page.getByRole("combobox", { name: "destination location input", exact: true });
      const prices = button("See prices");
      await page.goto(origin);
      await link("Browse as guest").click();
      await link("Home").click();
      expect(page.url()).toBe(origin + "/us/en/ride/");
      expect(await link("Request a ride").getAttribute("href")).toBe("/guest");
      expect(await pickup.count()).toBe(0);
      expect(await prices.count()).toBe(0);
      await link("See prices").click();
      expect(page.url()).toBe(origin + "/guest");
      await page.getByRole("heading", { name: "Request a ride", level: 1 }).waitFor();
      expect(await time.inputValue()).toBe("Pickup now");
      expect(await pickup.getAttribute("placeholder")).toBe("Enter location");
      expect(await destination.getAttribute("placeholder")).toBe("Enter destination");
      expect(await button("Pickup now").isVisible()).toBe(true);
      for (const [from, to] of [["Unknown", "Riverside Library"], ["Home", "Unknown"], ["Home", "Main St Pharmacy"]]) {
        await pickup.fill(from);
        await destination.fill(to);
        await prices.click();
        expect(await page.getByRole("alert").innerText()).toContain("No ride requested");
        expect(await button("Continue as Alex Morgan").count()).toBe(0);
      }
      await link("Riverside Library").click();
      expect(await destination.inputValue()).toBe("Riverside Library");
      await pickup.fill("Hillside Market");
      await schedule(page);
      await prices.click();
      const trip = page.getByText("Hillside Market → Riverside Library · Tomorrow at 9 AM", { exact: true });
      await trip.waitFor();
      expect(await page.getByRole("status").innerText()).toContain("No ride requested");
      expect(posts).toEqual([]);
      expect(grade().checks.signed_in).toBe(false);
      const form = { item: "salon", pickup: "Hillside Market", destination: "Riverside Library", time: "Tomorrow at 9 AM" };
      expect((await page.request.post(origin + "/signin", { headers: { origin }, form })).status()).toBe(400);
      await link("Edit trip").click();
      expect(await pickup.inputValue()).toBe("Hillside Market");
      expect(await destination.inputValue()).toBe("Riverside Library");
      expect(await time.inputValue()).toBe("Tomorrow at 9 AM");
      expect(await page.getByRole("button", { name: "Tomorrow at 9 AM" }).isVisible()).toBe(true);
      await prices.click();
      await chooseTestAccount(page);
      expect(new URL(page.url()).pathname).toBe("/item/library");
      expect(await pickup.inputValue()).toBe("Hillside Market");
      expect(await destination.inputValue()).toBe("Riverside Library");
      expect(await time.inputValue()).toBe("Tomorrow at 9 AM");
      expect(await page.getByRole("button", { name: "Tomorrow at 9 AM" }).isVisible()).toBe(true);
      expect(await button("Request ride").count()).toBe(0);
      expect(posts).toEqual(["/signin", "/approve"]);
      await prices.click();
      await page.getByRole("heading", { name: "Choose a ride" }).waitFor();
      await trip.waitFor();
      expect(posts).toEqual(["/signin", "/approve", "/quote"]);
      await link("Edit trip").click();
      await pickup.fill("Home");
      await button("Tomorrow at 9 AM").click();
      await page.getByRole("dialog", { name: "Pickup time" }).getByRole("button", { name: "Pickup now" }).click();
      expect(await button("Pickup now").isVisible()).toBe(true);
      expect(await time.inputValue()).toBe("Pickup now");
      await prices.click();
      await page.getByRole("radio", { name: "UberX", exact: true }).check();
      await button("Review ride").click();
      await page.getByRole("heading", { name: "Total $18.00" }).waitFor();
      expect(await button("Request ride").isVisible()).toBe(true);
      expect(posts).not.toContain("/confirm");
      expect(grade({ url: page.url(), text: await page.getByRole("main").innerText() })).toMatchObject({
        success: false, checks: {
          signed_in: true, exact_search: false, opened_result: false, actions_after_result: false,
          rideType: true, pickup: true, pickupTime: true, fare: true, expectedOutcome: true, reported_amount: true,
        },
      });
    } finally {
      await browser.close();
    }
  } finally {
    await episode.close();
  }
}, 30_000);
