# Grace MVP product contract

The current request includes email, the calendar with reminders, Photos, Documents, Music, Videos, video calling, Rides, Delivery, Services, Passwords, the browser and bill payment launched from the calendar. Older single-site or pitch-only exclusions do not limit this rebuild. Camilla's prototype, `prototype/Grace Prototype.html`, provides the design and application flows for Home, the rail, Email, Calendar, Photos and Documents (her Files), Settings, the browser and compact and expanded Grace, and stays as she designed it; the new apps build on it in her style. Specs cite her file by function name (`homeCards`, `drawBanner`, `calView`, `calForm`, `mailView`, `filesView`, `setView`) and use her labels verbatim. Her flows supersede the earlier bill-pay-only prototype; mock provider and storage success are replaced with explicit integration outcomes, and nothing says a thing is done before its result is observed.

The visual direction is the prototype's Figtree typography, soft gradient frame, glass surfaces, lilac conversation and familiar browser. Keep the calendar, email and internet previews, persistent labeled Ask Grace entry, compact bottom assistance, expanded chat, website keyboard state and caption strip. No provider page is restyled. Layout dimensions are responsive to measured usable space and native keyboard insets; prototype canvas dimensions are references, not fixed runtime assumptions. Exact tokens, visual comparison, accessible labels and hardware readability are implementation acceptance criteria.

Home keeps Calendar beside Email and Internet, then optional Video calling (when
`videoCallingEnabled` is on), Reminders, Photos, the eight default [website shortcuts](./shortcuts.md)
(`YouTube`, `Spotify`, `Instacart`, `Uber`, `TaskRabbit`, `Facebook`, `Instagram`, `Wikipedia`),
Documents and Passwords — 7 stops on the Home track by default (8 with Video calling enabled),
matching `prototype/layer/core.js`. A shortcut opens its website in the browser. Only the
person taps a website's sign-in, payment, booking, order or publishing control.
Back from any other Home page returns to the first. Existing native services
(`Music`, `Videos`, `Rides`, `Delivery`, `Services`) stay available by voice,
calendar, and Companion even while the eight web shortcuts hold the Home track positions.
Each glance reports only what its owner observed. A service
that needs setup says “Not set up” and offers “Ask Susan to set this up”.
Grace can prepare and read back a request. Only Margaret or an authorized
person using Companion can submit a native service request.

- [Home shortcuts and web app journeys](./shortcuts.md)
- [Device readiness, Home and native settings](./shell.md)
- [What this tablet lets Grace do](./deviceEdition.md)
- [Grace updates on Grace OS and tablets](./updates.md)
- [Set-up of a new tablet, resumable across restarts](./setup.md)
- [Wi-Fi selection, private password entry and connection recovery](./network.md)
- [Browser tabs, navigation and current-page state](./browser.md)
- [Browser controls and current host observations](./browserControls.md)
- [The website drawn under Grace and touch routing](./surface.md)
- [Website messages, downloads, file choices, site permissions and sign-ins](./websiteRequests.md)
- [Android Back and launcher Home keys](./deviceKeys.md)
- [Conversation, voice, typed input and reading continuity](./conversation.md)
- [Characters she says into a box](./spokenEntry.md)
- [Hey Grace, sleep wake and unanswered listening](./wake.md)
- [One assistance task, compact and expanded presentation](./assistant.md)
- [Shared conversation controls and service-result routing](./interaction.md)
- [Notices, sheets and Android notifications](./notices.md)
- [Approved personal memory and deletion](./memory.md)
- [Saved details: the list she approves, sees and deletes](./savedDetails.md)
- [Voice output, pace and readable text preferences](./preferences.md)
- [Local personal-detail redaction on the tablet](./localPii.md)
- [Turn requests, consent used once and who may act](./request.md)
- [Email accounts, provider sign-in, uses and removal](./accounts.md)
- [Email connection, reading, attachments and reviewed sending](./email.md)
- [Message folders, read status, Trash and restoration](./emailItem.md)
- [Calendar occurrences, recurrence, reminders and what happened to each](./calendar.md)
- [Week and month views, current occurrences and recurring deletion](./calendarView.md)
- [Whole-number division for dates and card numbers](./wholeNumbers.md)
- [The calendar question Grace is waiting on and her yes](./proposal.md)
- [Website tasks kept for later and brought back at their time](./intents.md)
- [All inboxes, Outbox, account banners and the From address](./mailboxes.md)
- [Calendars together, tags, the connect banner, an appointment from an email and today's reminders on Home](./calendars.md)
- [What Grace may do with email and the calendar, each action routed to its guarded event](./agentActions.md)
- [Photos and Documents over one library, and Email sharing](./files.md)
- [Music: radio that shows Playing only when it plays](./music.md)
- [Videos: family clips and chosen shows](./videos.md)
- [The vocabulary of a task: its kind, subject and terms](./task.md)
- [The task kinds: what each needs, its facts and its fill](./taskKinds.md)
- [A bill as a task kind: its facts and fitting payment](./billKind.md)
- [My bills: one record each, the bill in an email, and its reminder](./bills.md)
- [Cues on the bill payment pages: what Grace rings next](./billCues.md)
- [Step guides for well-known websites, used only where they match the page](./siteGuides.md)
- [A visit as a task kind: its facts and fitting booking](./bookingKind.md)
- [Generic evidence-grounded website operations](./execution.md)
- [Bill discovery, choices and verified preparation](./prep.md)
- [Join a task's preparation to its review, its fills and its view](./taskBridge.md)
- [Commitment authorization, durable attempts and provider outcomes](./commitment.md)
- [The calendar entry a booked visit proposes](./taskCalendar.md)
- [One canonical bill across Email, Calendar and browser entry points](./handoffs.md)
- [Composed navigation, interruption and execution](./workspace.md)
- [Actuator checks for emitted browser and payment commands](./actuation.md)
- [Current saved-value authority for queued website fills](./memoryActuation.md)

Personal memory, task state and provider records have distinct lifecycles. Deleting a calendar item or remembered fact never cancels a payment or removes unresolved evidence. New sessions and different surfaces cannot create a new identity for the same provider bill. Scheduled and accepted are not settlement. Unsupported sites, missing evidence, unavailable sign-in challenges and privacy failures stop with an explanation and a usable manual path.

The application in `apps/app` is a Capacitor Android application. The MVP ships the Home launcher APK, built on the shared Android host, browser surface and AOSP staging of the pinned `vendor/eliza`. The formal checks establish these models and their generated contracts; storage durability, provider integrations, speech capture, visual fidelity and senior usability still need the acceptance exercises on the device, listed in the checklist in `docs/implementation-acceptance.md`.

## Story: Manage my saved passwords privately

> I can open Passwords from the last Home page and immediately find,
> add, change or delete a saved sign-in, even if my tablet has no screen lock.
> I can tap to show or copy a password. On a website whose sign-in I saved, a
> Saved login button opens Passwords; I enter the sign-in on the page and tap
> Sign in myself. Grace can point to these controls without receiving a
> password. I can also manage payment cards privately on my tablet.

### Passwords displays sign-in details only while the vault is available

Android keeps passwords encrypted and owns the editor, generator and protected
view for showing a password. Copy uses Android’s sensitive clipboard with
best-effort expiration. Opening Passwords in the foreground shows sign-in
names for the admitted tablet owner. Leaving Passwords, backgrounding Grace
or changing owners clears those details. An older vault encrypted with a
credential-bound key requires its owner's authorization to migrate. After
she signs in, passwords saved before it stay closed until she links them to
her account, and Passwords shows a Link saved passwords button. Passwords that
belong to another account stay closed with no such button. Web
previews describe unavailability. Vault summaries stay out of transcripts,
agent tools and cloud requests.

~~~quint
type VaultActor = PasswordsPerson | PasswordsHost
type LoginBinding = { kind: str, facet: str, display: str }
type LoginSummary = { id: str, label: str, username: str, bindings: List[LoginBinding], revision: int }
type VaultIssue = LegacyAuthorization | UnsupportedVault | LostVaultKey | VaultClosed | UnlinkedPasswords
type VaultNotice = QuietVault | CancelledVaultAction | FailedVaultAction | SavedLogin | DeletedLogin | ChangedLogin | BackupUnavailable | SignInToLink
type VaultMode = ClosedPasswords | CheckingVault | LockedVault | UnavailableVault({ reason: VaultIssue })
  | OpenVault({ entries: List[LoginSummary], selected: str })
type PasswordGuide = NoPasswordGuide | OpenPasswordGuide | FindPasswordGuide | ShowPasswordGuide | CopyPasswordGuide | FillPasswordGuide
type GuideMic = GuideMicIdle | GuideMicListening | GuideMicUnavailable | GuideMicNoMatch
type PasswordView = { vault: VaultMode, generation: int, notice: VaultNotice, guide: PasswordGuide, backupReady: bool, backupChecked: bool, guideMic: GuideMic, guideMicEpoch: int }

pure val initial: PasswordView = { vault: ClosedPasswords, generation: 0, notice: QuietVault, guide: NoPasswordGuide, backupReady: false, backupChecked: false, guideMic: GuideMicIdle, guideMicEpoch: 0 }
pure def canOpenPasswords(v: PasswordView, by: VaultActor): bool =
  by == PasswordsHost and not(isCheckingVault(v.vault)) and not(isOpenVault(v.vault))
pure def openPasswords(v: PasswordView, by: VaultActor): PasswordView =
  { ...v, vault: CheckingVault, generation: v.generation + 1, notice: QuietVault, backupChecked: false,
    guideMic: GuideMicIdle, guideMicEpoch: v.guideMicEpoch + 1 }
pure def canClosePasswords(v: PasswordView, by: VaultActor): bool =
  by == PasswordsHost and not(isClosedVault(v.vault))
pure def closePasswords(v: PasswordView, by: VaultActor): PasswordView =
  { ...v, vault: ClosedPasswords, generation: v.generation + 1, notice: QuietVault, guide: NoPasswordGuide, backupReady: false, backupChecked: false,
    guideMic: GuideMicIdle, guideMicEpoch: v.guideMicEpoch + 1 }
pure def canLockPasswords(v: PasswordView, by: VaultActor): bool =
  by == PasswordsHost and not(isClosedVault(v.vault)) and not(isLockedVault(v.vault))
pure def lockPasswords(v: PasswordView, by: VaultActor): PasswordView =
  { ...v, vault: LockedVault, generation: v.generation + 1, notice: QuietVault,
    guideMic: GuideMicIdle, guideMicEpoch: v.guideMicEpoch + 1 }
pure def canReportUnavailable(v: PasswordView, generation: int, by: VaultActor): bool =
  by == PasswordsHost and generation == v.generation and not(isClosedVault(v.vault))
pure def reportUnavailable(v: PasswordView, generation: int, reason: VaultIssue, by: VaultActor): PasswordView =
  { ...v, vault: UnavailableVault({ reason: reason }), notice: QuietVault }
pure def needsLegacyAuthorization(reason: VaultIssue): bool =
  match reason { | LegacyAuthorization => true | _ => false }
pure def offersPasswordLink(v: PasswordView, by: VaultActor): bool =
  by == PasswordsPerson and v.vault == UnavailableVault({ reason: UnlinkedPasswords })
pure def canUnlockPasswords(v: PasswordView, by: VaultActor): bool =
  val vault = v.vault
  by == PasswordsPerson and (match vault {
    | UnavailableVault(unavailable) => needsLegacyAuthorization(unavailable.reason)
    | _ => false
  })
pure def unlockPasswords(v: PasswordView, by: VaultActor): PasswordView =
  { ...v, vault: CheckingVault, generation: v.generation + 1, notice: QuietVault }
pure def validSelection(entries: List[LoginSummary], selected: str): bool =
  selected == "" or entries.some(e => e.id == selected)
pure def selectedLogin(mode: VaultMode): str =
  match mode { | OpenVault(opened) => opened.selected | _ => "" }
pure def canReportLogins(v: PasswordView, generation: int, by: VaultActor): bool =
  by == PasswordsHost and generation == v.generation and
    (isCheckingVault(v.vault) or isOpenVault(v.vault))
pure def reportLogins(v: PasswordView, generation: int, entries: List[LoginSummary], notice: VaultNotice, by: VaultActor): PasswordView =
  val selected = selectedLogin(v.vault)
  { ...v, vault: OpenVault({ entries: entries, selected:
      if (notice != DeletedLogin and validSelection(entries, selected)) selected else "" }), notice: notice }
pure def isClosedVault(mode: VaultMode): bool =
  match mode { | ClosedPasswords => true | _ => false }
pure def isLockedVault(mode: VaultMode): bool =
  match mode { | LockedVault => true | _ => false }
pure def isCheckingVault(mode: VaultMode): bool =
  match mode { | CheckingVault => true | _ => false }
pure def isOpenVault(mode: VaultMode): bool =
  match mode { | OpenVault(_) => true | _ => false }
pure def canSelectLogin(v: PasswordView, id: str, by: VaultActor): bool =
  val vault = v.vault
  by == PasswordsPerson and (match vault {
    | OpenVault(opened) => validSelection(opened.entries, id)
    | _ => false
  })
pure def selectLogin(v: PasswordView, id: str, by: VaultActor): PasswordView =
  val vault = v.vault
  match vault {
    | OpenVault(opened) => { ...v, vault: OpenVault({ entries: opened.entries, selected: id }), notice: QuietVault }
    | _ => v
  }
pure def canReportVaultNotice(v: PasswordView, generation: int, by: VaultActor): bool =
  by == PasswordsHost and generation == v.generation and not(isClosedVault(v.vault))
pure def reportVaultNotice(v: PasswordView, generation: int, notice: VaultNotice, by: VaultActor): PasswordView =
  { ...v, notice: notice }
pure def alwaysSelectionIsVisible(v: PasswordView): bool =
  val vault = v.vault
  match vault {
    | OpenVault(opened) => validSelection(opened.entries, opened.selected)
    | _ => true
  }
pure def lawForegroundHostCanOpenPasswords(entries: List[LoginSummary]): bool = {
  val checking = openPasswords(initial, PasswordsHost)
  canOpenPasswords(initial, PasswordsHost) and canReportLogins(checking, checking.generation, PasswordsHost) and
    isOpenVault(reportLogins(checking, checking.generation, entries, QuietVault, PasswordsHost).vault)
}
pure def lawOnlyUnlinkedPasswordsOfferALink(v: PasswordView, by: VaultActor): bool =
  offersPasswordLink(v, by) implies (by == PasswordsPerson and not(isOpenVault(v.vault)) and v.vault != UnavailableVault({ reason: VaultClosed }))
pure def sometimesPasswordsUnlock(v: PasswordView): bool = isOpenVault(v.vault)
pure def sometimesSavedLoginIsSelected(v: PasswordView): bool = selectedLogin(v.vault) == "saved"
pure val exampleLogin: LoginSummary = {
  id: "saved", label: "Example", username: "Pat", revision: 1,
  bindings: List({ kind: "web", facet: "https://utility.example", display: "utility.example" })
}
pure val entriesValues = Set(List(), List(exampleLogin))
pure val reasonValues = Set(LegacyAuthorization, UnsupportedVault, LostVaultKey, VaultClosed, UnlinkedPasswords)
pure val idValues = Set("", "saved", "unknown")
~~~

### Payment cards stay in the private Android vault

Payment cards opens a protected native sheet from Passwords for the signed-in
tablet owner. The sheet shows only the last four digits in the list. I can
add a card, view or change it and confirm deletion. Android encrypts the
number and expiration on this tablet, outside password backups. The sheet
never collects a security code. No card data passes to Grace, the browser
bridge, the clipboard or cloud services. When a site needs a new card, I enter
it myself. I may also select a payment method already saved on that site.
Leaving Passwords, changing accounts or backgrounding Grace closes the sheet.

~~~quint
pure def mayManagePaymentCards(v: PasswordView, nativeAvailable: bool, by: VaultActor): bool =
  by == PasswordsPerson and nativeAvailable and isOpenVault(v.vault)
pure def lawPaymentCardsNeedAPrivateVault(v: PasswordView, nativeAvailable: bool, by: VaultActor): bool =
  mayManagePaymentCards(v, nativeAvailable, by) implies
    (by == PasswordsPerson and nativeAvailable and isOpenVault(v.vault))
~~~

### Showing, copying and deleting a sign-in use the revision the person chose

If another native action updates the sign-in first, Passwords shows the
current details and asks the person to choose again. Cancel keeps the entry.

~~~quint
pure def mayUseChosenLogin(chosen: LoginSummary, latest: LoginSummary): bool =
  chosen.id == latest.id and chosen.revision == latest.revision
pure def lawChangedLoginNeedsANewChoice(chosen: LoginSummary, latest: LoginSummary): bool =
  chosen.revision != latest.revision implies not(mayUseChosenLogin(chosen, latest))
pure val chosenValues = Set(exampleLogin, { ...exampleLogin, revision: 2 })
pure val latestValues = Set(exampleLogin, { ...exampleLogin, revision: 2 })
~~~

### Grace can describe signing in without operating the vault

The regular Ask Grace field and microphone accept requests for password help.
Grace uses the current typed request or a complete human utterance to point
to a control. Guidance receives no vault state, account data or website form
values.
Typed commands work when Cloud speech or Cloud reasoning is unavailable. Known commands select
the general Passwords screen or Browser and a cue for the named control.
Guidance never chooses or reveals an entry, copies a
password, opens a private page or presses a website button. An explicit
sign-in command has a separate [browser admission rule](./browserControls.md).

During a voice conversation, a recognized password request goes
directly from the final human utterance to password guidance. The request
stays out of the conversation history and the reasoning agent.

On the last Home page, beside the Passwords card, Grace answers as on every
other page. A recognized password phrase, typed or spoken anywhere Grace
listens, goes to password guidance on the tablet. The guide may listen for one
command by Cloud speech under the signed-in Grace account, after the person
has seen the disclosure before first use. Cloud speech receives the microphone
audio for that single command. Only the current complete utterance can select
a known guide command. An unmatched or retired utterance is discarded. Neither
the recording nor its transcript is added to the chat or sent to the reasoning
agent. Changing accounts, typing, going offline, hiding Grace or opening
Passwords retires capture. Entering or leaving Passwords clears the unsent
draft. When speech is unavailable the person can still type. The private
Passwords screen keeps its microphone off.
Password guidance recognizes a short list of spoken or typed phrases, such
as “Open Passwords,” “Where can I find my saved passwords?”, “Show my password,”
“Copy my password,” and “Use a saved password.” The person chooses the
saved sign-in and uses the highlighted control.

~~~quint
pure def passwordGuide(words: str): PasswordGuide =
  if (words == "open passwords" or words == "open saved passwords" or words == "can you open my passwords") OpenPasswordGuide
  else if (words == "find a password" or words == "find a saved password" or words == "where are my passwords" or words == "where can i find my saved passwords") FindPasswordGuide
  else if (words == "show my password" or words == "how do i show a password") ShowPasswordGuide
  else if (words == "copy my password" or words == "how do i copy a password") CopyPasswordGuide
  else if (words == "fill my password" or words == "use a saved password" or words == "how do i fill a saved password") FillPasswordGuide
  else NoPasswordGuide
pure def canSetPasswordGuide(v: PasswordView, guide: PasswordGuide, by: VaultActor): bool =
  by == PasswordsHost and guide != v.guide
pure def setPasswordGuide(v: PasswordView, guide: PasswordGuide, by: VaultActor): PasswordView =
  { ...v, guide: guide }
pure def lawGuidanceIsIndependentOfVault(v: PasswordView, other: PasswordView, guide: PasswordGuide): bool =
  setPasswordGuide(v, guide, PasswordsHost).guide == setPasswordGuide(other, guide, PasswordsHost).guide
pure def stepGuidanceNeverChangesVault(before: PasswordView, via: str, after: PasswordView): bool =
  via == "setPasswordGuide" implies before.vault == after.vault
pure def sometimesPasswordsGuideToCopy(v: PasswordView): bool = v.guide == CopyPasswordGuide
pure def canStartGuideMic(v: PasswordView, by: VaultActor): bool =
  by == PasswordsPerson and isClosedVault(v.vault) and v.guideMic != GuideMicListening
pure def startGuideMic(v: PasswordView, by: VaultActor): PasswordView =
  { ...v, guideMic: GuideMicListening, guideMicEpoch: v.guideMicEpoch + 1 }
pure def canFinishGuideMic(v: PasswordView, ticket: int, result: GuideMic, by: VaultActor): bool =
  by == PasswordsHost and v.guideMic == GuideMicListening and ticket == v.guideMicEpoch and result != GuideMicListening
pure def finishGuideMic(v: PasswordView, ticket: int, result: GuideMic, by: VaultActor): PasswordView =
  { ...v, guideMic: result }
pure def alwaysPrivatePasswordsKeepsMicOff(v: PasswordView): bool =
  not(isClosedVault(v.vault)) implies v.guideMic == GuideMicIdle
pure def sometimesGuideMicListens(v: PasswordView): bool = v.guideMic == GuideMicListening
pure def lawOldGuideMicResultIsIgnored(v: PasswordView, ticket: int, result: GuideMic): bool =
  ticket != v.guideMicEpoch implies not(canFinishGuideMic(v, ticket, result, PasswordsHost))
pure val wordsValues = Set("open passwords", "find a password", "show my password", "copy my password", "fill my password", "show password example")
~~~


### A change of account discards the previous Passwords view

When the host reports a change of account, Passwords, if it is showing,
checks the vault again for the new account, and the guide and backup
readiness are cleared. Which account may open the vault, and linking
passwords kept on the tablet to a verified account, are
[set-up's password rules](./setup.md#story-keep-my-passwords-private-when-the-tablet-account-changes).

```quint
pure def canPasswordOwnerChanged(v: PasswordView, by: VaultActor): bool =
  by == PasswordsHost
pure def passwordOwnerChanged(v: PasswordView, by: VaultActor): PasswordView =
  { ...v,
    vault: if (isClosedVault(v.vault)) ClosedPasswords else CheckingVault,
    generation: v.generation + 1, guide: NoPasswordGuide, notice: QuietVault,
    guideMic: GuideMicIdle, guideMicEpoch: v.guideMicEpoch + 1, backupReady: false, backupChecked: false }
pure def stepAccountChangeDiscardsPriorPasswordView(before: PasswordView, via: str, after: PasswordView): bool =
  via == "passwordOwnerChanged" implies not(isOpenVault(after.vault)) and after.guide == NoPasswordGuide and not(after.backupReady)
```


### A closed Passwords screen offers no backup action

The host reports whether Backup and recovery is ready for the current
Passwords screen. A report for an earlier screen, or while Passwords is
closed, is refused, and closing Passwords withdraws the offer. Once the host
has answered that it is not ready, Passwords says under her sign-ins that Grace
can’t back them up right now and that they are saved on this tablet. Each time
Passwords opens, it waits for a new answer before it says so. Who is offered
Backup and recovery, its fresh approval and restoring only into an empty
vault are [set-up's backup rules](./setup.md#story-back-up-and-recover-my-saved-passwords).

```quint
pure def canReportBackupReady(v: PasswordView, generation: int, ready: bool, by: VaultActor): bool =
  by == PasswordsHost and generation == v.generation and not(isClosedVault(v.vault)) and (ready != v.backupReady or not(v.backupChecked))
pure def reportBackupReady(v: PasswordView, generation: int, ready: bool, by: VaultActor): PasswordView =
  { ...v, backupReady: ready, backupChecked: true }
pure def passwordsHaveNoBackup(v: PasswordView): bool =
  isOpenVault(v.vault) and v.backupChecked and not(v.backupReady)
pure def alwaysClosedVaultHasNoBackupAction(v: PasswordView): bool =
  isClosedVault(v.vault) implies not(v.backupReady)
pure def stepReopenedPasswordsWaitForANewBackupAnswer(before: PasswordView, via: str, after: PasswordView): bool =
  via == "openPasswords" implies not(after.backupChecked)
```

### Passwords offers cloud recovery only after the native host confirms readiness

The protected recovery menu can be offered while the local vault is locked,
once the host reports it ready. Grace's view holds only whether it is ready.

~~~quint
pure def sometimesBackupAndRecoveryIsAvailable(v: PasswordView): bool =
  isLockedVault(v.vault) and v.backupReady
~~~
