# Saved details

The list of what Grace remembers about the person, held as one
[approved personal fact](./memory.md) per key, deleted keys included as
tombstones. In Settings, the row labeled **Memory** in the sidebar navigation
(with page header **What Grace remembers**), before About this tablet, opens
the saved details; tapping a detail opens its detail dialog with **Forget this**
(which deletes it and shows a 10-second **Undo** notice), and **Forget everything**
sits at the foot and asks first. Its websites group, headed **Websites you've visited**
(with per-site **Forget**) and **Sign out of all websites**, belongs to
[website requests](./websiteRequests.md), followed by a clickable **Open Passwords**
navigation row ("Your passwords are kept there, not here.").
Her name from set-up is the fact under the key `name`; Home's greeting and
Grace's opening line read it here. A form or sign-up that needs
a saved detail is filled through the queued fill below, checked again at
dispatch by [the saved-value check](./memoryActuation.md). Sources: MEM 01–04,
DATA 01 and `prototype/layer/modules/remembers.js` plus the prototype's Home
greeting and Grace's opening line, which greet her by her name.

## Story: See, change and delete what Grace remembers

> As Margaret, I want one page, What Grace remembers, with the details Grace
> keeps about me, saved only when I say yes, that I can change or delete one
> by one, or forget all at once after Grace checks with me, so that Grace
> greets me by my name and fills a booking form for me so that I don't have
> to type my details again.

### Saved details hold one valid fact per key, and her name only under the name key

Every fact in the list satisfies each rule of [approved memory](./memory.md)
and has a key. No key appears twice, so a deleted key stays as its tombstone
and a later proposal for it continues that fact's revisions. Her name is the
fact of kind Name, and that kind is kept under the key `name` and no other.

```quint
import memory as M from "./memory"

type SavedDetails = { facts: List[M::PersonalFact] }
type DetailStep = { state: SavedDetails, out: List[M::MemoryEffect] }
pure val initial: SavedDetails = { facts: List() }
pure val nameKey: str = "name"
pure def detailAt(d: SavedDetails, factKey: str): M::PersonalFact =
  d.facts.select(f => f.factKey == factKey).nthOr(0, M::initial)
pure def withDetail(facts: List[M::PersonalFact], fact: M::PersonalFact): List[M::PersonalFact] =
  if (facts.some(f => f.factKey == fact.factKey)) facts.listMap(f => if (f.factKey == fact.factKey) fact else f)
  else facts.append(fact)
pure def alwaysEveryDetailIsValid(d: SavedDetails): bool =
  d.facts.every(f => M::validFact(f) and f.factKey != "")
pure def alwaysOneFactPerKey(d: SavedDetails): bool =
  d.facts.every(f => d.facts.select(other => other.factKey == f.factKey).length() == 1)
pure def alwaysNameUsesTheNameKey(d: SavedDetails): bool =
  d.facts.every(f => (f.kind == M::Name) iff (f.factKey == nameKey))
```

### A detail is proposed, saved, declined, scoped and deleted only as its own fact allows

Each change to one detail is the same change of that fact in approved memory,
with the same guard: only her fresh choice proposes, only her yes to the
current proposal saves, and a proposal for a key the list has never held
starts a new fact. A changed detail is a new proposal for the same key; until
she says yes the saved value stays. Proposing a Name under another key, or
another kind under `name`, is refused.

```quint
pure def canProposeDetail(d: SavedDetails, proposedFact: M::FactProposal, by: M::MemoryActor): bool =
  M::canPropose(detailAt(d, proposedFact.factKey), proposedFact, by) and
  ((proposedFact.kind == M::Name) iff (proposedFact.factKey == nameKey))
pure def proposeDetail(d: SavedDetails, proposedFact: M::FactProposal, by: M::MemoryActor): SavedDetails =
  { facts: withDetail(d.facts, M::propose(detailAt(d, proposedFact.factKey), proposedFact, by)) }
pure def canRememberDetail(d: SavedDetails, factKey: str, version: int, by: M::MemoryActor): bool =
  factKey != "" and M::canRemember(detailAt(d, factKey), version, by)
pure def rememberDetail(d: SavedDetails, factKey: str, version: int, by: M::MemoryActor): SavedDetails =
  { facts: withDetail(d.facts, M::remember(detailAt(d, factKey), version, by)) }
pure def canDeclineDetail(d: SavedDetails, factKey: str, version: int, by: M::MemoryActor): bool =
  factKey != "" and M::canDecline(detailAt(d, factKey), version, by)
pure def declineDetail(d: SavedDetails, factKey: str, version: int, by: M::MemoryActor): SavedDetails =
  { facts: withDetail(d.facts, M::decline(detailAt(d, factKey), version, by)) }
pure def canVerifyDetailScope(d: SavedDetails, factKey: str, scopeCheck: M::ScopeCheck, by: M::MemoryActor): bool =
  factKey != "" and M::canVerifyScope(detailAt(d, factKey), scopeCheck, by)
pure def verifyDetailScope(d: SavedDetails, factKey: str, scopeCheck: M::ScopeCheck, by: M::MemoryActor): SavedDetails =
  { facts: withDetail(d.facts, M::verifyScope(detailAt(d, factKey), scopeCheck, by)) }
pure def canForgetDetail(d: SavedDetails, factKey: str, version: int, by: M::MemoryActor): bool =
  factKey != "" and M::canForget(detailAt(d, factKey), version, by)
pure def forgetDetail(d: SavedDetails, factKey: str, version: int, by: M::MemoryActor): SavedDetails =
  { facts: withDetail(d.facts, M::forget(detailAt(d, factKey), version, by)) }
```

### Forget everything deletes every detail at once, only on her yes to the question, and keeps each key

Only she can forget everything, only while the list holds a detail, and
only by answering Forget everything to the question that first tells her
Grace will also forget her name; Cancel there changes nothing. Every key, a
proposal waiting for her yes and a queued fill included, becomes a tombstone
with a newer revision, as approved memory's Clear all says.

```quint
type ForgetAnswer = ForgetEverything | KeepEverything
pure def canForgetAll(d: SavedDetails, answer: ForgetAnswer, by: M::MemoryActor): bool =
  by == M::MemoryUser and answer == ForgetEverything and d.facts.length() > 0
pure def forgetAll(d: SavedDetails, answer: ForgetAnswer, by: M::MemoryActor): SavedDetails = { facts: M::clearAll(d.facts) }
pure def lawCancelForgetsNothing(d: SavedDetails): bool = not(canForgetAll(d, KeepEverything, M::MemoryUser))
```

### Her saved details belong to her account and close with it

The tablet keeps one list for each account. When an account signs in, its own
list opens in place of the one before; when it signs out, its list closes and
stays with it, so the next person neither sees her details nor has them sent
or filled, and she finds them again when she signs in. A sign-out that still
has an older sign-in to clear closes the list as well. Only the tablet opens a
list, and no queued fill comes with it. While the tablet cannot tell who is
signed in, for example offline, the open list stays.

A list that could not be read is not an empty list. The tablet then opens
nothing for that account, saves nothing over the list and deletes nothing. It
reads the list again at the next account report, and before it saves the next
detail.

```quint
pure def canOpenDetails(d: SavedDetails, owned: SavedDetails, by: M::MemoryActor): bool =
  by == M::MemoryRuntime and alwaysEveryDetailIsValid(owned) and alwaysOneFactPerKey(owned) and
  alwaysNameUsesTheNameKey(owned) and owned.facts.every(f => (f.status == M::Stored or f.proposed) and not(f.queued))
pure def openDetails(d: SavedDetails, owned: SavedDetails, by: M::MemoryActor): SavedDetails = owned
pure def lawAnotherAccountSeesNoneOfHerDetails(d: SavedDetails, factKey: str): bool =
  detailAt(openDetails(d, initial, M::MemoryRuntime), factKey) == M::initial and
  greetingName(openDetails(d, initial, M::MemoryRuntime)) == ""
```

### A detail saved while nobody was signed in joins her account only on her yes

Details saved while nobody was signed in, those kept before the tablet knew
accounts included, wait in a list of their own, because somebody else may have
saved them. When an account signs in, What Grace remembers asks about each one
under Waiting for your OK, and a red dot marks that page and Settings. Until
she taps Keep, Grace neither greets anyone with it, nor is told of it, nor
fills it. Where her account already has that detail, the saved one is shown
beside the question and stays until she taps Keep.

Only a detail her account now holds leaves the waiting list, or all of them
when she answers Forget everything. One she answers with Not now stays there,
and so does one whose key her account uses for another kind of detail. The
tablet asks again the next time it opens her list.

```quint
pure def askedAbout(mine: M::PersonalFact, waiting: SavedDetails): M::PersonalFact =
  val other = detailAt(waiting, mine.factKey)
  if (other.status == M::Stored and other.kind == mine.kind and other.scope == mine.scope and other.value != mine.value)
    { ...mine, proposed: true, proposal: other.value, revision: mine.revision + 1,
      queued: false, queuedRevision: 0, queuedTask: "", queuedDestination: "" }
  else mine
pure def askedAsNew(f: M::PersonalFact): M::PersonalFact =
  { ...f, status: M::Missing, value: "", proposed: true, proposal: f.value, revision: f.revision + 1,
    queued: false, queuedRevision: 0, queuedTask: "", queuedDestination: "" }
pure def withWaitingAsked(owned: SavedDetails, waiting: SavedDetails): List[M::PersonalFact] =
  owned.facts.listMap(mine => askedAbout(mine, waiting)).concat(
    waiting.facts.select(f => not(owned.facts.some(o => o.factKey == f.factKey))).listMap(f => askedAsNew(f)))
pure def holdsDetail(d: SavedDetails, f: M::PersonalFact): bool =
  d.facts.some(o => o.factKey == f.factKey and o.kind == f.kind and o.scope == f.scope and
    o.status == M::Stored and o.value == f.value)
pure def leftWaiting(d: SavedDetails, waiting: SavedDetails): List[M::PersonalFact] =
  waiting.facts.select(f => not(holdsDetail(d, f)))
pure def detailsNeedHerAnswer(d: SavedDetails): bool = d.facts.some(f => f.proposed)
pure def lawSigningInKeepsHerOwnDetails(owned: SavedDetails, waiting: SavedDetails): bool =
  owned.facts.every(f => withWaitingAsked(owned, waiting).some(g =>
    g.factKey == f.factKey and g.kind == f.kind and g.scope == f.scope and g.status == f.status and g.value == f.value))
pure def lawAWaitingListOpensWithHers(owned: SavedDetails, waiting: SavedDetails): bool =
  (canOpenDetails(initial, owned, M::MemoryRuntime) and canOpenDetails(initial, waiting, M::MemoryRuntime) and
   waiting.facts.every(f => f.status == M::Stored)) implies
    canOpenDetails(initial, { facts: withWaitingAsked(owned, waiting) }, M::MemoryRuntime)
pure def lawAWaitingDetailIsOnlyAsked(owned: SavedDetails, waiting: SavedDetails, website: str): bool =
  withWaitingAsked(owned, waiting).every(g => not(usableOn(g, website)) or owned.facts.includes(g))
pure def lawNoWaitingDetailIsLostWithoutHerYes(d: SavedDetails, waiting: SavedDetails): bool =
  waiting.facts.every(f => leftWaiting(d, waiting).includes(f) or holdsDetail(d, f))
```

### Deleting a detail changes only that detail and never cancels a commitment

Deleting one detail, or forgetting everything, changes nothing but the list: it emits no
effect, so a payment, a booking, a calendar entry or any other commitment
made with the detail stays as it is. Every other detail of the list is left as
it was.

```quint
pure def lawForgetDetailChangesOnlyThatDetail(d: SavedDetails, factKey: str, version: int): bool =
  canForgetDetail(d, factKey, version, M::MemoryUser) implies
    (forgetDetail(d, factKey, version, M::MemoryUser).facts.length() == d.facts.length() and
     d.facts.every(f => f.factKey == factKey or forgetDetail(d, factKey, version, M::MemoryUser).facts.includes(f)))
```

### A form is filled only from a current saved detail, once

A fill of a form or sign-up field is queued against the detail's current
revision for one task and verified destination, and dispatched once, with the
same checks as approved memory. A correction or a deletion of the detail
first drops its queued fill, and so does Forget everything.

```quint
pure def canQueueDetailFill(d: SavedDetails, factKey: str, fillRequest: M::FillRequest, by: M::MemoryActor): bool =
  factKey != "" and M::canQueueFill(detailAt(d, factKey), fillRequest, by)
pure def queueDetailFill(d: SavedDetails, factKey: str, fillRequest: M::FillRequest, by: M::MemoryActor): SavedDetails =
  { facts: withDetail(d.facts, M::queueFill(detailAt(d, factKey), fillRequest, by)) }
pure def canDispatchDetailFill(d: SavedDetails, factKey: str, fillTicket: M::FillTicket, by: M::MemoryActor): bool =
  factKey != "" and M::canDispatchFill(detailAt(d, factKey), fillTicket, by)
pure def dispatchDetailFill(d: SavedDetails, factKey: str, fillTicket: M::FillTicket, by: M::MemoryActor): DetailStep =
  val sent = M::dispatchFill(detailAt(d, factKey), fillTicket, by)
  { state: { facts: withDetail(d.facts, sent.state) }, out: sent.out }
pure def canCancelDetailFill(d: SavedDetails, factKey: str, by: M::MemoryActor): bool =
  factKey != "" and M::canCancelFill(detailAt(d, factKey), by)
pure def cancelDetailFill(d: SavedDetails, factKey: str, by: M::MemoryActor): SavedDetails =
  { facts: withDetail(d.facts, M::cancelFill(detailAt(d, factKey), by)) }
pure def lawChangedDetailDropsItsFill(d: SavedDetails, proposedFact: M::FactProposal): bool =
  canProposeDetail(d, proposedFact, M::MemoryUser) implies
    not(detailAt(proposeDetail(d, proposedFact, M::MemoryUser), proposedFact.factKey).queued)
pure def lawDeletedDetailDropsItsFill(d: SavedDetails, factKey: str, version: int): bool =
  canForgetDetail(d, factKey, version, M::MemoryUser) implies
    not(detailAt(forgetDetail(d, factKey, version, M::MemoryUser), factKey).queued)
pure def lawClearAllDropsEveryFill(d: SavedDetails): bool =
  forgetAll(d, ForgetEverything, M::MemoryUser).facts.every(f => not(f.queued) or f.factKey == "")
pure def stepDetailFillUsesCurrentApproval(before: SavedDetails, after: SavedDetails, out: List[M::MemoryEffect]): bool =
  out.every(e => match e {
    | FillAuthorized(x) => detailAt(before, x.factKey).status == M::Stored and not(detailAt(before, x.factKey).proposed) and
      detailAt(before, x.factKey).queued and x.revision == detailAt(before, x.factKey).revision and
      x.value == detailAt(before, x.factKey).value and x.task == detailAt(before, x.factKey).queuedTask and
      x.destination == detailAt(before, x.factKey).queuedDestination
  })
```

### Grace is told which kinds of detail are saved, not what they say

With what is on the screen, the tablet tells Grace only the kinds of the
details she could use there, for example Address. A detail whose change waits
for her yes is not among them, and a detail kept for one website is told only
on that website. To fill a field Grace names the kind; the tablet finds the
one saved detail of that kind and queues it as above. With none, or with more
than one, nothing is filled and Grace asks her. What she types or says herself
is not covered by this, nor is what the website itself shows.

```quint
pure def usableOn(f: M::PersonalFact, website: str): bool =
  f.status == M::Stored and not(f.proposed) and (not(M::scopedKind(f.kind)) or f.scope == website)
pure def kindsToldTo(d: SavedDetails, website: str): List[M::FactKind] =
  d.facts.select(f => usableOn(f, website)).listMap(f => f.kind)
pure def detailOfKind(d: SavedDetails, wanted: M::FactKind, website: str): M::PersonalFact =
  val held = d.facts.select(f => f.kind == wanted and usableOn(f, website))
  if (held.length() == 1) held.nthOr(0, M::initial) else M::initial
pure def lawAFieldTakesASavedDetailOfItsKind(d: SavedDetails, wanted: M::FactKind, website: str): bool =
  detailOfKind(d, wanted, website) != M::initial implies
    d.facts.some(f => f == detailOfKind(d, wanted, website) and f.kind == wanted and usableOn(f, website))
pure def lawADetailBeingChangedIsNeitherToldNorFilled(d: SavedDetails, wanted: M::FactKind, website: str): bool =
  d.facts.every(f => f.kind != wanted or f.proposed) implies detailOfKind(d, wanted, website) == M::initial
```

### A changed, deleted or cleared detail has no current saved value

Right after she changes a detail, its fact waits for her yes; right after she
deletes it, or forgets everything, no fact under its key is a valid saved value.
So nothing queued or sent with the old value can pass the saved-value check.

```quint
pure def lawChangedDetailWaitsForHerYes(d: SavedDetails, proposedFact: M::FactProposal): bool =
  canProposeDetail(d, proposedFact, M::MemoryUser) implies
    detailAt(proposeDetail(d, proposedFact, M::MemoryUser), proposedFact.factKey).proposed
pure def lawDeletedDetailIsNotSaved(d: SavedDetails, factKey: str, version: int): bool =
  canForgetDetail(d, factKey, version, M::MemoryUser) implies
    detailAt(forgetDetail(d, factKey, version, M::MemoryUser), factKey).status != M::Stored
pure def lawClearedDetailIsNotSaved(d: SavedDetails, factKey: str): bool =
  not(M::validFact(detailAt(forgetAll(d, ForgetEverything, M::MemoryUser), factKey)) and
    detailAt(forgetAll(d, ForgetEverything, M::MemoryUser), factKey).status == M::Stored)
```

### Home and Grace greet her by her saved name and by nothing else

The greeting's name is the saved value of the Name fact, or nothing while she
has none, a proposal waiting for her yes included; it is never a default or a
name from her account. Deleting her name, alone or with Forget everything,
leaves the greeting without one.

```quint
pure def greetingName(d: SavedDetails): str =
  val f = detailAt(d, nameKey)
  if (f.kind == M::Name) M::rememberedValue(f) else ""
pure def lawGreetingNameIsSaved(d: SavedDetails): bool =
  greetingName(d) != "" implies d.facts.some(f => f.kind == M::Name and f.status == M::Stored and f.value == greetingName(d))
pure def lawForgottenNameIsNotGreeted(d: SavedDetails, version: int): bool =
  canForgetDetail(d, nameKey, version, M::MemoryUser) implies greetingName(forgetDetail(d, nameKey, version, M::MemoryUser)) == ""
pure def lawClearedNameIsNotGreeted(d: SavedDetails): bool =
  greetingName(forgetAll(d, ForgetEverything, M::MemoryUser)) == ""
```

### A detail is saved, changed, deleted, cleared, greeted and filled

```quint
pure val factKeyValues = Set("name", "email", "provider", "login", "missing")
pure val weight_proposeDetail = 4
pure val weight_rememberDetail = 4
pure val weight_queueDetailFill = 3
pure def sometimesDetailSaved(d: SavedDetails): bool = d.facts.some(f => f.status == M::Stored)
pure def sometimesDetailBeingChanged(d: SavedDetails): bool = d.facts.some(f => f.status == M::Stored and f.proposed)
pure def sometimesDetailDeleted(d: SavedDetails): bool =
  d.facts.some(f => f.status == M::Deleted) and d.facts.some(f => f.status == M::Stored)
pure def sometimesAllCleared(d: SavedDetails): bool =
  d.facts.length() > 1 and d.facts.every(f => f.status == M::Deleted)
pure def sometimesNameGreeted(d: SavedDetails): bool = greetingName(d) != ""
pure def sometimesDetailFillQueued(d: SavedDetails): bool = d.facts.some(f => f.queued)
pure val savedName: M::PersonalFact = M::exampleSavedFact
pure val dValues = Set(initial, { facts: List(savedName) }, { facts: List(savedName, M::exampleProposedFact) },
  { facts: List(M::exampleQueuedFact, M::exampleProposedFact) }, { facts: List(M::forget(savedName, 2, M::MemoryUser)) },
  { facts: List({ ...M::exampleProposedFact, factKey: "name", kind: M::Name, proposal: "Grace" }) })
pure val ownedValues = Set(initial, { facts: List(savedName) }, { facts: List(savedName, M::exampleProposedFact) },
  { facts: List({ ...savedName, value: "Rose" }) })
pure val waitingValues = Set(initial, { facts: List({ ...savedName, value: "Rose" }) },
  { facts: List(savedName, { ...savedName, factKey: "address", kind: M::Address, value: "12 Elm St" }) })
pure val wantedValues: Set[M::FactKind] = Set(M::Name, M::ContactEmail, M::Address, M::SignInIdentifier)
pure val websiteValues = Set("https://clinic.example", "")
pure val versionValues = Set(0, 1, 2, 3, 4)
pure val answerValues = Set(ForgetEverything, KeepEverything)
```

### Enclave session tokens stay secret behind the tablet's egress sink

The tablet holds its Zone-1 enclave session token as a `SecretEnclaveSessionToken`. Only its egress module (`enclave.egress.vibe`) may pass the token into an `Authorization` header.

```quint
type SecretEnclaveSessionToken = str
pure def declassifyToEnclaveBearerHeader(token: SecretEnclaveSessionToken): str = token
pure def declassifyEnclaveSessionTokenPresent(token: SecretEnclaveSessionToken): bool = token != ""
```
