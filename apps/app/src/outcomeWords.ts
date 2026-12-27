// spec/app/billKind.md, "A page proves a payment only by saying so beside a number read from it, and a possible failure is not a failure"
import type { PageProof } from "../gen/app__billKind.ts";
import { dateWords, moneyWords } from "./billFacts.ts";

const failedWord = String.raw`(?:declined|rejected|refused|denied)`;
const failedWordEs = String.raw`(?:rechazad|declinad|denegad|fallid)[oa]`;
const spanishMoney = String.raw`(?:pago|tarjeta|transacci[oó]n|transferencia|pedido|reserva|solicitud|cancelaci[oó]n)`;

const statedFailures = [
  String.raw`(?<!\b(?:that|which|who)\s)\b(?:was|were|is|are|has\s+been|have\s+been|got)\s+(?:(?:not|un)\s*successful|(?:\w+ly\s+)?${failedWord})\b`,
  String.raw`(?<!\b(?:a|an|any|each|every)\s)\b(?:card|payment|transaction|transfer|order|booking|request|cancellation)\s+(?:${failedWord}|failed)\b(?=\s*(?:$|[.,;:!?—–-]|to\b|by\b|due\b|because\b))`,
  String.raw`^\W*(?:status\s*:\s*)?(?:${failedWord}|failed)\W*$`,
  String.raw`\b(?:bank|we|issuer|company)\s+(?:has\s+|have\s+)?${failedWord}\s+(?:the|this|that|your|it)\b`,
  String.raw`(?:\b(?:was|were|is|has|have|been|payment|order|booking|request|subscription|reservation|appointment|transfer|cancellation)\s+(?:not|never)|\b(?:was|were|is|has|have)n['’]t)\s+(?:been\s+)?(?:cancell?ed|submitted|confirmed|paid|processed|completed|booked|placed|approved)\b(?!\s+yet)`,
  String.raw`\b(?:unable\s+to|could\s+not|couldn['’]t|failed\s+to)\s+(?:cancel|submit|book|pay|complete|process|place|confirm)\b(?=\s*(?:$|[.!;,:]|(?:the|this|that|your|it|you|payment|transaction|order|booking|appointment|request|subscription)\b))`,
  String.raw`\b(?:could\s+not|couldn['’]t)\s+be\s+(?:processed|completed|submitted|confirmed|booked|placed|cancell?ed|approved)\b`,
  String.raw`\b(?:your|this)\s+(?:payment|card|transaction|order|booking|request)\s+(?:cannot|can['’]t)\s+be\s+(?:processed|completed)\b`,
  String.raw`\b(?:payment|card|transaction|order|it)\s+(?:did\s+not|didn['’]t)\s+go\s+through\b`,
  String.raw`\berror\s+(?:while\s+)?processing\b`,
  String.raw`^\W*(?:error\s*:?\s*)?insufficient\s+funds\b(?!\s+(?:fees?|charges?))`,
  String.raw`(?<!\bque\s)\b(?:fue|fueron|ha\s+sido|han\s+sido|est[aá]|es)\s+${failedWordEs}s?\b`,
  String.raw`(?<!\b(?:un|una|cada|cualquier|todo|toda)\s)\b${spanishMoney}\s+${failedWordEs}\b(?=\s*(?:$|[.,;:!?—–-]|por\b|debido\b|porque\b))`,
  String.raw`^\W*(?:estado\s*:\s*)?${failedWordEs}\W*$`,
  String.raw`\bno\s+se\s+(?:pudo|ha\s+podido)\b`,
  String.raw`(?<!\ba[uú]n\s)(?<!\btodav[ií]a\s)\bno\s+(?:fue|ha\s+sido)\s+(?:procesad|enviad|confirmad|pagad|cancelad|completad|aprobad)[oa]\b`,
  String.raw`\berror\s+al\s+procesar\b`,
  String.raw`^\W*(?:error\s*:?\s*)?fondos\s+insuficientes\b`,
].join("|");
const possibleFailure = String.raw`\b(?:will|may|might|could|can|would)\s+be\s+${failedWord}\b|\b(?:ser[aá]n?|puede\s+ser|podr[ií]a\s+ser)\s+${failedWordEs}s?\b`;

const conditionBefore = /\b(?:if|unless|whether|when(?:ever)?|once|until|any|in\s+case|in\s+the\s+event|(?:may|might|could|can|would)\s+(?:be|have\s+been)|si|cuando|a\s+menos\s+que|en\s+caso\s+de|cualquier|puede\s+ser|podr[ií]a\s+ser)\b/iu;
const conditionAfter = /\b(?:if|unless|whether|until|in\s+case|in\s+the\s+event|si|a\s+menos\s+que|en\s+caso\s+de|hasta\s+que)\b/iu;
const whenAfter = /\b(?:when(?:ever)?|once|cuando)\b/iu;
const presentTense = /^\W*(?:is|are|es|est[aá])\b/iu;

const pending = new RegExp([
  String.raw`\b(?:payment|transaction|transfer|request|order|booking|reservation|appointment|application)\s+(?:is\s+|status\s*:?\s+)?(?:still\s+|currently\s+|now\s+)?(?:pending|under\s+review|awaiting\s+(?:approval|review|confirmation))\b`,
  String.raw`\b(?:payment|transaction|transfer|request)\s+(?:is|status\s*:?)\s+(?:still\s+|currently\s+|now\s+)?(?:being\s+processed|processing)\b`,
  String.raw`^\W*(?:payment|transaction|transfer|request)\s+processing\W*$`,
  String.raw`(?<!\bno\s)\bpending\s+(?:payment|approval|review|confirmation)\b`,
  String.raw`\bwe\s*(?:are|['’]re)\s+(?:still\s+|currently\s+|now\s+)?processing\s+(?:your\s+|the\s+|this\s+)?(?:payment|transaction|transfer|request)\b`,
  String.raw`\b(?:payment|transaction|transfer|request|order|booking)\s+(?:is|was|has)\s+not\s+(?:been\s+)?(?:yet\s+(?:been\s+)?(?:processed|confirmed|approved|completed)|(?:processed|confirmed|approved|completed)\s+yet)\b`,
  String.raw`\b(?:pago|transacci[oó]n|transferencia|solicitud|pedido|reserva|cita)\s+(?:est[aá]\s+|sigue\s+)?(?:a[uú]n\s+|todav[ií]a\s+)?(?:pendiente|en\s+revisi[oó]n)\b`,
  String.raw`\b(?:pago|transacci[oó]n|transferencia|solicitud)\s+(?:(?:est[aá]\s+|sigue\s+)?(?:a[uú]n\s+|todav[ií]a\s+)?(?:en\s+proceso|siendo\s+procesad[oa])|se\s+est[aá]\s+procesando)\b`,
  String.raw`\bpendiente\s+de\s+(?:pago|aprobaci[oó]n|confirmaci[oó]n)\b`,
  String.raw`\bestamos\s+procesando\s+(?:su|el|la)\s+(?:pago|transacci[oó]n|transferencia|solicitud)\b`,
].join("|"), "iu");
const inWork = new RegExp([
  String.raw`\b(?:order|booking|reservation|appointment)\s+(?:is|status\s*:?)\s+(?:still\s+|currently\s+|now\s+)?(?:processing|being\s+(?:processed|prepared)|in\s+process)\b`,
  String.raw`\bwe\s*(?:are|['’]re)\s+(?:still\s+|currently\s+|now\s+)?(?:processing|preparing)\s+(?:your|the|this)\s+(?:order|booking|reservation)\b`,
  String.raw`\b(?:pedido|reserva)\s+(?:(?:est[aá]\s+|sigue\s+)?(?:siendo\s+procesad[oa]|en\s+proceso)|se\s+est[aá]\s+procesando)\b`,
  String.raw`\bestamos\s+(?:procesando|preparando)\s+su\s+(?:pedido|reserva)\b`,
].join("|"), "iu");

const codeWords = String.raw`(?:(?:\w+-digit|one[- ]time|single[- ]use|security|verification|authentication|access|sms|text)\s+)*(?:pass)?code\b(?!\s+[A-Z0-9-]*\d)`;
const codeWordsEs = String.raw`(?:c[oó]digo|clave)(?!\p{L})(?!\s+[A-Z0-9-]*\d)`;
const asksToVerify = new RegExp([
  String.raw`\b(?:enter|type|input)\s+(?:in\s+)?(?:(?:the|your|this|that|a)\s+)?${codeWords}`,
  String.raw`\b(?:sent|texted|emailed)\s+(?:you\s+)?(?:a|an|the|your)\s+${codeWords}`,
  String.raw`^\W*(?:one[- ]time|security|verification|authentication)\s+(?:pass)?code(?:\s+(?:is\s+)?(?:required|needed))?\W*$`,
  String.raw`\bapprove\s+(?:it|(?:this|the|your)\s+\w+)\s+(?:in|on|from|with)\s+(?:your|the)\s+(?:\w+\s+){0,2}(?:app|phone|device)\b`,
  String.raw`\b(?:ingres[ea]|introduzca|introduce|escrib[ae]|tecle[ea]|digit[ea])\s+(?:el|la|su|tu|este)\s+${codeWordsEs}`,
  String.raw`\b(?:enviad[oa]|enviamos|mandad[oa]|mandamos)\s+(?:un|una|el|la|su|tu)\s+${codeWordsEs}`,
  String.raw`^\W*c[oó]digo\s+de\s+(?:verificaci[oó]n|seguridad|un\s+solo\s+uso)\W*$`,
  String.raw`\bapru[eé]b(?:e|a)l[oa]\s+en\s+(?:la|su|tu)\s+(?:aplicaci[oó]n|app|tel[eé]fono)`,
].join("|"), "iu");

const sentencesOf = (text: string) => text.split(/(?<=[.!?;])\s+|[\r\n]+/u).map((sentence) => sentence.trim()).filter((sentence) => sentence !== "");

function isConditional(sentence: string, start: number, found: string): boolean {
  const upTo = sentence.slice(0, start + found.length);
  const clause = sentence.slice(start + found.length).replace(/[,;:—].*$/u, "");
  return sentence.endsWith("?") || conditionBefore.test(upTo) || conditionAfter.test(clause) ||
    (presentTense.test(found) && whenAfter.test(clause));
}

const failuresIn = (sentence: string) => [
  ...[...sentence.matchAll(new RegExp(statedFailures, "giu"))].map((found) => isConditional(sentence, found.index, found[0])),
  ...(new RegExp(possibleFailure, "iu").test(sentence) ? [true] : []),
];

export const statesFailure = (text: string): boolean =>
  sentencesOf(text).some((sentence) => failuresIn(sentence).includes(false));

export function outcomeWords(text: string, cardCodeLabels: readonly string[]): Pick<PageProof, "saysFailed" | "onlyIf" | "saysPending" | "saysInWork" | "asksToVerify"> {
  const sentences = sentencesOf(text);
  const failures = sentences.flatMap(failuresIn);
  const says = (words: RegExp) => sentences.some((sentence) => {
    const found = words.exec(sentence);
    return found !== null && !isConditional(sentence, found.index, "");
  });
  return {
    saysFailed: failures.length > 0,
    onlyIf: failures.length > 0 && !failures.includes(false),
    saysPending: says(pending),
    saysInWork: says(inWork),
    asksToVerify: sentences.some((sentence) => asksToVerify.test(sentence) && !cardCodeLabels.includes(sentence.replace(/[\s:*.]+$/u, "").toLowerCase())),
  };
}

const numberWord = String.raw`(?:#|n[ºo°]\.?(?!\p{L})|n\.\s?[ºo°]|num(?:ber|\.)|n[uú]mero|id|code|c[oó]digo)(?!\p{L})`;
const ownLabel = String.raw`(?:confirmation|reference|ref|receipt|confirmaci[oó]n|referencia|recibo)`;
const actLabel = String.raw`(?:order|booking|transaction|appointment|payment|reservation|request|pedido|reserva|cita|transacci[oó]n|pago|solicitud)`;
const notOf = String.raw`(?<!\p{L})(?<!\b(?:invoice|account|customer|bill|factura|cuenta)[ \t]+)`;
const value = String.raw`((?=[A-Z0-9-]*\d)[A-Z0-9][A-Z0-9-]{3,24})(?![A-Z0-9-]|[.,/]\d)`;
const is = String.raw`(?:(?:is|es)[ \t]*)?`;
const labelledNumber = new RegExp([
  String.raw`${notOf}${ownLabel}(?!\p{L})[ \t]*(?:${is}[:#-]?|${numberWord}(?:[ \t]+for[ \t]+(?:your|this|the)[ \t]+\p{L}+)?[ \t]*${is}[:#-]?|:[ \t]*#?)[ \t]*${value}`,
  String.raw`${notOf}${ownLabel}(?!\p{L})[ \t]*(?:${numberWord}[ \t]*:?|:)[ \t]*\r?\n[ \t]*#?${value}`,
  String.raw`${notOf}${actLabel}(?!\p{L})[ \t]*${numberWord}[ \t]*${is}[:#-]?[ \t]*(?:\r?\n[ \t]*)?#?${value}`,
  String.raw`(?<!\p{L})(?:n[uú]mero|c[oó]digo|n\.?\s?[ºo°]\.?)[ \t]+de[ \t]+(?:la[ \t]+|su[ \t]+)?${actLabel}(?!\p{L})[ \t]*${is}[:#-]?[ \t]*(?:\r?\n[ \t]*)?#?${value}`,
].join("|"), "giu");
const notReferences = [
  /^(?:1-)?\d{3}-\d{3}-\d{4}$/u,
  /^(?:1-)?8(?:00|33|44|55|66|77|88)-/u,
  /^(?:19|20)\d{2}$/u,
  /^\d{1,2}-\d{1,2}(?:-\d{2,4})?$/u,
  /^\d{4}-\d{1,2}-\d{1,2}$/u,
];

export const referenceNumbers = (text: string): readonly string[] =>
  [...text.matchAll(labelledNumber)].flatMap((match) => match.slice(1).filter(Boolean))
    .filter((shown) => !notReferences.some((shape) => shape.test(shown)));

const shownStatus = /^(?:(.*\b(?:status|estado))\s*:?\s+)?(?:payment\s+)?(?:(processing|in\s+progress|pending|procesando|en\s+proceso|pendiente)|(paid|completed?|posted|pagad[oa]|completad[oa])|(?:declined|rejected|failed|returned|rechazad[oa]|declinad[oa]|fallid[oa]))\W*$/iu;
const statusLabel = /\b(?:status|estado)\s*:?$/iu;
const labelsADate = /(?:\b(?:dates?|day|due|on|by|from|to|until|through|since|arriv\w+|deliver\w+|estimated|expected|fecha|vence|desde|hasta)|:)$/iu;
const startsWithDate = new RegExp(String.raw`^(${dateWords})(?!\d)`, "iu");
const onlyDate = new RegExp(String.raw`^(${dateWords})(?:,?\s+(?:at\s+)?\d{1,2}:\d{2}\s*(?:[ap]m)?)?$`, "iu");
const anyMoney = new RegExp(moneyWords, "u");
const onlyMoney = new RegExp(String.raw`^[-−+]?${moneyWords}$`, "u");
const labelOfNumber = new RegExp(String.raw`${ownLabel}|${actLabel}`, "iu");
const actBefore = new RegExp(String.raw`(?<!\p{L})${actLabel}[ \t]+$`, "iu");
const linesIn = (text: string) => text.split(/[\r\n]+/u).map((line) => line.replace(/\s+/gu, " ").trim()).filter((line) => line !== "");

/** @throws {never} */
export function listsSeveral(text: string, priorText: string): boolean {
  const lines = linesIn(text);
  const before = new Set(linesIn(priorText).map((line) => line.toLowerCase()));
  const isNew = (line: string) => !before.has(line.toLowerCase());
  const shown = new Map<string, Set<string>>();
  const note = (label: string, value: string) => shown.set(label, (shown.get(label) ?? new Set()).add(value.toLowerCase()));
  for (const [at, line] of lines.entries()) {
    const status = isNew(line) ? shownStatus.exec(line) : null;
    const above = lines[at - 1] ?? "";
    if (status) note(`status ${(status[1] ?? (statusLabel.test(above) ? above.replace(/\s*:$/u, "") : "")).toLowerCase()}`, status[2] ? "open" : status[3] ? "done" : "failed");
    const day = startsWithDate.exec(line);
    if (!day) continue;
    const following = lines.slice(at + 1, at + 3);
    const nextDay = following.findIndex((later) => startsWithDate.test(later));
    const below = onlyDate.test(line) && !labelsADate.test(above)
      ? following.slice(0, nextDay < 0 ? undefined : nextDay).find((later) => onlyMoney.test(later)) : undefined;
    const amount = anyMoney.exec(line)?.[0] ?? below;
    if (amount !== undefined && (isNew(line) || (below !== undefined && isNew(below)))) note("rows", `${day[1]} ${amount}`);
  }
  for (const match of text.matchAll(labelledNumber)) {
    const [value] = referenceNumbers(match[0]);
    if (value === undefined || priorText.toLowerCase().includes(value.toLowerCase())) continue;
    const act = actBefore.exec(text.slice(Math.max(0, match.index - 40), match.index))?.[0] ?? "";
    note(`number ${act}${labelOfNumber.exec(match[0])?.[0] ?? ""}`.toLowerCase(), value);
  }
  return [...shown.values()].some((values) => values.size > 1);
}
