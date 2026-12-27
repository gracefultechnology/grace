// spec/app/browser.md, "Story: Enter a website and understand loading or failure"
import { randomUUID, X509Certificate } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

function websiteCa(encoded: string): X509Certificate {
  if (encoded.length > 8192 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw new Error("Expected one base64 DER certificate");
  const ca = new X509Certificate(Buffer.from(encoded, "base64"));
  if (ca.raw.toString("base64") !== encoded || ca.subject !== "CN=Vibestack temporary device test CA"
    || !ca.ca || !ca.checkIssued(ca) || !ca.verify(ca.publicKey) || ca.validFromDate.getTime() > Date.now()
    || ca.validToDate.getTime() <= Date.now() || ca.validToDate.getTime() - ca.validFromDate.getTime() > 48 * 3600000) {
    throw new Error("Expected an active, short-lived Vibestack simulator CA");
  }
  return ca;
}

export function stageWebsiteBrowser(encoded: string, app: string) {
  const ca = websiteCa(encoded);
  const output = "artifacts/website-twins/" + randomUUID();
  const resources = output + "/resources";
  const root = join(app, resources);
  for (const type of ["raw", "xml"]) mkdirSync(join(root, type), { recursive: true });
  writeFileSync(join(root, "raw/twins_test_ca.pem"), ca.toString());
  writeFileSync(join(root, "xml/network_security.xml"),
    '<network-security-config><base-config cleartextTrafficPermitted="false"><trust-anchors/></base-config><domain-config cleartextTrafficPermitted="false"><domain includeSubdomains="false">127.0.0.1</domain><trust-anchors><certificates src="@raw/twins_test_ca"/></trust-anchors></domain-config></network-security-config>');
  return { kind: "website" as const, output, resources };
}
