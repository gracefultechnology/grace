const { S, X, esc, axi, addD, D0, dLong } = G;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DUE_DAYS = 14;
const CONFIRMATION = 'EH-2026-48817';
const SEND_MS = 1400;
const AGENCY_ANSWER_MS = 2600;
const UPLOAD_STOPPED = 'It didn’t send. The internet stopped. Tap Send again.';

Object.entries({
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  pill: '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  home: '<path d="M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  utensils: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
  list: '<path d="M3 12h.01"/><path d="M3 18h.01"/><path d="M3 6h.01"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M8 6h13"/>',
  landmark: '<path d="M3 22h18"/><path d="M6 18v-7"/><path d="M10 18v-7"/><path d="M14 18v-7"/><path d="M18 18v-7"/><path d="M12 2 20 7H4z"/>',
}).forEach(([name, path]) => {
  if (!G.AXP[name]) G.AXP[name] = path;
});

const benefitsStyle = document.createElement('style');
benefitsStyle.textContent = '#home .lc[data-app="benefits"] .gx-head{right:128px}#awin .gx-bn-wide{width:var(--gx-action-w);max-width:100%;height:64px;justify-content:center;margin:0}#awin .gx-bn-acts{margin-top:16px;flex-direction:column;align-items:center}#awin .gx-bn-col .gx-bn-wide{width:100%}#awin .gx-bn-due{color:var(--gx-foreground);font-weight:600}#awin .a-btn.gx-bn-quiet{background:none!important;box-shadow:none!important;color:var(--gx-primary)!important}#awin .gx-bn-answers{display:flex;flex-direction:column;gap:12px;margin-top:24px}#awin .gx-bn-tile{justify-content:flex-start;gap:12px;margin:0;min-height:96px}#awin .gx-bn-tile.gx-bn-picked{box-shadow:inset 0 0 0 3px var(--gx-primary)}#awin .gx-bn-tile .gx-bn-check{display:flex;color:var(--gx-primary)}';
document.head.append(benefitsStyle);

const money = (amount) => `$${amount.toLocaleString('en-US')}`;
const shortDate = (day) => `${FULL_MONTHS[day.getMonth()]} ${day.getDate()}`;
const longDate = (day) => `${dLong(day).split(',')[0]}, ${shortDate(day)}`;
const phoneDate = (day) => `${dLong(day).slice(0, 3)}, ${MONTHS[day.getMonth()]} ${day.getDate()}`;
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

const QUESTIONS = [
  { id: 'income', ask: 'About how much money do you get each month, all together?', tiles: [['Under $990', [0, 990]], ['$990 to $1,580', [991, 1580]], ['$1,580 to $1,780', [1581, 1780]], ['$1,780 to $2,440', [1781, 2440]], ['Over $2,440', [2441, 1e7]]] },
  { id: 'savings', ask: 'How much is in savings, not counting your home and car?', tiles: [['Under $9,000', [0, 8999]], ['$9,000 to $17,000', [9000, 17000]], ['Over $17,000', [17001, 1e9]]] },
  { id: 'heating', ask: 'Do you pay your own heating bill?', tiles: [['Yes', true], ['No', false]] },
  { id: 'help', ask: 'Do you need help with bathing, dressing or meals?', tiles: [['Yes', 'yes'], ['Sometimes', 'sometimes'], ['No', 'no']] },
];

const PROGRAMS = [
  { id: 'heating', name: 'Heating help', icon: 'flame', official: 'Home Energy Assistance Program', source: 'Ohio Department of Development', what: 'Puts a one-time credit on your heating bill.', how: 'paper', closesIn: 4, rules: [{ fact: 'heating' }, { fact: 'income', max: 2440 }] },
  { id: 'medicine', name: 'Help with medicine costs', icon: 'pill', official: 'Extra Help with Medicare drug costs', source: 'Social Security', what: 'Lowers what you pay for medicines.', how: 'online', rules: [{ fact: 'medicare' }, { fact: 'income', max: 1956 }, { fact: 'savings', max: 17600 }] },
  { id: 'medicare', name: 'Help with Medicare costs', icon: 'heart', official: 'Medicare Savings Program', source: 'Ohio Medicaid', mailTo: 'Ohio Medicaid, PO Box 1461, Columbus, OH 43216', what: 'Can pay your monthly Medicare bill.', how: 'paper', rules: [{ fact: 'medicare' }, { fact: 'income', max: 1780 }, { fact: 'savings', max: 9660 }] },
  { id: 'care', name: 'Care at home', icon: 'home', official: 'PASSPORT Medicaid waiver', source: 'Ohio Department of Aging', what: 'Can pay for help at home with bathing, dressing and meals.', how: 'phone', phone: '1-800-555-0142', office: 'Area Agency on Aging, 101 E High St, Springfield', rules: [{ fact: 'help' }] },
  { id: 'phone', name: 'Phone help', icon: 'phone', official: 'Lifeline', source: 'FCC', what: 'Takes money off a phone or internet bill each month.', have: true, rules: [] },
  { id: 'food', name: 'Food help', icon: 'utensils', official: 'Ohio Food Assistance', source: 'Ohio Job and Family Services', what: 'Puts money for groceries on a card each month.', how: 'phone', phone: '1-800-555-0175', rules: [{ fact: 'income', max: 1580 }] },
  { id: 'income', name: 'Income help', icon: 'coins', official: 'Supplemental Security Income', source: 'Social Security', what: 'Pays a monthly amount to people with very little income.', how: 'phone', phone: '1-800-555-0123', rules: [{ fact: 'income', max: 990 }] },
  { id: 'property', name: 'Property tax help', icon: 'landmark', official: 'Ohio Homestead Exemption', source: 'Ohio Taxation', what: 'Lowers property tax on a home you own and live in.', how: 'paper', rules: [{ fact: 'own' }] },
];
const inSentence = (program) => program.name.replace(/^[A-Z](?=[a-z])/, (first) => first.toLowerCase());
const programOf = (id) => PROGRAMS.find((program) => program.id === id) || null;

const bn = {
  setUp: true,
  started: false,
  checkedOn: addD(D0, -2),
  answers: {},
  cases: {},
  notForMe: new Set(),
  screen: 'list',
  program: null,
  question: 0,
  picked: {},
  reviewScroll: null,
  reviewFrom: null,
  site: null,
  focus: null,
};

const ANSWERED = {
  income: { label: '$1,580 to $1,780', value: [1581, 1780] },
  savings: { label: 'Under $9,000', value: [0, 8999] },
  heating: { label: 'Yes', value: true },
  help: { label: 'Sometimes', value: 'sometimes' },
};

function ruleOf(rule) {
  const answer = bn.answers[rule.fact];
  if (rule.fact === 'medicare') return { text: 'Medicare Part A and B', said: 'From your Medicare card', meets: true };
  if (rule.fact === 'own') return { text: 'You own your home', said: 'Saved: you rent your home', meets: false };
  if (rule.fact === 'heating') return { text: 'You pay your own heating bill', said: answer ? `You said ${answer.label.toLowerCase()}` : 'Not answered yet', meets: answer ? answer.value === true : null };
  if (rule.fact === 'help') return { text: 'You need help with bathing, dressing or meals', said: answer ? `You said ${answer.label.toLowerCase()}` : 'Not answered yet', meets: answer ? answer.value !== 'no' : null };
  const noun = rule.fact === 'income' ? 'Income' : 'Savings';
  const tail = rule.fact === 'income' ? ' a month' : '';
  if (!answer) return { text: `${noun} up to ${money(rule.max)}${tail}`, said: 'Not answered yet', meets: null };
  const [low, high] = answer.value;
  const said = (answer.said && answer.said[rule.max]) || answer.label;
  return { text: `${noun} up to ${money(rule.max)}${tail}`, said: `You said ${said.toLowerCase()}`, meets: high <= rule.max ? true : low > rule.max ? false : null };
}

function verdictOf(program) {
  if (program.have) return { kind: 'have', rules: [] };
  const rules = program.rules.map((rule) => ({ ...ruleOf(rule), fact: rule.fact, max: rule.max }));
  if (rules.some((rule) => rule.meets === false)) return { kind: 'unlikely', rules, failed: rules.find((rule) => rule.meets === false) };
  if (rules.some((rule) => rule.meets === null)) return { kind: 'need', rules, missing: rules.filter((rule) => rule.meets === null).map((rule) => rule.fact) };
  return { kind: 'may', rules };
}

function statusOf(program) {
  const verdict = verdictOf(program);
  const found = bn.cases[program.id];
  if (bn.notForMe.has(program.id)) return { kind: 'no', verdict };
  if (found && found.phase === 'sending') return { kind: 'sending', verdict, found };
  if (found) return { kind: found.phase, verdict, found };
  if (verdict.kind === 'may' && program.closesIn != null && program.closesIn <= DUE_DAYS) return { kind: 'due', verdict, due: addD(D0, program.closesIn) };
  return { kind: verdict.kind, verdict };
}

const ORDER = { more: 0, due: 1, may: 2, need: 3, sending: 4, mail: 4, sent: 5 };
const listed = () => PROGRAMS.map((program) => ({ program, status: statusOf(program) })).filter((row) => ORDER[row.status.kind] != null).sort((a, b) => ORDER[a.status.kind] - ORDER[b.status.kind]);
const checkedOnly = () => PROGRAMS.map((program) => ({ program, status: statusOf(program) })).filter((row) => ORDER[row.status.kind] == null);
const unanswered = () => QUESTIONS.filter((question) => !bn.answers[question.id]);

function glanceOf() {
  if (!bn.setUp) return { kind: 'notSetUp' };
  if (!bn.started) return { kind: 'start', status: 'Nothing checked yet' };
  const rows = listed();
  const first = (kind) => rows.find((row) => row.status.kind === kind);
  const urgent = first('more') || first('due');
  if (urgent) {
    const due = urgent.status.found ? urgent.status.found.due : urgent.status.due;
    const status = urgent.status.kind === 'more' ? `Needs a bank statement by ${longDate(due)}` : `${urgent.program.name} · apply by ${shortDate(due)}`;
    return { kind: 'nextStep', status, due };
  }
  const open = unanswered().length;
  if (open) return { kind: 'nextStep', status: `${plural(open, 'question')} to answer` };
  const may = rows.filter((row) => row.status.kind === 'may').length;
  if (may) return { kind: 'nextStep', status: `You may qualify for ${may}` };
  const mailing = first('mail');
  if (mailing) return { kind: 'waiting', status: `${mailing.program.name} · Asked Susan to mail it` };
  const waiting = rows.filter((row) => row.status.kind === 'sent').length;
  if (waiting) return { kind: 'waiting', status: `Waiting to hear on ${waiting}` };
  return { kind: 'allChecked', status: `Checked ${shortDate(bn.checkedOn)}` };
}

function rowLine(row) {
  const { status, program } = row;
  if (status.kind === 'more') return { text: `Send a bank statement by ${longDate(status.found.due)}`, due: longDate(status.found.due) };
  if (status.kind === 'due') return { text: `Apply by ${longDate(status.due)}`, due: longDate(status.due) };
  if (status.kind === 'need') return { text: plural(status.verdict.missing.length, 'more question') };
  if (status.kind === 'may') return { text: program.how === 'phone' ? 'You may qualify · call to apply' : 'You may qualify' };
  if (status.kind === 'sending') return { text: 'Sending to Susan…' };
  if (status.kind === 'mail') return { text: 'Asked Susan to mail it' };
  if (status.kind === 'sent' && status.found.by === 'susan') return { text: 'Susan mailed it · waiting to hear' };
  if (status.kind === 'sent') return { text: `Sent ${shortDate(status.found.at)} · waiting to hear` };
  if (status.kind === 'have') return { text: 'You have it' };
  if (status.kind === 'no') return { text: 'You said not for me' };
  const failed = status.verdict.failed;
  if (failed.fact === 'own') return { text: 'Only for a home you own · you rent' };
  return { text: `${failed.text.replace(' up to ', ' limit ')} · ${failed.said}` };
}

const markOf = (meets) => (meets === true
  ? `<span role="img" aria-label="Meets" style="display:flex;color:var(--gx-ok)">${axi('check', 30, 2.6)}</span>`
  : meets === false
    ? `<span role="img" aria-label="Does not meet" style="display:flex;color:var(--gx-muted-foreground)">${axi('x', 28, 2.6)}</span>`
    : `<span role="img" aria-label="Not known yet" style="display:flex;color:var(--gx-primary)">${axi('alert', 28, 2.2)}</span>`);

const iconTile = (icon, size) => `<span style="width:${size}px;height:${size}px;flex:none;border-radius:18px;display:flex;align-items:center;justify-content:center;background:var(--gx-card);color:var(--gx-primary)">${axi(icon, Math.round(size * 0.5), 2)}</span>`;
const chevron = () => `<span class="chev">${axi('chevR', 26, 2.2)}</span>`;
const section = (title) => `<h2 class="a-h2" style="margin:30px 0 12px">${esc(title)}</h2>`;
const fine = (text) => `<p class="a-s" style="margin:26px 0 0">${esc(text)}</p>`;

function programRow(row) {
  const line = rowLine(row);
  return `<div class="a-row" role="button" tabindex="0" data-ax="gx-bn-program:${row.program.id}" data-t="bn-${row.program.id}">${iconTile(row.program.icon, 60)}<div style="min-width:0"><div class="a-ttl">${esc(row.program.name)}</div><div class="a-sub">${line.due ? esc(line.text).replace(esc(line.due), `<span class="gx-bn-due">${esc(line.due)}</span>`) : esc(line.text)}</div></div>${chevron()}</div>`;
}

function startView() {
  return LAYER.ui.empty({ icon: 'coins', title: 'Nothing checked yet', line: 'Grace can find help you may get with heating, medicine, food and care at home. Answer a few questions to start.', action: `<button class="a-btn prom" data-ax="gx-bn-start" data-t="bn-start">${START_LABEL()}</button>` });
}

const START_LABEL = () => 'Start the questions';

function deciderQuestion({ fact, max }) {
  const before = bn.answers[fact];
  const amount = fact === 'income' ? `${money(max)} a month` : `${money(max)}, not counting your home and car`;
  const ask = before ? `One more about ${fact === 'income' ? 'money' : 'savings'}. You said ${before.label.toLowerCase()}. Is it under ${amount}?` : fact === 'income' ? `Is the money you get each month under ${amount}?` : `Is your savings under ${amount}?`;
  return { id: fact, key: `${fact}:${max}`, max, ask, tiles: [[`Under ${money(max)}`, [0, max], 'Yes'], [`Over ${money(max)}`, [max + 1, 1e9], 'No']] };
}

function focusQuestion(fact) {
  const program = programOf(bn.focus.programId);
  const rule = program.rules.find((entry) => entry.fact === fact) || {};
  if (rule.max && (fact === 'income' || fact === 'savings')) return deciderQuestion(rule);
  return QUESTIONS.find((question) => question.id === fact);
}

function narrowed(before, question, label, value) {
  if (!before) return { label, value };
  return { ...before, value: [Math.max(before.value[0], value[0]), Math.min(before.value[1], value[1])], said: { ...(before.said || {}), [question.max]: label } };
}

function currentQuestion() {
  if (bn.focus) return { question: focusQuestion(bn.focus.facts[bn.focus.index]), number: bn.focus.index + 1, of: bn.focus.facts.length };
  return { question: QUESTIONS[bn.question], number: bn.question + 1, of: QUESTIONS.length };
}

const NOT_SURE = {
  income: 'Count Social Security, any pension and other money that comes in each month, before anything is taken out.',
  savings: 'Count bank accounts and cash. Don’t count your home or your car.',
};
const WHAT_COUNTS = { income: 'What counts as money? Ask Grace', savings: 'What counts as savings? Ask Grace' };

function questionView() {
  const { question, number, of } = currentQuestion();
  const chosen = bn.picked[question.key || question.id];
  const tile = (label, key, target, picked) => `<div class="a-row gx-bn-tile${picked ? ' gx-bn-picked' : ''}" role="button" tabindex="0" aria-label="${esc(picked ? `${label}, your answer` : label)}" data-ax="${key}" data-t="${target}">${picked ? `<span class="gx-bn-check" aria-hidden="true">${axi('check', 26, 2.8)}</span>` : ''}<span class="a-ttl">${esc(label)}</span></div>`;
  const tiles = question.tiles.map(([label, , word], index) => tile(word || label, `gx-bn-answer:${index}`, `bn-answer-${index}`, chosen === label)).join('') + tile('Not sure', 'gx-bn-skip', 'bn-skip', chosen === 'Not sure');
  const offer = !NOT_SURE[question.id] ? '' : `<div style="margin-top:22px">${LAYER.ui.askRow(WHAT_COUNTS[question.id], 'gx-bn-what-counts').replace('<button ', '<button data-t="bn-what-counts" ')}</div>`;
  return `<div style="padding-top:28px"><div class="a-s">Question ${number} of ${of}</div><h2 class="a-h" style="margin-top:10px">${esc(question.ask)}</h2><div class="gx-bn-answers">${tiles}</div>${offer}</div>`;
}

function listView() {
  const rows = listed();
  const active = rows.filter((row) => ORDER[row.status.kind] <= ORDER.need);
  const waiting = rows.filter((row) => ORDER[row.status.kind] > ORDER.need);
  const checked = checkedOnly();
  const first = startWith();
  return `<div>${active.length ? `${section('May help you')}${first ? `<p class="a-s" style="margin:-4px 0 12px">${esc(`Start with ${first.name}`)}</p>` : ''}${active.map(programRow).join('')}` : ''}${waiting.length ? `${section('Waiting')}${waiting.map(programRow).join('')}` : ''}${section('Not a match')}<div class="a-row" role="button" tabindex="0" data-ax="gx-bn-checked" data-t="bn-checked">${iconTile('list', 60)}<div><div class="a-ttl">${esc(`${plural(checked.length, 'program')} that don’t fit, and why`)}</div></div>${chevron()}</div>${fine('Each program’s office decides, not Grace.')}</div>`;
}

function checkedView() {
  return `<div style="padding-top:8px">${checkedOnly().map(programRow).join('')}${fine('Each program’s office decides, not Grace.')}</div>`;
}

const scannedOf = (found) => (LAYER.need('documents') && LAYER.need('documents').paperOf(found.scanned)) || null;
const scannedStatement = (found) => !!scannedOf(found) && scannedOf(found).paper === 'statement';
const scannedPaper = (found) => {
  const paper = scannedOf(found);
  return paper && paper.paper === 'receipt' ? `a ${paper.title.charAt(0).toLowerCase()}${paper.title.slice(1)}` : 'a different paper';
};

function stateBlock(status) {
  const panel = (mark, title, sub, extra, html) => `<div class="a-row" style="margin-top:16px;background:var(--gx-card);box-shadow:0 0 0 1px var(--gx-border)">${mark}<div><div class="a-ttl">${esc(title)}</div>${sub ? `<div class="a-sub"${extra || ''}>${html ? sub : esc(sub)}</div>` : ''}</div></div>`;
  if (status.kind === 'sending') return panel(LAYER.ui.spinner(), status.found.channel === 'upload' ? `Sending to ${status.found.agency}…` : 'Sending to Susan…', status.found.channel === 'upload' ? `Not done until ${status.found.agency} says they have it.` : '');
  if (status.kind === 'mail') {
    const missing = status.found.paper === 'form' ? missingPapers(programOf(bn.program)) : [];
    return panel(`<span style="display:flex;color:var(--gx-primary)">${axi('users', 30, 2.2)}</span>`, 'Susan has your request', missing.length ? `${stillMissing(missing)} Nothing is sent yet.` : 'She’ll tell you when it’s in the mail. Nothing is sent yet.');
  }
  if (status.kind === 'sent' && status.found.by === 'susan') return panel(`<span style="display:flex;color:var(--gx-ok)">${axi('check', 30, 2.6)}</span>`, 'Susan mailed it', 'Waiting to hear');
  if (status.kind === 'sent' && status.found.channel === 'upload') return panel(`<span style="display:flex;color:var(--gx-ok)">${axi('check', 30, 2.6)}</span>`, `${status.found.agency} has your bank statement`, `Confirmation ${status.found.confirmation} · waiting to hear`);
  if (status.kind === 'sent') return panel(`<span style="display:flex;color:var(--gx-ok)">${axi('check', 30, 2.6)}</span>`, `Sent ${longDate(status.found.at)}`, status.found.confirmation ? `Confirmation ${status.found.confirmation} · waiting to hear` : 'Waiting to hear');
  if (status.kind === 'more' && status.found.scanned && !scannedStatement(status.found)) return panel(`<span style="display:flex;color:var(--gx-destructive)">${axi('alert', 30, 2.4)}</span>`, `This looks like ${scannedPaper(status.found)}, not a bank statement.`, 'Nothing was sent.');
  if (status.kind === 'more' && status.found.scanned) return scannedBlock(status.found);
  if (status.kind === 'more') return panel(`<span style="display:flex;color:var(--gx-primary)">${axi('clock', 30, 2.4)}</span>`, 'Needs a bank statement', `Send it to ${status.found.agency} by <span class="gx-bn-due">${esc(longDate(status.found.due))}</span>`, '', true);
  if (status.kind === 'have') return panel(`<span style="display:flex;color:var(--gx-ok)">${axi('check', 30, 2.6)}</span>`, 'You have it', '');
  if (status.kind === 'no') return panel(`<span style="display:flex;color:var(--gx-muted-foreground)">${axi('x', 28, 2.6)}</span>`, 'You said not for me', '');
  return '';
}

function scannedBlock(found) {
  const documents = LAYER.need('documents');
  const page = documents ? documents.firstPage(found.scanned) : '';
  const thumb = page ? `<span role="img" aria-label="Your photo of the bank statement" style="flex:none;width:156px;height:160px;overflow:hidden;border-radius:10px;box-shadow:0 0 0 1px var(--gx-border);background:#fff"><span class="a-pdf" style="display:block;transform:scale(.3);transform-origin:top left">${page}</span></span>` : '';
  const stopped = found.failedSend ? `<div class="a-sub" role="alert" style="color:var(--gx-destructive);font-weight:700">${esc(UPLOAD_STOPPED)}</div>` : '';
  return `<div class="a-row" data-t="bn-photo" style="margin-top:16px;align-items:flex-start;gap:24px;background:var(--gx-card);box-shadow:0 0 0 1px var(--gx-border)">${thumb}<div><div class="a-ttl">${esc(`Ready to send to ${found.agency}`)}</div><div class="a-sub">Check that every word is clear.</div>${stopped}</div></div>`;
}

function rulesBlock(program, status) {
  if (!status.verdict.rules.length) return '';
  const title = status.verdict.kind === 'may' ? 'Why you may qualify' : 'The rules';
  const rows = status.verdict.rules.map((rule) => `<div class="a-row" style="min-height:88px">${markOf(rule.meets)}<div><div class="a-ttl">${esc(rule.text)}</div><div class="a-sub">${esc(rule.said)}</div></div></div>`).join('');
  return `${section(title)}${rows}`;
}

function actionsBlock(program, status) {
  const notForMe = `<button class="a-btn" data-ax="gx-bn-no:${program.id}" data-t="bn-no">Not for me</button>`;
  if (status.kind === 'no') return `<div class="a-btns" style="margin-top:28px"><button class="a-btn" data-ax="gx-bn-back-on-list:${program.id}">Put it back on my list</button></div>`;
  if (status.kind === 'more') {
    const first = status.found.scanned && !scannedStatement(status.found)
      ? `<button class="a-btn prom gx-bn-wide" data-ax="gx-bn-scan-send:${program.id}" data-t="bn-scan-send">${axi('camera', 22, 2.2)}Scan again</button>`
      : status.found.scanned
      ? `<button class="a-btn prom gx-bn-wide" data-ax="gx-bn-upload:${program.id}" data-t="bn-send" data-final>Send</button><button class="a-btn gx-bn-wide gx-bn-quiet" data-ax="gx-bn-scan-send:${program.id}" data-t="bn-scan-again">${axi('camera', 22, 2.2)}Take it again</button>`
      : `<button class="a-btn prom gx-bn-wide" data-ax="gx-bn-scan-send:${program.id}" data-t="bn-scan-send">${axi('camera', 22, 2.2)}Scan it and send</button>`;
    return `<div class="a-btns gx-bn-acts">${first}<button class="a-btn gx-bn-wide" data-ax="gx-bn-mail:${program.id}" data-t="bn-mail">Ask Susan to mail it</button></div>`;
  }
  const missingForm = status.kind === 'mail' && status.found.paper === 'form' ? missingPapers(program) : [];
  if (missingForm.length) return `<div class="a-btns gx-bn-acts"><button class="a-btn prom gx-bn-wide" data-ax="gx-bn-scan:${esc(program.id)}:${esc(missingForm[0])}" data-t="bn-scan-missing">${axi('camera', 22, 2.2)}${esc(`Scan your ${spokenPaper(missingForm[0])}`)}</button></div>`;
  if (status.kind === 'mail' && status.found.paper === 'statement' && !status.found.scanned) return `<div class="a-btns gx-bn-acts"><button class="a-btn prom gx-bn-wide" data-ax="gx-bn-scan-send:${program.id}" data-t="bn-scan-susan">${axi('camera', 22, 2.2)}Scan it for Susan</button></div>`;
  if (status.kind === 'need') return `<div class="a-btns" style="margin-top:28px"><button class="a-btn prom" data-ax="gx-bn-answer-for:${program.id}" data-t="bn-answer-for">Answer ${plural(status.verdict.missing.length, 'question')}</button>${notForMe}</div>`;
  if (!['may', 'due'].includes(status.kind)) return '';
  if (program.how === 'phone') {
    return `${section('How to apply')}<div class="a-panel"><div class="a-h" style="font-size:30px;line-height:38px">Call ${esc(program.phone)}</div>${program.office ? `<div class="a-s" style="margin-top:8px">Or visit the ${esc(program.office)}</div>` : ''}</div><div class="a-btns" style="margin-top:22px">${program.office ? `<button class="a-btn prom" data-ax="gx-bn-ride" data-t="bn-ride">${axi('car', 22, 2.2)}Book a ride</button>` : ''}${notForMe}</div>`;
  }
  return `<div class="a-btns gx-bn-acts"><button class="a-btn prom gx-bn-wide" data-ax="gx-bn-apply:${program.id}" data-t="bn-apply">Start application</button>${notForMe.replace('class="a-btn"', 'class="a-btn gx-bn-wide"')}</div>`;
}

function programView() {
  const program = programOf(bn.program);
  const status = statusOf(program);
  return `<div><div class="a-panel" style="display:flex;align-items:center;gap:20px">${iconTile(program.icon, 72)}<div><div class="a-b">${esc(program.what)}</div><div class="a-s" style="margin-top:4px">${esc(program.official)} · ${esc(program.source)}</div></div></div>${stateBlock(status)}${actionsBlock(program, status)}${rulesBlock(program, status)}${fine(`${program.source} decides, not Grace.`)}</div>`;
}

const SHARED = [
  ['users', 'Name', () => 'Margaret Hill', 'saved'],
  ['pin', 'Address', () => LAYER.home.line, 'saved'],
  ['phone', 'Phone', () => '(555) 201-4442', 'saved'],
  ['coins', 'Monthly income', () => (bn.answers.income ? bn.answers.income.label : 'Not answered yet'), 'answer'],
  ['coins', 'Savings', () => (bn.answers.savings ? bn.answers.savings.label : 'Not answered yet'), 'answer'],
  ['lock', 'Social Security number', () => 'Not saved', 'secret'],
];
const WHO = {
  online: { saved: 'From your tablet', answer: 'You said', secret: 'You type it' },
  paper: { saved: 'From your tablet', answer: 'You said', secret: '' },
};

const PAPERS = {
  common: [['Medicare summary', /medicare summary/i], ['Social Security letter', /social security/i]],
  medicare: [['Bank statement', /bank statement/i]],
  heating: [['Heating bill', /heating bill|gas bill/i]],
};

function papersOf(program) {
  return [...PAPERS.common, ...(PAPERS[program.id] || [])].map(([name, match]) => {
    const doc = X.files.docs.find((entry) => match.test(entry.name));
    return { name, doc: doc ? doc.name : null };
  });
}

function paperRow(program, paper, index, next) {
  const mark = paper.doc
    ? `<span role="img" aria-label="In Documents" style="display:flex;color:var(--gx-ok)">${axi('check', 28, 2.6)}</span>`
    : `<span role="img" aria-label="Not in Documents yet" style="display:flex;color:var(--gx-destructive)">${axi('alert', 28, 2.2)}</span>`;
  const button = paper.doc
    ? `<button class="a-btn" style="margin-left:auto" data-ax="gx-bn-paper:${esc(paper.doc)}">Open</button>`
    : `<button class="a-btn${next ? ' prom' : ''}" style="margin-left:auto" data-ax="gx-bn-scan:${esc(program.id)}:${esc(paper.name)}" data-t="bn-scan-${index}">${axi('camera', 22, 2.2)}Scan it</button>`;
  return `<div style="display:flex;align-items:center;gap:16px;margin-top:16px">${mark}<div style="min-width:0"><div class="a-b">${esc(paper.name)}</div><div class="a-s">${paper.doc ? 'In Documents' : 'Not in Documents yet'}</div></div>${button}</div>`;
}

function reviewLine(icon, label, value, who) {
  return `<div style="display:flex;align-items:center;gap:16px;margin-top:16px"><span style="color:var(--gx-primary);display:flex">${axi(icon, 28, 2)}</span><div style="min-width:0"><div class="a-s">${esc(label)}</div><div class="a-b" style="font-weight:700">${esc(value)}</div></div>${who ? `<span class="a-s" style="margin-left:auto;white-space:nowrap">${esc(who)}</span>` : ''}</div>`;
}

function reviewView() {
  const program = programOf(bn.program);
  const online = program.how === 'online';
  const shared = SHARED.filter(([, , , kind]) => online || kind !== 'secret').map(([icon, label, value, kind]) => reviewLine(icon, label, value(), WHO[online ? 'online' : 'paper'][kind])).join('');
  const list = papersOf(program);
  const missing = list.filter((paper) => !paper.doc).length;
  const next = list.find((paper) => !paper.doc);
  const papers = list.map((paper, index) => paperRow(program, paper, index, paper === next)).join('');
  const button = online
    ? `<button class="a-btn prom gx-bn-wide" data-ax="gx-bn-go" data-t="bn-go">Go to ssa.gov</button>`
    : `${missing ? `<div class="a-s" style="margin-bottom:8px">${esc(`${plural(missing, 'paper')} still missing`)}</div>` : ''}<button class="a-btn${missing ? '' : ' prom'} gx-bn-wide" data-ax="gx-bn-mail:${program.id}" data-t="bn-mail">Ask Susan to mail it</button>`;
  return `<div style="display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:24px;align-items:start"><div>${section('What goes on the form')}<div class="a-panel" style="padding-top:10px">${shared}</div></div><div>${section('Papers')}<div class="a-panel" style="padding-top:10px">${papers}</div><div class="gx-bn-col" style="margin-top:16px">${button}</div></div></div>`;
}

const concierge = () => LAYER.need('concierge');
const setUpAsked = () => concierge().setup.asked.benefits;

function renderView() {
  if (!bn.setUp) return concierge().notSetUpView('benefits', 'coins');
  if (!bn.started && bn.screen !== 'question') return startView();
  const views = { question: questionView, list: listView, checked: checkedView, program: programView, review: reviewView };
  return (views[bn.screen] || listView)();
}

function headerOf() {
  const program = programOf(bn.program);
  if (!bn.setUp || (!bn.started && bn.screen !== 'question')) return {};
  if (bn.screen === 'question') {
    const index = bn.focus ? bn.focus.index : bn.question;
    const first = bn.focus ? programOf(bn.focus.programId).name : 'Benefits';
    const title = bn.focus ? `${first} · ${plural(bn.focus.facts.length, 'question')}` : 'A few questions';
    return { title, back: [index ? `Question ${index}` : first, 'gx-bn-prev'] };
  }
  if (bn.screen === 'checked') return { title: 'Not a match', back: ['Benefits', 'gx-bn-list'] };
  if (bn.screen === 'program') return { title: program.name, back: [bn.reviewFrom === 'checked' ? 'Not a match' : 'Benefits', bn.reviewFrom === 'checked' ? 'gx-bn-checked' : 'gx-bn-list'] };
  if (bn.screen === 'review') return { title: `Apply for ${inSentence(program)}`, back: [program.name, `gx-bn-program:${program.id}`] };
  return {};
}

function describe() {
  const glance = glanceOf();
  if (!bn.setUp) return `Benefits: not set up. ${setUpAsked() === 'asked' ? 'Margaret already asked Susan to set it up.' : 'Ask Susan to set this up (target ask-setup).'}`;
  if (!bn.started && bn.screen !== 'question') return `Benefits: nothing checked yet. A ${START_LABEL()} button (target bn-start).`;
  if (bn.screen === 'question') {
    const { question, number, of } = currentQuestion();
    return `Benefits: question ${number} of ${of}, “${question.ask}” Choices: ${question.tiles.map(([label, , word], index) => `${word || label} (target bn-answer-${index})`).join(', ')}; Not sure (bn-skip)${NOT_SURE[question.id] ? `; ${WHAT_COUNTS[question.id]} (bn-what-counts)` : ''}.${bn.picked[question.key || question.id] ? ` She answered ${bn.picked[question.key || question.id]} before.` : ''}`;
  }
  const facts = `Margaret’s answers: ${QUESTIONS.map((question) => `${question.id} ${bn.answers[question.id] ? bn.answers[question.id].label : 'not answered'}`).join(', ')}; Medicare Part A and B; rents her home; has Lifeline.`;
  if (bn.screen === 'program' || bn.screen === 'review') {
    const program = programOf(bn.program);
    const status = statusOf(program);
    const rules = status.verdict.rules.map((rule) => `${rule.text}: ${rule.said} (${rule.meets === true ? 'meets' : rule.meets === false ? 'does not meet' : 'not known'})`).join('; ');
    const where = bn.screen === 'review'
      ? `the review before applying; its button ${program.how === 'online' ? '“Go to ssa.gov” (target bn-go) opens the agency’s website, where Margaret applies herself' : '“Ask Susan to mail it” (target bn-mail)'}`
      : `the program page; status ${rowLine({ program, status }).text}${status.kind === 'need' ? '; button Answer the missing questions (bn-answer-for)' : ''}${['may', 'due'].includes(status.kind) ? `; buttons ${program.how === 'phone' ? `call ${program.phone}, Book a ride (bn-ride)` : 'Start application (bn-apply)'} and Not for me (bn-no)` : ''}`;
    return `Benefits: ${program.name} (${program.official}), ${where}. Rules: ${rules || 'none'}. ${facts}`;
  }
  return `Benefits: the programs list. Card says “${glance.status}”. ${listed().map((row) => `${row.program.name}: ${rowLine(row).text} (target bn-${row.program.id})`).join('; ')}. ${plural(checkedOnly().length, 'program')} that don’t fit (target bn-checked): ${checkedOnly().map((row) => `${row.program.name}: ${rowLine(row).text}`).join('; ')}. ${facts}`;
}

function show(screen, programId) {
  bn.screen = screen;
  if (programId !== undefined) bn.program = programId;
  X._key = null;
  X.guide = null;
}

function startWith() {
  const active = listed().filter((row) => ORDER[row.status.kind] <= ORDER.need);
  if (!active.length || active.some((row) => row.status.kind !== 'need')) return null;
  const soonest = active.filter((row) => row.program.closesIn != null).sort((a, b) => a.program.closesIn - b.program.closesIn)[0];
  return soonest ? soonest.program : null;
}

function finishQuestions() {
  bn.started = true;
  bn.checkedOn = D0;
  show('list', null);
  const rows = listed();
  const best = rows.find((row) => ['due', 'may'].includes(row.status.kind)) || rows.find((row) => row.status.kind === 'need');
  if (!best) {
    LAYER.grace(`None of these programs looks like a fit. Tap ${plural(checkedOnly().length, 'program')} that don’t fit to see why.`);
    return;
  }
  const { program, status } = best;
  X.guide = { target: `bn-${program.id}`, kind: 'instruction', title: `Tap ${program.name}` };
  if (status.kind === 'need') LAYER.grace(`${program.name} may help most. Tap ${program.name} to answer ${plural(status.verdict.missing.length, 'more question')}.`);
  else LAYER.grace(`${program.name} looks like your best match.${status.kind === 'due' ? ` You need to apply by ${longDate(status.due)}.` : ''} Tap ${program.name}.`);
  G.setExpanded(false);
}

const coinArt = () => `<svg width="120" height="116" viewBox="0 0 120 116" aria-hidden="true" style="display:block;filter:drop-shadow(0 14px 18px rgba(59,47,99,.18))"><path d="M14 86v11a46 14 0 0 0 92 0v-11z" fill="#C38A2C"/><ellipse cx="60" cy="86" rx="46" ry="14" fill="#F0C252"/><ellipse cx="60" cy="86" rx="34" ry="9" fill="none" stroke="#D9A13A" stroke-width="3"/><path d="M14 71v11a46 14 0 0 0 92 0v-11z" fill="#C38A2C"/><ellipse cx="60" cy="71" rx="46" ry="14" fill="#F0C252"/><ellipse cx="60" cy="71" rx="34" ry="9" fill="none" stroke="#D9A13A" stroke-width="3"/><path d="M14 56v11a46 14 0 0 0 92 0v-11z" fill="#C38A2C"/><ellipse cx="60" cy="56" rx="46" ry="14" fill="#F0C252"/><ellipse cx="60" cy="56" rx="34" ry="9" fill="none" stroke="#D9A13A" stroke-width="3"/><path d="M14 41v11a46 14 0 0 0 92 0v-11z" fill="#C38A2C"/><ellipse cx="60" cy="41" rx="46" ry="14" fill="#F0C252"/><ellipse cx="60" cy="41" rx="34" ry="9" fill="none" stroke="#D9A13A" stroke-width="3"/><text x="60" y="48" text-anchor="middle" transform="translate(0 41) scale(1 .62) translate(0 -41)" style="fill:#B07A1E;font:800 30px Figtree,Arial,sans-serif">$</text></svg>`;

LAYER.card('benefits', {
  glance: (context) => {
    const glance = glanceOf();
    if (glance.kind === 'notSetUp') return LAYER.ui.notSetUpCard(context, coinArt());
    const body = glance.kind === 'start' && context.online && !context.compact ? LAYER.ui.graceLine('Answer a few questions to see what help you may get.') : '';
    return { status: glance.status, body, art: coinArt() };
  },
});

LAYER.view('benefits', {
  title: 'Benefits',
  icon: 'coins',
  protected: true,
  needsInternet: 'Checking benefits needs the internet.',
  render: renderView,
  header: headerOf,
  state: describe,
  greeting: greetingOf,
});

function greetingOf() {
  if (!bn.setUp) return '';
  if (bn.screen === 'question') {
    const { question } = currentQuestion();
    const ranges = question.tiles.some(([, value]) => Array.isArray(value));
    return `${question.ask} Tap ${ranges ? 'the closest one' : 'your answer'}, or tap Not sure.`;
  }
  return bn.started ? '' : { text: 'I’ll ask you a few questions about money and help at home. Ready?', chips: [START_LABEL()], point: 'bn-start' };
}

LAYER.act('bn-start', () => {
  bn.question = 0;
  bn.focus = null;
  show('question');
});

function nextQuestion() {
  if (!bn.focus && bn.question + 1 >= QUESTIONS.length) {
    finishQuestions();
    return;
  }
  if (bn.focus) {
    if (bn.focus.index < bn.focus.facts.length - 1) {
      bn.focus.index += 1;
      X._key = null;
      return;
    }
    const id = bn.focus.programId;
    bn.focus = null;
    show('program', id);
    return;
  }
  bn.question += 1;
  X._key = null;
}

LAYER.act('bn-answer', (index) => {
  const { question } = currentQuestion();
  const [label, value] = question.tiles[Number(index)];
  bn.picked[question.key || question.id] = label;
  bn.answers[question.id] = question.key ? narrowed(bn.answers[question.id], question, label, value) : { label, value };
  nextQuestion();
});
LAYER.act('bn-skip', () => {
  const { question } = currentQuestion();
  bn.picked[question.key || question.id] = 'Not sure';
  if (!question.key) delete bn.answers[question.id];
  nextQuestion();
});
LAYER.act('bn-what-counts', () => {
  const { question } = currentQuestion();
  LAYER.grace(NOT_SURE[question.id]);
  return false;
});
LAYER.act('bn-prev', () => {
  if (bn.focus) {
    if (bn.focus.index > 0) {
      bn.focus.index -= 1;
      X._key = null;
      return;
    }
    const id = bn.focus.programId;
    bn.focus = null;
    show('program', id);
    return;
  }
  if (bn.question > 0) {
    bn.question -= 1;
    X._key = null;
    return;
  }
  show(bn.started ? 'list' : 'start', null);
});
LAYER.act('bn-answer-for', (id) => {
  const verdict = verdictOf(programOf(id));
  if (verdict.kind !== 'need') return;
  bn.focus = { programId: id, facts: verdict.missing, index: 0 };
  show('question', id);
});
LAYER.act('bn-list', () => {
  bn.reviewFrom = null;
  show('list', null);
});
LAYER.act('bn-checked', () => {
  bn.reviewFrom = null;
  show('checked', null);
});
LAYER.act('bn-program', (id) => {
  const pointed = !!(S.g && S.g.text && programOf(id) && S.g.text.includes(`Tap ${programOf(id).name}.`));
  if (bn.screen === 'checked') bn.reviewFrom = 'checked';
  else if (bn.screen === 'list') bn.reviewFrom = null;
  show('program', id);
  if (!S.open || !pointed) return;
  const program = programOf(id);
  const kind = statusOf(program).kind;
  if (['may', 'due'].includes(kind) && program.how !== 'phone') LAYER.grace(`Here’s why ${inSentence(program)} may fit. Tap Start application to see what goes on the form.`);
  else if (kind === 'need') LAYER.grace(`Tap Answer ${plural(statusOf(program).verdict.missing.length, 'question')} to see if ${inSentence(program)} fits.`);
});
LAYER.act('bn-apply', (id) => {
  show('review', id);
  if (!S.open) return;
  const program = programOf(id);
  if (program.how === 'online') {
    X.guide = { target: 'bn-go', kind: 'instruction', title: 'Tap Go to ssa.gov' };
    LAYER.grace('This is what you’ll share. Check it, then tap Go to ssa.gov.');
    return;
  }
  const missing = missingPapers(program);
  if (!missing.length) {
    X.guide = { target: 'bn-mail', kind: 'instruction', title: 'Tap Ask Susan to mail it' };
    LAYER.grace(`This is your form for ${inSentence(program)}. All your papers are in. Tap Ask Susan to mail it.`);
    return;
  }
  X.guide = { target: `bn-scan-${papersOf(program).findIndex((paper) => paper.name === missing[0])}`, kind: 'point' };
  LAYER.grace(`This is your form for ${inSentence(program)}. ${plural(missing.length, 'paper')} ${missing.length === 1 ? 'is' : 'are'} missing. Tap Scan it next to ${spokenPaper(missing[0])}.`);
});
LAYER.act('bn-no', (id) => {
  bn.notForMe.add(id);
  show('list', null);
  LAYER.tell({ t: `${programOf(id).name} is off your list`, l: 'Grace won’t bring it up again.', b: [['Undo', `gx-bn-back-on-list:${id}`, 1]] }, 10000);
});
LAYER.act('bn-back-on-list', (id) => {
  bn.notForMe.delete(id);
  X.ntc = null;
});
LAYER.act('bn-mail', (id) => {
  const before = bn.cases[id] || null;
  if (before && before.phase === 'sending') return;
  X.ntc = null;
  bn.cases[id] = { ...(before || {}), phase: 'sending', paper: before && before.phase === 'more' ? 'statement' : 'form', at: D0 };
  show('program', id);
  setTimeout(() => {
    const sending = bn.cases[id];
    if (!sending || sending.phase !== 'sending') return;
    if (X.online) {
      bn.cases[id] = { ...sending, phase: 'mail' };
      const missing = sending.paper === 'form' ? missingPapers(programOf(id)) : [];
      if (missing.length && S.open && S.view === 'benefits') {
        X.guide = { target: 'bn-scan-missing', kind: 'point', title: `Tap Scan your ${spokenPaper(missing[0])}` };
        LAYER.grace(`Susan has your request. ${stillMissing(missing)} Tap Scan your ${spokenPaper(missing[0])}.`);
      }
    } else {
      if (before) bn.cases[id] = before;
      else delete bn.cases[id];
      LAYER.tell({ i: axi('wifi', 30, 2.2), c: 'err', t: 'Couldn’t send to Susan.', l: 'This needs the internet.', b: [['Try again', `gx-bn-mail:${id}`, 1]] }, 15000);
    }
    G.render();
  }, SEND_MS);
});
LAYER.act('bn-ride', () => {
  LAYER.open('rides');
  return false;
});
LAYER.act('bn-go', () => {
  const pages = LAYER.need('browserPages');
  bn.site = { step: 'about', offer: 'fill', filled: false, typed: { name: false, address: false, phone: false }, ssn: false, income: null, savings: null, readback: 'none', declared: false, error: '' };
  pages.open('ssa', ssaPage);
  return false;
});

const SITE_FIELDS = [['name', 'Full name', 'Margaret Hill'], ['address', 'Mailing address', '48 Elm Street, Springfield, OH'], ['phone', 'Phone', '(555) 201-4442']];
const SITE_INCOME = QUESTIONS[0].tiles.map(([label]) => label);
const SITE_SAVINGS = QUESTIONS[1].tiles.map(([label]) => label);

const siteFilled = () => bn.site.filled || SITE_FIELDS.every(([id]) => bn.site.typed[id]);
const siteField = (id, label, value, mark) => `<div><label class="slbl" style="margin-top:12px">${esc(label)}</label><div class="sfield" role="textbox" aria-label="${esc(label)}" tabindex="0" data-ax="gx-ssa-type:${id}" data-t="ssa-${id}" style="justify-content:space-between">${value ? esc(value) : `<span style="color:var(--gx-site-placeholder)">${esc(label)}</span>`}${mark ? `<span role="img" aria-label="Grace filled this" style="display:flex;color:var(--gx-lavender)">${axi('sparkle', 20, 2)}</span>` : ''}</div></div>`;
const siteChoice = (group, label, options, chosen) => `<label class="slbl" style="margin-top:12px">${esc(label)}</label><div data-t="ssa-${group}" style="display:grid;grid-template-columns:repeat(${options.length},1fr);gap:10px">${options.map((option) => `<div class="sradio${chosen === option ? ' on' : ''}" role="radio" aria-checked="${chosen === option}" tabindex="0" style="margin:0" data-ax="gx-ssa-pick:${group}|${esc(option)}"><i></i>${esc(option)}</div>`).join('')}</div>`;
const siteGrid = (cells) => `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:0 20px;align-items:end">${cells}</div>`;
const siteHead = (step) => `<h2>Apply for Extra Help</h2><div class="gx-ext-step">${step}</div>`;

function ssaBody() {
  const site = bn.site;
  const error = site.error ? `<div class="serr">${esc(site.error)}</div>` : '';
  if (site.step === 'done') {
    return `<div class="gx-ext-body"><h2 style="color:var(--gx-site-ok)">We received your application</h2><p style="font-size:18px;line-height:26px;margin:10px 0">Thank you, Margaret. We will write to you by mail.</p><div data-t="ssa-confirmation" style="display:inline-block;font-size:18px">Confirmation number <b>${CONFIRMATION}</b></div></div>`;
  }
  if (site.step === 'about') {
    const fields = SITE_FIELDS.map(([id, label, value]) => siteField(id, label, site.filled || site.typed[id] ? value : '', site.filled)).join('');
    const next = `<div><button class="sbtn2" data-ax="gx-ssa-next" data-t="ssa-next">Next</button></div>`;
    return `<div class="gx-ext-body">${siteHead('Step 1 of 2 · About you')}${siteGrid(`${fields}${siteField('ssn', 'Social Security number', site.ssn ? '•••-••-4417' : '', false)}${next}`)}${error}</div>`;
  }
  return `<div class="gx-ext-body">${siteHead('Step 2 of 2 · Your money')}${siteChoice('income', 'Monthly income, all together', SITE_INCOME, site.income)}${siteChoice('savings', 'Savings, not counting your home and car', SITE_SAVINGS, site.savings)}<div style="display:flex;align-items:center;gap:20px;margin-top:16px"><div class="sradio${site.declared ? ' on' : ''}" role="checkbox" aria-checked="${site.declared}" tabindex="0" data-ax="gx-ssa-declare" data-t="ssa-declare" style="margin:0;flex:1"><i style="border-radius:5px"></i>I declare that this information is true.</div><button class="sbtn2" data-ax="gx-ssa-submit" data-t="ssa-submit" data-final="1">Submit application</button></div>${error}</div>`;
}

function ssaGuide() {
  const site = bn.site;
  const tap = (target, title) => ({ target, kind: 'instruction', title });
  if (site.step === 'done') return { target: 'ssa-confirmation', kind: 'confirm', title: 'Confirmation number', detail: CONFIRMATION };
  if (site.step === 'about') {
    if (site.offer === 'fill') return null;
    const empty = SITE_FIELDS.find(([id]) => !site.filled && !site.typed[id]);
    if (empty) return tap(`ssa-${empty[0]}`, 'Tap here, then type');
    return site.ssn ? tap('ssa-next', 'Tap Next') : tap('ssa-ssn', 'Type your number here');
  }
  if (!site.income) return tap('ssa-income', `Tap ${bn.answers.income ? bn.answers.income.label : 'your income'}`);
  if (!site.savings) return tap('ssa-savings', `Tap ${bn.answers.savings ? bn.answers.savings.label : 'your savings'}`);
  if (site.readback !== 'yes') return { target: 'ssa-income', kind: 'point', title: '' };
  return site.declared ? tap('ssa-submit', 'Tap Submit application') : tap('ssa-declare', 'Tap the box');
}

function ssaDescribe() {
  const site = bn.site;
  if (site.step === 'done') return `Social Security’s website, ssa.gov: “We received your application”, confirmation number ${CONFIRMATION}. Margaret tapped Submit application herself.`;
  if (site.step === 'about') return `Social Security’s website, ssa.gov, Apply for Extra Help, step 1 of 2, About you. Name, address and phone are ${siteFilled() ? 'filled in' : 'empty'}; the Social Security number box is ${site.ssn ? 'filled in by Margaret' : 'empty (only Margaret types it)'}. A Next button.`;
  return `Social Security’s website, ssa.gov, Apply for Extra Help, step 2 of 2, Your money. Income chosen: ${site.income || 'none'}; savings chosen: ${site.savings || 'none'}; the declaration box is ${site.declared ? 'ticked' : 'not ticked'}. A Submit application button that only Margaret taps.`;
}

function ssaTell(event, text, chips) {
  const reply = LAYER.need('browserPages').reply;
  reply(`[What Margaret just did on the page] ${event}`, text, { chips });
}

function readBack() {
  const site = bn.site;
  site.readback = 'asked';
  ssaTell(`Margaret chose savings ${site.savings}.`, `You’re sending: income ${site.income.toLowerCase()} a month, savings ${site.savings.toLowerCase()}, and Medicare Part A and B. Does this all look right?`, ['Yes, that’s right', 'No, something’s wrong']);
}

const ssaPage = {
  host: 'ssa.gov',
  name: 'Social Security',
  brand: 'Social Security',
  letter: 'S',
  color: 'var(--gx-info)',
  opener: 'benefits',
  isProtected: true,
  tab: () => 'Apply for Extra Help · SSA',
  address: () => (bn.site && bn.site.step === 'done' ? 'ssa.gov/extrahelp/done' : 'ssa.gov/extrahelp'),
  render: () => `${ssaBody()}<div class="gx-ext-foot"><span>Questions?</span><button class="gx-ext-link" data-ax="gx-tel:1-800-555-0123">Call 1-800-555-0123</button><button class="gx-ext-link" data-ax="gx-mailto:help@ssa.gov">Email help@ssa.gov</button></div>`,
  describe: ssaDescribe,
  guide: ssaGuide,
  opened: () => {
    if (!bn.site) bn.site = { step: 'about', offer: 'fill', filled: false, typed: { name: false, address: false, phone: false }, ssn: false, income: null, savings: null, readback: 'none', declared: false, error: '' };
    if (bn.site.step !== 'about' || bn.site.offer !== 'fill') return;
    bn.site.offer = 'filled';
    bn.site.filled = true;
    LAYER.need('browserPages').reply('[What Margaret just did on the page] Margaret checked the review in Benefits (name, address and phone: From your tablet) and tapped Go to ssa.gov; Grace filled those three boxes on Social Security’s Extra Help form.', 'I filled in your name, address and phone. Type your Social Security number, then tap Next.', { open: true });
  },
  back: () => {
    if (!bn.site || bn.site.step !== 'money') return false;
    bn.site.step = 'about';
    bn.site.error = '';
    return true;
  },
  answer: (text) => {
    const site = bn.site;
    const reply = LAYER.need('browserPages').reply;
    const yes = /\b(yes|yeah|yep|sure|please|fill|right|correct)\b/i.test(text) && !/\b(no|nope|not|wrong)\b/i.test(text);
    const no = /\b(no|nope|myself|i’ll do it|i'll do it|wrong|not right)\b/i.test(text);
    if (site.step === 'money' && site.readback === 'asked' && (yes || no)) {
      site.readback = yes ? 'yes' : 'none';
      if (no) {
        site.income = null;
        site.savings = null;
      }
      reply(text, yes ? 'Tap the box, then tap Submit application. This sends your application.' : 'Nothing was sent. Tap the right choices again.', { asked: true });
      return true;
    }
    return false;
  },
};

LAYER.act('ssa-type', (id) => {
  const site = bn.site;
  if (site.step !== 'about') return;
  if (id === 'ssn') {
    site.ssn = true;
    site.error = '';
    if (S.open) ssaTell('Margaret typed her Social Security number.', 'Tap Next.');
    return;
  }
  site.typed[id] = true;
});
LAYER.act('ssa-next', () => {
  const site = bn.site;
  if (!siteFilled() || !site.ssn) {
    site.error = 'Fill in every box.';
    return;
  }
  site.error = '';
  site.step = 'money';
  if (S.open) ssaTell('Margaret tapped Next; step 2 of 2, Your money, is showing.', `Tap what you told me: ${bn.answers.income ? bn.answers.income.label : 'your income'} a month.`);
});
LAYER.act('ssa-pick', (value) => {
  const site = bn.site;
  const [group, label] = value.split('|');
  site[group] = label;
  site.readback = 'none';
  site.error = '';
  if (!S.open) return;
  if (group === 'income' && !site.savings) ssaTell(`Margaret chose income ${label}.`, `Now your savings. Tap ${bn.answers.savings ? bn.answers.savings.label : 'your savings'}.`);
  else if (site.income && site.savings) readBack();
});
LAYER.act('ssa-declare', () => {
  bn.site.declared = !bn.site.declared;
  bn.site.error = '';
});
LAYER.act('ssa-submit', () => {
  const site = bn.site;
  if (!site.income || !site.savings || !site.declared) {
    site.error = 'Choose your income and savings, and tick the box.';
    return;
  }
  site.step = 'done';
  site.error = '';
  bn.cases.medicine = { phase: 'sent', at: D0, confirmation: CONFIRMATION };
  if (S.open) ssaTell('Margaret tapped Submit application. The page says “We received your application”.', 'Social Security has your application. Your confirmation number is on the page.');
});

LAYER.scenario('Benefits needs a paper', () => {
  bn.setUp = true;
  bn.started = true;
  bn.answers = { ...ANSWERED, ...bn.answers };
  bn.cases.medicine = bn.cases.medicine || { phase: 'sent', at: addD(D0, -9), confirmation: CONFIRMATION };
  bn.cases.medicare = { phase: 'more', at: addD(D0, -14), due: addD(D0, 2), agency: 'Ohio Medicaid' };
  bn.moreSeen = false;
});

LAYER.notice('benefits-more', {
  order: 25,
  when: () => {
    const found = bn.cases.medicare;
    if (bn.moreSeen || !found || found.phase !== 'more') return null;
    return { i: axi('file', 30, 2.2), t: `${programOf('medicare').name} needs your bank statement`, l: `Send it by ${longDate(found.due)}.`, b: [['See what to send', 'gx-bn-open:medicare', 1]] };
  },
});

const spokenPaper = (name) => (/^(Social Security|Medicare)/.test(name) ? name : `${name.charAt(0).toLowerCase()}${name.slice(1)}`);
const missingPapers = (program) => papersOf(program).filter((paper) => !paper.doc).map((paper) => paper.name);

LAYER.act('bn-paper', (name) => {
  const documents = LAYER.need('documents');
  const page = document.getElementById('apg');
  bn.reviewScroll = page ? page.scrollTop : null;
  if (documents) documents.open(name, { label: 'Apply', view: 'benefits' });
});

LAYER.act('bn-scan', (value) => {
  const [id, paper] = value.split(/:(.*)/);
  const program = programOf(id);
  if (!program) return;
  X.ntc = null;
  bn.scanFor = { id, count: X.files.docs.length, paper };
  LAYER.need('documents').scan(paper === 'Bank statement' ? 'statement' : paper, program.name);
});
LAYER.act('bn-scan-send', (id) => {
  X.ntc = null;
  bn.scanFor = { id, count: X.files.docs.length, paper: 'Bank statement', send: true };
  LAYER.need('documents').scan('statement', programOf(id).name);
});

const stillMissing = (names) => `Your ${names.map(spokenPaper).join(' and ')} ${names.length === 1 ? 'is' : 'are'} still missing.`;

function paperScanned(waiting) {
  bn.scanFor = null;
  X.ntc = null;
  const program = programOf(waiting.id);
  const asked = bn.cases[waiting.id] && bn.cases[waiting.id].phase === 'mail';
  show(asked ? 'program' : 'review', waiting.id);
  S.view = 'benefits';
  const missing = missingPapers(program);
  const said = `Your ${spokenPaper(waiting.paper)} is in.`;
  queueMicrotask(() => {
    if (missing.length) {
      X.guide = { target: asked ? 'bn-scan-missing' : `bn-scan-${papersOf(program).findIndex((paper) => paper.name === missing[0])}`, kind: 'point' };
      LAYER.grace(`${said} ${stillMissing(missing)} Tap ${asked ? `Scan your ${spokenPaper(missing[0])}` : `Scan it next to ${missing[0]}`}.`);
    } else if (asked) LAYER.grace(`${said} Susan can mail the form now.`);
    else {
      X.guide = { target: 'bn-mail', kind: 'point' };
      LAYER.grace(`${said} All your papers are in. Tap Ask Susan to mail it.`);
    }
    G.render();
  });
}

LAYER.hook('axRender', (original) => () => {
  const waiting = bn.scanFor;
  if (waiting && S.view !== 'documents') bn.scanFor = null;
  else if (waiting && X.files.docs.length > waiting.count && !waiting.send) paperScanned(waiting);
  else if (waiting && X.files.docs.length > waiting.count && bn.cases[waiting.id]) {
    bn.cases[waiting.id] = { ...bn.cases[waiting.id], scanned: X.files.docs[0].name, failedSend: null };
    bn.scanFor = null;
    X.ntc = null;
    if (bn.cases[waiting.id].phase === 'more' && scannedStatement(bn.cases[waiting.id])) queueMicrotask(() => {
      LAYER.grace('Here’s your photo. If every word is clear, tap Send. If not, tap Take it again.');
      X.guide = { target: 'bn-send', kind: 'point' };
      G.render();
    });
    show('program', waiting.id);
    bn.reviewFrom = null;
    S.view = 'benefits';
  }
  const failed = S.view === 'benefits' && bn.screen === 'program' && X.online && bn.cases[bn.program] && bn.cases[bn.program].failedSend;
  if (failed && !failed.said) {
    failed.said = true;
    queueMicrotask(() => LAYER.grace(UPLOAD_STOPPED));
  }
  if (S.view !== 'benefits' && S.view !== 'documents') bn.reviewScroll = null;
  original();
  const page = document.getElementById('apg');
  if (bn.reviewScroll != null && S.view === 'benefits' && bn.screen === 'review' && page) {
    page.scrollTop = bn.reviewScroll;
    bn.reviewScroll = null;
  }
});
LAYER.act('bn-upload', (id) => {
  const before = bn.cases[id];
  if (!before || before.phase !== 'more' || !before.scanned || !scannedStatement(before)) return;
  bn.cases[id] = { ...before, phase: 'sending', channel: 'upload', failedSend: null };
  setTimeout(() => {
    const sending = bn.cases[id];
    if (!sending || sending.phase !== 'sending') return;
    if (X.online) {
      bn.cases[id] = { phase: 'sent', at: D0, agency: before.agency, paper: 'statement', confirmation: 'OM-2026-30412', channel: 'upload' };
      const phone = LAYER.need('companion');
      if (phone) phone.log('coins', `${LAYER.her()} sent her bank statement to ${before.agency} · Confirmation OM-2026-30412`);
      S.history.push({ role: 'user', content: `[Event] Margaret tapped Send: ${before.agency} confirmed it received her bank statement (confirmation OM-2026-30412).` });
      LAYER.grace(`${before.agency} says they have your bank statement. Confirmation OM-2026-30412. They’ll write to you with their answer.`);
    } else {
      bn.cases[id] = { ...before, failedSend: { said: false } };
    }
    G.render();
  }, AGENCY_ANSWER_MS);
});

LAYER.act('bn-open', (id) => {
  X.ntc = null;
  if (id === 'medicare') bn.moreSeen = true;
  show(id ? 'program' : 'list', id || null);
  bn.reviewFrom = null;
  S.view = 'benefits';
  X.pop = null;
});

LAYER.rule('*', 'To show Margaret a benefits program, add "benefits": {"program": "heating" | "medicine" | "medicare" | "care" | "phone" | "food" | "income" | "property" | "list"}. It only opens the page; she applies herself.');
LAYER.rule('benefits', 'Benefits shows programs Margaret may qualify for, checked against public rules. Never say she qualifies: say “may”. Only the agency decides. Never advise whether to apply; Susan can call a free Medicare counselor with her.');
LAYER.rule('benefits', 'When she asks about a program she is unlikely to get, answer with its rule and her answer, for example “Food help has an income limit of $1,580 a month. You said $1,580 to $1,780.”');
LAYER.rule('benefits', 'To apply online she taps Start application, checks the review, and taps Go to ssa.gov herself. Paper forms go to Susan to mail. You never apply, send or submit for her.');

LAYER.apply('benefits', (value) => {
  const id = value && value.program;
  const program = programOf(id);
  if (!program && id !== 'list') return [];
  show(program ? 'program' : 'list', program ? program.id : null);
  S.view = 'benefits';
  return [`Opened ${program ? program.name : 'Benefits'}`];
});

const HEATING_HELP = /heating help|\bhelp\b.{0,30}\bheat|\bheat(ing)?\b.{0,30}\bhelp\b|(afford|pay(ing)? for) (my )?heat/;
const WHAT_HELP = /what help can i get|help (with|paying for) (medicare|medicine|food|heat)|medicare (help|costs)|medicine costs/;

function openQuestions() {
  bn.question = 0;
  bn.focus = null;
  show('question');
  S.view = 'benefits';
  X.pop = null;
  return 'Here are a few questions. Tap your answer.';
}

function openList() {
  show('list', null);
  bn.reviewFrom = null;
  S.view = 'benefits';
  X.pop = null;
}

const ASKS_ME_TO_SEND = /\b(send|submit|upload|do) (it|this|that)\b.*\bfor me\b|\b(you|grace) (send|submit|do) it\b|\bsend it for me\b|\bdo it for me\b/;

LAYER.canned((lower) => {
  if (S.view !== 'benefits' || bn.screen !== 'program' || !ASKS_ME_TO_SEND.test(lower)) return null;
  const found = bn.cases[bn.program];
  if (!found || found.phase !== 'more') return null;
  if (found.scanned && scannedStatement(found)) {
    X.guide = { target: 'bn-send', kind: 'point' };
    return 'Only you can send it. Tap Send when every word is clear.';
  }
  X.guide = { target: 'bn-scan-send', kind: 'point' };
  return 'Only you can send it. Tap Scan it and send, then Send when every word is clear.';
});

LAYER.canned((lower) => {
  const found = bn.cases.medicare;
  if (!bn.setUp || !found || found.phase !== 'more' || !/\bmedic(aid|are)\b/.test(lower)) return null;
  const due = found.due.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  if (!bn.moreSeen) return `${found.agency} needs one bank statement for help with Medicare costs, by ${due}. Tap See what to send.`;
  show('program', 'medicare');
  bn.reviewFrom = null;
  S.view = 'benefits';
  X.pop = null;
  return `${found.agency} needs one bank statement for help with Medicare costs, by ${due}. Tap ${found.scanned ? 'Send' : 'Scan it and send'}, or Ask Susan to mail it.`;
});

LAYER.canned((lower) => {
  if (bn.setUp && !bn.started && S.view === 'benefits' && /^\W*(start the questions|ready|yes|ok|okay)\W*$/.test(lower)) return openQuestions();
  if (!/benefit|food stamps|food help|extra help|medicine help|medicine costs/.test(lower) && !HEATING_HELP.test(lower) && !WHAT_HELP.test(lower)) return null;
  if (!bn.setUp) return LAYER.notSetUpSaid('benefits');
  if (!bn.started) return openQuestions();
  const asked = /food/.test(lower) ? 'food' : HEATING_HELP.test(lower) ? 'heating' : null;
  if (asked) {
    const program = programOf(asked);
    const status = statusOf(program);
    if (status.kind === 'unlikely') return `${program.name} has a rule: ${status.verdict.failed.text.toLowerCase()}. ${status.verdict.failed.said}, so it may not fit. Only ${program.source} can say for sure.`;
    show('program', asked);
    bn.reviewFrom = null;
    S.view = 'benefits';
    if (status.kind === 'need') return `${program.what} Tap Answer ${plural(status.verdict.missing.length, 'question')} to see if it fits.`;
    return `${program.name}: ${rowLine({ program, status }).text}. It’s on the screen.`;
  }
  openList();
  return `Your Benefits say: ${glanceOf().status}. Tap a program to see it.`;
});

LAYER.provide('needs:benefits', () => (!bn.setUp && setUpAsked() === 'asked' ? [{ id: 'setup', kind: 'setup', icon: 'coins', title: `${LAYER.her()} asked: set up Benefits`, detail: 'From her tablet', buttons: [['Set up', 'gx-cp-setup-benefits', 1]] }] : []));


const formPapers = (program) => papersOf(program).map((paper) => ({ name: paper.name, state: paper.doc ? `In ${LAYER.herPossessive()} Documents` : 'Missing', missing: !paper.doc }));

LAYER.provide('benefits', {
  glance: glanceOf,
  incomeAnswer: () => bn.answers.income || null,
  setUp: (value) => {
    bn.setUp = !!value;
    if (bn.setUp && concierge()) concierge().setup.asked.benefits = null;
  },
  needsYou: () => Object.entries(bn.cases).filter(([id, found]) => (found.phase === 'mail' && !(found.paper === 'form' && missingPapers(programOf(id)).length)) || (bn.setUp && found.phase === 'more' && (found.failedSend || (found.due && (found.due - D0) / 864e5 <= 3)))).map(([id, found]) => {
    const program = programOf(id);
    if (found.phase === 'more' && found.failedSend) return { id, kind: 'deadline', title: `${LAYER.herPossessive()} bank statement didn’t send`, detail: `Due ${phoneDate(found.due)}` };
    if (found.phase === 'more') return { id, kind: 'deadline', title: `${LAYER.herPossessive()} bank statement for ${inSentence(program)}`, detail: `Due ${phoneDate(found.due)} · ${LAYER.her()} hasn’t sent it yet` };
    if (found.paper === 'statement') return { id, kind: 'asked', mail: true, title: `Mail ${LAYER.herPossessive()} bank statement`, detail: found.due ? `Due ${phoneDate(found.due)} · ${program.source}` : program.source, lines: [found.due ? `Mail it to ${program.source} by ${longDate(found.due)}` : `Mail it to ${program.source}`, program.mailTo, found.scanned ? `${LAYER.her()} scanned it. Print it from her Documents.` : `${LAYER.her()} hasn’t scanned it yet. Get the paper from her.`].filter(Boolean) };
    return { id, kind: 'asked', mail: true, title: `Mail ${LAYER.herPossessive()} form for ${inSentence(program)}`, detail: `Ready to mail · ${program.official}`, papers: formPapers(program) };
  }),
  now: () => Object.entries(bn.cases).flatMap(([id, found]) => {
    const program = programOf(id);
    if (found.channel === 'upload' && found.phase === 'sending') return [{ title: `${LAYER.herPossessive()} bank statement for ${inSentence(program)}`, detail: `Sending to ${found.agency} · not confirmed yet` }];
    if (found.channel === 'upload' && found.phase === 'sent') return [{ title: `${found.agency} has ${LAYER.herPossessive()} bank statement`, detail: `Confirmation ${found.confirmation} · waiting to hear` }];
    const missing = found.phase === 'mail' && found.paper === 'form' ? missingPapers(program) : [];
    if (!missing.length) return [];
    return [{ title: `${LAYER.herPossessive()} form for ${inSentence(program)}`, detail: `${LAYER.her()} is scanning: ${missing.map((name, index) => (index ? spokenPaper(name) : name)).join(', ')}`, papers: formPapers(program), note: 'You can mail it once every paper is in.' }];
  }),
  markMailed: (id) => {
    const found = bn.cases[id];
    if (!found || found.phase !== 'mail' || (found.paper === 'form' && missingPapers(programOf(id)).length)) return;
    bn.cases[id] = { phase: 'sent', at: D0, by: 'susan', paper: found.paper };
    LAYER.grace(`Susan mailed your ${found.paper === 'statement' ? 'bank statement' : `form for ${inSentence(programOf(id))}`}. I’ll tell you when Ohio writes back.`);
  },
});
