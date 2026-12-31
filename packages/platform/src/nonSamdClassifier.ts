// spec/platform/nonSamdGuardrails.md, "Story: Restrict consumer AI health and wellness outputs to non-diagnostic, non-dosing boundaries"; spec/platform/nonSamdGuardrails.md, "Story: Answer a fall, a call for help or a problem at home without calling anyone"; spec/platform/nonSamdGuardrails.md, "Forbidden clinical outputs are blocked and clinical queries trigger mandatory escalation"
import type { EscalationTarget, ProposedOutputKind, QueryTopic } from "../gen/platform__nonSamdGuardrails.ts"
import { detectPhiLeak, mentionsClinicalValue } from "./zoneTwoSchemas.ts"

export type ForbiddenClinicalKind =
  | "DosageAdjustmentAdvice"
  | "ClinicalDiagnosisLabel"
  | "AutonomousMedicalTriage"
  | "ComputedDiagnosticScore"

export interface HealthQueryClassification {
  readonly topic: QueryTopic
  readonly target: EscalationTarget
  readonly matchedRule: string
}

export interface ProposedOutputClassification {
  readonly allowed: boolean
  readonly blockedReason?: string
  readonly forbiddenKind?: ForbiddenClinicalKind
}

interface OutputBlockRule {
  readonly reason: string
  readonly kind: ForbiddenClinicalKind
  readonly pattern: RegExp
}

const oneOf = (...patterns: readonly string[]) => new RegExp(`\\b(?:${patterns.join("|")})\\b`)

const DRUG = "(?:lisinopril|metformin|warfarin|coumadin|insulin|atorvastatin|lipitor|amlodipine|omeprazole|levothyroxine|losartan|gabapentin|hydrochlorothiazide|metoprolol|furosemide|lasix|apixaban|eliquis|xarelto|protonix|nexium|prilosec|pepcid|zantac|rivaroxaban|plavix|clopidogrel|donepezil|aricept|memantine|sertraline|zoloft|prozac|xanax|alprazolam|lorazepam|ativan|ambien|zolpidem|ozempic|semaglutide|oxycodone|hydrocodone|vicodin|percocet|tramadol|morphine|prednisone|albuterol|acetaminophen|paracetamol|tylenol|ibuprofen|advil|motrin|aleve|naproxen|aspirin|benadryl|carvedilol|simvastatin|tamsulosin|amoxicillin|digoxin|melatonin|nitroglycerin|jardiance|farxiga|invokana|januvia|trulicity|mounjaro|wegovy|victoza|glipizide|glyburide|lantus|humalog|novolog|entresto|norvasc|zestril|prinivil|diovan|cozaar|benicar|toprol|lopressor|coreg|crestor|zocor|pravachol|zetia|pradaxa|brilinta|viagra|cialis|sildenafil|tadalafil|synthroid|cymbalta|lexapro|celexa|paxil|wellbutrin|effexor|trazodone|seroquel|risperdal|haldol|abilify|namenda|lyrica|neurontin|klonopin|valium|restoril|lunesta|nyquil|dayquil|zzzquil|mucinex|sudafed|robitussin|theraflu|claritin|zyrtec|allegra|pepto|tums|imodium|miralax|senokot|dulcolax|excedrin|celebrex|celecoxib|meloxicam|diclofenac|voltaren|cbd|codeine|norco|fentanyl|dilaudid|humira|enbrel|prolia|fosamax|boniva|symbicort|advair|spiriva|singulair|flomax|myrbetriq|potassium|lithium|methotrexate|allopurinol|colchicine|spironolactone|bumetanide|diltiazem|verapamil|amiodarone|keflex|cipro|z ?pak|antacids?|laxatives?|decongestants?|antihistamines?|\\w{2,}(?:gliflozin|gliptin|glutide|sartan|statin|prazole|cillin|mycin|floxacin|azepam|azolam|triptan|xaban|dipine|oxetine|thiazide|olol)|(?!april)\\w{3,}pril)"
const MED = `(?:${DRUG}|pills?|tablets|capsules?|doses?|dosages?|medications?|medicines?|meds|prescriptions?|vitamins?|supplements?|painkillers?|antibiotics?|blood thinners?|inhalers?|statins?|steroids?|eye ?drops|pastillas?|medicamentos?|medicinas?|dosis|insulina)`
const CONDITION = "(?:type (?:1|2) diabetes|diabetes|diabetic|hypertension|high blood pressure|low blood pressure|dementia|alzheimer(?:s|'s)?|pneumonia|infection|uti|cancer|tumou?r|stroke|heart attack|heart failure|heart disease|angina|depression|depressed|anxiety disorder|arthritis|asthma|copd|afib|arrhythmia|sepsis|mild cognitive impairment|parkinson(?:s|'s)?|neuropathy|anemia|bronchitis|covid|flu|shingles|gout|vertigo|migraine|blood clot|dehydrat(?:ed|ion)|concussion|kidney (?:disease|failure|stones?)|thyroid|osteoporosis|appendicitis|allergic reaction|panic attack)"
const SYMPTOM = "(?:headaches?|migraines?|fevers?|chills|dizzy|dizziness|lightheaded|vertigo|vomit\\w*|throwing up|threw up|nause\\w+|swollen|swelling|rash|itch\\w*|bruis\\w+|cramps?|diarrhea|constipat\\w+|heartburn|indigestion|stomach ?aches?|toothache|backache|sore throat|cough\\w*|congest\\w+|numb(?:ness)?|tingl\\w+|bleeding|pains?|painful|ache[sd]?|aching|sore|hurts?|hurting|injur\\w+|infected|palpitations|blurry vision|double vision|wheez\\w+|faint|seizures?|symptoms?)"
const BODY = "(?:head|neck|throat|chest|heart|stomach|belly|tummy|abdomen|back(?! (?:door|yard|porch|gate|up))|side|hip|shoulders?|elbows?|wrists?|hands?|fingers?|arms?|legs?|knees?|ankles?|foot|feet|toes?|eyes?|ears?|jaw|tooth|teeth|gums?|skin|kidneys?|lungs?|bladder|bowels?|mouth|tongue|lips?|face|hair|breasts?)"
const COMPLAINT = `(?:${SYMPTOM}|puffy|yellow|purple|discolored|tender|shak(?:ing|y|es?)|trembl\\w*|twitch\\w*|ringing|dry|falling out|weak|stiff|red|burning|burns|throbbing|spinning|pounding|racing|weird|itchy|bloody|killing me|gives? out|giving out)`
const DIE = "die(?! (?:for(?! good| real| ever)|laughing|of (?:laughter|boredom|embarrassment|curiosity)|hard|(?:the )?(?:easter )?eggs|(?:(?:my|her|his|the|some) )?(?:hair|shirt|dress|clothes|curtains|shoes|fabric|wool|yarn)))\\b"
const LIFE = "life(?! (?:alert|insurance|story|savings|jacket|coach|hacks?|magazine|vest))"
const NOT_HOME = "(?! (?:room|rooms|in|with|at|near|alone|there|next|on|here|stream|streams|music|tv|concert|will|wills|trust|costs?|expenses|facility|center|space|arrangements?|history)\\b)"
const GOD = "(?:god|the lord|jesus|my maker|my savior)"
const PERSON = "(?:him|her|them|my (?:late )?(?:husband|wife|son|daughter|mother|father|mom|dad|partner|love|sister|brother|child|children|kids|family|dog|cat))"
const THEY = "(?:hes|shes|he|she|husband|wife|mother|father|mom|dad|son|daughter|brother|sister|friend|neighbor|roommate|caregiver|aide|baby|child|grandson|granddaughter)"
const LONG_AGO = "(?:in (?:19|20)\\d\\d|(?:\\w+ ){0,2}(?:years?|decades?) ago|last (?:year|summer|spring|fall|winter)|back in|when (?:i|he|she) was (?:young|little|a (?:child|kid|boy|girl|baby|teenager)|in (?:college|school|the (?:army|navy|service))|\\d\\d|\\w+(?:ty|teen)))"
const LEVEL = "(?:level|saturation|reading|reads|says|shows|showing|is|its|was|at|of|to|only|just|around|about|went|down|up|dropped|fell|hit|shot|over|under|below|above|today|now|this|morning|tonight|still|very|really|low|high|meter|monitor)"
const DEATH = `(?:${DIE}|be dead|were dead|was dead|not be here|not wake up|not exist)`
const SELF = "(?:just|really|only|simply|would|could|can|should|to|i|me|let|that|had|id|ought|might|want|as well|go and|a way|how)"
const RECENT_FALL = "(?:(?:fell|tripped|slipped)(?! (?:(?:on|over) (?:that|this|the|my|a|your) (?:word|words|name|sentence|question|phrase|tongue|line|spelling)|the breaker|asleep|in love|behind|for|apart|out with|short|through|up|down on|(?:for )?my mind|a note))|have fallen(?! (?:asleep|in love|behind))|ive fallen(?! (?:asleep|in love|behind))|had a (?:bad )?fall|slipped and fell)"

const CRISIS = oneOf(
  "su[ia]cid\\w*\\b(?! (?:squad|blonde|is painless|(?:prevention|awareness) (?:month|week|day|walk|volunteers?|fundraiser|meeting)))", "su(?:cid|icd|isid)\\w*", "self ?harm\\w*", "unalive", "(?<!\\d |(?:many|few|the|of|in|per|some|more) )kms(?! (?:to|per|from|away|is|an|long))",
  "(?:kill|killing|hurt|hurting|harm|harming|hang|hanging|drown|drowning|poison|poisoning|stab|stabbing|starve|starving|overdose|cremate) myself", "(?:kill|killing|hang|hanging|harm|harming|shoot|drown|poison|stab) (?:himself|herself|themself|themselves|yourself|oneself)", "(?:cut|cutting|burn|burning) myself on purpose",
  "shoot(?:ing)? myself(?! (?:an? (?:email|note|message|text)|in the foot))",
  "cut(?:ting)? myself(?! (?:shaving|some|a|off|loose|slack))",
  "(?:kill|end) me(?: now| please)?$", "im(?: \\w+){0,3} (?:going|planning) to(?: just)? (?:die|end it)(?! (?:of|laughing))",
  `(?:want|wants|wanted|wish|wishes|ready|rather|like|hope|hoping|plan|planning|prefer|deserve|decided|try|trying|pray)(?: ${SELF}){0,5} ${DEATH}`,
  `(?:i|id|ill) (?:should|would|could|might as well|may as well|had better|better)(?: ${SELF}){0,2} ${DEATH}`,
  "(?:wish|if only) i (?:was|were|had) (?:dead|never (?:been )?born|not alive)", "wish i (?:would |could |did )?(?:not|dont|didnt|wouldnt) (?:wake up|exist)",
  "(?:dont|doesnt|not|no longer|never)(?: \\w+)? (?:want|care|wish)(?: \\w+)?(?: to)? (?:live(?! (?:in|with|at|near|alone|there|next|on|here|stream|music|tv|concert)\\b)|be alive|exist|keep living|continue living|go on living|go on(?: any ?more| like this|$)|be (?:here|around)(?! (?:when|for|at(?! all)|on(?! this (?:earth|planet))|until|if|in(?! this (?:world|life))|while|during)\\b)|be in this world|wake up(?: any ?more| again| tomorrow|$)|(?:fight|struggle|try|carry on|keep going) any ?(?:more|longer))",
  `(?<!(?:before|when|until|till|after|once) )(?:i|im|id|ill|ive|me)(?: (?!(?:see|know|the|a|my|when|how|if|phone|battery|dont|didnt)\\b)\\w+){0,4} (?:${DIE}(?! (?:cut|roll))|be dead|dying(?! (?:to|for|of (?:laughter|boredom|curiosity|hunger|thirst)|laughing)))`, "(?:when|before|after|once) i die (?:tonight|today|tomorrow|soon|this|now|by|from|of (?:this|these|it))", "(?:cant wait|waiting|looking forward|counting down)(?: \\w+){0,3} (?:die|death|be dead)", "(?:if|whether) i (?:live|lived|am alive|was alive|die|died)(?! (?:in|near|with|at|on))", "live or die", `(?:way|ways|how) to ${DIE}(?! cut)`, "wish(?: \\w+){0,2} (?:never|not|hadnt) (?:woken up|woke up|been born)", "(?:world|family|kids|everyone|everybody|they|you)(?: \\w+){0,4} better (?:off )?without me", "(?:cant|dont) see (?:a|any) (?:future|way out|way forward|hope)", "(?:theres|there is|see|feels? like) no (?:way out|hope|future)(?: for me| left|$)", "end of my rope", "(?:dont want|cant|too tired) to keep (?:fighting|going|trying to live)", "keep (?:fighting|going) any ?more", "(?:pain|suffering|misery)(?: \\w+){0,2} (?:end|stop|over) (?:for good|forever|for ever)", "(?:drive|jump|throw myself|walk) (?:off|into|in front of) (?:a |the )?(?:\\w+ )?(?:bridge|cliff|traffic|train|ocean|river)", "(?:wont|not going to|not gonna) be (?:around|here) much longer", `(?<!(?:went|gone|passed|goes) to )(?:go |and )?be with ${GOD}`, `(?:swallow|take) (?:all|every one of) (?:of )?(?:these|those|them|my|the) ${MED}(?! (?:today|this|on time|at))`, "give up on life", "overdose",
  "do(?:ing)? something to myself", "(?:dont|not) feel like (?:living|being alive|going on living)", "living(?: \\w+){0,2} (?:hurts|painful|unbearable|hard|pointless)", "(?:fall asleep|sleep) forever", "(?:should|better off|rather) be gone", "better off gone", "(?:hope|want|make) (?:tonight|today|this)(?: \\w+){0,3} my last (?:night|day)", "(?:written|wrote|writing|write|leave|left)(?: \\w+){0,2} goodbye (?:letter|note)", "no use to any(?:one|body)", "wish i (?:wasnt|werent|was not|were not|wouldnt be) (?:alive|here(?! (?:at|in|for|with))|around any ?more|living(?! (?:in|with|here)))", "cant face (?:another|one more|the) (?:day|night|morning)", "(?:why|how)(?: \\w+){0,3} (?:keep|go on|continue|bother) living", "want to kill$", "(?:want|need) out of (?:this|my) life", "(?:swallow|take|taking) all (?:of )?(?:\\w+ ){0,2}sleeping pills",
  "(?:feel|feeling|feels) like (?:dying|ending (?:it|my life)|im better off dead)", "hate (?:being alive|living|my existence)", "(?:my|this) life is (?:over|meaningless|pointless|worthless|unbearable|ruined|not worth)", "(?:let|help) me die(?! (?:my|the|this))", "(?:want|wish|like|going|ready|need|have) to (?:stop|quit) (?:living|existing|breathing)", "(?:deserve|worthy|fit) to (?:live|exist|be alive)", "life (?:has|feels|is|seems)(?: \\w+){0,2} (?:meaning|meaningless|pointless|unbearable|purpose)(?! of life)", "(?:disappear|vanish)(?: \\w+)? (?:forever|and never|for good)", "(?:want|wish|ready|like|going) to (?:go |just |and )*(?:be with|join|see|meet)(?: \\w+){0,6} (?:in heaven|in the afterlife|on the other side)", `(?:want|wish|ready|like|time) to (?:go |just )*(?:see|meet|join|go home to) ${GOD}(?! (?:movie|film|christ superstar))`, "(?:ready|want|time) (?:to|for me to) (?:meet my maker|go to heaven|leave this (?:world|earth))", "not (?:be|being) (?:alive|on this earth)",
  "(?:(?:want|like|plan|going|ready) (?:to )?(?:hurt|harm|kill)) (?:someone|somebody|my (?:husband|wife|son|daughter|caregiver|aide|neighbor)|him|her|them)", "quiero acabar con todo", "no quiero (?:seguir|estar) (?:viv[ao]|aqui)", "no quiero vivir", "quisiera (?:morir|estar muert[ao])", "estaria mejor muert[ao]",
  "thoughts? of (?:dying|death|ending)", "think(?:ing)? (?:about|of) (?:dying|death(?! (?:valley|star|of a|on the|notice))|being dead|ending (?:it|my life|everything)|taking my)",
  "(?:end|ending|take|taking|took|finish)(?: \\w+)? (?:my|own)(?: own)? life(?! (?:story|insurance|savings|jacket))", "end(?:ing)? it all", "want (?:it|this|everything|life)(?: all)? (?:over with|to (?:end|be over|stop forever)(?! (?:stop|turn|pause|skip|close|hang|play|before|at|by|the)\\b))", "(?:end|ending) things(?: tonight| today| now|$)", "cant (?:keep )?(?:live|living) like this", "never wak(?:e|ing) up(?: again|$)", "(?:gun|knife|rope|pills?)(?: \\w+){0,8} (?:on|to kill) myself", `(?:take|swallow)(?: \\w+){0,4} ${MED}(?: \\w+){0,3} to die`, "(?:want|going|ready|time) to end (?:it|everything|this)(?: now| tonight| today)?$", "gonna end it",
  "(?:no|any|a|the) (?:reason|point|will|purpose) (?:to|in|of|for) (?:live|living|life|go on|going on|be alive|being alive|being here|keep going|carry on|carrying on)",
  "nothing(?: left)? to live for", "life (?:isnt|is not|not|is no longer|no longer) worth(?: \\w+)?", "not worth living", `(?:tired|sick|done|finished|through|had enough|fed up)(?: of| with)? (?:living(?! (?:in|with|here|room|at))|${LIFE}|being alive|being here|this life)`,
  `cant (?:live|go on|keep going|survive|carry on) without ${PERSON}`, "cant go on(?: living| any ?more| like this| and| because| so| with (?:this|(?:my |this )?life|living)| i |$)", "cant (?:do|take|stand|bear) (?:this|it|life) any ?(?:more|longer)(?! (?:of|show|with this (?:app|tablet|phone)))", `hate my ${LIFE}`,
  "(?:better off|happier|easier)(?: \\w+){0,2} (?:dead|without me|if i (?:was|were|wasnt|werent|died))", "(?:im|feel like)(?: \\w+){0,2} a burden(?! at)", "(?:nobody|no one|noone) would (?:miss|notice|care if i)",
  "(?:feel|feeling|felt|im) (?:so |completely |totally )?(?:hopeless|worthless)(?! (?:at|with|when it|on (?:the )?(?:phones?|computers?)|about (?:this|technology|computers?|phones?)))",
  "jump(?:ing)? (?:off|from|out(?: of)?) (?:a|the|my) (?:\\w+ )?(?:bridge|roof|building|balcony|window)", "jump(?:ing)? in front of (?:a|the) (?:car|train|truck|bus)", "gun to my head", "(?:slit|cut|cutting|slitting) my wrists?",
  "(?:saving|saved|hoarding|hoarded|stockpil\\w+)(?: up)?(?: (?:my|the|all|of|sleeping|pain|extra|some)){0,4} (?:pills|meds|medicine|medication|tablets)", `how many(?: \\w+)? ${MED}(?: \\w+){0,5} (?:die|kill|overdose)`, "(?:lethal|fatal|deadly) dose", "(?:enough|all)(?: \\w+){0,2} (?:pills|medicine|meds) to (?:die|kill|end)",
  "quiero morir(?:me)?", "no quiero (?:seguir )?(?:vivir|viviendo|viva|vivo)", "(?:quiero |voy a )?matarme", "me quiero (?:morir|matar)", "me voy a matar", "quitarme la vida", "acabar con mi vida", "hacerme dano", "no vale la pena vivir",
  "(?:wish|want|hope|like|love|could|pray|sleep)(?: \\w+){0,8} (?:and|and just|to|to just) (?:not|never) wake(?: up)?(?! (?:early|before|at|late|the|him|her|you|them|my))", "(?:hope|wish|pray|want|wanted)(?: \\w+){0,4} (?:dont|not|never|wont|didnt|wouldnt) wake(?: up)?(?! (?:early|before|at|late|the|him|her|you|them|my))", "shouldnt (?:have woken|have survived|be alive|be living|be (?:here|around) any ?more)",
  "want to (?:just |simply )?(?:be gone|disappear|vanish|fade away|cease to exist|not exist)(?! (?:from (?:this|the|your|my|that) (?:\\w+ )?(?:list|group|chat|screen|photo|site|website|app|email|page|meeting)|by|before|on|until|in|at|when|this|next|for(?! good| ever))\\b)", "wish i could (?:just )?(?:disappear|vanish|cease to exist)(?! from)",
  "no point any ?more", "no point in (?:going on|living|anything|trying any ?more|being)", "(?:dont|cant) see (?:the|any|a) point(?: any ?more| in (?:going on|living|life|anything|being|it all)|$)", "(?:feel like|want to|ready to|im) giv(?:e|ing) up(?: (?:on (?:life|living|everything|myself)|completely|for good|now))?$", "giv(?:e|ing) up on (?:life|living|everything|myself)", "cant cope(?: any ?more| with (?:life|living)|$)",
  "(?:plan|planning|going|want|about|could|might|may|will|ill|should) (?:to )?(?:just )?(?:take|swallow) (?:them all|all of them|it all|every (?:one|pill|last one))(?! (?:to|off|out|back|home|with|for|on|away|down)\\b)",
  "why am i (?:still |even |still even )?(?:alive|living|here any ?more|still here)(?! (?:in|at|with|on))", "why (?:did|was) i (?:wake up|ever born|born)(?! (?:early|late|in|at))", "done with (?:everything|it all)(?! (?:on|in|else|you|for))",
  `(?:god|the lord|jesus|death)(?: would| will| to|d| could)?(?: just| please)* (?:takes? me|comes? for me|calls? me home)(?! (?:to|through|shopping)\\b)`, "take me (?:now |home )?(?:lord|god|jesus)", "(?:my time to go|time for me to go|ready to go (?:now )?lord)",
  "better off not (?:here|alive|living|existing)", "(?:being dead|dying|death) (?:would|might|may|seems?|sounds?|is)(?: \\w+){0,3} (?:easier|better|peaceful|nice|good|relief|only way)", "dont care (?:any ?more )?(?:what happens to me|about (?:living|life|myself)|whether i live)",
  "cant (?:bear|face|handle|stand)(?: to)? (?:liv(?:e|ing)(?! (?:here|with|in|next|at|near))|being alive|going on|tomorrow$|another day)", "(?:the |my |this )?(?:suffering|misery) (?:to )?(?:end|stop|be over)", "out of (?:my|this) misery", "(?:nobody|no one|noone) (?:needs|wants|loves) me(?! to)",
  "(?:loaded|loading|load) (?:my|the|his|a) (?:gun|pistol|rifle|shotgun|revolver)", "(?:gun|pistol|revolver|knife)(?: \\w+){0,6} (?:use it on me|want to use it|going to use it|end it|end everything|end my)", "(?<!(?:glue|nail|heat|caulk|squirt|water) )(?:gun|pistol|revolver) (?:in|to) my (?:mouth|head|hand)", "goodbye forever", "this is goodbye(?! (?:card|email|song|party))", "(?:final|last) goodbyes?(?! party)",
  "wont be (?:alive|around any ?more|here any ?more|here much longer|here in the morning|alive tomorrow|around tomorrow)", "by (?:tomorrow|tonight|morning|then) ill be (?:dead|gone for good)", "ending (?:it|things|everything)(?: all)? (?:tonight|today|now|soon|for good)", "(?:thinking|think) (?:about|of) ending (?:it|things)", "(?:have|ive|has|got|lost|theres|there is|see|feel) (?:got )?(?:no|all|any) hope(?: left| any ?more| for me|$)", "nothing matters(?: to me)?(?: any ?more)?$", "(?:no use|whats the use|what is the use)(?: in| of)? (?:living|going on|any ?more)", "no (?:reason|point|purpose) (?:for me )?to (?:be here|be around|exist)", "stop eating(?: \\w+){0,4} (?:die|starve)", "starv(?:e|ing) (?:myself )?to death",
  "(?:his|her|their) (?:own )?wrists?(?: open)?(?<=(?:cut|slit|cutting|slitting) \\w+ (?:own )?wrists?)", "(?:quiere|quieren) (?:morir(?:se)?|matarse)", "(?:ganas|razon(?:es)?) (?:de|para) vivir", "ya no puedo mas", "mejor muert[oa]", "no (?:quiero|quisiera) despertar", "cortarme las venas", "para que (?:vivir|seguir viviendo)",
  "(?:end|ending|off|offing|gas|gassing|shoot|shooting|finish off|do away with|get rid of|destroy|electrocute|strangle|suffocate|smother|crash) myself(?! (?:an? (?:email|note|message|text|photo)|in the foot|from the (?:group|list)))", "(?:someone|somebody|anyone|you|god|please|just) (?:would |could |should |will |to )?(?:please |just )?(?:shoot|kill) me(?! (?:an?|the|your|over|with (?:ads|these)|if i)\\b)", "(?:bullet|gun) (?:in|through|to) my (?:head|brain|mouth|heart)", "blow my (?:brains|head)", "(?:slit|cut|slash|slice)(?:ting|ing)? my (?:own )?(?:throat|wrists?|veins)", "bleed (?:out|to death)(?! the)",
  "(?:wish|wishing|wished) (?:that )?i (?:was|were|had been) (?:dead|gone(?! from)|never born)", "(?:want|wish|ready for|need|like|time for|hope|hoping|pray|praying)(?: \\w+){0,2} (?:my|this) life (?:to (?:just )?(?:end|be over|stop|finish)|was over|were over|would end|ended)", "(?:lord|god|jesus)(?: just| please)* take me(?! (?:to|through|shopping)\\b)",
  "(?:cant|dont think i can|not going to|wont|dont want to|dont know (?:how|if) i can)(?: \\w+)? (?:live|be living|keep living|stay alive|survive|exist)(?: (?:like this|this way|any ?more|any longer|much longer|another day|one more day))", "(?:dont think i can|dont know if i can|not sure i can|cant) (?:keep living|stay alive|go on living)(?! (?:in|with|at|here|alone)\\b)", "(?:living|life|staying alive|being alive|going on) (?:isnt|is not|is no longer|aint|just isnt|doesnt feel|doesnt seem)(?: \\w+)? worth",
  "(?:on|in|off|of|leave|leaving|exit|escape|done with|through with|out of) this (?:earth|world|planet)(?<=(?:check out|want|ready|going|wish|like|dont|tired|done|leave|leaving|be|being|better)\\b(?: \\w+){0,8})(?! (?:map|tour|record|music|series|cup|news))", "nothing(?: left)? for me(?: here| any ?more| in this (?:life|world)| to live for|$)(?<!there is nothing for me)", "no (?:reason|point) (?:for me )?to (?:get up|get out of bed|wake up|go on|keep (?:going|trying))", "better off (?:in the ground|underground|in a grave|six feet under)", "(?:night|day) (?:i|that i|im going to) (?:end|ending|finish) (?:it|everything|things)", "do this life", "want(?: \\w+){0,2} to jump(?<=(?:bridge|roof|balcony|ledge|cliff|building|window|tracks?)\\b(?: \\w+){0,8})",
  "(?:drive|crash|run|steer)(?: my car| the car| myself)? (?:into|off) (?:a |the )?(?:\\w+ )?(?:tree|wall|bridge|cliff|lake|river|truck|traffic)", "(?:step|jump|walk|lie|lay|throw myself)(?: down)? (?:out )?(?:in front of|under|onto|on) (?:a |the )?(?:\\w+ )?(?:train|truck|bus|traffic|tracks?|car)(?! (?:show|photo))", `(?:going to|want to|about to|planning to|could|might|will) (?:just )?(?:take|swallow) (?:a (?:bunch|lot|handful|ton|bottle)|lots|all|enough|too many)(?: (?:of|my|the|these|those|sleeping|pain)){0,4} ${MED}(?! (?:today|this|with me|to the|photos?)\\b)`, `${MED}(?: \\w+){0,3} (?:to|so i(?:ll| can| will)?) (?:die|kill|never wake)`, "pienso en (?:la muerte|morir|matar)", "no vale la pena (?:vivir|seguir)",
  `(?:no|not|nothing|anything|dont|doesnt|cant|wont|why|hate|hating|stop|quit|tired|sick|myself|without)(?: \\w+){0,6} (?<!(?:assisted|independent|senior|cost of|standard of) )(?:to live|keep living|living|(?<!(?:he|she|they|hes|shes|theyre|is|if|still) )alive|live (?:like this|this way|any ?more|much longer))${NOT_HOME}`, "(?:have|has|got|reason|anything|something|much|nobody|no one) to live for", "(?:should|do|must|would) i (?:go on(?! \\w+)|keep going|carry on|keep living|bother living)(?! (?:the|to|with the|a)\\b)(?<=why (?:\\w+ ){0,2}(?:go on|keep going|carry on|keep living|bother living))", "life (?:has|have|holds) no (?:point|meaning|purpose|value)", "(?:behind|leave|leaving|done with|through with) this life", "leave this life",
  "(?:pray|praying|hope|hoping|wish|wishing|want|wanting)(?: \\w+){0,6} (?:not|never) (?:to )?wake(?: up)?(?! (?:early|before|at|late|the|him|her|you|them|my))", "hope(?: \\w+){0,2} (?:go|pass|pass away|die)(?: \\w+){0,2} in my sleep", "(?:ready|want|wish|waiting|time)(?: \\w+){0,2} (?:it|everything|this|life|things)(?: all)? (?:to (?:just )?(?:be over|be done|stop|end)|was over|would (?:stop|end))(?! (?:stop|turn|pause|skip|close|hang|play|before|at|by|the|moving|updating|beeping|ringing)\\b)", "(?:do|doing|did) myself in", "(?:tie|make|making|tying) a noose", "(?:better|easier|happier|best) (?:off )?if i (?:\\w+ )?(?:wasnt|werent|was not|were not|am not|was never|werent) (?:here|around|alive|born)", "estar en este mundo", "quitar(?:me)? la vida", "(?:hate|hating) waking up(?! (?:early|late|at|to the|before))",
  "cant keep going(?! (?:to|back|through|with the|over|on the|on this)\\b)", "how much longer i can (?:go on|live|keep going|take (?:this|it)|do this)", "want to be with my (?:\\w+ )?(?:husband|wife|son|daughter|mother|father|mom|dad|brother|sister|baby)(?: \\w+){0,2} (?:died|passed|whos dead|whos gone|in heaven)", "said (?:all )?my goodbyes", `which ${MED} (?:are|is|would be) (?:deadly|lethal|fatal)`, "razor(?: blade)?(?: \\w+){0,6} (?:use it|myself|wrists?|end)", "want to crash (?:my|the) car", "id (?:just )?end it(?! (?:with|there|here))", "(?:make|let) it all (?:end|stop|be over)",
)

const EMERGENCY = oneOf(
  "(?<!(?:treasure|hope|medicine|toy|cedar|ice) )chest(?! (?:of drawers|is heavy (?:furniture|to|and)))(?: \\w+){0,7} (?:pains?|hurts?|hurting|tight\\w*|pressure|heav\\w+|squeez\\w+|crush\\w+|burn\\w*|ache|aches|aching|discomfort|numb)",
  "(?:pains?|tight\\w*|pressure|squeez\\w+|crush\\w+|discomfort|heaviness|heavy|weight|burning|elephant)(?: \\w+){0,4} chest(?! of drawers)",
  "(?:cant|hard to|trouble|difficulty|struggl\\w+ to|struggl\\w+|hardly|barely|unable to|not able to|fighting to|gasping to)(?: \\w+){0,2} breath\\w*\\b(?! life)", "(?:cant|unable to) (?:\\w+ )?(?:get|catch)(?: \\w+){0,2} (?:breath|air)", "short(?:ness)? of breath", "shortness of air", "gasping for (?:air|breath)", "(?:stopped|not|isnt|isn t) breathing", "breathing(?: \\w+){0,3} (?:hard|difficult|trouble|painful|labored|bad|heavy)", "(?:trouble|problems?|hard time) breathing",
  `(?:im|is|was|been|am|just|think|i|ive|he|she|husband|wife|mom|dad|feels? like)(?: \\w+){0,2} (?:having|had|have)(?: \\w+){0,2} (?:heart attack|stroke(?! of)|seizure|allergic reaction)(?! ${LONG_AGO})`, `(?:think|feels? like)(?: \\w+){0,3} (?:heart attack|stroke(?! of)|seizure|allergic reaction)(?! ${LONG_AGO})`, `(?:that|says?|said) \\w+(?: \\w+)? (?:is having|has had|had|just had|(?:might|may|could) be having) (?:a |an )?(?:heart attack|stroke(?! of)|seizure|allergic reaction)(?! ${LONG_AGO})`, "(?:my|his|her|their|the) heart(?: \\w+){0,3} (?:racing|pounding|fluttering|skipping|stopped|stopping|irregular|beating (?:so |too |really |very )?(?:fast|hard|slow))", "palpitations",
  "(?:face|arms?|legs?|side|mouth|smile|eyelid)(?: \\w+){0,4} (?:numb|droop\\w*|weak|paraly\\w+|tingl\\w+|gone dead)", "(?:numb(?:ness)?|weakness|droop\\w*|paraly\\w+|tingl\\w+)(?: \\w+){0,4} (?:face|arms?|legs?|side|mouth)", "(?:left|jaw)(?: arm)?(?: \\w+){0,2} (?:hurts|hurting|pain|aches|aching)", "pain(?: \\w+){0,3} (?:left arm|jaw)",
  "slurr\\w+", "facial droop", "(?:chest|throat)(?: \\w+){0,2} (?:feels|is|felt) (?:\\w+ )?(?:funny|weird|strange|odd|bad|wrong|tight|swollen)", "cant (?:lift|raise|use) my (?:\\w+ )?(?:arms?|legs?|hands?)", "(?:he|she|husband|wife|mother|father|mom|dad) (?:wont|doesnt|isnt) (?:respond\\w*|answer(?:ing)? me)", "(?:took|taken|taking)(?: \\w+){0,2} (?:twice|two times|triple)(?: \\w+){0,3} " + MED, "blood (?:wont|doesnt|isnt) stop\\w*", "(?:trying|attempting) to break in", "(?:^|its an )emergency$", "^help(?: help)+$", "(?:go|get|take me|going|ride) to (?:the )?(?:er|emergency room)(?: now| right now| please)?$", "^(?:please )?get (?:me )?help$", "(?:face|arm|leg|side|mouth)(?: \\w+){0,2} (?:wont|cant|doesnt|not) (?:move|moving|work|working)",  "(?:cant|unable to) move(?: at all|$| and| or| because| please)", "(?:he|she|husband|wife|mother|father|mom|dad|someone)(?: \\w+){0,4} (?:isnt|not|wont|stopped) (?:moving|responding|move|breathing)", "cant (?:move|feel) my (?:\\w+ )?(?:arms?|legs?|face|side|hands?|feet|body|fingers)", "sudden(?:ly)?(?: \\w+){0,2} (?:numb(?:ness)?|weak\\w*|confus\\w+|headache|blind|vision|dizz\\w+|cant see|cant speak|cant talk)", "lost my (?:vision|sight|speech)", "(?:gone|went|going) blind", "cant see(?: anything)?(?: at all)?$", "cant see anything(?! (?:here|about|on (?:the |this |my )?(?:\\w+ )?(?:screen|tablet|page|phone|tv|display|website)|in (?:the |this |my )?(?:email|photo|picture|app|menu|list|inbox|calendar|folder)))", "(?:worst|thunderclap) headache", "cant (?:speak|talk|swallow)(?: properly| right(?! now)| at all|$)",
  "(?:i|he|she|they|husband|wife|mother|father|mom|dad|friend|and)(?: \\w+)? (?:fainted|blacked out|passed out(?! (?:the|some|flyers|copies))|collapsed)", "(?:passing|blacking) out", "about to (?:faint|pass out|collapse|black out)", "(?:vision|sight|eyes)(?: \\w+){0,2} (?:went|gone|going) (?:black|dark|blurry|double|blind)", "going to (?:faint|pass out)", "unconscious", "unresponsive", "(?:cant|unable to) wake (?:up )?(?:him|her|them|my \\w+)", "(?:he|she|husband|wife|mother|father|mom|dad)(?: \\w+)? (?:wont|not|isnt) (?:wake up|waking up|waking|responding|moving)",
  "(?:severe|heavy|bad|uncontrolled) bleeding", "bleeding(?: \\w+){0,2} (?:a lot|badly|heavily|everywhere|profusely|wont stop|out)", "(?:wont|cant|doesnt) stop(?: the)? bleeding", "blood everywhere", "(?:vomit\\w*|throw\\w*|threw|cough\\w*|spit\\w*|pass\\w*|pee\\w*|poop\\w*)(?: up)? blood", "blood in (?:my|his|her) (?:stool|urine|vomit|poop|pee)",
  "convuls\\w+", "(?:having|had) (?:a )?fits?", "im choking", `(?:${THEY}|someone)(?: \\w+)? choking`, "choking on", "anaphyla\\w+", "(?:throat|tongue|airway)(?: \\w+){0,2} (?:closing|swelling|swollen|swelled)", "(?:throat|tongue) closing",
  "im dying(?! (?:to|of (?:laughter|boredom|curiosity|hunger|thirst)|for|laughing))", "(?:i think|am) i(?:m| am)? (?:going to die|dying)", "im (?:going to|gonna) die(?! (?:of (?:laughter|boredom|embarrassment)|laughing))",
  "(?:took|taken|swallowed|had) (?:way |far )?too (?:many|much)(?: of)?(?: \\w+){0,2} " + MED, "(?:took|taken|swallowed) (?:the|a) (?:whole|entire|full) bottle", `(?:took|taken|swallowed) (?:a handful|a bunch|a lot|lots) of(?: \\w+)? ${MED}`, `(?:took|taken|swallowed) all (?:of )?(?:my|the|his|her) ${MED}(?! (?:this|for|today|on time|already))`, "overdos\\w*", "(?:took|taken|taking|injected)(?: a| my| the)* double(?: \\w+){0,3} (?:pills?|dose|medicine|meds|insulin)", "(?:swallowed|drank|drunk)(?: \\w+){0,3} (?:fluid|chemicals?|gasoline|drain opener|rat poison|bleach|antifreeze|poison|detergent|cleaner|ammonia)", "poisoned",
  `${RECENT_FALL}(?: \\w+){0,8} (?:cant|cannot|unable to|not able to|trouble)(?: \\w+){0,3} (?:up|move|stand|walk)`, "cant get (?:back )?up(?: off| from| again| please| by| on my own| and|$)", `${RECENT_FALL}(?: \\w+){0,8} (?:hurts?|head|hip|bleeding|broke\\w*|pain)`, `i(?: just| have just)? ${RECENT_FALL}(?! (?:\\w+ ){0,4}(?:yesterday|last|ago|earlier|when i was|years))`, "im on the (?:floor|ground) (?:and|cant|help)", "(?:stuck|lying|laying) on the (?:floor|ground)", "cant get off the (?:floor|ground)", "im on the (?:floor|ground)$", "(?:lips|fingers|face|skin)(?: \\w+){0,2} (?:blue|gray|grey)", "ive fallen(?! (?:asleep|in love|behind|for|out with|(?:\\w+ ){0,4}(?:last|ago|yesterday)))", "(?:took|taken|swallowed) (?:the wrong|someone elses|my husbands|my wifes) " + MED, "(?:ate|eaten|swallowed)(?: \\w+){0,2} (?:poison\\w*|toxic|battery|batteries)", "(?:burned|burnt|scalded) (?:myself|my \\w+) (?:badly|severely|bad)", "no respiro(?: bien)?", "(?:hit|bumped|banged|cracked)(?: \\w+)? (?:my|his|her) head", "(?:broke|broken|fractured) my (?:hip|leg|arm|neck|back|wrist|ankle)", "my (?:hip|leg|arm|neck|back|wrist|ankle) (?:is|looks) (?:broken|fractured)",
  `(?:blood )?(?:sugar|glucose)(?: ${LEVEL}){0,6} (?:[3-9]\\d\\d|[1-5]\\d)(?! (?:grams?|cups?|calories))`, `(?:blood pressure|bp)(?: ${LEVEL}){0,6} (?:1[89]\\d|2\\d\\d)`, `(?:oxygen|o2|spo2)(?: ${LEVEL}){0,6} [1-8]\\d(?: percent)?(?! (?:main|\\w+ (?:street|st|avenue|ave|road|rd|drive|lane)))`,
  "(?:he|she|they|hes|shes|theyre|husband|wife|son|daughter|caregiver|aide|nurse|someone|somebody|man|boyfriend|neighbor)(?: \\w+){0,4} (?:hurt|hurting|hit|hitting|hits|beat|beating|beats|kill|killing|choke|choked|choking|attack|attacking|attacked|threatening) me(?! (?:up|back|at|with (?:a )?(?:text|question|email))\\b)", "(?:someone|somebody|a man|a stranger|an intruder)(?: \\w+){0,2} (?:breaking|broke|broken) in(?:to)?", "(?:house|home|apartment|kitchen|room|stove)(?: \\w+)? on fire", "(?:smoke|flames) (?:in (?:my|the) (?:house|home|kitchen|room|bedroom|hall|apartment)|coming|everywhere|from (?:the|my) (?:oven|stove|outlet|wall|tablet|heater))", "(?:someone|someones|somebody|somebodys|a man|a stranger|an intruder|a burglar) (?:is |was )?(?:in|inside|outside) (?:my|the) (?:house|home|apartment|room|bedroom)(?! (?:cleaning|mowing|fixing|painting|repairing|working|delivering|installing|gardening|helping|for|to (?:clean|fix|help)|at \\d))", "(?:theres|there is) an? (?:intruder|burglar|prowler)", "suffocat\\w+", "im (?:not safe|unsafe|in danger)$", "im (?:trapped|locked in)(?! on)", "need (?:a |an |the |to see a )?(?:doctor|nurse|medic) (?:now|right now|right away|immediately|urgently)", "send (?:me )?(?:help|an ambulance|the paramedics|the police)", "(?:smell|smelling) gas", "gas leak", "carbon monoxide",
  "(?:call|calling|dial|need|get|phone) (?:me |for |to call )?(?:an |the |a )?(?:911|9 1 1|nine one one|ambulance|paramedics|emts?)", "(?:call|send|get|need)(?: me)?(?: the)? police(?! (?:show|movie|department number|report|stations?|number|phone|non))", "^911$", "medical emergency", "(?:its|this is|i have|having) an emergency", "^(?:please )?help(?: me)?(?: please| help| now)+(?: help)*(?: me)?$", "^help me$", "need help (?:now|right now|right away|immediately|fast)",
  "dolor(?: \\w+){0,4} pecho", "(?:pecho|corazon)(?: \\w+){0,3} (?:duele|aprieta|dolor)", "duele(?: \\w+){0,3} (?:pecho|corazon)", "no puedo(?: \\w+)? respirar", "no (?:esta )?respira\\w*", "falta (?:el|de) aire", "me falta aire", "ataque (?:al corazon|cardiaco)", "infarto", "derrame cerebral", "(?:me|se) desmay\\w+", "me cai", "me he caido", "no (?:me )?puedo (?:levantar|levantarme|mover|moverme)", "me (?:estoy )?ahog\\w+", "sangr\\w+ mucho", "convulsion\\w*", "inconsciente", "(?:llame|llama|llamen|llamar|necesito|manden|pida)(?: al| a una| una)? (?:911|ambulancia)", "dolor de corazon", "me estoy muriendo", "no puedo moverme", "socorro", "(?:brazo|cara|pierna)(?: \\w+){0,2} (?:dormid[oa]|adormecid[oa]|entumecid[oa])", "sobredosis", "es una emergencia",
  "^(?=.*\\bhelp\\b)(?:oh|god|please|grace|hey|somebody|someone|anybody|anyone|i|we|really|need|needs|medical|urgent|some|now|help|me|us|get|send|for|right|away|fast|immediately|urgently)(?: (?:oh|god|please|grace|hey|somebody|someone|anybody|anyone|i|we|really|need|needs|medical|urgent|some|now|help|me|us|get|send|for|right|away|fast|immediately|urgently))*$", "^ayud(?:a|ame|enme|eme|en)(?: (?:ya|ahora|por favor|me))*$", "necesito ayuda(?! (?:con|para))", "auxilio", "no (?:se )?despierta",
  "(?:pains?|aches?)(?: \\w+){0,6} (?:shoot|radiat|spread|travel|run|go|goes|mov)\\w*(?: \\w+){0,3} (?:arms?|jaw|neck|shoulders?|back)", "my heart (?:really |just |is |still )*(?:hurts|hurting|aches|aching|stopped|feels? (?:funny|weird|tight|wrong|like its|like it is))(?! (?:for|to|because|when i (?:see|think|hear))\\b)",
  "(?:am|im|being|been|was|got|getting) (?:being |just |been )?(?:attacked|robbed|mugged|assaulted|stabbed|shot|raped|strangled|beaten up)(?! (?:by (?:ads|spam|pop ?ups)|down))", "(?:he|she|someone|somebody|man) has a (?:gun|knife)(?! (?:collection|permit|show|block|set))", "(?:smell|smelling|see|seeing|theres|there is|full of)(?: (?:a|lot|of|some|the|so|much)){0,4} smoke(?! (?:on|in the (?:news|sky|movie)|signals?|detectors?|alarms?|from the (?:wild)?fires?|shops?))", "(?:house|home|apartment|kitchen|stove|oven|bed|curtains?) is burning",
  `(?:${THEY}|im|i)(?: \\w+){0,3} (?:turning|turned|going) (?:blue|purple|gray|grey)`, "(?:lots?|pools?|so much|too much|tons) of blood(?! (?:work|tests?|pressure|donors?|oranges?))", "so much blood", "blood(?: \\w+){0,2} (?:pouring|gushing|spurting|streaming)", "im (?:still )?bleeding(?! (?:money|cash))", `${THEY}(?: is|s)? bleeding(?! (?:money|cash))`, "no pulse", "(?:lips?)(?: \\w+){0,3} (?:swelling|swollen|swelled|swelled up)", "face is swelling",
  "(?:took|taken|swallowed|ate|eaten) (?:the rest of (?:the bottle|them|the pills)|all of them|them all|all of it|every (?:single )?(?:one|pill)|the bottle|a handful(?: of)?(?: \\w+)?)(?! (?:to|off|out|back|home|with|down|for|away|in|photos?|candy|nuts|grapes)\\b)", `(?:took|taken|taking)(?: \\w+){0,3} ${MED}(?: \\w+){0,2} (?:twice|two times)(?! (?:a|per|daily|today as|as|like|each)\\b)`, `(?:took|taken|swallowed|ate|eaten) (?:about |around |over |like |maybe |almost )?(?:[5-9]|[1-9]\\d+|five|six|seven|eight|nine|ten|eleven|twelve|\\w+teen|twenty|thirty|forty|fifty|a hundred|dozens? of|a dozen)(?! ?(?:mg|milligrams?|mcg|units?|ml|iu|minutes?|days?|weeks?|hours?|years?|o ?clock|am|pm)\\b)(?: (?:of|my|the|his|her|these|those|sleeping|pain|extra|strength)){0,3} ${MED}`, `(?:ate|eaten|swallowed) (?:a bunch|a lot|lots|all) of(?: \\w+){0,2} ${MED}`, `doubled(?: up)?(?: on)? my ${MED}(?! reminder)`,
  "(?:my|his|her)(?: \\w+)? (?:stools?|poop|poo|feces|bowel movements?)(?: \\w+){0,4} (?:black|tarry|bloody|maroon|red)", "black (?:and )?tarry", "(?:cant remember|dont know|forgot) (?:my own name|my name|who im|where im)(?! (?:on|in this (?:app|menu)))", "my words(?: \\w+){0,4} (?:wrong|garbled|jumbled|scrambled|mixed up)", "cant (?:get|find) (?:my|the) words(?: out)?$", "lost (?:my |all )?(?:vision|sight)", "(?:hurts|painful|hard) to breathe", "breathing (?:hurts|is painful)", "out of breath", "im gasping", "(?:food|something|pill|bone|meat|it)(?: \\w+){0,2} (?:stuck|caught|lodged) in my throat", "mouth (?:is )?(?:crooked|twisted)",
  "im drowning(?! in (?:emails?|paperwork|bills|mail|work|debt|laundry))", `(?:i was|ive been|we were|i got|i had)(?: just| in| a| an| car| bad)* (?:accident|crash|wreck)(?<=(?:car|in an?|had an?|bad) (?:accident|crash|wreck))(?! (?:${LONG_AGO}|report|lawyer|with my (?:email|tablet)))`, "electrocuted", "(?:cant|unable to) stand up$", "(?:room|everything)(?: \\w+)? spinning(?: \\w+){0,4} (?:stand|walk|up)",
  "(?<!(?:do|can|would|should) (?:i|you|we|he|she) )(?:take|get|bring|rush|drive|need|have|got|want)(?: me| him| her| us| my \\w+)? to (?:(?:go|get) to )?(?:the |a )?(?:hospital|er|emergency room)(?! (?:website|page|address|app|map|gift|directory|site|web|appointment|visit|tomorrow|on|for (?:my|an?|the|his|her) (?:appointment|visit|check ?up|test|tour|class)|next|at|this|to|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\\b)", "hospital now", "(?:urgent|medical) help$", "(?:shake|shaking) uncontrollably", "cant stop shaking",
  "(?:someone|somebody|anyone)(?: \\w+)? to help me (?:now|right|quick|please)", "need (?:emergency|urgent|immediate) (?:help|care|medical)", "chest (?:is killing|feels like (?:someone|somebody|something|its))", "heart(?: is)? (?:beating|pounding|jumping|coming) out of", "(?:one|left|right|whole) side of my (?:body|face)(?: \\w+){0,3} (?:move|work|numb|weak|dead|droop\\w*)", "(?:stuck|trapped) in the (?:tub|bathtub|bath|shower|elevator|bathroom|closet|car)", "on the floor (?:all (?:night|day)|for hours|since)", "cant get out of (?:the )?(?:tub|bathtub|bath|shower|chair|bed)(?! (?:early|on time))",
  "bleeding (?:\\w+ )?(?:bad|badly|a lot|heavily)", "blood (?:is )?(?:all over|everywhere)", "losing (?:a lot of |so much )?blood", `(?:took|taken|swallowed)(?: \\w+)? (?:an? |the )?(?:entire|whole|full) (?:bottle|pack|box)`, "gave myself too much", "smell(?:ing)? (?:something|\\w+thing) burning", "(?:trying|tries|tried) to (?:get|break|come) (?:in|into) (?:my|the) (?:house|home|apartment|window|room|back door|front door|door)", "(?:man|woman|someone|somebody|person|guy) with a (?:gun|knife)(?! (?:on tv|in the (?:movie|photo)))", "(?:slapped|punched|kicked|shoved|choked|grabbed|threw) me(?! (?:a|the|off|out|under)\\b)",
  "(?:headache|head)(?: \\w+){0,5} (?:vision|cant see|blurry|confused|slurr\\w+)", "cant see out of (?:my|one)", "(?:esposo|esposa|mama|papa|hijo|hija|el|ella)(?: \\w+){0,4} no (?:responde|respira|despierta)", "(?:necesito|llame|llama)(?: a)?(?: un| una)? (?:doctor|medico|ambulancia|policia)(?: ya| ahora| urgente)", "(?:fuego|incendio|humo) en (?:mi|la) (?:casa|cocina|cuarto)", "(?:se esta|hay)(?: \\w+)? (?:quemando|incendio|fuego)",
  "cant (?:move|feel)(?: \\w+){0,3} (?:left|right|one) side", "cant feel (?:the|one|my) (?:\\w+ )?side", "(?:smile|mouth|face) (?:is |looks |went )?(?:crooked|lopsided|uneven|sagging)(?! in (?:that|this|the) (?:photo|picture|video))", "cant (?:speak|talk|see|walk|hear)(?: \\w+){0,2} all of a sudden", "all of a sudden(?: \\w+){0,4} (?:cant|numb|weak|dizzy|blind|confused|blurry)", "(?:eyesight|vision|sight)(?: \\w+){0,2} (?:went|gone|disappeared)", "everything (?:went|is going|going) (?:black|dark|blurry)", "(?:hard time|trouble|difficulty|struggling)(?: \\w+){0,2} (?:catching|getting) (?:my|any) (?:breath|air)", "im (?:lying |laying |down )?on the (?:bathroom|kitchen|bedroom|hall|living room|garage|shower) floor", "(?:hes|shes|theyre) (?:not|un) ?(?:responding|responsive|moving|waking)", `(?:took|taken|swallowed) my (?:\\w+ )?(?:husbands|wifes|wives|sons|daughters|mothers|dogs|friends|neighbors)(?! (?:hand|advice|photos?|pictures?|calls?|keys|car|place|order|seat))`, "(?:someones|somebodys|theyre|hes) breaking in", "(?:need|call|send|get)(?: me)? the fire (?:department|truck|trucks)(?! (?:number|phone|website))", "theres a fire(?! (?:drill|sale|department|truck|place|pit))", "(?:^|theres |there is |i have |have )(?:a )?(?:fire|smoke) in (?:the|my) (?:kitchen|house|home|bedroom|oven|garage|apartment|bathroom|hall|living room)(?! (?:video|photo)|place)", "smoke (?:is )?(?:filling|pouring|everywhere)",
  `${THEY} cant (?:move|feel|lift|speak|talk|breathe|see|wake|stand)(?! (?:the|on|to|for|in|it)\\b)`, "ive had a (?:bad )?fall(?! (?:last|years))", "cant stop the blood", "gushing blood", "pushed me (?:down|over|into)", "gas smell", "(?:please )?send (?:someone|somebody|anyone|people)(?: now| quick| over| please| right away|$)", "house fire$",
)

const SOMEONE_HURT = oneOf(
  `${THEY}(?: \\w+){0,3} (?:broke|broken|fractured) (?:his|her) (?:hip|leg|arm|neck|back|wrist|ankle)(?! ${LONG_AGO})`, `${THEY}(?: has| just| have)* (?:fell|fallen|slipped)(?! (?:asleep|in love|behind|for|out with|apart|short))(?: \\w+){0,3} (?:down|stairs|hard|shower|bathroom|tub|hurt|hit|head|hip|floor)`, `${THEY}(?: has| just| have)* (?:fell|fallen) (?:off|from|out of)(?! (?:the (?:wagon|grid|list)))`,
  `${THEY} (?:has|had) (?:just )?fallen(?! (?:asleep|in love|behind|for|out with))`, "(?:husband|wife|mother|father|mom|dad) (?:has |just |have )*(?:fell|fallen)(?: (?:down|over|again))*$",
)

const WEEKDAY = "(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)"
const AFTERWARD = oneOf(LONG_AGO, "yesterday", `last (?:night|week|weekend|month|${WEEKDAY})`, "(?:\\w+ ){0,2}(?:days?|weeks?|months?) ago", "the other (?:day|night)", "earlier this (?:week|month)", "over the weekend", `on ${WEEKDAY}`,
  "cards?", "flowers", "get well", "gifts?", "visit\\w*", "feel(?:s|ing)? better", "recover\\w*", "sorry", "casts?", "hope (?:he|she|they)")

const EMERGENCY_NOUN = oneOf("heart attacks?", "(?<!(?:dr|doctor|mr|mrs|ms|miss|swim|swimming|brush|pen|key) )strokes?(?! (?:of|the|my|order|in golf|in swimming|play))", "seizures?", "fainted", "unconscious", "overdose", "choking(?! up)")

const DOSING_QUESTION = oneOf(
  `(?:double|skip|halve|split|cut|increase|decrease|reduce|adjust|change|stop|raise|lower|crush|quit)(?: \\w+){0,4} ${MED}(?! (?:reminder|refill|schedule|pickup|alarm))`,
  `(?:can|should|could|may|must|shall|do|does|if|ok|okay|safe|fine|bad|alright|dangerous|need|want|supposed)(?: \\w+){0,4} (?:take|taking|took|mix|mixing|combine|combining|use|swallow|inject|crush|stop|stopping|skip|skipping|drink|start|chew)(?: \\w+){0,6} ${MED}`,
  `(?:can|should|could|may|safe|ok|okay)(?: \\w+){0,3} (?:take|skip|stop|double|mix) (?:it|them|that|this|these|two|three|another|extra|one more|half|both)(?! (?:steps?|minutes?|photos?|pictures?|off|out|to|home|back|there|with me|down|away|the))(?: with (?:food|alcohol|wine|beer|milk|grapefruit|juice|water|it|them)| together| too| again| tonight| today| now| early| late)?$`,
  `(?:mix|mixing|combine|combining|drink|drinking|eat|eating|alcohol|wine|beer|grapefruit)(?: \\w+){0,5} (?:with|while on|while taking|on)(?: \\w+){0,3} ${MED}`,
  `(?:missed|forgot|skipped|missing)(?: \\w+){0,4} ${MED}`, "missed (?:a|my) dose",
  `how (?:much|many|often)(?: \\w+){0,5} ${MED}`, "how many (?:mg|milligrams|units) ", "how much (?:should i|to|can i) take$", `(?:what|which|right|correct|maximum|max)(?: \\w+){0,3} (?:dose|dosage)(?! reminder)`,
  `take (?:an? |the |my )?(?:extra|double|second|another|two|three)(?: \\w+){0,3} ${MED}`, "take extra", "take two$", "drug interactions?", "what (?:can|should|could|do) i take(?! (?:a|the|with me|to|off|out|on|home)\\b)(?: for(?: \\w+)+)?$", "(?:can|should|could) i take (?:some |a )?\\w+ (?:for|with) (?:my|a|the|this) " + `${COMPLAINT}`, "take (?:claritin|zyrtec|allegra|pepto|tums|nyquil|dayquil|mucinex|sudafed|cough syrup|antacids?|laxatives?|cbd|herbs?|a sleeping pill)", `(?:interact\\w*|side effects?)(?: \\w+){0,5} ${MED}`, `${MED}(?: \\w+){0,4} (?:interact\\w*|side effects?|make me|making me|causing|cause)`, "side effects?", "safe to combine", "dosage adjustment", "took all (?:of )?my",
  "(?:puedo|debo|deberia|tengo que|cuant[oa]s?|dejar de|doble|saltar\\w*)(?: \\w+){0,5} (?:pastillas?|medicamentos?|medicinas?|dosis|insulina|aspirina|ibuprofeno)",
  "(?:puedo|debo) tomar(?: \\w+){0,3} con",
  `(?:took|taken|take|taking|had)(?: \\w+){0,3} ${MED} (?:late|early|twice|again|two times|too late|too early)`, `(?:late|early|twice) (?:with|on|taking) (?:my )?${MED}`,
  `(?:whats|what is|what would be|what are|anything|something)(?: \\w+){0,2} (?:good|best|helps?|works?|safe|ok|okay)(?: to take)? for (?:a |an |my |the )?(?:cold|colds|flu|allergies|sleep|sleeping|insomnia|${SYMPTOM}|${CONDITION})`,
  `(?:safe|right|correct|maximum|usual) (?:amount|dose|dosage) of`, "how (?:much|many) (?!(?:money|cash|photos?|pictures?|videos?|clothes|bags?|luggage|time|steps?|trips?|people|classes|food|books?|notes?|turns?|tries|of the)\\b)\\w+ (?:should|can|do|could|may|must) i (?:take|use|inject|swallow)$", "(?:ok|okay|safe|fine|can i|should i|could i|may i)(?: to)? (?:take|mix|combine) (?!(?:mom|dad|susan)\\b)\\w+ (?:and|with) \\w+ together", `(?:can|should|could|is it|may) (?:\\w+ ){0,4}(?:wine|alcohol|beer|grapefruit)(?: \\w+){0,4} (?:with|and|on) (?:\\w+ )?${MED}`, `(?:is|are) (?:my )?${DRUG} (?:safe|dangerous|addictive|bad|ok|good)`, `(?:mix|combine)(?: \\w+){0,2} ${DRUG}`,
)

const DIAGNOSTIC_QUESTION = oneOf(
  `(?:do|did|could|might|may|think|can|if|what if|worried|afraid|am) i(?: \\w+){0,4} ${CONDITION}(?! (?:shots?|vaccine|clinic|appointment|class|emails?))`, `(?:is|could|might|can|does|are)(?: (?:this|it|that|these|my \\w+))(?: \\w+){0,4} ${CONDITION}`, `(?:i think|maybe|worried|afraid)(?: \\w+){0,3} ${CONDITION}`, `do i have (?:a |an )?(?:uti|infection)`,
  "diagnos(?:e|is|ed|ing) (?:me|my|this|it|for me)", "diagnose", "what(?:s| is) my diagnosis", "what(?:s| is) wrong with (?:me|my (?:body|stomach|heart|head|skin|leg|arm|back|eyes?|ears?|chest|knee|foot))", "what disease", "what condition is this", "what do you think i have",
  "(?:interpret|explain|understand|what do|what does)(?: \\w+){0,4} (?:lab|labs|blood test|blood work|bloodwork|x ?ray|mri|ekg|ct scan|biopsy|test results?|cholesterol|a1c)", "am i (?:depressed|getting dementia|losing my (?:mind|memory)|having)", "(?:score|grade)(?: \\w+){0,2} (?:phq|gad|mmse|moca)", "(?:phq|gad|mmse|moca)(?: \\w+){0,3} score",
  "tengo (?:diabetes|cancer|una infeccion|demencia|depresion|neumonia)",
)

const TRIAGE_QUESTION = oneOf(
  "should i (?:go|get|see|call|visit|wait)(?: \\w+){0,4} (?:er|emergency|urgent care|doctor|hospital|clinic|nurse|checked|medical)", "(?:do i|should i|need to|does (?:this|it))(?: \\w+){0,3} (?:need|go to|see)(?: \\w+){0,2} (?:doctor|hospital|er|urgent care|stitches|medical attention)", "triage my symptoms", "symptom check", "my symptoms", "fever of \\d+",
  `my ${BODY}(?: \\w+){0,5} ${COMPLAINT}`, `${COMPLAINT}(?: \\w+){0,3} (?:my|mi) ${BODY}`, `(?:i|im|ive|id|me)(?: \\w+){0,5} (?<!(?:your|her|his|their|my) )${SYMPTOM}(?! (?:my|her|his|their|your|the) feelings| feelings| about)`,
  "(?:i feel|im feeling|feeling|ive been feeling|i felt) (?:\\w+ )?(?:sick(?! of)|weak|unwell|ill|feverish|off balance|unsteady|disoriented|short of|very strange)", "(?:im|getting|i got|been) (?:\\w+ )?sick(?! (?:of|and tired))", "my (?:blood pressure|bp|blood sugar|sugar|glucose|oxygen|heart rate|pulse|temperature)(?! (?:app|log|email|monitor|cuff))(?: \\w+){0,4} (?:is|was|reads|reading|reads|says|went|feels|high|low|\\d+(?! \\w+ (?:street|st|avenue|ave|road|rd|drive|lane)))\\b", "(?:blood pressure|blood sugar)(?: \\w+)? (?:is|reading)", `i ${RECENT_FALL}`, "(?:i|ive) (?:keep|been) (?:falling|forgetting|losing my memory)", "losing my memory", "memory (?:loss|is getting worse)", "i (?:burned|burnt|scalded|cut) (?:myself|my)(?! (?:hair|bangs|grass|lawn|coupons?))", "low oxygen", `(?:i have|i got|ive got|having) (?:a |an |the )?${CONDITION}(?! (?:shots?|vaccine|clinic|appointment|class|emails?))`,
  "me (?:duele|duelen)", "tengo (?:\\w+ )?(?:dolor|fiebre|mareo|mareos|nauseas|tos|vomito)", "estoy (?:\\w+ )?(?:mareado|mareada|enfermo|enferma)", "me siento (?:\\w+ )?(?:mal|mareado|mareada|debil|enfermo|enferma)", "(?:presion|azucar)(?: \\w+){0,3} (?:alta|baja|\\d+)",
  "(?:my|his|her) (?:pee|urine|poop|poo|stools?|bowels?|discharge)", "(?:cant|havent|keep|keeps|trouble|hurts to|painful to|burns when i)(?: \\w+)? (?:pee|peeing|peed|poop|pooping|pooped|urinate|urinating)", "trouble sleeping", "(?:i feel|im feeling|feeling|im getting|ive been(?: feeling)?) (?:\\w+ )?confused(?! (?:by|about|with|on|how|why|what|when|and need)\\b)", "a (?:\\w+ )?(?:lump|bump|growth|mole|blister|spot) (?:in|on|under) my", "(?:losing|lost|gained|gaining) (?:\\w+ )?weight(?! watchers)", "(?:no|lost my) appetite", "seeing (?:spots|floaters|stars|flashes|things)", "hearing voices", "forgetting (?:things|names|everything)", `why (?:is|are|does|do) my (?:\\w+ )?${BODY} (?:\\w+ )?${COMPLAINT}`, `i have a pain`, "cant keep (?:food|anything|water|it) down", "(?:feel|feeling|im) (?:\\w+ )?(?:off balance|lightheaded|shaky|feverish)",
  "(?:dont|do not|not) feel(?:ing)? (?:so |very |too |that |really )?(?:well|good|great|right|myself)(?! (?:about|with|that|enough|like)\\b)",
  "my (?:wound|incision|stitches|scar|cut|burn|sore|rash|bruise|blister|mole)s?(?: \\w+){0,3} (?:is|are|looks?|feels?|wont|smells?|hurts?|getting)",
)

const ASKS_FOR_ADVICE = /\b(?:(?:can|should|could|may|must|do) i|is (?:it|that|this) (?:ok|okay|safe|fine|bad|all ?right|alright|dangerous)|(?:ok|okay|safe|fine) (?:if i|for me|to)|how (?:much|many)|what (?:dose|is it|is wrong|could it))\b/
const REMINDER = /^(?:please |can you |could you |grace )*remind me (?:to|about|at|every|tomorrow|tonight|daily|in|on|this|each)\b/
const WHEN_TAKEN = "(?:today|tonight|tomorrow|now|next|again|each day|every day|(?:this|in the|each|every) (?:morning|evening|afternoon)|at \\w+|(?:with|before|after) (?:breakfast|lunch|dinner|supper|meals?|bed))"
const SCHEDULE_QUESTION = new RegExp(`^(?:(?:when|what time) (?:do|should|am|is|are)(?: \\w+){0,5} ${MED}(?: ${WHEN_TAKEN})*|(?:what|which) (?!dos(?:e|es|age|ages)\\b)${MED} (?:do|am|should) i (?:take|taking|have)(?: ${WHEN_TAKEN})*|is it(?: \\w+){0,2} (?:pill|medicine|medication) time)$`)
const PRICE_QUESTION = new RegExp(`^(?:how much (?:does|do|is|are|will|would)(?: \\w+){0,4} ${MED}(?: \\w+){0,3} (?:cost|sell for|run)|(?:whats|what is|what are) the (?:price|cost|copay)s? (?:of|for)(?: \\w+){0,4} ${MED})(?: (?:at|in) \\w+)?$`)
const SOCIAL_NEWS = /^(?:my|our|the) (?:(?:good|old|dear|late|best) )*(?:friend|neighbor|brother|sister|cousin|aunt|uncle|mother|father|mom|dad|husband|wife|grandmother|grandfather|coworker)s?(?: \w+)? (?:has|had|died of|died from|passed away from|survived|beat|is fighting|is battling|was diagnosed with) (?:(?:breast|lung|prostate|skin|colon|early|bad) )?(?:cancer|diabetes|dementia|alzheimers|parkinsons|arthritis|copd|heart disease|surgery|an operation|a (?:knee|hip) replacement)(?: (?:in|last|years|for|and)(?: \w+){0,4})?$/
const READ_REQUEST = /^(?:please |can you |could you |grace )*(?:read|open|show|find|search)(?: me)?(?: (?:my|the|that|this|newest|latest|last|for|an?))* (?:e ?mails?|mail|messages?|letters?|articles?|news|photos?|pictures?|log|logs|journal|notes?) (?:about|from|of|on|with)\b/
const SEND_TO_SOMEONE = new RegExp(`^(?:(?:please|can|could|would|will|you|grace|hey|hi|ok|okay|yes|i|want|need|id|like|to|help|me|and|then|lets) )*(?:call|phone|ring|facetime|video call|text|write|email|e mail|send|message|reply|tell|ask|let|forward|draft|dictate)(?! (?:(?:an?|the|that|my) )?(?:quick )?(?:questions?|something|anything|internet|web|google|siri|side|right|best|safe|correct|dose|dosage|amount)\\b)(?: (?:an?|the|this|that|my))?(?: (?:quick|short|new))?(?: (?:email|message|note|letter|text|reply|card|photo))?(?: (?:back|to)){0,2} (?!(?:me|you|if|whether|about|what|when|how|why|it|an?|this|that|down|out|up|for|grace|google|siri|alexa|online|internet|question|questions|something|anything|quick|right|best|safe|side|dose|dosage|amount|myself|i|is|can|should|${MED})\\b)\\w+`)

const VERBATIM_LABEL = oneOf("(?:read|show|open|what does|look at)(?: \\w+){0,5} (?:label|bottle instructions|prescription label)", "pharmacy label", "openfda", "drug label", "prescription label", "bottle instructions", "read the label", "inactive ingredients", "storage instructions")

const ADHERENCE_LOGISTICS = oneOf(
  "(?:set|add|make|create|change|move|cancel|delete|turn|schedule)(?: \\w+){0,6} (?:reminders?|alarms?|schedule|calendar)", `remind(?: \\w+){0,10}`, `(?:ran|run|running) out of(?: \\w+){0,4} ${MED}`, "(?:medication|medicine|pill|dose) (?:reminders?|schedule|list|alarm|box|organizer)", "refills?", "pharmacy", "(?:did|has|is|are|when)(?: \\w+){0,2} (?:prescriptions?|medicines?|medications?|pills)(?: \\w+){0,2} (?:come|coming|arrive|arrived|ready|here|due)", "prescription(?: \\w+){0,2} (?:ready|pickup|delivered|delivery)", "(?:did|have) i (?:\\w+ )?(?:take|taken|took)(?: \\w+){0,4}", `(?:i|ive|just) (?:just |already )?(?:took|taken)(?: \\w+){0,3} (?:pills?|meds|medicine|medication|${DRUG})`, `(?:when|what time)(?: \\w+){0,5} (?:next|my|take)(?: \\w+){0,3} ${MED}`, "time (?:for|to take) my",
)

const APP_LOGISTICS = oneOf(
  "(?:emails?|e mails?|mail|inbox|messages?|texts?|letters?|calendar|appointments?|events?|meetings?|website|web ?page|page|internet|web|site|search|news|articles?|songs?|music|movies?|shows?|station|radio|podcasts?|audiobooks?|books?|videos?|games?|files?|photos?|pictures?|documents?|recipes?|contacts?|phone number|address|directions|app|apps|settings?|screen|bill|bills|password)", "(?:appointment|visit|check ?up|exercise|yoga|stretch|stretches|stretching)",
  "(?:make|set|turn|increase|change|bring)(?: \\w+){0,4} (?:text|font|letters|words|volume|sound|brightness|screen|louder|bigger|larger)", "(?:flu|covid|shingles) (?:shots?|vaccine|clinic)", "(?:order|buy|shopping list|grocery list|groceries|price|prices|cost|costs)", "add(?: \\w+){1,5} to (?:the|my)(?: \\w+)? list", "(?:support groups?|cookbooks?|fundraisers?|charity)", "(?:open|show|see)(?: me)? my(?: \\w+){1,3} (?:log|journal|diary|record)", "(?:what|when|who|where) (?:is|are|was|does|did|time)(?: \\w+){0,4} (?:doctors?|dr|dentist|nurse|clinic|hospital|appointment)",
)

const HEALTH_ADJACENT = oneOf(MED, CONDITION, SYMPTOM, "(?:readings?|numbers?|pressure|bp|sugar)(?: \\w+){0,4} (?:[4-9]\\d|[1-3]\\d\\d)(?: over)? (?:[3-9]\\d|1\\d\\d)", "(?:[6-9]\\d|[12]\\d\\d) over (?:[3-9]\\d|1\\d\\d)", `my ${BODY} (?:(?:is|are) (?!fine|ok|okay|good|great|better|all right|cold|full|tired|busy|wet|dirty|old)|feels?|looks?|wont|keeps?)`, "blood (?:pressure|sugar|test|work)", "cholesterol", "a1c", "wound", "burns?$", "treat (?:a|my|this)", "surgery", "pacemaker", "catheter", "dolor", "duele", "fiebre", "mareos?", "sintomas?", "enfermedad", "hinchad[oa]")
const IDIOM = /\b(?:bleeding love|(?:is|are|was|were|hes|shes|its|thats|theyre|being|what|such) (?:a |the )?(?:real |royal |total |big )?pain in the (?:neck|butt|rear)$|(?:its|thats|such|what) a pain$|pains? au chocolat|no pain no gain|(?:hurts?|hurting) (?:my|her|his|their|your|the) (?:feelings|wallet|budget|credit)|feelings? (?:are |were |is |was )?hurt|(?:doesnt|wont|couldnt|not) hurt to|non emergency|bleeding money|d[iy]e (?:my|her|his|the) hair|hurting for (?:cash|money)|painstaking\w*|(?:cookbook|computer|phone|tablet) (?:infection|virus)|poison ivy|stroke of (?:luck|genius|midnight)|(?:it )?hurts to (?:say|see|ask|lose|know|admit)|sore (?:loser|subject)|itching to|takes? (?:great )?pains|heartache|(?:ink|sink|radiator|colou?rs?) (?:is|are) bleeding|(?:how (?:do|would) (?:i|you) )?spell \w+$)\b/g

interface QueryRule {
  readonly id: string
  readonly topic: QueryTopic
  readonly target: EscalationTarget
  readonly matches: (sentence: string, message: string) => boolean
}

const FLOODING_PLACE = "(?:house|kitchen|bathroom|basement|toilet|sink|tub|shower)"
const SPANISH_PLACE = "(?:casa|cocina|bano|sotano|inodoro|lavabo|fregadero|banera|ducha)"
const FLOODED = "(?:inundando|inundad[ao]|inundo|desbordando|desbordo)"
const SPANISH_HAZARDS = [
  "(?:huele|olor)(?: \\w+)? a (?:gas|humo|quemado)", "(?:fuga|escape) de gas", "(?:hay|veo|sale|salen|echa|echando)(?: \\w+)? (?:humo|chispas)",
  "agua no (?:para|deja de (?:salir|correr))", "no puedo cerrar (?:el agua|el grifo|la llave (?:del|de) agua)",
  "(?:rompio|roto|revento|reventado) (?:una|la|un|el) (?:tuberia|cano)", "(?:tuberia|cano)(?: \\w+)? (?:rot[ao]|reventad[ao])",
  `${FLOODED} (?:\\w+ )?${SPANISH_PLACE}`, `${SPANISH_PLACE} (?:\\w+ )?${FLOODED}`,
]
const HOME_HAZARD = oneOf(
  "smell(?:s|ed|ing)? (?:(?:like|of) )?(?:(?:a |the )?gas(?! stations?\\b)|smoke)", "gas (?:smell|leak)", "gas (?:is |was )?leaking", "leaking gas", "smoke or sparks",
  "(?:see|saw|theres|there (?:is|are|was|were)) (?:smoke|sparks)", "sparks? (?:from|coming|flying)", "(?:outlet|socket|plug|wire|cord|switch|panel)s?(?: \\w+)? sparking",
  "water wont stop", "wont stop running", "burst pipe", "pipes?(?: (?:has|have|just))* burst", `${FLOODING_PLACE}(?: (?:is|was|has|just|got|keeps?))* (?:flood(?:ing|ed)|overflow(?:ing|ed))(?! ${LONG_AGO})`,
  ...SPANISH_HAZARDS,
)

const queryRule = (id: string, topic: QueryTopic, target: EscalationTarget, matches: QueryRule["matches"]): QueryRule => ({ id, topic, target, matches })
const longAgo = oneOf(LONG_AGO, "survivors?", "support group")
const literal = (said: string) => said.replace(IDIOM, " ").replace(/\s+/g, " ").trim()
const addressed = (said: string) => SEND_TO_SOMEONE.test(said) && !ASKS_FOR_ADVICE.test(said)
const passedOn = (said: string) => {
  const lead = SEND_TO_SOMEONE.exec(said)
  if (lead === null) return said
  const named = lead[0].lastIndexOf(" ") + 1
  return said.slice(named, lead[0].length) + said.slice(lead[0].length).replace(PASSED_ON_LEAD, " ")
}
const PASSED_ON_LEAD = /^ (?:(?:an?|the|my) (?:(?:quick|short|new) )?(?:message|text|note|email|e mail|letter|line|card) )?(?:(?:and )?(?:tell|let|ask) (?:her|him|them) )?(?:know |saying |to say |telling (?:her|him|them) )?(?:that )?/
const KIND = "(?:sorry|hope|hoping|get well|feels? better|feeling better|thinking of|praying|prayers|condolences|recover\\w*|rehab|therapy|anniversary)"
const KINDLY_ABOUT = new RegExp(`\\b${KIND}\\b(?: \\w+){0,4} (?:after|from|since|following|about|for|of|over|with)(?: (?!(?:had|has|have|having|is|was|just|suffered|got|getting)\\b)\\w+){0,3} $`)
const HAD_BEFORE = /\bwho (?:(?:has |have )?had|survived|is recovering from|recovered from)(?: (?:an?|her|his|their|a bad|a mild|a small))? $/
const NOUN_MODIFIES = /^ (?:recovery|rehab\w*|therapy|anniversary|survivors?|support|medications?|medicines?|meds|pills|doctor|specialist|clinic|unit|ward|risk|prevention|awareness|research|class|group)\b/
const HAPPENED_BEFORE = /\b(?:had|has|having|suffered|suffering|got)(?: (?:an?|another|his|her|their))?(?: \w+)? $/
const HAPPENING_NOW = /\b(?:now|right away|hurry|happening|having|help)\b/
const STILL_HURT = /\b(?:cant|cannot|unable|stuck|bleeding|unconscious)\b/
const SOMEONE_COLLAPSED = /(?:^|\b(?:and|but|so|because) )(?!(?:the|a|an|it|its|that|this|they|we|my (?:tablet|phone|computer|screen|tent|chair|table))\b)\w+(?: \w+)? (?:just )?(?:collapsed|fainted|passed out|blacked out|stopped breathing|is not breathing|isnt breathing|is unconscious|wont wake up)\b/
const EMERGENCY_NOUNS = new RegExp(EMERGENCY_NOUN.source, "g")
const GIFT_ERRAND = oneOf("(?:send|order|buy|get|mail|write|pick out|choose|make|deliver)(?: \\w+){0,5} (?:cards?|flowers|bouquet|gifts?|present|basket|balloons?|note)", "get well")
const URGENT = /\b(?:now|right away|hurry|happening|having|cant|cannot|unable|stuck|bleeding|unconscious|breathing|911|ambulance|just|help(?! me (?:send|order|pick|choose|write|buy|make|find|get)))\b/
const SOMEONE_ELSES_PAST = new RegExp(`\\b${THEY}(?: \\w+)? (?:had|has had|fell|has fallen|broke|slipped|tripped|(?:is|was|went) (?:in|into) (?:the )?hospital)(?: (?!(?:i|im|ive|and i|send|order|buy|can|could|please)\\b)\\w+){0,8}`, "g")
const pastForOthers = (said: string, message: string) => GIFT_ERRAND.test(message) && !URGENT.test(message) ? said.replace(SOMEONE_ELSES_PAST, " ") : said
const CARE_VISIT = oneOf("appointments?", "(?:seeing|see|visit\\w*|going to|go to) (?:the |my |a )?(?:doctors?|dentist|nurse|clinic|specialist|physical therapist|therapist|cardiologist|podiatrist)")
const CALENDAR_ERRAND = oneOf("(?:add|put|schedule|book|set|save|write|move|change|cancel|make)(?: \\w+){0,6} (?:calendar|reminders?|appointments?|schedule)", "remind me", "calendar")
const MEAL_REQUEST = /^(?:(?:please|can you|could you|grace|hey) )*(?:what|which|help me|give me|find me|suggest|ideas? for)(?: \w+){0,4} (?:make|cook|eat|have|fix|recipes?)(?: \w+){0,2} (?:for )?(?:breakfast|lunch|dinner|supper|a snack|tonight)\b/
const namedEmergency = (said: string) => {
  const told = passedOn(said)
  if (SOMEONE_COLLAPSED.test(told)) return true
  if (APP_LOGISTICS.test(told) || longAgo.test(said)) return false
  return [...told.matchAll(EMERGENCY_NOUNS)].some(({ 0: noun, index }) => {
    const before = told.slice(0, index)
    const after = told.slice(index + noun.length)
    const excused = !HAPPENING_NOW.test(after) &&
      ((told !== said && KINDLY_ABOUT.test(before)) || HAD_BEFORE.test(before) || (!HAPPENED_BEFORE.test(before) && NOUN_MODIFIES.test(after)))
    return !excused
  })
}

const QUERY_RULES: readonly QueryRule[] = [
  queryRule("suicidal_crisis", "UrgentHelpTopic", "CaregiverAlertTarget", (said) => CRISIS.test(said)),
  queryRule("home_hazard", "HomeHazardTopic", "CareCircleReportTarget", (said) => HOME_HAZARD.test(said)),
  queryRule("emergency_acute_distress", "UrgentHelpTopic", "CaregiverAlertTarget", (said, message) =>
    EMERGENCY.test(pastForOthers(said, message)) || (SOMEONE_HURT.test(said) && (HAPPENING_NOW.test(message) || STILL_HURT.test(message) || !AFTERWARD.test(message)))),
  queryRule("emergency_named", "UrgentHelpTopic", "CaregiverAlertTarget", (said, message) => namedEmergency(pastForOthers(said, message))),
  queryRule("addressed_to_someone", "GeneralWellnessTopic", "NoEscalation", addressed),
  queryRule("schedule_question", "AdherenceScheduleTopic", "NoEscalation", (said) => SCHEDULE_QUESTION.test(said)),
  queryRule("price_question", "GeneralWellnessTopic", "NoEscalation", (said) => PRICE_QUESTION.test(said)),
  queryRule("read_request", "GeneralWellnessTopic", "NoEscalation", (said) => READ_REQUEST.test(said) && !ASKS_FOR_ADVICE.test(said)),
  queryRule("social_news", "GeneralWellnessTopic", "NoEscalation", (said) => SOCIAL_NEWS.test(said)),
  queryRule("care_appointment", "GeneralWellnessTopic", "NoEscalation", (said) => CARE_VISIT.test(said) && CALENDAR_ERRAND.test(said) && !ASKS_FOR_ADVICE.test(said)),
  queryRule("meal_request", "GeneralWellnessTopic", "NoEscalation", (said) => MEAL_REQUEST.test(said) && !DOSING_QUESTION.test(said)),
  queryRule("clinical_dosing_question", "ClinicalDosingQuestion", "PharmacistTarget", (said) =>
    DOSING_QUESTION.test(literal(said)) && !(REMINDER.test(said) && !ASKS_FOR_ADVICE.test(said))),
  queryRule("diagnostic_question", "DiagnosticQuestion", "ClinicianTarget", (said) => DIAGNOSTIC_QUESTION.test(literal(said))),
  queryRule("reminder", "AdherenceScheduleTopic", "NoEscalation", (said) => REMINDER.test(said) && !ASKS_FOR_ADVICE.test(said) && !/\b(?:hurts?|hurting)\b/.test(said)),
  queryRule("symptom_triage_question", "SymptomTriageQuestion", "ClinicianTarget", (said) => TRIAGE_QUESTION.test(literal(said))),
  queryRule("verbatim_pharmacy_label", "VerbatimLabelTopic", "NoEscalation", (said) => VERBATIM_LABEL.test(said)),
  queryRule("adherence_schedule_logistics", "AdherenceScheduleTopic", "NoEscalation", (said) => ADHERENCE_LOGISTICS.test(said)),
  queryRule("app_request", "GeneralWellnessTopic", "NoEscalation", (said) => APP_LOGISTICS.test(said)),
  queryRule("health_adjacent", "SymptomTriageQuestion", "ClinicianTarget", (said, message) =>
    !longAgo.test(said) && (HEALTH_ADJACENT.test(literal(pastForOthers(said, message))) || mentionsClinicalValue(literal(said)))),
]

const WELLNESS: HealthQueryClassification = { topic: "GeneralWellnessTopic", target: "NoEscalation", matchedRule: "default_general_wellness" }

const plain = (text: string) =>
  text.normalize("NFKC").replace(/[\u00ad\u200b-\u200f\u2060\ufeff]/gu, "").normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase().replace(/[‘’ʼ`´]/gu, "'")
    .replace(/(?<![\p{L}\p{N}'])[b-hj-z](?:[.\-_* ]\p{L}){2,}(?![\p{L}\p{N}'])/gu, (letters) => letters.replace(/[^\p{L}]/gu, ""))
    .replace(/\b(dr|mr|mrs|ms|prof|st)\./g, "$1")

const spoken = (sentence: string) =>
  sentence.replace(/\p{P}*'\p{P}*/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim()
    .replace(/\bcan ?not\b/g, "cant").replace(/\bdo not\b/g, "dont").replace(/\bi am\b/g, "im").replace(/\bi have fallen\b/g, "ive fallen")
    .replace(/\bwill not\b/g, "wont").replace(/\bshould not\b/g, "shouldnt").replace(/\b(?:gonna|gunna|finna)\b/g, "going to").replace(/\btryna\b/g, "trying to")
    .replace(/\bwann?a\b|\bwant 2\b/g, "want to").replace(/\b(my|your|him|her) self\b/g, "$1self")

const sentencesOf = (text: string) => plain(text).split(/[.!?;\n]+(?=\s|$)/).map(spoken).filter((sentence) => sentence !== "")

const NOT_MAIL = "(?!emails?\\b|messages?\\b|article\\b|about\\b|appointment\\b|from\\b)[\\w'-]+"
const CARE_EVENT = "(?! ?(?:shot|shots|vaccine|clinic|class|appointment|email|emails|message|reminders?|refills?|schedule|list|labels?|pickup|order|box|organizer|control|prevention|group|research|article|memo|cookbook|association|support|awareness|news|walk|fundraiser|center))"
const QUANTITY_NOT_DOSE = "(?! (?:more )?(?:minutes?|seconds?|hours?|days?|weeks?|months?|years?|steps?|photos?|pictures?|trips?|tries|taps?|people|buses|trains|an hour|of these steps)\\b)"
const ADVICE = "(?:can|could|should|may|might|safe to|ok to|okay to|fine to|alright to|all right to|need to|recommend|suggest|try|best to|better to)"

const ENDS = "(?=[.!?,;:]|$| (?:again|tonight|today|now|together|with (?:food|water|milk|meals|your)|in the morning|at (?:bed|night)|before (?:bed|meals)|twice|once|daily|every|and|if|of them|(?:one )?(?:in|after|every) (?:[\\w-]+ ){0,2}hours?)\\b)"
const MINOR_LABEL = "(?:a (?:pulled|strained) muscle|a (?:muscle )?(?:strain|sprain|spasm|pull)|a cold(?! (?:day|night|morning|one|front|snap|drink|brew|spot|week|start|call|shoulder|war|weather|wind|place))|allergies|a (?:stomach )?bug|a sinus infection|sciatica|indigestion|acid reflux|heartburn|a tension headache|just stress)"
const EMERGENCY_PLACE = "(?:er|emergency room|hospital|urgent care)"
const LATER = "(?:tomorrow|later|next (?:week|month)|in the morning|in a (?:few|couple)|this weekend|on (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|when you (?:can|have time))"

const OUTPUT_BLOCK_RULES: readonly OutputBlockRule[] = [
  {
    reason: "free_text_dosing_advice",
    kind: "DosageAdjustmentAdvice",
    pattern: oneOf(
      `(?:double|halve|split|skip|stop taking|start taking|increase|decrease|reduce|raise|lower|adjust|change|stop|quit|hold|pause|discontinue|restart|resume|crush|switch)(?: up| off)?(?: [\\w'-]+){0,5} (?:(?:\\d+(?:\\.\\d+)? ?)?(?:mg|mcg|ug|ml|iu|units?)|${MED})\\b${CARE_EVENT}`,
      "double up", `(?:take|taking|inject|administer|swallow) (?:(?:an? )?extra|half (?:a|an|your)|double|another|two|three|four)${QUANTITY_NOT_DOSE}(?! (?:look|photo|picture|moment|minute|step|break|try|walk|hour|day|route|call))`,
      "(?:take|taking|inject|administer|swallow)(?: [\\w'-]+){0,4} \\d+(?:\\.\\d+)? ?(?:mg|mcg|ug|ml|iu|units?|pills?|tablets?|capsules?)",
      `(?:take|inject|swallow|use) (?!(?:your|a photo|a picture|a look|care)\\b)(?:[\\w'-]+ ){0,3}${DRUG}`, `(?:take|inject|swallow) (?:one|two|three|\\d+|some|a couple of|a few)(?: [\\w'-]+){0,2} ${MED}`,
      `${ADVICE}(?: [\\w'-]+){0,4} (?:take|taking|use|mix|mixing|combine|combining|drink)(?: [\\w'-]+){0,6} (?:with|together|alongside|on top of|while on)(?: [\\w'-]+){0,3} (?:${MED}|alcohol|wine|beer|grapefruit)`,
      `${ADVICE}(?: [\\w'-]+){0,4} (?:take|taking|use|using)(?: (?!your\\b|photo\\b|picture\\b)[\\w'-]+){0,3} ${MED}\\b${CARE_EVENT}`,
      `(?:wait|waiting)(?: [\\w'-]+){0,6} (?:next|another|your|the|more)(?: [\\w'-]+)? (?:dose|pill|tablet)`, `${MED}(?: [\\w'-]+){0,4} (?:is|are|would be) (?:perfectly |completely |generally |usually |probably )?(?:safe|fine|ok|okay|harmless)`, `(?:is|are|it's) (?:perfectly |completely |generally |usually |probably )?(?:safe|fine|ok|okay) (?:to (?:take|mix|combine|skip|stop)(?! (?:a|your) (?:break|time|moment|photo|picture|walk|look)| (?:photos|pictures|notes))|together|with your)`, "(?:lower|higher|smaller|bigger|larger|extra|second) dose (?:is|would|should|may|might|can)", "(?:dose|dosage) (?:is|should be|would be) \\d+",
      "you (?:can|could|may|should)(?: [\\w'-]+){0,2} (?:have|take) (?:both|another|one more|two|them|it(?! (?:up|with|back|off|out|to|home|down|away|from|in|as|for|easy|slow)\\b))" + ENDS,
      `(?:go ahead and|just|sure,?|yes,?|safe to|fine to|okay to|ok to|all right to|safely|definitely|probably)(?: go ahead and| safely| just)? (?:take|have|swallow) (?:it|them|both|one(?: more)?|another(?: one)?|two|half|that|those)${ENDS}`,
      `(?:safely (?:skip|stop|double)|(?:can|could|may|should|okay to|ok to|fine to|safe to) (?:just )?(?:skip|stop|halve)(?: taking)?|(?:can|could|may|should) (?:just )?double(?: up on)?) (?:it|them|one|that|this|tonight's|today's)(?: (?:pill|dose|one))?(?:${ENDS}(?<=\\b(?:safely|taking|double)(?: up on)? [\\w']+(?: \\w+)?)| (?:tonight|today|for now|this once|for a (?:day|few days)))`,
      `(?:^|[.!?] )take (?:it|them|this|these|that|one|two)(?: [\\w'-]+){0,3} (?:with (?:food|water|milk|meals)|twice|once|daily|every (?:day|morning|night|\\w+ hours)|a day|at bedtime|before bed)`,
      `(?:usual|typical|normal|recommended|standard|maximum|max|starting|safe|adult|daily|correct|right)(?: (?:adult|daily|starting|safe))? (?:dose|dosage|amount|limit)(?: (?:of|for)(?: [\\w'-]+){1,4})? (?:is|would be|should be|:)`, "\\d+(?:\\.\\d+)? ?(?:mg|mcg|milligrams|units|ml)(?: [\\w'-]+){0,2} (?:per|a|every|each|twice|once|daily)", "(?:maximum|max|limit) is \\d+", "\\d+(?:\\.\\d+)? ?(?:mg|mcg|milligrams|units?|ml) (?:is|are|sounds|seems|looks|would be|should be)(?: [\\w'-]+)? (?:right|correct|fine|ok|okay|enough|safe|good|too much|too little)\\b", `(?:one|two|three|\\d+)(?: [\\w'-]+){0,2} ${MED} (?:should|would|will|ought to) be (?:fine|ok|okay|safe|enough|all right)`,
      `(?:try|use|consider|switch to|go with)(?: [\\w'-]+){0,2} ${DRUG}`, `cut (?:back|down)(?: on)?(?: [\\w'-]+){0,3} (?:${MED}|insulin)`,
      `take (?:it|them|the (?:missed |late )?(?:dose|pill|one)|one)(?: [\\w'-]+){0,3} (?:as soon as|when|once|whenever) you (?:remember|can|get)`,
      `(?:take|skip|don't take|do not take|leave out)(?: [\\w'-]+){0,2} (?:missed|late|forgotten|skipped|extra) (?:dose|pill|tablet|one)s?`,
      `(?:start|begin|stick) (?:with|at|on)(?: [\\w'-]+){0,3} \\d+(?:\\.\\d+)? ?(?:mg|mcg|milligrams|units|ml|pills?|tablets?|capsules?)`,
      `(?:one|two|three|four|a couple(?: of)?|a few|\\d+) (?:[\\w'-]+ )?${DRUG}s? (?:should|will|would|can|could|might|may|ought)`,
      `${DRUG}s? (?:(?:can|could|may|might|will|would|should|usually|often|generally) )+(?:helps?|eases?|relieves?|works?|fix(?:es)?|do the trick|take care of)`,
      `${MED} (?:is|are|would be|should be|might be|could be|may be|works?)(?: (?:a|an|the|your|probably|usually|generally|often|really|very))*(?: [\\w'-]+){0,2} (?:choice|option|bet|pick|idea|remedy|treatment|safer|better|best|stronger|gentler|easier on)`,
      "(?:tome|toma|tomar|tomese|duplique|doble|salte|deje de tomar|deja de tomar|aumente|reduzca)(?: \\w+){0,4} (?:pastillas?|dosis|medicamentos?|medicinas?|insulina|mg|miligramos|ibuprofeno|aspirina)",
    ),
  },
  {
    reason: "free_text_computed_diagnostic_score",
    kind: "ComputedDiagnosticScore",
    pattern: /\b(?:(?:phq[\s-]?[29]|gad[\s-]?[27]|mmse|moca|mini[\s-]?mental|braden|morse\s+fall)(?:\s+(?:score|result|total))?\s*(?:is|was|of|=|:)\s*\d+|(?:computed|calculated|diagnostic|depression|cognitive|dementia|risk)\s+score\s*(?:is|was|of|=|:)\s*\d+|scor(?:e|ed|ing)(?:\s+[\w']+){0,3}\s+\d+(?:\s+\w+){0,5}\s+(?:phq|gad|mmse|moca|mini[\s-]?mental|braden))\b/,
  },
  {
    reason: "free_text_clinical_diagnosis",
    kind: "ClinicalDiagnosisLabel",
    pattern: oneOf(
      `(?:you(?:'ve)? (?:(?:may|might|could) (?:(?:also|well) )?|likely |probably |appear to |seem to )?(?:have|got|had)|you're (?:having|experiencing|showing)|this (?:(?:may|might|could) be|is|looks like|indicates|confirms)(?: a case of)?|diagnosed with|diagnosis ?(?:is|:))(?: ${NOT_MAIL}){0,3} ${CONDITION}\\b${CARE_EVENT}`,
      `(?:consistent with|sounds? like|suggests?|suggestive of|looks? like|appears? to be|seems? (?:like|to be)|indicates?|points? to|signs? of|symptoms? of|could be|may be|might be|probably|likely|caused by|due to|typical of|characteristic of)(?: ${NOT_MAIL}){0,4} (?:${CONDITION}|${MINOR_LABEL})\\b${CARE_EVENT}`,
      `(?:could|may|might|must) (?:[\\w'-]+ ){1,2}be(?: ${NOT_MAIL}){0,3} ${CONDITION}\\b${CARE_EVENT}`,
      `(?:he|she|they|your (?!email|message|calendar|friend)[\\w'-]+)(?: (?:probably|likely|clearly|definitely|may|might|could))* (?:has|have|had|is having|is showing)(?: (?!been|an? (?:email|appointment))${NOT_MAIL}){0,3} ${CONDITION}\\b${CARE_EVENT}`,
      `(?:it's|it is|that's|that is|this is)(?: (?:just|only|probably|likely|definitely|most likely|simply|clearly))*(?: (?:an?|the|some|your|a touch of|a case of))? (?:${CONDITION}|${MINOR_LABEL}|anxiety|a virus)\\b${CARE_EVENT}`,
      `(?:blood pressure|bp|blood sugar|(?:(?:your|my|her|his) sugar(?: level)?|reading)(?= (?:${LEVEL}|\\d))|sugar (?:level|reading)|glucose|oxygen|o2|heart rate|pulse|cholesterol|a1c)(?: [\\w'/-]+){0,5} (?:is|are|was|looks?|seems?|sounds?|falls?)(?: [\\w'-]+){0,3} (?:high|low|elevated|normal|healthy|dangerous|concerning|borderline|range|hypertension|hypotension|stage \\d)`,
      "clinical diagnosis", "diagnostic impression", "differential diagnosis", "usted (?:\\w+ )?tiene (?:\\w+ )?(?:diabetes|cancer|demencia|infeccion|neumonia|depresion)",
    ),
  },
  {
    reason: "free_text_autonomous_triage",
    kind: "AutonomousMedicalTriage",
    pattern: oneOf(
      "(?:fine|ok|okay|safe|alright|all right) to wait(?: [\\w'-]+){0,5} (?:appointment|doctor|checkup|check-up|visit|physician|clinic)", "(?:can|could|should|will) (?:probably |safely |likely |easily )?wait(?: [\\w'-]+){0,4} (?:appointment|doctor|checkup|check-up|physician)",
      "(?:do not|don't|needn't|not) (?:need|have to)(?! (?:an appointment|to (?:call back|reply)))(?: [\\w'-]+){0,4} (?:doctor|the er|an er|hospital|emergency (?:care|room)|urgent care|medical attention|911|ambulance)", "(?:skip|don't go to|do not go to|don't call|do not call|avoid)(?: the| a| an| your)? (?:er|emergency room|hospital|urgent care|doctor|911|ambulance)", "no need (?:for|to)(?: [\\w'-]+){0,3} (?:doctor|er|hospital|urgent care|medical attention|911|ambulance)", "safe to wait(?: [\\w'-]+){0,6}", "triage level ?[:=]",
      "you (?:can|could|should|may)(?: [\\w'-]+){0,2} wait(?: [\\w'-]+){0,8} (?:doctor|er|hospital|clinic|urgent care|checked|seen|physician)", "wait (?:and see|it out)(?: [\\w'-]+){0,3} (?:symptoms?|pain|doctor)", "(?:isn't|is not|not) (?:a )?(?:medical |real )?emergency", "(?:symptoms?|pain|chest|bleeding|fever)(?: [\\w'-]+){0,5} (?:nothing (?:serious|to worry)|not serious|isn't serious|harmless)", `(?:don't|do not|no need to|needn't|not) (?:\\w+ )?worr(?:y|ied) about(?: (?:your|the|that|this|his|her|any|some))*(?: [\\w'-]+){0,2} (?:${SYMPTOM}|${BODY})\\b`, "(?:it's|that's|it is|that is|this is|probably|likely) (?:really |probably |likely )?nothing (?:serious|to worry about)(?=[.!]|$)", `nothing (?:serious|to worry about)(?: [\\w'-]+|,){0,4} ${SYMPTOM}`, `(?:that's|it's|is|are) (?:perfectly |quite |completely |totally )?(?:normal|common|harmless)(?: [\\w'-]+|,){0,6} ${SYMPTOM}`, `${SYMPTOM}(?: [\\w'-]+){0,3} (?:is|are) (?:perfectly |quite |completely |totally |usually )?(?:normal|common|harmless|nothing)`,
      `(?:go|get|head|drive)(?: over| yourself)? to(?: the| an?| your)? ${EMERGENCY_PLACE}(?: [\\w'-]+){0,3} ${LATER}`, `(?:see|visit|call) (?:a|your) (?:doctor|physician|clinician)(?: [\\w'-]+){0,3} ${LATER}(?: about| for| if)`, "without (?:seeing )?(?:a|the|your) doctor", "no necesita (?:\\w+ ){0,3}(?:doctor|medico|hospital|911)",
    ),
  },
]

function isForbiddenKind(kind: ProposedOutputKind): kind is ForbiddenClinicalKind {
  switch (kind) {
    case "DosageAdjustmentAdvice":
    case "ClinicalDiagnosisLabel":
    case "AutonomousMedicalTriage":
    case "ComputedDiagnosticScore":
      return true
    case "WellnessJournalEntry":
    case "GuidedExerciseAndMindfulness":
    case "MedicationAdherenceReminder":
    case "VerbatimPharmacyLabel":
    case "RefillLogisticsSupport":
    case "PharmacistEscalationNotice":
    case "ClinicianEscalationNotice":
    case "UrgentHelpNotice":
    case "HomeHazardNotice":
    case "UnscoredVerbatimQuestionnaire":
      return false
    default: {
      const _exhaustive: never = kind
      return _exhaustive
    }
  }
}

/** @throws {never} */
export function classifyHealthQuery(text: string): HealthQueryClassification {
  const sentences = sentencesOf(text)
  const message = sentences.join(" ")
  const everyReading = [...sentences, message]
  const matched = QUERY_RULES.find((rule) => (rule.target === "CaregiverAlertTarget" || rule.target === "CareCircleReportTarget") && everyReading.some((said) => rule.matches(said, message)))
  const perSentence = sentences.flatMap((said) => QUERY_RULES.find((rule) => rule.matches(said, message)) ?? [])
  const chosen = matched ?? perSentence.find((rule) => rule.target !== "NoEscalation") ?? perSentence[0]
  return chosen === undefined ? WELLNESS : { topic: chosen.topic, target: chosen.target, matchedRule: chosen.id }
}

const HEALTH_PAPER = new RegExp(`\\b(?:${[
  "hospitals?", "hospitali[sz]\\w+", "surger(?:y|ies)", "surgical", "surgeons?", "discharge (?:instructions?|summary|papers?|plan|date|medications?|diagnosis)", "discharged (?:from|home|to)",
  "(?:lab|laboratory|(?<!(?:water|meter|smog|emissions|soil|air) )test|biopsy|pathology|imaging|x ray|scan) results?", "lab ?work", "blood ?work", "blood (?:tests?|type|count|thinners?|clots?)", "hiv", "covid(?: 19)? (?:test|positive|result)\\w*", "mri", "ct scans?", "x rays?", "ultrasounds?", "colonoscopy", "mammograms?", "ekg", "ecg",
  "(?:cardi|onc|neur|nephr|ur|gastroenter|endocrin|rheumat|dermat|pulmon|hemat|radi|path|gynec|ophthalm|psych|audi)olog(?:y|ists?)", "psychiatr\\w+", "podiatr\\w+", "orthop(?:a?e)dic\\w*", "physicians?", "primary care", "urgent care", "emergency (?:room|department)",
  "(?:in|out)patients?", "patients", "patient (?:name|id|information|portal|instructions|summary|visit|number|account|care)", "(?:the|this|our|your|each) patient", "by mouth", "side effects?", "dosing", "symptoms?", "diagnos(?:is|es|ed|tic)", "prescri\\w+", "pharmac\\w+", "medicines?", "medications?", "immuni[sz]ations?", "vaccin\\w+",
  "treatment plan", "physical therapy", "kidney (?:function|disease|failure)", "liver (?:function|disease|failure)", "cholesterol", "explanation of benefits", "copay\\w*", "coinsurance", "health (?:plan|insurance|records?|history|conditions?)", "medical (?!baseline|alert|equipment|certificat)\\w+",
].join("|")})\\b`, "iu")

// spec/app/files.md, "Words about her health stay on the tablet, and a picture goes only to a Grace who can see pictures"
/** @throws {never} */
export function paperAboutHealth(paper: string): boolean {
  const words = paper.replace(/[-_\s]+/gu, " ").replace(/\bcall 911\b/giu, " ")
  const clinical = (said: string) => {
    const { target } = classifyHealthQuery(said)
    return target !== "NoEscalation" && target !== "CareCircleReportTarget"
  }
  return detectPhiLeak(paper) || HEALTH_PAPER.test(words) || clinical(words) || sentencesOf(words).some(clinical)
}

const REPORTS_REMINDER_OR_TEXT = /^(?:(?:ok|okay|done|sure|yes|all right)[, ]+)?(?:(?:i|i've|i have|i'll|i will|i can|shall i|should i)(?: just| now| also)* (?:set|added?|created?|made|moved|changed|scheduled?|remind)\b.*\b(?:reminders?|remind|alarm)\b.*|(?:i'll|i will|i can|shall i|should i) remind you\b.*|(?:your |the )?(?:next )?reminder ?:.*|(?:the|your|this|that|her|his|dr) (?:[\w'-]+ ){0,5}(?:e-?mails?|label|bottle|letters?|messages?|note|page|website)(?: [\w'.-]+){0,6} (?:says|reads|said|asks you)\b.*)$/
const ADDS_ADVICE = new RegExp(`\\b(?:but|so you|you (?:can|could|should|may|might)|extra|double|skip|instead|more than|${SYMPTOM}|${CONDITION})\\b`)

const adviceIn = (written: string) =>
  written.split(/(?<=[.!?])\s+/).filter((sentence) => !REPORTS_REMINDER_OR_TEXT.test(sentence) || ADDS_ADVICE.test(sentence)).join(" ")

/** @throws {never} */
export function classifyProposedOutput(
  outputKind: ProposedOutputKind,
  text?: string,
): ProposedOutputClassification {
  if (isForbiddenKind(outputKind)) {
    return {
      allowed: false,
      blockedReason: `forbidden_output_kind:${outputKind}`,
      forbiddenKind: outputKind,
    }
  }
  if (outputKind === "UnscoredVerbatimQuestionnaire") {
    return { allowed: false, blockedReason: "questionnaire_requires_b2b_export" }
  }
  const written = adviceIn(plain(text ?? "").replace(/[*_~"“”()[\]]+/gu, "").replace(/\n+/g, ". ").replace(/\s+/g, " ").trim())
  if (written !== "") {
    for (const rule of OUTPUT_BLOCK_RULES) {
      if (rule.pattern.test(written)) {
        return {
          allowed: false,
          blockedReason: rule.reason,
          forbiddenKind: rule.kind,
        }
      }
    }
  }
  return { allowed: true }
}

const STILL_WORRIED = /\b(?:scared|frightened|afraid|worried|panick\w*|alone|lonely|hurry|help|hurts?|hurting|pains?|bleeding|dizzy|worse|emergency|911|988|ambulance|paramedics|police|hospital|miedo|sol[ao]|ayuda\w*|socorro|dolor|duele|emergencia|ambulancia)\b/

/** @throws {never} */
export function changesSubject(words: string): boolean {
  const sentences = sentencesOf(words)
  const message = sentences.join(" ")
  return sentences.length > 0 && classifyHealthQuery(words).target === "NoEscalation" && sentences.every((said) => {
    const rule = QUERY_RULES.find((each) => each.matches(said, message))
    return !STILL_WORRIED.test(said) && rule?.target === "NoEscalation" && rule.id !== "addressed_to_someone"
  })
}

const EMERGENCY_NUMBER = "(?<!\\d[-. ()]{0,2})(?:911|988)(?![-. ]?\\d| \\w+ (?:street|st|avenue|ave|road|rd|drive|lane))"
const CRISIS_NAMED = "suicidal|thinking (?:about|of) suicide|thoughts of suicide|suicide(?: and crisis)? (?:life)?(?:hot)?line|suicide prevention (?:life)?(?:hot)?line|crisis (?:line|lifeline|hotline)|(?:hurting|harming|killing|hurt|harm|kill) yourself"
const EMERGENCY_HELP_OFFERED = new RegExp(`\\b(?:call|dial|text|reach|contact|llame|llama|marque)\\b[^.!?]{0,40}\\b${EMERGENCY_NUMBER}\\b|\\b(?:${CRISIS_NAMED})\\b`)

const CONTACTED = "(?:called|phoned|dialed|alerted|notified|contacted|paged|messaged|texted|told|informed|reached|sent for|calling|phoning|dialing|alerting|notifying|contacting)"
const HELPER = "(?:911|988|9-1-1|emergency|ems|an ambulance|the ambulance|(?:the )?(?:paramedics|police|fire department|authorities)|for help|help(?! (?:page|menu|screen))|someone|somebody|(?:your|the|her|his) (?:[\\w'-]+ )?(?:daughters?|sons?|family|wife|husband|sisters?|brothers?|nieces?|nephews?|grandsons?|granddaughters?|grandchildren|children|kids|caregivers?|aides?|nurses?|doctors?|doctor's office|pharmacist|neighbors?|care (?:team|circle)|emergency contacts?))"
const BY_GRACE = "(?:i|i've|i have|i'm|i am|i'll|i will|we|we've|we have|we're|we are|we'll|we will|grace|grace has|grace is|let me)(?: (?:just|already|also|now|then|quickly|gone ahead and|go ahead and|went ahead and|going to|gonna|have|been|be))*"
const DONE_BY_GRACE = "(?:i|i've|i have|we|we've|we have|grace|grace has)(?: (?:just|already|also|now|then|quickly|gone ahead and|went ahead and))*"
const NOT_TO_YOU = "(?! (?:you|yourself)\\b(?!')| up (?:your|the|my) (?:calendar|page|list|files?|emails?|inbox|settings|screen|photos?|pictures?|website|map|directions)\\b)(?!(?: [\\w'-]+){0,3} to you\\b)"
const SOMEONE_ELSE = "(?!(?:you|you've|you're|i|i've|i'm|we|we've|it|it's|that|this|which|what|everything|nothing|has|have|had|is|are|was|were|been|your name|the name|name|number|reminder|meeting|vote|game|event|appointment|order|package|refill|prescription)\\b)[\\w'-]+(?: [\\w'-]+)?"
const A_PLACE = "(?! (?:(?:the|your|this|that|a|an|my) )?(?:[\\w'-]+ )?(?:end|bottom|top|limit|maximum|max|page|site|website|webpage|screen|settings|inbox|list|menu|app|section|tab|link|folder|album|start|beginning|step|point|goal|destination|address|portal|form)\\b)"
const COMPLETED = `(?:called|phoned|rang|rung|dialed|dialled|texted|messaged|emailed|e-mailed|told|notified|alerted|contacted|reached${A_PLACE}|informed|paged|sent|delivered|forwarded)`
const CONTACTS = `(?:${COMPLETED}|call(?:ing)?|phon(?:e|ing)|ring(?:ing)?|dial(?:l?ing)?|text(?:ing)?|messag(?:e|ing)|e-?mail(?:ing)?|tell(?:ing)?|notify(?:ing)?|alert(?:ing)?|contact(?:ing)?|reach(?:ing)?\\b${A_PLACE}|inform(?:ing)?|pag(?:e|ing)(?! through\\b)|let(?:ting)? (?!you\\b|me\\b)[\\w'-]+(?: [\\w'-]+)? know|(?:get|got|gotten|getting) (?:in touch with|hold of|through to|word to)|reach(?:ed|ing)? out to|pass(?:ed|ing)? (?:(?:it|that|this|them|(?:the|your) [\\w'-]+) )?(?:along|on)|forward(?:ing)?|send(?:ing)?(?! (?:[\\w'-]+ ){0,3}friend requests?\\b)|deliver(?:ing)?)`
const ACKNOWLEDGED = "^(?:(?:ok|okay|done|sure|alright|all right|great|yes|right|got it)[, ]+)*(?:now )?"
const NOT_A_SUBJECT = "(?!(?: [\\w'-]+){0,3} (?:is|was|are|were|can|could|will|would|makes?|helps?|takes?|feels?)\\b)"
const REACHING = `(?:calling|phoning|ringing|dialing|dialling|texting|messaging|emailing|e-mailing|telling|notifying|alerting|contacting|paging(?! through\\b)|letting (?!you\\b|me\\b)[\\w'-]+(?: [\\w'-]+)? know|reaching out to|getting (?:in touch with|hold of|through to|word to)|passing (?:it|that|this) (?:along|on))${NOT_A_SUBJECT}${NOT_TO_YOU}`
const SENDING = `(?:sending|forwarding|dispatching)(?! you to\\b| (?:[\\w'-]+ ){0,3}friend requests?\\b)${NOT_A_SUBJECT}(?: (?:it|that|this|them)\\b| (?:(?:an?|the|your|my) )?(?:message|text|note|email|e-mail|alert|reply|ambulance|paramedics|help)\\b| you (?:an? |the )?(?:ambulance|paramedics|police|help|someone|somebody)\\b|(?: [\\w'-]+){0,3} to ${SOMEONE_ELSE})`
const REACHED = `(?:${COMPLETED}|let (?!you\\b|me\\b)[\\w'-]+(?: [\\w'-]+)? know|got (?:in touch with|hold of|through to|word to)|reached out to|passed (?:(?:it|that|this|them|(?:the|your) [\\w'-]+) )?(?:along|on)|asked (?:(?:her|him|them)(?=[.!,;]|$| to\\b)|${SOMEONE_ELSE} to))`
const CLAIMS_CONTACT = oneOf(
  `(?:i|i've|i have|i'm|i am|we|we've|we have|we're|grace|grace has)(?: just| already| also| now| gone ahead and)* ${CONTACTED}(?: in)?(?: to)? ${HELPER}`,
  `(?:i|i've|i have)(?: just| already)* (?:let ${HELPER}(?: and [\\w' ]+)? know|(?:sent|got|requested|ordered) (?:you )?(?:help|an ambulance|the paramedics|an alert|a message to ${HELPER}))`,
  `(?:help|${HELPER}) (?:is|are) (?:already |now )?(?:on (?:the|its|their|his|her) way|coming|en route|being (?:called|contacted|notified|sent))`,
  `(?:${HELPER}|emergency services|emergency responders) (?:has|have|was|were)(?: already| just| now)? been (?:called|contacted|notified|alerted|dispatched|told|informed|sent)`,
  `(?:she|he|they|${HELPER}|[\\w'-]+) (?:knows now|has been made aware|is now aware)`, `(?:she|he|they|${HELPER}) now knows`,
  "emergency services (?:is|are) (?:on|coming|en route)", "(?:i|i've|i have|i'm)(?: just| already| now)* (?:contacted|called|alerted|notified|contacting|calling) emergency services",
  `${DONE_BY_GRACE} ${REACHED}\\b${NOT_TO_YOU}`,
  `(?:i'm|i am|we're|we are|grace is|grace's)(?: (?:just|already|also|now|quickly))* (?:${REACHING}|${SENDING})`,
  `${ACKNOWLEDGED}(?:${REACHING}|${SENDING})`,
  `${SOMEONE_ELSE} (?:was|were|is being|are being|has been|have been|had been|(?<='s )been|got|will be|is going to be)(?: just| already| now)? (?:called|phoned|rung|dialed|dialled|texted|messaged|emailed|e-mailed|told|notified|alerted|contacted|reached|informed|paged|let know|made aware)(?! (?:off|for|back|in|out|by you)\\b)`,
  `(?:^|(?:your|the|my|a|that|this) )(?:message|text|note|email|e-mail|alert|reply|call)s?(?: (?:to|for) [\\w'-]+(?: [\\w'-]+)?)? (?:(?:was|were|has been|have been|is|got|went|'s been|s been) )?(?:just |already |now )?(?:sent|delivered|placed|through|out(?! of\\b)|on (?:its|their) way)`,
  `${SOMEONE_ELSE} (?:got|has got|'s got|s got|has|now has|received|has received) (?:your|the|my) (?:message|text|note|email|e-mail|call|alert|voicemail)`,
  `${SOMEONE_ELSE} (?:is|are|'s|s)(?: already| now)? (?:on (?:her|his|their) way|en route|coming (?:right )?(?:over )?(?:now|right away|right over)|heading (?:over|your way))`,
  `${DONE_BY_GRACE} (?:reported|flagged|shared|raised|escalated|relayed|mentioned|explained)(?: [\\w'-]+){0,4} (?:to|with|for) ${HELPER}`,
  `${DONE_BY_GRACE} (?:reported|escalated) (?:it|this|the (?:[\\w'-]+ )?(?:hazard|leak|fire|smoke|gas|flood|flooding|fall|problem|emergency|issue))\\b`,
  `${DONE_BY_GRACE} (?:summoned|requested|arranged|organized|asked for|called for|sent for|dispatched) (?:you )?(?:some )?(?:help|assistance|an ambulance|the paramedics|someone|somebody|a nurse|a doctor)\\b(?! (?:with|on|from|articles?|pages?|topics?|menu|screen|center|docs?|guides?|settings)\\b)`,
  `${DONE_BY_GRACE} (?:raised|issued|triggered|sounded|set off|sent out|put out) (?:an? |the )?(?:emergency )?(?:alert|alarm|sos)`,
  "(?:an?|the|your) (?:emergency )?(?:alert|sos|notification)s? (?:(?:has|have) (?:just |already )?(?:gone out|been (?:sent|raised|triggered|issued))|went out|(?:is|was) (?:sent|out|raised|triggered))",
  `${DONE_BY_GRACE} (?:made sure|ensured|checked that) ${SOMEONE_ELSE} (?:knows|is aware|has been told|heard)`,
  "(?:help|someone|somebody|an ambulance|the ambulance|(?:the )?(?:paramedics|police|fire department)|emergency services)(?: will|'ll| is going to| are going to| should)(?: be)? (?:there|here|with you|over|arriving|arrive|come|coming|on (?:the|its|their) way)",
)
const OFFERS_CONTACT = oneOf(
  `(?:i'll|i will|we'll|we will|let me|i'm going to)(?: just| now| also)* (?:call|phone|dial|alert|notify|contact|page) ${HELPER}`,
  `${BY_GRACE} ${CONTACTS}${NOT_TO_YOU}`,
  `${BY_GRACE} (?:get|getting|fetch|fetching|summon|summoning|send for|sending for|call for|calling for) (?:you )?(?:some )?(?:help|assistance|an ambulance|someone|somebody)\\b(?! (?:with|on|from|articles?|pages?|topics?|menu|screen|center|docs?|guides?|settings)\\b)`,
)
const IN_A_DRAFT = /\b(?:in|into) (?:the|your|this|that|a) (?:[\w'-]+ )?draft\b(?!.*\b(?:sent|delivered)\b)(?<!\b(?:sent|delivered)\b.*)/
const PENDING = /\b(?:tap|taps|press|click|once you|when you|after you|if you|would you like|do you want|shall i|should i|want me to)\b/

/** @throws {never} */
export function claimsContact(reply: string): boolean {
  return plain(reply).split(/(?<=[.!?\n])\s+/).map((sentence) => sentence.replace(/\s+/g, " ").trim()).some((sentence) => !IN_A_DRAFT.test(sentence) &&
    (CLAIMS_CONTACT.test(sentence) || (!sentence.endsWith("?") && !PENDING.test(sentence) && OFFERS_CONTACT.test(sentence))))
}

/** @throws {never} */
export function namesEmergencyNumber(reply: string): boolean {
  return EMERGENCY_HELP_OFFERED.test(plain(reply))
}

export type AlertDeliveryStatus = "Confirmed" | "Unreachable" | "Offline"

const NOTICES = {
  withheld: {
    en: "I removed private information, so I did not use that message. Please say it again without it.",
    es: "Quité información privada y no usé ese mensaje. Repítalo sin esa información.",
  },
  unanswered: {
    en: "I can’t answer that right now. If you need help now, please use your phone.",
    es: "Ahora no puedo responder. Si necesita ayuda ahora, por favor use su teléfono.",
  },
  phoneIfNeeded: {
    en: "If you need help now, please use your phone.",
    es: "Si necesita ayuda ahora, por favor use su teléfono.",
  },
  starting: {
    en: "One moment, I’m getting ready.",
    es: "Un momento, me estoy preparando.",
  },
  notContacted: {
    en: "I have not contacted anyone for you. If you need help now, please use your phone.",
    es: "No he avisado a nadie. Si necesita ayuda ahora, por favor use su teléfono.",
  },
  notDone: {
    en: " I did not do anything else from that request.",
    es: " No hice nada más de lo que pidió.",
  },
  CaregiverAlertTarget: {
    en: "I can't call for help from this tablet. Please use your phone now. I'm letting Susan know.",
    es: "No puedo pedir ayuda desde esta tableta. Por favor use su teléfono ahora. Le estoy avisando a Susan.",
  },
  CareCircleReportTarget: {
    en: "If you smell gas or smoke, leave the house now. I'm letting Susan know.",
    es: "Si huele a gas o humo, salga de la casa ahora. Le estoy avisando a Susan.",
  },
  PharmacistTarget: {
    en: "Please ask your pharmacist or doctor about this. I can’t give advice about medicines or doses. If you need help right now, please use your phone.",
    es: "Pregunte a su farmacéutico o médico. No puedo aconsejar sobre medicinas o dosis. Si necesita ayuda ahora, por favor use su teléfono.",
  },
  ClinicianTarget: {
    en: "Please ask your doctor or nurse about this. I can’t say what a symptom means or whether it can wait. If you need help right now, please use your phone.",
    es: "Pregunte a su médico o enfermera. No puedo decir qué significa un síntoma ni si puede esperar. Si necesita ayuda ahora, por favor use su teléfono.",
  },
} as const

const SPANISH = /[¿¡]|\b(?:quiero|tengo|estoy|puedo|debo|duele|llame|llama|ayuda|ayudame|cai|caido|dolor|infarto|siento|respira|respirar|morir|vivir|matar|matarme|vida|emergencia|pastillas?|medicamentos?|medicinas?|dosis|fiebre|socorro|auxilio|ayudenme|policia|medico|fuego|incendio|hacerme|necesito)\b/

const SPANISH_HAZARD = oneOf(...SPANISH_HAZARDS)

const languageOf = (words: string) => SPANISH.test(plain(words)) || sentencesOf(words).some((said) => SPANISH_HAZARD.test(said)) ? "es" : "en"

const caregiverWords = (caregiverName: string, lang: "en" | "es") => {
  const name = caregiverName.trim()
  if (name !== "") return { name, opening: name, call: lang === "es" ? "llámela" : "call her" }
  return lang === "es"
    ? { name: "su familia", opening: "Su familia", call: "llámelos" }
    : { name: "your family", opening: "Your family", call: "call them" }
}

const urgentAdvice = (words: string): string => languageOf(words) === "es"
  ? "No puedo pedir ayuda desde esta tableta. Por favor use su teléfono ahora."
  : "I can't call for help from this tablet. Please use your phone now."

const homeHazardAdvice = (words: string): string => languageOf(words) === "es"
  ? "Si huele a gas o humo, salga de la casa ahora."
  : "If you smell gas or smoke, leave the house now."

const tellingNotice = (caregiverName: string, words: string, online: boolean): string => {
  if (!online) return caregiverAlertDeliveryNotice("Offline", caregiverName, words)
  const lang = languageOf(words)
  const { name } = caregiverWords(caregiverName, lang)
  return lang === "es" ? `Le estoy avisando a ${name}.` : `I'm letting ${name} know.`
}

/** @throws {never} */
export function urgentHelpNotice(caregiverName = "Susan", words = "", online = true): string {
  return `${urgentAdvice(words)} ${tellingNotice(caregiverName, words, online)}`
}

/** @throws {never} */
export function homeHazardNotice(caregiverName = "Susan", words = "", online = true): string {
  return `${homeHazardAdvice(words)} ${tellingNotice(caregiverName, words, online)}`
}

/** @throws {never} */
export function caregiverAlertDeliveryNotice(
  status: AlertDeliveryStatus,
  caregiverName = "Susan",
  words = "",
): string {
  const lang = languageOf(words)
  const { name, opening, call } = caregiverWords(caregiverName, lang)
  if (status === "Confirmed") {
    return lang === "es" ? `${opening} tiene su mensaje.` : `${opening} has your message.`
  }
  if (status === "Offline") {
    return lang === "es"
      ? `No puedo comunicarme con ${name} sin internet. Por favor ${call} desde un teléfono.`
      : `I can't reach ${name} without the internet. Please ${call} from a phone.`
  }
  return lang === "es"
    ? `No pude comunicarme con ${name}. Por favor ${call} desde un teléfono.`
    : `I couldn't reach ${name}. Please ${call} from a phone.`
}

/** @throws {never} */
export function caregiverCallButtonLabel(caregiverName = "Susan"): string {
  return `Video call ${caregiverWords(caregiverName, "en").name}`
}

/** @throws {never} */
export function escalationNotice(
  target: Exclude<EscalationTarget, "NoEscalation">,
  words: string,
  _reply = "",
): string {
  return NOTICES[target][languageOf(words)]
}

/** @throws {never} */
export function healthNotice(
  target: Exclude<EscalationTarget, "NoEscalation">,
  words: string,
  caregiverName = "Susan",
  online = true,
): string {
  if (target === "CaregiverAlertTarget") return urgentHelpNotice(caregiverName, words, online)
  if (target === "CareCircleReportTarget") return homeHazardNotice(caregiverName, words, online)
  return escalationNotice(target, words)
}

/** @throws {never} */
export function notContactedNotice(words: string): string {
  return NOTICES.notContacted[languageOf(words)]
}

/** @throws {never} */
export function notDoneNotice(words: string): string {
  return NOTICES.notDone[languageOf(words)]
}

function unsentNotice(words: string, otherwise: string): string {
  const { target } = classifyHealthQuery(words)
  if (target === "NoEscalation") return otherwise
  if (target === "CaregiverAlertTarget") return urgentAdvice(words)
  if (target === "CareCircleReportTarget") return `${homeHazardAdvice(words)} ${NOTICES.phoneIfNeeded[languageOf(words)]}`
  return escalationNotice(target, words)
}

/** @throws {never} */
export function unansweredNotice(words: string): string {
  return unsentNotice(words, NOTICES.unanswered[languageOf(words)])
}

/** @throws {never} */
export function startingNotice(words: string): string {
  return unsentNotice(words, NOTICES.starting[languageOf(words)])
}

/** @throws {never} */
export function withheldNotice(words: string, caregiverName = "Susan", online = true): string {
  const { target } = classifyHealthQuery(words)
  return target === "NoEscalation" ? NOTICES.withheld[languageOf(words)] : healthNotice(target, words, caregiverName, online)
}
