# Step guides for well-known websites

A guide is a short, dated list of steps for one website: which control each step uses, by the words on it, whose step it is and what Grace says. Grace always reads the page itself first. A guide only helps her when it matches what the page shows now. This library decides that match from the controls the [page observation](./billCues.md) already names; it holds no state and presses nothing.

## Story: Get the right steps for the website I am on

> As Margaret on a website I do not know well, I want Grace to tell me the next step that is really on this page, so that old or wrong instructions never send me looking for a button that is not there.

### A guide belongs to one website and never shows on a private page

A guide is chosen by the registered domain of the website that is loaded, never
by what Grace was asked or what she believes is open. Another website's guide
never shows, and a website without a guide has none. While the page asks for a
password, a code or payment details, no guide shows.

```quint
import billCues as BC from "./billCues"

type GuideStep = { stepTask: str, labels: List[str], typed: bool, hers: bool, say: str }
type SiteGuide = { domain: str, version: str, steps: List[GuideStep] }
type GuidePage = { domain: str, isPrivate: bool, pointOnly: bool, elements: List[BC::SiteElement] }
type StepPlace = StepHere({ nodeId: str, hers: bool }) | StepNotHere
pure def guideFits(siteGuide: SiteGuide, guidePage: GuidePage): bool =
  guidePage.domain != "" and siteGuide.domain == guidePage.domain and not(guidePage.isPrivate)
```

### A step is offered only when its words match exactly one control on the page

Each step lists the words the website is known to put on its control. The step
is on this page only when exactly one visible control carries one of them. A
step that is typed looks only at boxes, so a Search button beside a Search box
does not hide the box. When the website has renamed the control, or two controls
carry the same words, the step is not on this page and Grace works from the page
itself. Two links with the same words that lead to the same address count as one
control.

```quint
pure def controlsLabelled(guideStep: GuideStep, guidePage: GuidePage): List[BC::SiteElement] =
  guidePage.elements.select(el => el.visible and el.label != "" and guideStep.labels.includes(el.label) and
    (guideStep.typed implies BC::siteGraceMayFill(el.kind)))
pure def graceMayTakeControl(siteElement: BC::SiteElement): bool =
  BC::siteGraceMayTap(siteElement.kind) or BC::siteGraceMayFill(siteElement.kind)
pure def leftToHer(guideStep: GuideStep, guidePage: GuidePage, siteElement: BC::SiteElement): bool =
  guideStep.hers or guidePage.pointOnly or not(graceMayTakeControl(siteElement))
pure def placeOfStep(siteGuide: SiteGuide, guideStep: GuideStep, guidePage: GuidePage): StepPlace = {
  val labelled = controlsLabelled(guideStep, guidePage)
  val control = labelled.nthOr(0, BC::emptySiteElement)
  if (guideFits(siteGuide, guidePage) and labelled.length() == 1)
    StepHere({ nodeId: control.nodeId, hers: leftToHer(guideStep, guidePage, control) })
  else StepNotHere
}
pure def lawAGuideStaysOnItsOwnWebsite(siteGuide: SiteGuide, guideStep: GuideStep, guidePage: GuidePage): bool = {
  val place = placeOfStep(siteGuide, guideStep, guidePage)
  match place {
    | StepHere(_) => siteGuide.domain == guidePage.domain and not(guidePage.isPrivate)
    | StepNotHere => true
  }
}
pure def lawAStepNamesTheOnlyControlWithItsWords(siteGuide: SiteGuide, guideStep: GuideStep, guidePage: GuidePage): bool = {
  val place = placeOfStep(siteGuide, guideStep, guidePage)
  val labelled = controlsLabelled(guideStep, guidePage)
  match place {
    | StepHere(s) => labelled.length() == 1 and s.nodeId == labelled.nthOr(0, BC::emptySiteElement).nodeId
    | StepNotHere => true
  }
}
pure def lawATypedStepNamesABox(siteGuide: SiteGuide, guideStep: GuideStep, guidePage: GuidePage): bool = {
  val place = placeOfStep(siteGuide, guideStep, guidePage)
  match place {
    | StepHere(s) => guideStep.typed implies guidePage.elements.some(el => el.nodeId == s.nodeId and BC::siteGraceMayFill(el.kind))
    | StepNotHere => true
  }
}
pure val searchStep: GuideStep = { stepTask: "Find an article", labels: List("search box"), typed: true, hers: false, say: "Type what you want to read about." }
pure val orderStep: GuideStep = { stepTask: "Order", labels: List("place order"), typed: false, hers: false, say: "Tap Place order." }
pure val readingGuide: SiteGuide = { domain: "reading.example", version: "2026-12-22", steps: List(searchStep, orderStep) }
pure val searchBox: BC::SiteElement = { nodeId: "search", kind: BC::SiteInput, label: "search box", visible: true, inViewport: true }
pure val secondSearchBox: BC::SiteElement = { nodeId: "search2", kind: BC::SiteInput, label: "search box", visible: true, inViewport: false }
pure val searchButton: BC::SiteElement = { nodeId: "go", kind: BC::SiteOrdinaryAction, label: "search box", visible: true, inViewport: true }
pure val orderButton: BC::SiteElement = { nodeId: "order", kind: BC::SiteCommitAction, label: "place order", visible: true, inViewport: true }
pure val readingPage: GuidePage = { domain: "reading.example", isPrivate: false, pointOnly: false, elements: List(searchBox, orderButton) }
pure val siteGuideValues = Set(readingGuide)
pure val guideStepValues = Set(searchStep, orderStep, { ...searchStep, hers: true }, { ...searchStep, typed: false })
pure val guidePageValues = Set(
  readingPage,
  { ...readingPage, pointOnly: true },
  { ...readingPage, isPrivate: true },
  { ...readingPage, domain: "other.example" },
  { ...readingPage, elements: List(searchBox, secondSearchBox) },
  { ...readingPage, elements: List(searchBox, searchButton) },
  { ...readingPage, elements: List() }
)
```

### A guide never makes a control Grace's that is hers

A step is Grace's to do only when the page's own control is one she may press
or fill. Signing in, paying, ordering, booking, posting and every other step
[only she takes](./billCues.md) stays hers whatever the guide says. On a
website whose [terms bar automation](./execution.md), every step is hers.

```quint
pure def lawAGuideNeverMakesHerControlGraces(siteGuide: SiteGuide, guideStep: GuideStep, guidePage: GuidePage): bool = {
  val place = placeOfStep(siteGuide, guideStep, guidePage)
  val control = controlsLabelled(guideStep, guidePage).nthOr(0, BC::emptySiteElement)
  match place {
    | StepHere(s) => s.hers or (graceMayTakeControl(control) and not(guidePage.pointOnly) and not(guideStep.hers))
    | StepNotHere => true
  }
}
```

### Two pages in a row without any of its steps withdraw a guide until a page shows one again

A guide does not know every page of its website, and a website that has changed
makes its guide wrong. When two pages in a row of the same website show none of
the guide's steps, Grace stops using it and works from the page itself. The
guide comes back on the first page of that website that shows one of its steps,
and when she goes to another website and returns. Only the website, the guide's
date and the missing step are written to the tablet's log, never anything from
the page.

```quint
type GuideVisit = { domain: str, lastPage: str, misses: int }
pure val noVisit: GuideVisit = { domain: "", lastPage: "", misses: 0 }
pure def guideWithdrawn(guideVisit: GuideVisit): bool = guideVisit.misses >= 2
pure def nextVisit(guideVisit: GuideVisit, pageDomain: str, pageKey: str, foundAStep: bool): GuideVisit =
  if (guideVisit.domain != pageDomain) { domain: pageDomain, lastPage: pageKey, misses: if (foundAStep) 0 else 1 }
  else if (foundAStep) { ...guideVisit, lastPage: pageKey, misses: 0 }
  else if (guideWithdrawn(guideVisit) or guideVisit.lastPage == pageKey) guideVisit
  else { ...guideVisit, lastPage: pageKey, misses: guideVisit.misses + 1 }
pure def lawAWithdrawnGuideReturnsOnlyWithOneOfItsSteps(guideVisit: GuideVisit, pageKey: str, foundAStep: bool): bool =
  guideWithdrawn(guideVisit) implies
    (guideWithdrawn(nextVisit(guideVisit, guideVisit.domain, pageKey, foundAStep)) iff not(foundAStep))
pure def lawAPageWithAStepKeepsTheGuide(guideVisit: GuideVisit, pageDomain: str, pageKey: str): bool =
  not(guideWithdrawn(nextVisit(guideVisit, pageDomain, pageKey, true)))
pure def lawOneMissKeepsTheGuide(pageDomain: str, pageKey: str, foundAStep: bool): bool =
  not(guideWithdrawn(nextVisit(noVisit, pageDomain, pageKey, foundAStep)))
pure val guideVisitValues = Set(noVisit, { domain: "reading.example", lastPage: "home", misses: 1 }, { domain: "reading.example", lastPage: "home", misses: 2 })
pure val pageDomainValues = Set("reading.example", "other.example", "")
pure val pageKeyValues = Set("home", "article")
```
