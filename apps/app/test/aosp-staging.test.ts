// spec/app/updates.md, "Story: Keep Grace and Grace OS up to date safely"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, onTestFinished, test } from "vitest";
import { loadNodeServicesLayer, stageProduct, TARGETS } from "../scripts/aosp.ts";

const mounts = ["system", "system_dlkm", "system_ext", "product", "vendor", "vendor_dlkm", "boot", "init_boot"];
const fstab = mounts.map((name) => `/dev/block/by-name/${name} /${name} ext4 ro wait,avb=vbmeta`).join("\n");

test.each(["pixel_tablet", "pixel10", "pixel10a"] as const)("every file the staged %s makefiles name is staged", async (name) => {
  const target = TARGETS[name];
  const root = mkdtempSync(path.join(tmpdir(), "grace-aosp-staging-"));
  onTestFinished(() => { rmSync(root, { recursive: true, force: true }); });
  const nodeLayer = await loadNodeServicesLayer();
  const staged = async (directory: string, aospSource?: string) => {
    const pending = path.join(root, directory);
    mkdirSync(pending);
    writeFileSync(path.join(pending, "product.mk"), "");
    const verifiedBoot = await stageProduct(target, pending, { hasBrowser: false, aospSource, nodeLayer });
    const makefiles = readdirSync(pending, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".mk"));
    const text = makefiles.map((file) => readFileSync(path.join(pending, file), "utf8")).join("\n");
    const named = [...text.matchAll(/vendor\/grace\/([\w./-]+)/g)].map((match) => match[1] ?? "");
    expect([...named, ...verifiedBoot].filter((file) => !existsSync(path.join(pending, file)))).toEqual([]);
    expect(named).toContain("brand/image-features/verified-boot/Android.mk");
    expect(verifiedBoot).toContain("brand/image-features/verified-boot/BoardConfig.mk");
    return verifiedBoot;
  };
  await staged("templates");

  const tree = path.join(root, "aosp", "vendor/google_devices", target.device, "proprietary");
  const board = readFileSync(path.join(root, "templates", "brand/image-features/verified-boot/BoardConfig.mk"), "utf8");
  const tables = [...(/_fstabs := (.*)/.exec(board)?.[1] ?? "").split(" "), "recovery/system/etc/recovery.fstab"];
  for (const table of tables) {
    mkdirSync(path.dirname(path.join(tree, table)), { recursive: true });
    writeFileSync(path.join(tree, table), fstab);
  }
  const fromSource = await staged("source", path.join(root, "aosp"));
  expect(fromSource).toEqual(expect.arrayContaining(tables.map((table) => `brand/image-features/verified-boot/${table}`)));
});
