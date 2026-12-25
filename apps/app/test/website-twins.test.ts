// spec/app/browser.md, "Story: Enter a website and understand loading or failure"
import { execFileSync, spawnSync } from "node:child_process";
import { X509Certificate } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { stageWebsiteBrowser } from "../scripts/website-twins.ts";

test("the native test browser trusts a temporary simulator CA only on 127.0.0.1", () => {
  const directory = mkdtempSync(join(tmpdir(), "grace-twin-test-"));
  try {
    const certificate = (days: string) => execFileSync("openssl", ["req", "-new", "-x509", "-newkey", "ec",
      "-pkeyopt", "ec_paramgen_curve:P-256", "-nodes", "-keyout", "/dev/null", "-subj", "/CN=Vibestack temporary device test CA",
      "-addext", "basicConstraints=critical,CA:TRUE", "-days", days, "-outform", "DER"], { stdio: ["ignore", "pipe", "pipe"] }).toString("base64");
    const ca = certificate("1");
    for (const invalid of ["--release", ca + "!", certificate("3")]) expect(() => stageWebsiteBrowser(invalid, directory)).toThrow();
    expect(readdirSync(directory)).toEqual([]);
    const fixture = stageWebsiteBrowser(ca, directory);
    expect(fixture.kind).toBe("website");
    const root = join(directory, fixture.resources);
    const policy = readFileSync(join(root, "xml/network_security.xml"), "utf8");
    expect(policy).toContain('<base-config cleartextTrafficPermitted="false"><trust-anchors/></base-config>');
    expect(policy).toContain('<domain includeSubdomains="false">127.0.0.1</domain>');
    expect(policy.match(/<domain(?=[\s>])/g)).toHaveLength(1);
    expect(policy).not.toContain('cleartextTrafficPermitted="true"');
    expect(policy.match(/<certificates[^>]*>/g)).toEqual(['<certificates src="@raw/twins_test_ca"/>']);
    const issued = new X509Certificate(readFileSync(join(root, "raw/twins_test_ca.pem")));
    expect(issued.raw.toString("base64")).toBe(ca);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("the website certificate cannot be combined with a release build", () => {
  const result = spawnSync(process.execPath, [join(import.meta.dirname, "../scripts/android.ts"), "--release", "--website-twins", "invalid"],
    { encoding: "utf8", timeout: 25000 });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("Error: Use --website-twins with only the simulator certificate");
}, 30000);
