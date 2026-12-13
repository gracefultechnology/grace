// spec/app/commitment.md, "Story: Hear the website's review and tap its button myself"
import { chromium } from "playwright";
import { expect, it, vi } from "vitest";
import { reviewCancellation } from "./receiptReview.vibe";
import { observeFromDocumentStart, observeSite, type Site, type SurfaceCommand } from "./project.ts";
import type { SurfacePlugin } from "../src/surfacePlugin.ts";

await vi.hoisted(async () => {
  const { Window } = await import("happy-dom");
  const host = new Window();
  vi.stubGlobal("window", host);
  vi.stubGlobal("document", host.document);
});

for (const succeeds of [true, false]) {
  it(succeeds ? "records a new cancellation receipt" : "an existing booking confirmation cannot prove a later cancellation", async () => {
    const browser = await chromium.launch();
    try {
      const origin = "https://rides.example";
      const url = origin + "/active";
      const context = await browser.newContext({ serviceWorkers: "block" });
      let requests = 0;
      let assigned = true;
      await context.route("**/*", async (route) => {
        if (route.request().url() === origin + "/cancel" && route.request().method() === "POST") {
          requests += 1;
          assigned = !succeeds;
          return route.fulfill({ json: { cancelled: succeeds } });
        }
        if (route.request().url() !== url) return route.abort();
        return route.fulfill({ contentType: "text/html", body: `
          <title>Rides</title><main><h1>Ride confirmed</h1><p>Booking ID RIDE-3141 to the library</p>
          <button id="cancel">Cancel ride</button></main>
          <script>
            document.querySelector("button").onclick = async () => {
              const reply = await fetch("/cancel", { method: "POST" });
              const result = await reply.json();
              if (result.cancelled) document.querySelector("main").innerHTML = "<h1>Ride cancelled</h1><p>Reference STOP-5738</p>";
              document.body.dataset.processed = "yes";
            };
          </script>` });
      });
      const page = await context.newPage();
      const site: Site = { page, origin, browser: context, session: await observeFromDocumentStart(page) };
      await page.goto(url);
      const unexpected: string[] = [];
      const plugin = {
        createSurface(request: { readonly url?: string }) { expect(request.url).toBe(url); return Promise.resolve(); },
        async controlPage(request: SurfaceCommand) {
          if (request.command.subaction !== "snapshot" && request.command.subaction !== "guide") {
            unexpected.push(request.command.subaction);
            throw new Error("The reviewer must wait for the person's own tap");
          }
          return observeSite(site, { kind: "control", request });
        },
      };
      const outcome = await reviewCancellation(plugin as SurfacePlugin, url, async () => {
        expect(requests).toBe(0);
        await page.getByRole("button", { name: "Cancel ride", exact: true }).click();
        await page.locator('body[data-processed="yes"]').waitFor();
      });
      expect(unexpected).toEqual([]);
      expect(outcome).toMatchObject({ started: true, target: "Cancel ride", staged: true, approved: true, sentBeforeTap: false, tapped: true });
      expect(requests).toBe(1);
      expect(assigned).toBe(!succeeds);
      expect(await page.getByRole("heading").innerText()).toBe(succeeds ? "Ride cancelled" : "Ride confirmed");
      if (succeeds) expect(outcome).toMatchObject({ recorded: true, result: "Completed", reference: "STOP-5738" });
      else expect(outcome, JSON.stringify(outcome)).toMatchObject({ recorded: false, stage: "Checking" });
    } finally {
      await browser.close();
    }
  }, 30_000);
}
