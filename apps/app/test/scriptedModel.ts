type ScriptedAnswer = { readonly text: string; readonly actions: readonly object[]; readonly isQuestion: boolean; readonly answers: readonly string[] };
export type ScriptedModel = { readonly asked: string[]; reply: ScriptedAnswer };

export const plainAnswer: ScriptedAnswer = { text: "The model answered.", actions: [], isQuestion: false, answers: [] };
/** @throws {never} */
export const scriptedModel = (): ScriptedModel => ({ asked: [], reply: plainAnswer });

// spec/app/conversation.md, "Story: Talk or type without losing the conversation"
/** @throws {never} */
export const cloudModel = (model: ScriptedModel): typeof fetch => async (input, init) => {
  if (!(input instanceof Request ? input.url : String(input)).endsWith("/chat/completions")) return new Response(null, { status: 404 });
  model.asked.push(await new Response(init?.body).text());
  const chunk = { choices: [{ delta: { content: JSON.stringify(model.reply) } }] };
  return new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, { headers: { "content-type": "text/event-stream" } });
};
