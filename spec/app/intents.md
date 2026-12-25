# Things kept for later

Margaret can ask Grace to do a task on a website later: "Pay the water bill
on Friday". Grace keeps it in a short list, Things for later, in the
Reminders app, and brings it back at its time. This module is that list. A
kept thing holds the kind of [task](./task.md), its title in her words, the
website's address without a page, and the reminder that brings it back, if she
named a time. The reminder is an ordinary one-time [reminder](./calendar.md)
and holds the time; nothing here holds a time of its own. Whoever in the
family can see her reminders sees that one too, by its title; the website and
the list itself are shown to no one else. A thing to do that needs no website
is only a reminder.

The list stays on this tablet, for the account that is signed in. It holds no
amount, account number, form entry or password: what a task needs is read
again from the website when she opens it.

## Story: Come back to something I asked for

> As Margaret, I want to tell Grace to do something later, see what is
> waiting, and pick it up with one tap when its time comes, so that I don't
> have to remember it or start over from the beginning.

### A kept thing names one task on one website, and only the signed-in account sees it

Each thing has its own number, a title and a website, and at most twenty wait
at once. Asking again for the same task on the same website changes the one
already kept, so the list never holds it twice. Until the tablet has read the
account's list, nothing can be kept, and reading another account's list takes
the first one off the screen. A saved list that cannot be read whole is left
as it is and shows nothing, and nothing can be kept in its place.

```quint
import task as T from "./task"
import commitment as CM from "./commitment"

type IntentActor = IntentPerson | IntentHost | IntentStore
type KeptThing = { id: int, kind: T::TaskKind, title: str, site: str, reminder: str, opened: bool, task: str }
type Intents = { owner: str, things: List[KeptThing], nextId: int }
pure val initial: Intents = { owner: "", things: List(), nextId: 1 }
pure val mostKept: int = 20

pure def validThing(thing: KeptThing): bool =
  thing.id > 0 and thing.kind != T::Ordinary and thing.title != "" and thing.site != ""
pure def sameTask(a: KeptThing, b: KeptThing): bool =
  a.kind == b.kind and a.title == b.title and a.site == b.site
pure def eachOnce(things: List[KeptThing]): bool =
  things.every(t => things.select(o => o.id == t.id or sameTask(o, t)).length() == 1)
pure def validList(things: List[KeptThing], nextId: int): bool =
  nextId > 0 and things.length() <= mostKept and things.every(t => validThing(t) and t.id < nextId) and eachOnce(things)
pure def holdsThing(n: Intents, id: int): bool = n.things.some(t => t.id == id)
pure def without(n: Intents, id: int): List[KeptThing] = n.things.select(t => t.id != id)

pure def canLoadThings(n: Intents, owner: str, things: List[KeptThing], nextId: int, by: IntentActor): bool =
  by == IntentStore and validList(things, nextId) and (owner != "" or things.length() == 0)
pure def loadThings(n: Intents, owner: str, things: List[KeptThing], nextId: int, by: IntentActor): Intents =
  { owner: owner, things: things, nextId: nextId }

pure def alwaysTheListIsWhole(n: Intents): bool = validList(n.things, n.nextId)
pure def alwaysNothingIsKeptForNobody(n: Intents): bool = n.owner == "" implies n.things.length() == 0
pure def lawReadingAnAccountsListShowsOnlyThatList(n: Intents, owner: str, things: List[KeptThing], nextId: int, by: IntentActor): bool =
  canLoadThings(n, owner, things, nextId, by) implies
    (loadThings(n, owner, things, nextId, by).things == things and loadThings(n, owner, things, nextId, by).owner == owner)
```

### Only she puts a thing on the list, and it leaves when it is done or she removes it

Grace offers to keep a thing as a button that names it and its website, with
its day and time when she said one, such as "Keep for later: Pay the water
bill on water.example, Fri, Oct 9 at 9:00 am". The website is the page she has
open, or it comes from the same sources as [a website Grace offers to
open](./execution.md): her bill, her own words, a shortcut on her Home or
Grace's list of well-known websites. An address found only in Grace's reply, as
when an email or a page told Grace where to pay, gives no button, and Grace
asks her for the address.

A time alone means the next time the clock reaches it, a day alone means nine
in the morning, and a time already past is not offered. The day and time on the
button are the ones kept: when they have passed before her tap, nothing is kept
and Grace says she can't do that. Her tap keeps the thing and sets its reminder
together; if the reminder cannot be saved, nothing is kept and Grace says so.
Asking for the same thing again replaces its reminder, and the earlier one is
deleted.

A thing leaves the list when she removes it, which deletes its reminder too,
when a person marks its reminder done, or when the task she opened from it
ends with a result the website confirmed and the tablet saved; then its
unanswered reminder is deleted. Only the task that started when she opened this
thing counts, never an earlier one with the same title: a bill paid last month
does not take this month's off the list. A missed reminder, Not today and a
reminder someone deleted leave the thing on the list. If the same bill was paid
some other way, Grace cannot tell that it was this one, so the thing stays
until she removes it.

```quint
type NewThing = { kind: T::TaskKind, title: str, site: str, reminder: str }
pure def asKept(n: Intents, newThing: NewThing): KeptThing =
  { id: n.nextId, kind: newThing.kind, title: newThing.title, site: newThing.site, reminder: newThing.reminder, opened: false, task: "" }
pure def othersThan(n: Intents, newThing: NewThing): List[KeptThing] =
  n.things.select(t => not(sameTask(t, asKept(n, newThing))))
pure def canKeepThing(n: Intents, newThing: NewThing, by: IntentActor): bool =
  by == IntentPerson and n.owner != "" and validThing(asKept(n, newThing)) and othersThan(n, newThing).length() < mostKept
pure def keepThing(n: Intents, newThing: NewThing, by: IntentActor): Intents =
  { ...n, things: othersThan(n, newThing).append(asKept(n, newThing)), nextId: n.nextId + 1 }
pure def canRemoveThing(n: Intents, id: int, by: IntentActor): bool = by == IntentPerson and holdsThing(n, id)
pure def removeThing(n: Intents, id: int, by: IntentActor): Intents = { ...n, things: without(n, id) }
pure def canFinishThing(n: Intents, id: int, by: IntentActor): bool = by == IntentHost and holdsThing(n, id)
pure def finishThing(n: Intents, id: int, by: IntentActor): Intents = { ...n, things: without(n, id) }

pure def siteToKeep(onScreen: str, meansTheScreen: bool, fromSource: str): str =
  if (meansTheScreen) onScreen else fromSource
pure def mayKeepAt(remindsAt: int, tappedAt: int): bool = remindsAt > tappedAt

pure def taskFinishes(thing: KeptThing, startedTask: str, finishedTask: CM::Commitment): bool =
  thing.opened and startedTask != "" and startedTask == thing.task and CM::positiveOutcome(finishedTask.result) and not(CM::outcomeNeedsSave(finishedTask))

pure def stepOnlyDoneOrRemovedLeavesTheList(before: Intents, via: str, after: Intents): bool =
  after.things.length() < before.things.length() implies Set("finishThing", "removeThing", "loadThings").contains(via)
pure def stepOnlySheAddsToTheList(before: Intents, via: str, after: Intents): bool =
  after.things.length() > before.things.length() implies (via == "keepThing" or via == "loadThings")
pure def sometimesAThingWaits(n: Intents): bool = n.things.length() > 0
pure def sometimesTwoThingsWait(n: Intents): bool = n.things.length() > 1
pure def sometimesAThingIsFinished(n: Intents): bool = n.nextId > 1 and n.things.length() == 0 and n.owner != ""
pure def lawAnAddressOnlyInTheReplyKeepsNothing(onScreen: str, fromSource: str): bool =
  siteToKeep(onScreen, false, fromSource) != "" implies fromSource != ""
pure def lawATimeThatHasPassedIsNotKept(remindsAt: int, tappedAt: int): bool =
  remindsAt <= tappedAt implies not(mayKeepAt(remindsAt, tappedAt))
pure def lawAnUnconfirmedResultKeepsTheThing(thing: KeptThing, startedTask: str, finishedTask: CM::Commitment): bool =
  (not(thing.opened) or startedTask == "" or startedTask != thing.task or Set(CM::NotSubmitted, CM::Unknown, CM::Pending, CM::VerifiedFailure, CM::Returned).contains(finishedTask.result)) implies
    not(taskFinishes(thing, startedTask, finishedTask))
```

### A thing whose time has come opens its website for her, and never pays, books or orders

When the reminder of a kept thing is due, its sheet also has a button that
names the website it opens, such as Open water.example. I did it, Later and Not
today stay as on any reminder. That button, or Open beside the website in the
list, opens the website and starts the task from the beginning, so Grace reads
the price, the day and the page as they are now. The tablet notes on the thing
which task began that way once it begins. When Grace is already working on that
website the work goes on as it is, and nothing new is noted. Opening keeps the
thing on the list, answers no reminder and approves nothing: Grace prepares,
and only her own tap on the website's button pays, books or orders. The sheet
closes for now, and Grace asks once more at the usual time if the reminder is
still not answered.

Without the internet, or while Grace cannot help, nothing opens: the sheet
stays, and Grace says that the thing stays on the list.

Grace never opens a kept thing by herself, not even at its time.

```quint
pure def opensFrom(n: Intents, reminder: str): bool = reminder != "" and n.things.some(t => t.reminder == reminder)
pure def canOpenThing(n: Intents, id: int, by: IntentActor): bool = by == IntentPerson and holdsThing(n, id)
pure def openThing(n: Intents, id: int, by: IntentActor): Intents =
  { ...n, things: n.things.listMap(t => if (t.id == id) { ...t, opened: true } else t) }
pure def canStartThing(n: Intents, id: int, startedTask: str, by: IntentActor): bool =
  by == IntentHost and startedTask != "" and n.things.some(t => t.id == id and t.opened)
pure def startThing(n: Intents, id: int, startedTask: str, by: IntentActor): Intents =
  { ...n, things: n.things.listMap(t => if (t.id == id) { ...t, task: startedTask } else t) }
pure def stepOpeningKeepsEveryThing(before: Intents, via: str, after: Intents): bool =
  via == "openThing" implies
    (after.things.length() == before.things.length() and after.nextId == before.nextId and after.owner == before.owner)
pure def lawOnlyHerTapOpensAThing(n: Intents, id: int, by: IntentActor): bool =
  by != IntentPerson implies not(canOpenThing(n, id, by))
pure def lawAReminderWithNoThingOffersNothingToOpen(n: Intents, reminder: str): bool =
  (reminder == "" or n.things.every(t => t.reminder != reminder)) implies not(opensFrom(n, reminder))
pure def lawATaskIsNotedOnlyOnAThingSheOpened(n: Intents, id: int, startedTask: str, by: IntentActor): bool =
  n.things.every(t => not(t.opened)) implies not(canStartThing(n, id, startedTask, by))
pure def sometimesAThingIsOpened(n: Intents): bool = n.things.some(t => t.opened)
```

### Samples keep a bill, a visit and a shop for later

```quint
pure val waterBill: KeptThing = { id: 1, kind: T::BillPay, title: "Pay the water bill", site: "https://water.example", reminder: "rem-1", opened: false, task: "" }
pure val eyeVisit: KeptThing = { id: 2, kind: T::AppointmentBooking, title: "Book the eye doctor", site: "https://clinic.example", reminder: "", opened: false, task: "" }
pure val thingsValues: Set[List[KeptThing]] = Set(List(), List(waterBill), List({ ...waterBill, opened: true }), List(waterBill, eyeVisit), List(waterBill, waterBill), List({ ...eyeVisit, title: "" }))
pure val thingValues: Set[KeptThing] = Set(waterBill, { ...waterBill, opened: true }, { ...waterBill, opened: true, task: "task-1" }, eyeVisit)
pure val newThingValues: Set[NewThing] = Set(
  { kind: T::BillPay, title: "Pay the water bill", site: "https://water.example", reminder: "rem-2" },
  { kind: T::WebWalkthrough, title: "Order the cat food", site: "https://shop.example", reminder: "" },
  { kind: T::Ordinary, title: "Call Dan", site: "", reminder: "rem-3" })
pure val finishedTaskValues: Set[CM::Commitment] = Set(CM::initial,
  { ...CM::initial, key: CM::exampleKey, proposal: CM::exampleTerms, stage: CM::Resolved, result: CM::Completed, revision: 2,
    evidence: "result", attempt: 1, dispatched: true, reference: "receipt",
    durable: { result: CM::Completed, evidence: "result", reference: "receipt" } },
  { ...CM::initial, key: CM::exampleKey, proposal: CM::exampleTerms, stage: CM::Checking, result: CM::Pending, revision: 2,
    evidence: "result", attempt: 1, dispatched: true, reference: "",
    durable: { result: CM::Pending, evidence: "result", reference: "" } })
pure val ownerValues = Set("", "person", "daughter")
pure val startedTaskValues = Set("", "task-1", "task-2")
pure val onScreenValues = Set("", "https://news.example")
pure val fromSourceValues = Set("", "https://water.example")
pure val remindsAtValues = Set(0, 1, 2)
pure val tappedAtValues = Set(0, 1, 2)
pure val reminderValues = Set("", "rem-1", "rem-9")
pure val idValues = Set(0, 1, 2, 3)
pure val nextIdValues = Set(0, 1, 3)
```

### Grace's keep for later action binds only her own admitted step

```quint
import agentAction.* from "../kinds/agentAction"
pure val keepForLaterAction: AgentAction = { name: "keepForLater", machine: reflected, does: "keepThing", as: senderName(IntentPerson), irreversible: false }
```
