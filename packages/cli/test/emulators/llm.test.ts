import { describe, expect, test } from "vitest";
import { assertNoSecrets, NAMESPACE_HEADER, redactPayload } from "vibestack/emulate";
import { startLlmEmulator } from "./llm.ts";

describe("CLI LLM external-service emulator", () => {
  test("serves strict canned OpenAI/Cerebras/Ollama and Cloudflare AI endpoints with faults and redaction", async () => {
    const llm = await startLlmEmulator();
    try {
      llm.setRules([
        {
          id: "plan-bill",
          match: (req) => req.prompt.includes("electricity"),
          respond: () => '{"action":"review_bill"}',
        },
      ], "bench-1");

      const accountsRes = await fetch(`${llm.origin}/client/v4/accounts`, {
        headers: { [NAMESPACE_HEADER]: "bench-1" },
      });
      expect(accountsRes.status).toBe(200);
      const accountsJson = (await accountsRes.json()) as { readonly result: readonly { readonly id: string }[] };
      const accountId = accountsJson.result[0]?.id ?? "";
      expect(accountId).toBe("cf_acct_emulated_01");

      const cfRunRes = await fetch(`${llm.origin}/client/v4/accounts/${accountId}/ai/run/@cf/qwen/test`, {
        method: "POST",
        headers: {
          [NAMESPACE_HEADER]: "bench-1",
          authorization: "Bearer cf-live-secret-token-9999999999",
          "content-type": "application/json",
        },
        body: JSON.stringify({ prompt: "Check electricity bill" }),
      });
      expect(cfRunRes.status).toBe(200);
      expect((await cfRunRes.json()) as { readonly result: { readonly response: string } }).toMatchObject({
        result: { response: '{"action":"review_bill"}' },
      });

      const unmatchedRes = await fetch(`${llm.origin}/v1/chat/completions`, {
        method: "POST",
        headers: { [NAMESPACE_HEADER]: "bench-1", "content-type": "application/json" },
        body: JSON.stringify({ model: "qwen", messages: [{ role: "user", content: "unexpected prompt" }] }),
      });
      expect(unmatchedRes.status).toBe(400);

      await llm.control.armFault({
        method: "POST",
        path: "/v1/chat/completions",
        namespace: "bench-1",
        status: 429,
        retryAfter: 2,
        remaining: 1,
      });
      const rateLimited = await fetch(`${llm.origin}/v1/chat/completions`, {
        method: "POST",
        headers: { [NAMESPACE_HEADER]: "bench-1", "content-type": "application/json" },
        body: JSON.stringify({ model: "qwen", messages: [{ role: "user", content: "Check electricity" }] }),
      });
      expect(rateLimited.status).toBe(429);

      const sseRes = await fetch(`${llm.origin}/v1/chat/completions`, {
        method: "POST",
        headers: { [NAMESPACE_HEADER]: "bench-1", "content-type": "application/json" },
        body: JSON.stringify({ model: "qwen", stream: true, messages: [{ role: "user", content: "Check electricity" }] }),
      });
      expect(sseRes.status).toBe(200);
      const sseBody = await sseRes.text();
      expect(sseBody).toContain("review_bill");
      expect(sseBody).toContain("data: [DONE]");

      const requests = await llm.control.requests({ namespace: "bench-1" });
      const sanitized = redactPayload(requests);
      assertNoSecrets(sanitized, "cli llm emulator requests");
      expect(JSON.stringify(sanitized)).not.toContain("cf-live-secret-token-9999999999");

      expect(llm.emulator.getState("bench-2").calls).toHaveLength(0);
    } finally {
      await llm.stop();
    }
  });
});
