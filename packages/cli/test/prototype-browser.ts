import { fileURLToPath } from "node:url";
import type { Browser } from "playwright";
import { buildPrototype, readCamilla, readLayerSources } from "../src/commands/proto.ts";

export const prototypeRoot = fileURLToPath(new URL("../../../", import.meta.url));

export async function prototypePage(
  browser: Browser,
  { servedHtml, search = "", timeout = 4500, fixedTimeUtc }: { servedHtml?: string; search?: string; timeout?: number; fixedTimeUtc?: string } = {},
) {
  const page = await browser.newPage({
    viewport: { width: 1700, height: 1100 },
    ...(fixedTimeUtc === undefined ? {} : { timezoneId: "UTC" }),
  });
  page.setDefaultTimeout(timeout);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const origin = `https://prototype.test/${search}`;
  const html = servedHtml ?? (search ? buildPrototype(readCamilla(prototypeRoot), readLayerSources(prototypeRoot)) : undefined);
  await page.route("**/*", (route) => html !== undefined && route.request().url() === origin
    ? route.fulfill({ contentType: "text/html", body: html })
    : route.abort());
  if (fixedTimeUtc !== undefined) await page.clock.setFixedTime(new Date(fixedTimeUtc));
  if (html === undefined) await page.setContent(buildPrototype(readCamilla(prototypeRoot), readLayerSources(prototypeRoot)));
  else await page.goto(origin);
  return { page, errors };
}
