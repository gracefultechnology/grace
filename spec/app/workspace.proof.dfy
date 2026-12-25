lemma ComponentInvariants(w: Workspace)
  requires inv(w)
  ensures app__shell_inv(w.device)
  ensures app__browser_inv(w.browser)
  ensures app__assistant_inv(w.assistant)
  ensures app__conversation_inv(w.assistant.conversation)
  ensures app__execution_inv(w.execution)
  ensures app__commitment_inv(w.commitment)
  ensures app__preferences_inv(w.preferences)
  ensures app__wake_inv(w.wake)
{
}

lemma QuietComponents(w: Workspace)
  requires inv(w)
  ensures app__assistant_inv(quietAssistant(w.assistant))
  ensures app__execution_inv(quietExecution(w.execution))
  ensures app__commitment_inv(quietCommitment(w.commitment))
{
  ComponentInvariants(w);
  if app__assistant_unfinished(w.assistant) {
    app__assistant_pause_ensures(w.assistant, app__conversation_ConversationActor.ConversationRuntime);
  } else if app__assistant_canQuiet(w.assistant, app__conversation_ConversationActor.ConversationRuntime) {
    app__assistant_quiet_ensures(w.assistant, app__conversation_ConversationActor.ConversationRuntime);
  }
  if app__execution_canPause(w.execution, app__execution_ExecutionActor.BrowserBridge) {
    app__execution_pause_ensures(w.execution, app__execution_ExecutionActor.BrowserBridge);
  }
  if app__commitment_canStop(w.commitment, app__task_TaskActor.Host) {
    app__commitment_stop_ensures(w.commitment, app__task_TaskActor.Host);
  } else if app__commitment_canInvalidate(w.commitment, app__task_TaskActor.Host) {
    app__commitment_invalidate_ensures(w.commitment, app__task_TaskActor.Host);
  }
}

lemma InterruptedInvariant(device: app__shell_Shell, browser: app__browser_Browser, w: Workspace)
  requires inv(w)
  requires device.observationAllowed ==> app__assistant_isVisible(w.assistant)
  requires app__shell_inv(device)
  requires app__browser_inv(browser)
  ensures inv(interrupted(device, browser, w))
{
  QuietComponents(w);
  app__wake_cancel_ensures(w.wake, app__wake_WakeActor.WakeHost);
  var leaves := device.surface != w.device.surface || !device.readiness.Ready?;
  var quiet := quietAssistant(w.assistant);
  if leaves && browser.editingAddress { app__browser_dismissAddress_ensures(browser); }
  if leaves && app__assistant_canDismissKeyboard(quiet, app__conversation_ConversationActor.ConversationUser) {
    app__assistant_dismissKeyboard_ensures(quiet, app__conversation_ConversationActor.ConversationUser);
  }
}

lemma AroundHerPrivateBoxInvariant(browser: app__browser_Browser, w: Workspace)
  requires inv(w)
  requires followsHerOnThePage(w)
  requires app__browser_inv(browser)
  ensures inv(aroundHerPrivateBox(browser, w))
{
  ComponentInvariants(w);
  QuietComponents(w);
  app__wake_cancel_ensures(w.wake, app__wake_WakeActor.WakeHost);
}

lemma KeyboardInvariant(w: Workspace, keyboard: app__assistant_KeyboardOwner)
  requires inv(w)
  ensures inv(w.(assistant := w.assistant.(keyboard := keyboard)))
{
}

lemma CloseQuietWorkspace(w: Workspace)
  requires inv(w)
  requires w.execution.phase == app__execution_OperationPhase.Idle || w.execution.phase == app__execution_OperationPhase.Paused
  requires app__assistant_isVisible(w.assistant)
  requires !app__assistant_unfinished(w.assistant) || w.assistant.activity.Paused?
  requires !w.device.observationAllowed
  ensures inv(w.(assistant := app__assistant_close(w.assistant, app__conversation_ConversationActor.ConversationUser)))
{
  ComponentInvariants(w);
  app__assistant_close_ensures(w.assistant, app__conversation_ConversationActor.ConversationUser);
  var closed := app__assistant_close(w.assistant, app__conversation_ConversationActor.ConversationUser);
  assert closed.activity == w.assistant.activity;
}

lemma CompactRailInvariant(w: Workspace, revealControls: bool)
  requires inv(w)
  ensures inv(makeRoomForRail(revealControls, w))
{
  if revealControls && w.assistant.presentation.Expanded? {
    ComponentInvariants(w);
    app__assistant_resize_ensures(w.assistant, false, app__conversation_ConversationActor.ConversationUser);
    assert app__assistant_resize(w.assistant, false, app__conversation_ConversationActor.ConversationUser) ==
      w.assistant.(presentation := app__assistant_Presentation.Compact);
  }
}

lemma VisitInvariant(w: Workspace, destination: app__shell_Surface, by_: WorkspaceActor)
  requires inv(w)
  requires canVisit(w, destination, by_)
  ensures inv(visit(w, destination, by_))
{
  ComponentInvariants(w);
  var device := if app__shell_isTaskSurface(destination) then app__shell_openSurface(w.device, destination) else app__shell_openNative(w.device, destination);
  if app__shell_isTaskSurface(destination) {
    app__shell_openSurface_ensures(w.device, destination);
  } else {
    app__shell_openNative_ensures(w.device, destination);
  }
  InterruptedInvariant(device, w.browser, w);
  CompactRailInvariant(interrupted(device, w.browser, w), destination.Home? || destination.DeviceSettings?);
}

lemma VisitTransitionFacts(w: Workspace, destination: app__shell_Surface, by_: WorkspaceActor)
  requires inv(w)
  requires canVisit(w, destination, by_)
  ensures stepInterruptionsKeepTask(w, "visit", visit(w, destination, by_))
  ensures stepWakeNeverDispatchesWebsite(w, "visit", visit(w, destination, by_), [])
  ensures stepFollowingHerPageSendsNothing(w, "visit", visit(w, destination, by_), [])
  ensures stepEffectsRequireCurrentContext(w, visit(w, destination, by_), [])
  ensures stepDepartureKeepsCommitmentAttempt(w, "visit", visit(w, destination, by_))
  ensures stepRestoringKeepsEveryRecord(w, "visit", visit(w, destination, by_))
  ensures stepCommitmentSwitchRetainsRecords(w, "visit", visit(w, destination, by_))
  ensures stepAnotherSitesPageNeverMovesTheTask(w, "visit", visit(w, destination, by_))
{
}

lemma visit_ensures(w: Workspace, destination: app__shell_Surface, by_: WorkspaceActor)
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> alwaysDeviceRules(visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> alwaysBrowserRules(visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> alwaysAssistantRules(visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> alwaysExecutionRules(visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> alwaysCommitmentRules(visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> alwaysCommitmentRegistryIsCanonical(visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> alwaysCommitmentAssociation(visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> alwaysCommitmentUsesCanonicalIdentity(visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> alwaysCommitmentReviewUsesCurrentContext(visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> alwaysPausedCommitmentCannotSubmit(visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> alwaysOneTask(visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> alwaysPausedTogether(visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> alwaysCurrentBeforeAction(visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> alwaysRecordingHasPermission(visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> alwaysOperationHasVisibleTask(visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> alwaysEvidenceVersionsAreNonnegative(visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> alwaysWakeRules(visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> alwaysActiveWakePausesWebsiteWork(visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> alwaysPreferencesRules(visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> alwaysTheStepLineCountsWithinThePlan(visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> stepInterruptionsKeepTask(w, "visit", visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> stepWakeNeverDispatchesWebsite(w, "visit", visit(w, destination, by_), []))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> stepFollowingHerPageSendsNothing(w, "visit", visit(w, destination, by_), []))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> stepEffectsRequireCurrentContext(w, visit(w, destination, by_), []))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> stepCommitmentSwitchRetainsRecords(w, "visit", visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "visit", visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> stepRestoringKeepsEveryRecord(w, "visit", visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "visit", visit(w, destination, by_)))
  ensures (inv(w) ==> canVisit(w, destination, by_) ==> stepAHeldTaskDoesNotAdvance(w, "visit", visit(w, destination, by_)))
{
  hide *;
  reveal inv;
  reveal stepAHeldTaskDoesNotAdvance, heldTaskSteps, heldTaskEvidence;
  if inv(w) && canVisit(w, destination, by_) {
    VisitInvariant(w, destination, by_);
    VisitTransitionFacts(w, destination, by_);
  }
}

lemma openReleasedEmailLink_ensures(w: Workspace, release: ReleasedEmailLink, by_: WorkspaceActor)
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> alwaysDeviceRules(openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> alwaysBrowserRules(openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> alwaysAssistantRules(openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> alwaysExecutionRules(openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> alwaysCommitmentRules(openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> alwaysCommitmentRegistryIsCanonical(openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> alwaysCommitmentAssociation(openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> alwaysCommitmentUsesCanonicalIdentity(openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> alwaysCommitmentReviewUsesCurrentContext(openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> alwaysPausedCommitmentCannotSubmit(openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> alwaysOneTask(openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> alwaysPausedTogether(openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> alwaysCurrentBeforeAction(openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> alwaysRecordingHasPermission(openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> alwaysOperationHasVisibleTask(openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> alwaysEvidenceVersionsAreNonnegative(openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> alwaysWakeRules(openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> alwaysActiveWakePausesWebsiteWork(openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> alwaysPreferencesRules(openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> alwaysTheStepLineCountsWithinThePlan(openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> stepInterruptionsKeepTask(w, "openReleasedEmailLink", openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> stepWakeNeverDispatchesWebsite(w, "openReleasedEmailLink", openReleasedEmailLink(w, release, by_), []))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> stepFollowingHerPageSendsNothing(w, "openReleasedEmailLink", openReleasedEmailLink(w, release, by_), []))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> stepEffectsRequireCurrentContext(w, openReleasedEmailLink(w, release, by_), []))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> stepCommitmentSwitchRetainsRecords(w, "openReleasedEmailLink", openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "openReleasedEmailLink", openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> stepRestoringKeepsEveryRecord(w, "openReleasedEmailLink", openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "openReleasedEmailLink", openReleasedEmailLink(w, release, by_)))
  ensures (inv(w) ==> canOpenReleasedEmailLink(w, release, by_) ==> stepAHeldTaskDoesNotAdvance(w, "openReleasedEmailLink", openReleasedEmailLink(w, release, by_)))
{
  if inv(w) && canOpenReleasedEmailLink(w, release, by_) {
    ComponentInvariants(w);
    app__shell_openSurface_ensures(w.device, app__shell_Surface.Browser);
    app__browser_openTab_ensures(w.browser);
    app__browser_navigate_ensures(app__browser_openTab(w.browser), release.link);
    var target := app__handoffs_showEmailDestination(w.device, w.browser, release.link);
    InterruptedInvariant(target.device, target.browser, w);
    VisitTransitionFacts(w, app__shell_Surface.Browser, WorkspaceActor.Person);
    var visited := visit(w, app__shell_Surface.Browser, WorkspaceActor.Person);
    var linkResult := openReleasedEmailLink(w, release, by_);
    assert linkResult.assistant == visited.assistant && linkResult.commitment == visited.commitment;
  }
}

lemma PopoverInvariant(w: Workspace, popover: app__shell_RailPopover, by_: WorkspaceActor)
  requires inv(w)
  requires canTogglePopover(w, popover, by_)
  ensures inv(togglePopover(w, popover, by_))
{
  ComponentInvariants(w);
  app__shell_togglePopover_ensures(w.device, popover);
  var device := app__shell_togglePopover(w.device, popover);
  InterruptedInvariant(device, w.browser, w);
  CompactRailInvariant(interrupted(device, w.browser, w), popover.WifiPopover?);
}

lemma PopoverTransitionFacts(w: Workspace, popover: app__shell_RailPopover, by_: WorkspaceActor)
  requires inv(w)
  requires canTogglePopover(w, popover, by_)
  ensures stepInterruptionsKeepTask(w, "togglePopover", togglePopover(w, popover, by_))
  ensures stepWakeNeverDispatchesWebsite(w, "togglePopover", togglePopover(w, popover, by_), [])
  ensures stepFollowingHerPageSendsNothing(w, "togglePopover", togglePopover(w, popover, by_), [])
  ensures stepEffectsRequireCurrentContext(w, togglePopover(w, popover, by_), [])
  ensures stepDepartureKeepsCommitmentAttempt(w, "togglePopover", togglePopover(w, popover, by_))
  ensures stepRestoringKeepsEveryRecord(w, "togglePopover", togglePopover(w, popover, by_))
  ensures stepCommitmentSwitchRetainsRecords(w, "togglePopover", togglePopover(w, popover, by_))
  ensures stepAnotherSitesPageNeverMovesTheTask(w, "togglePopover", togglePopover(w, popover, by_))
{
}

lemma togglePopover_ensures(w: Workspace, popover: app__shell_RailPopover, by_: WorkspaceActor)
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> alwaysDeviceRules(togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> alwaysBrowserRules(togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> alwaysAssistantRules(togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> alwaysExecutionRules(togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> alwaysCommitmentRules(togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> alwaysCommitmentRegistryIsCanonical(togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> alwaysCommitmentAssociation(togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> alwaysCommitmentUsesCanonicalIdentity(togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> alwaysCommitmentReviewUsesCurrentContext(togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> alwaysPausedCommitmentCannotSubmit(togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> alwaysOneTask(togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> alwaysPausedTogether(togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> alwaysCurrentBeforeAction(togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> alwaysRecordingHasPermission(togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> alwaysOperationHasVisibleTask(togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> alwaysEvidenceVersionsAreNonnegative(togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> alwaysWakeRules(togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> alwaysActiveWakePausesWebsiteWork(togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> alwaysPreferencesRules(togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> alwaysTheStepLineCountsWithinThePlan(togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> stepInterruptionsKeepTask(w, "togglePopover", togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> stepWakeNeverDispatchesWebsite(w, "togglePopover", togglePopover(w, popover, by_), []))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> stepFollowingHerPageSendsNothing(w, "togglePopover", togglePopover(w, popover, by_), []))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> stepEffectsRequireCurrentContext(w, togglePopover(w, popover, by_), []))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> stepCommitmentSwitchRetainsRecords(w, "togglePopover", togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "togglePopover", togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> stepRestoringKeepsEveryRecord(w, "togglePopover", togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "togglePopover", togglePopover(w, popover, by_)))
  ensures (inv(w) ==> canTogglePopover(w, popover, by_) ==> stepAHeldTaskDoesNotAdvance(w, "togglePopover", togglePopover(w, popover, by_)))
{
  hide *;
  reveal inv;
  reveal stepAHeldTaskDoesNotAdvance, heldTaskSteps, heldTaskEvidence;
  if inv(w) && canTogglePopover(w, popover, by_) {
    PopoverInvariant(w, popover, by_);
    PopoverTransitionFacts(w, popover, by_);
  }
}

lemma openGrace_ensures(w: Workspace, by_: WorkspaceActor)
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> alwaysDeviceRules(openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> alwaysBrowserRules(openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> alwaysAssistantRules(openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> alwaysExecutionRules(openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> alwaysCommitmentRules(openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> alwaysCommitmentRegistryIsCanonical(openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> alwaysCommitmentAssociation(openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> alwaysCommitmentUsesCanonicalIdentity(openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> alwaysCommitmentReviewUsesCurrentContext(openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> alwaysPausedCommitmentCannotSubmit(openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> alwaysOneTask(openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> alwaysPausedTogether(openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> alwaysCurrentBeforeAction(openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> alwaysRecordingHasPermission(openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> alwaysOperationHasVisibleTask(openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> alwaysEvidenceVersionsAreNonnegative(openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> alwaysWakeRules(openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> alwaysActiveWakePausesWebsiteWork(openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> alwaysPreferencesRules(openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> alwaysTheStepLineCountsWithinThePlan(openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> stepInterruptionsKeepTask(w, "openGrace", openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> stepWakeNeverDispatchesWebsite(w, "openGrace", openGrace(w, by_), []))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> stepFollowingHerPageSendsNothing(w, "openGrace", openGrace(w, by_), []))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> stepEffectsRequireCurrentContext(w, openGrace(w, by_), []))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> stepCommitmentSwitchRetainsRecords(w, "openGrace", openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "openGrace", openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> stepRestoringKeepsEveryRecord(w, "openGrace", openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "openGrace", openGrace(w, by_)))
  ensures (inv(w) ==> canOpenGrace(w, by_) ==> stepAHeldTaskDoesNotAdvance(w, "openGrace", openGrace(w, by_)))
{
  if inv(w) && canOpenGrace(w, by_) {
    ComponentInvariants(w);
    app__assistant_open_ensures(w.assistant, app__conversation_ConversationActor.ConversationUser);
    AfterInteractionInvariant(app__assistant_open(w.assistant, app__conversation_ConversationActor.ConversationUser), w.browser.editingAddress, false, w);
  }
}

lemma closeGrace_ensures(w: Workspace, by_: WorkspaceActor)
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> alwaysDeviceRules(closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> alwaysBrowserRules(closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> alwaysAssistantRules(closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> alwaysExecutionRules(closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> alwaysCommitmentRules(closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> alwaysCommitmentRegistryIsCanonical(closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> alwaysCommitmentAssociation(closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> alwaysCommitmentUsesCanonicalIdentity(closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> alwaysCommitmentReviewUsesCurrentContext(closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> alwaysPausedCommitmentCannotSubmit(closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> alwaysOneTask(closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> alwaysPausedTogether(closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> alwaysCurrentBeforeAction(closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> alwaysRecordingHasPermission(closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> alwaysOperationHasVisibleTask(closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> alwaysEvidenceVersionsAreNonnegative(closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> alwaysWakeRules(closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> alwaysActiveWakePausesWebsiteWork(closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> alwaysPreferencesRules(closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> alwaysTheStepLineCountsWithinThePlan(closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> stepInterruptionsKeepTask(w, "closeGrace", closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> stepWakeNeverDispatchesWebsite(w, "closeGrace", closeGrace(w, by_), []))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> stepFollowingHerPageSendsNothing(w, "closeGrace", closeGrace(w, by_), []))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> stepEffectsRequireCurrentContext(w, closeGrace(w, by_), []))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> stepCommitmentSwitchRetainsRecords(w, "closeGrace", closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "closeGrace", closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> stepRestoringKeepsEveryRecord(w, "closeGrace", closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "closeGrace", closeGrace(w, by_)))
  ensures (inv(w) ==> canCloseGrace(w, by_) ==> stepAHeldTaskDoesNotAdvance(w, "closeGrace", closeGrace(w, by_)))
{
  if inv(w) && canCloseGrace(w, by_) {
    ComponentInvariants(w);
    QuietComponents(w);
    app__assistant_close_ensures(w.assistant, app__conversation_ConversationActor.ConversationUser);
    app__wake_cancel_ensures(w.wake, app__wake_WakeActor.WakeUser);
  }
}

lemma talk_ensures(w: Workspace, by_: WorkspaceActor)
  ensures (inv(w) ==> canTalk(w, by_) ==> alwaysDeviceRules(talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> alwaysBrowserRules(talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> alwaysAssistantRules(talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> alwaysExecutionRules(talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> alwaysCommitmentRules(talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> alwaysCommitmentRegistryIsCanonical(talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> alwaysCommitmentAssociation(talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> alwaysCommitmentUsesCanonicalIdentity(talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> alwaysCommitmentReviewUsesCurrentContext(talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> alwaysPausedCommitmentCannotSubmit(talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> alwaysOneTask(talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> alwaysPausedTogether(talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> alwaysCurrentBeforeAction(talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> alwaysRecordingHasPermission(talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> alwaysOperationHasVisibleTask(talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> alwaysEvidenceVersionsAreNonnegative(talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> alwaysWakeRules(talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> alwaysActiveWakePausesWebsiteWork(talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> alwaysPreferencesRules(talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> alwaysTheStepLineCountsWithinThePlan(talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> stepInterruptionsKeepTask(w, "talk", talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> stepWakeNeverDispatchesWebsite(w, "talk", talk(w, by_), []))
  ensures (inv(w) ==> canTalk(w, by_) ==> stepFollowingHerPageSendsNothing(w, "talk", talk(w, by_), []))
  ensures (inv(w) ==> canTalk(w, by_) ==> stepEffectsRequireCurrentContext(w, talk(w, by_), []))
  ensures (inv(w) ==> canTalk(w, by_) ==> stepCommitmentSwitchRetainsRecords(w, "talk", talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "talk", talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> stepRestoringKeepsEveryRecord(w, "talk", talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "talk", talk(w, by_)))
  ensures (inv(w) ==> canTalk(w, by_) ==> stepAHeldTaskDoesNotAdvance(w, "talk", talk(w, by_)))
{
  if inv(w) && canTalk(w, by_) {
    ComponentInvariants(w);
    app__assistant_talk_ensures(w.assistant, app__conversation_ConversationActor.ConversationUser);
    AfterInteractionInvariant(app__assistant_talk(w.assistant, app__conversation_ConversationActor.ConversationUser), w.assistant.keyboard != app__assistant_KeyboardOwner.NoKeyboard || w.browser.editingAddress, false, w);
  }
}

lemma purgePrivate_ensures(w: Workspace, token: int, messageIndex: int, purgeDraft: bool, by_: WorkspaceActor)
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> alwaysDeviceRules(purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> alwaysBrowserRules(purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> alwaysAssistantRules(purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> alwaysExecutionRules(purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> alwaysCommitmentRules(purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> alwaysCommitmentRegistryIsCanonical(purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> alwaysCommitmentAssociation(purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> alwaysCommitmentUsesCanonicalIdentity(purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> alwaysCommitmentReviewUsesCurrentContext(purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> alwaysPausedCommitmentCannotSubmit(purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> alwaysOneTask(purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> alwaysPausedTogether(purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> alwaysCurrentBeforeAction(purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> alwaysRecordingHasPermission(purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> alwaysOperationHasVisibleTask(purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> alwaysEvidenceVersionsAreNonnegative(purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> alwaysWakeRules(purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> alwaysActiveWakePausesWebsiteWork(purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> alwaysPreferencesRules(purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> alwaysTheStepLineCountsWithinThePlan(purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> stepInterruptionsKeepTask(w, "purgePrivate", purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> stepWakeNeverDispatchesWebsite(w, "purgePrivate", purgePrivate(w, token, messageIndex, purgeDraft, by_), []))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> stepFollowingHerPageSendsNothing(w, "purgePrivate", purgePrivate(w, token, messageIndex, purgeDraft, by_), []))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> stepEffectsRequireCurrentContext(w, purgePrivate(w, token, messageIndex, purgeDraft, by_), []))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> stepCommitmentSwitchRetainsRecords(w, "purgePrivate", purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "purgePrivate", purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> stepRestoringKeepsEveryRecord(w, "purgePrivate", purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "purgePrivate", purgePrivate(w, token, messageIndex, purgeDraft, by_)))
  ensures (inv(w) ==> canPurgePrivate(w, token, messageIndex, purgeDraft, by_) ==> stepAHeldTaskDoesNotAdvance(w, "purgePrivate", purgePrivate(w, token, messageIndex, purgeDraft, by_)))
{
  if inv(w) && canPurgePrivate(w, token, messageIndex, purgeDraft, by_) {
    ComponentInvariants(w);
    QuietComponents(w);
    app__assistant_purgePrivate_ensures(w.assistant, token, messageIndex, purgeDraft, app__conversation_ConversationActor.ConversationRuntime);
    app__wake_cancel_ensures(w.wake, app__wake_WakeActor.WakeHost);
  }
}

lemma moveOn_ensures(w: Workspace, token: int, by_: WorkspaceActor)
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> alwaysDeviceRules(moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> alwaysBrowserRules(moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> alwaysAssistantRules(moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> alwaysExecutionRules(moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> alwaysCommitmentRules(moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> alwaysCommitmentRegistryIsCanonical(moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> alwaysCommitmentAssociation(moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> alwaysCommitmentUsesCanonicalIdentity(moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> alwaysCommitmentReviewUsesCurrentContext(moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> alwaysPausedCommitmentCannotSubmit(moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> alwaysOneTask(moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> alwaysPausedTogether(moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> alwaysCurrentBeforeAction(moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> alwaysRecordingHasPermission(moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> alwaysOperationHasVisibleTask(moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> alwaysEvidenceVersionsAreNonnegative(moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> alwaysWakeRules(moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> alwaysActiveWakePausesWebsiteWork(moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> alwaysPreferencesRules(moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> alwaysTheStepLineCountsWithinThePlan(moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> stepInterruptionsKeepTask(w, "moveOn", moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> stepWakeNeverDispatchesWebsite(w, "moveOn", moveOn(w, token, by_), []))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> stepFollowingHerPageSendsNothing(w, "moveOn", moveOn(w, token, by_), []))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> stepEffectsRequireCurrentContext(w, moveOn(w, token, by_), []))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> stepCommitmentSwitchRetainsRecords(w, "moveOn", moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "moveOn", moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> stepRestoringKeepsEveryRecord(w, "moveOn", moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "moveOn", moveOn(w, token, by_)))
  ensures (inv(w) ==> canMoveOn(w, token, by_) ==> stepAHeldTaskDoesNotAdvance(w, "moveOn", moveOn(w, token, by_)))
{
  if inv(w) && canMoveOn(w, token, by_) {
    ComponentInvariants(w);
    app__conversation_moveOn_ensures(w.assistant.conversation, token, app__conversation_ConversationActor.ConversationRuntime);
  }
}

lemma WithDraftWithheldInvariant(privateTurn: PrivateTurn, w: Workspace)
  requires inv(w)
  ensures inv(withDraftWithheld(privateTurn, w))
{
  ComponentInvariants(w);
  if privateTurn.WithheldSpeech? && app__conversation_joinsRequest(w.assistant.conversation) {
    WordsWithheldInvariant(app__conversation_requestPieces(w.assistant.conversation), w);
  }
}

lemma submitPrivate_ensures(w: Workspace, privateTurn: PrivateTurn, privateReply: string, by_: WorkspaceActor)
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> alwaysDeviceRules(submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> alwaysBrowserRules(submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> alwaysAssistantRules(submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> alwaysExecutionRules(submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> alwaysCommitmentRules(submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> alwaysCommitmentRegistryIsCanonical(submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> alwaysCommitmentAssociation(submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> alwaysCommitmentUsesCanonicalIdentity(submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> alwaysCommitmentReviewUsesCurrentContext(submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> alwaysPausedCommitmentCannotSubmit(submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> alwaysOneTask(submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> alwaysPausedTogether(submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> alwaysCurrentBeforeAction(submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> alwaysRecordingHasPermission(submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> alwaysOperationHasVisibleTask(submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> alwaysEvidenceVersionsAreNonnegative(submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> alwaysWakeRules(submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> alwaysActiveWakePausesWebsiteWork(submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> alwaysPreferencesRules(submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> alwaysTheStepLineCountsWithinThePlan(submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> stepInterruptionsKeepTask(w, "submitPrivate", submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> stepWakeNeverDispatchesWebsite(w, "submitPrivate", submitPrivate(w, privateTurn, privateReply, by_), []))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> stepFollowingHerPageSendsNothing(w, "submitPrivate", submitPrivate(w, privateTurn, privateReply, by_), []))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> stepEffectsRequireCurrentContext(w, submitPrivate(w, privateTurn, privateReply, by_), []))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> stepCommitmentSwitchRetainsRecords(w, "submitPrivate", submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "submitPrivate", submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> stepRestoringKeepsEveryRecord(w, "submitPrivate", submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "submitPrivate", submitPrivate(w, privateTurn, privateReply, by_)))
  ensures (inv(w) ==> canSubmitPrivate(w, privateTurn, privateReply, by_) ==> stepAHeldTaskDoesNotAdvance(w, "submitPrivate", submitPrivate(w, privateTurn, privateReply, by_)))
{
  if inv(w) && canSubmitPrivate(w, privateTurn, privateReply, by_) {
    WithDraftWithheldInvariant(privateTurn, w);
    var covered := withDraftWithheld(privateTurn, w);
    var messages := w.assistant.conversation.messages;
    assert |covered.assistant.conversation.messages| == |messages|;
    assert forall i :: 0 <= i < |messages| ==> covered.assistant.conversation.messages[i].author == messages[i].author;
    assert app__conversation_joinsRequest(covered.assistant.conversation) == app__conversation_joinsRequest(w.assistant.conversation);
    interact_ensures(covered, privateInput(privateTurn), by_);
    var sent := submittedPrivately(privateTurn, by_, w);
    assert inv(sent);
    interact_ensures(sent, privateAnswer(privateReply, sent), WorkspaceActor.Host);
  }
}

lemma WordsWithheldInvariant(texts: seq<string>, w: Workspace)
  requires inv(w)
  ensures inv(wordsWithheld(texts, w))
{
  ComponentInvariants(w);
}

lemma answerPrivate_ensures(w: Workspace, token: int, privateReply: string, by_: WorkspaceActor)
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> alwaysDeviceRules(answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> alwaysBrowserRules(answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> alwaysAssistantRules(answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> alwaysExecutionRules(answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> alwaysCommitmentRules(answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> alwaysCommitmentRegistryIsCanonical(answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> alwaysCommitmentAssociation(answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> alwaysCommitmentUsesCanonicalIdentity(answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> alwaysCommitmentReviewUsesCurrentContext(answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> alwaysPausedCommitmentCannotSubmit(answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> alwaysOneTask(answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> alwaysPausedTogether(answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> alwaysCurrentBeforeAction(answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> alwaysRecordingHasPermission(answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> alwaysOperationHasVisibleTask(answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> alwaysEvidenceVersionsAreNonnegative(answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> alwaysWakeRules(answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> alwaysActiveWakePausesWebsiteWork(answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> alwaysPreferencesRules(answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> alwaysTheStepLineCountsWithinThePlan(answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> stepInterruptionsKeepTask(w, "answerPrivate", answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> stepWakeNeverDispatchesWebsite(w, "answerPrivate", answerPrivate(w, token, privateReply, by_), []))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> stepFollowingHerPageSendsNothing(w, "answerPrivate", answerPrivate(w, token, privateReply, by_), []))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> stepEffectsRequireCurrentContext(w, answerPrivate(w, token, privateReply, by_), []))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> stepCommitmentSwitchRetainsRecords(w, "answerPrivate", answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "answerPrivate", answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> stepRestoringKeepsEveryRecord(w, "answerPrivate", answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "answerPrivate", answerPrivate(w, token, privateReply, by_)))
  ensures (inv(w) ==> canAnswerPrivate(w, token, privateReply, by_) ==> stepAHeldTaskDoesNotAdvance(w, "answerPrivate", answerPrivate(w, token, privateReply, by_)))
{
  if inv(w) && canAnswerPrivate(w, token, privateReply, by_) {
    WordsWithheldInvariant(lastRequest(w), w);
    var withheld := wordsWithheld(lastRequest(w), w);
    interact_ensures(withheld, privateAnswer(privateReply, w), WorkspaceActor.Host);
  }
}

lemma lawASecretIsNeverRemovedInSilence_ensures(w: Workspace, token: int, privateReply: string, by_: WorkspaceActor)
  ensures (lawASecretIsNeverRemovedInSilence(w, token, privateReply, by_) == true)
{
  if canAnswerPrivate(w, token, privateReply, by_) {
    var removed := lastWords(w);
    var texts := lastRequest(w);
    assert texts[|texts| - 1] == removed;
    assert removed in texts;
    var withheld := wordsWithheld(texts, w).assistant.conversation.messages;
    var answer := app__conversation_Message(app__conversation_MessageAuthor.GraceMessage, privateReply);
    var after := answerPrivate(w, token, privateReply, by_).assistant.conversation;
    assert |withheld| == |w.assistant.conversation.messages|;
    assert after.messages == withheld + [answer];
    assert !after.turn.Thinking?;
    ProofLib.FoldLeftAppend((latest: string, message: app__conversation_Message) => (if message.author.GraceMessage? then message.text else latest), "", withheld, answer);
    assert app__conversation_latestGraceText(after) == privateReply;
    if removed != app__conversation_privateNotice && removed != privateReply {
      forall m | m in after.messages
        ensures m.text != removed
      {
        if m in withheld {
          var index :| 0 <= index < |withheld| && withheld[index] == m;
          assert w.assistant.conversation.messages[index].text != removed || m.text == app__conversation_privateNotice;
        }
      }
    }
  }
}

lemma cancelWake_ensures(w: Workspace, by_: WorkspaceActor)
  ensures (inv(w) ==> canCancelWake(w, by_) ==> alwaysDeviceRules(cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> alwaysBrowserRules(cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> alwaysAssistantRules(cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> alwaysExecutionRules(cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> alwaysCommitmentRules(cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> alwaysCommitmentRegistryIsCanonical(cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> alwaysCommitmentAssociation(cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> alwaysCommitmentUsesCanonicalIdentity(cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> alwaysCommitmentReviewUsesCurrentContext(cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> alwaysPausedCommitmentCannotSubmit(cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> alwaysOneTask(cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> alwaysPausedTogether(cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> alwaysCurrentBeforeAction(cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> alwaysRecordingHasPermission(cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> alwaysOperationHasVisibleTask(cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> alwaysEvidenceVersionsAreNonnegative(cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> alwaysWakeRules(cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> alwaysActiveWakePausesWebsiteWork(cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> alwaysPreferencesRules(cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> alwaysTheStepLineCountsWithinThePlan(cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> stepInterruptionsKeepTask(w, "cancelWake", cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> stepWakeNeverDispatchesWebsite(w, "cancelWake", cancelWake(w, by_), []))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> stepFollowingHerPageSendsNothing(w, "cancelWake", cancelWake(w, by_), []))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> stepEffectsRequireCurrentContext(w, cancelWake(w, by_), []))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> stepCommitmentSwitchRetainsRecords(w, "cancelWake", cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "cancelWake", cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> stepRestoringKeepsEveryRecord(w, "cancelWake", cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "cancelWake", cancelWake(w, by_)))
  ensures (inv(w) ==> canCancelWake(w, by_) ==> stepAHeldTaskDoesNotAdvance(w, "cancelWake", cancelWake(w, by_)))
{
  if inv(w) && canCancelWake(w, by_) {
    ComponentInvariants(w);
    InterruptedInvariant(w.device, w.browser, w);
  }
}

lemma changePreferences_ensures(w: Workspace, settings: app__preferences_DisplayPreferences, by_: WorkspaceActor)
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> alwaysDeviceRules(changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> alwaysBrowserRules(changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> alwaysAssistantRules(changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> alwaysExecutionRules(changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> alwaysCommitmentRules(changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> alwaysCommitmentRegistryIsCanonical(changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> alwaysCommitmentAssociation(changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> alwaysCommitmentUsesCanonicalIdentity(changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> alwaysCommitmentReviewUsesCurrentContext(changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> alwaysPausedCommitmentCannotSubmit(changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> alwaysOneTask(changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> alwaysPausedTogether(changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> alwaysCurrentBeforeAction(changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> alwaysRecordingHasPermission(changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> alwaysOperationHasVisibleTask(changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> alwaysEvidenceVersionsAreNonnegative(changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> alwaysWakeRules(changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> alwaysActiveWakePausesWebsiteWork(changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> alwaysPreferencesRules(changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> alwaysTheStepLineCountsWithinThePlan(changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> stepInterruptionsKeepTask(w, "changePreferences", changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> stepWakeNeverDispatchesWebsite(w, "changePreferences", changePreferences(w, settings, by_), []))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> stepFollowingHerPageSendsNothing(w, "changePreferences", changePreferences(w, settings, by_), []))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> stepEffectsRequireCurrentContext(w, changePreferences(w, settings, by_), []))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> stepCommitmentSwitchRetainsRecords(w, "changePreferences", changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "changePreferences", changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> stepRestoringKeepsEveryRecord(w, "changePreferences", changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "changePreferences", changePreferences(w, settings, by_)))
  ensures (inv(w) ==> canChangePreferences(w, settings, by_) ==> stepAHeldTaskDoesNotAdvance(w, "changePreferences", changePreferences(w, settings, by_)))
{
  if inv(w) && canChangePreferences(w, settings, by_) {
    ComponentInvariants(w);
    app__preferences_preview_ensures(w.preferences, settings, app__preferences_PreferenceActor.PreferenceUser);
    app__wake_cancel_ensures(w.wake, app__wake_WakeActor.WakeUser);
  }
}

lemma adjustPreferenceLevel_ensures(w: Workspace, levelStep: app__preferences_LevelStep, by_: WorkspaceActor)
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> alwaysDeviceRules(adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> alwaysBrowserRules(adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> alwaysAssistantRules(adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> alwaysExecutionRules(adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> alwaysCommitmentRules(adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> alwaysCommitmentRegistryIsCanonical(adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> alwaysCommitmentAssociation(adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> alwaysCommitmentUsesCanonicalIdentity(adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> alwaysCommitmentReviewUsesCurrentContext(adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> alwaysPausedCommitmentCannotSubmit(adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> alwaysOneTask(adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> alwaysPausedTogether(adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> alwaysCurrentBeforeAction(adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> alwaysRecordingHasPermission(adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> alwaysOperationHasVisibleTask(adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> alwaysEvidenceVersionsAreNonnegative(adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> alwaysWakeRules(adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> alwaysActiveWakePausesWebsiteWork(adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> alwaysPreferencesRules(adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> alwaysTheStepLineCountsWithinThePlan(adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> stepInterruptionsKeepTask(w, "adjustPreferenceLevel", adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> stepWakeNeverDispatchesWebsite(w, "adjustPreferenceLevel", adjustPreferenceLevel(w, levelStep, by_), []))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> stepFollowingHerPageSendsNothing(w, "adjustPreferenceLevel", adjustPreferenceLevel(w, levelStep, by_), []))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> stepEffectsRequireCurrentContext(w, adjustPreferenceLevel(w, levelStep, by_), []))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> stepCommitmentSwitchRetainsRecords(w, "adjustPreferenceLevel", adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "adjustPreferenceLevel", adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> stepRestoringKeepsEveryRecord(w, "adjustPreferenceLevel", adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "adjustPreferenceLevel", adjustPreferenceLevel(w, levelStep, by_)))
  ensures (inv(w) ==> canAdjustPreferenceLevel(w, levelStep, by_) ==> stepAHeldTaskDoesNotAdvance(w, "adjustPreferenceLevel", adjustPreferenceLevel(w, levelStep, by_)))
{
  changePreferences_ensures(w, app__preferences_adjustedLevel(w.preferences.session, levelStep), by_);
}

lemma savePreferences_ensures(w: Workspace, by_: WorkspaceActor)
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> alwaysDeviceRules(savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> alwaysBrowserRules(savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> alwaysAssistantRules(savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> alwaysExecutionRules(savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> alwaysCommitmentRules(savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> alwaysCommitmentRegistryIsCanonical(savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> alwaysCommitmentAssociation(savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> alwaysCommitmentUsesCanonicalIdentity(savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> alwaysCommitmentReviewUsesCurrentContext(savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> alwaysPausedCommitmentCannotSubmit(savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> alwaysOneTask(savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> alwaysPausedTogether(savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> alwaysCurrentBeforeAction(savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> alwaysRecordingHasPermission(savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> alwaysOperationHasVisibleTask(savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> alwaysEvidenceVersionsAreNonnegative(savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> alwaysWakeRules(savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> alwaysActiveWakePausesWebsiteWork(savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> alwaysPreferencesRules(savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> alwaysTheStepLineCountsWithinThePlan(savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> stepInterruptionsKeepTask(w, "savePreferences", savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> stepWakeNeverDispatchesWebsite(w, "savePreferences", savePreferences(w, by_), []))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> stepFollowingHerPageSendsNothing(w, "savePreferences", savePreferences(w, by_), []))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> stepEffectsRequireCurrentContext(w, savePreferences(w, by_), []))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> stepCommitmentSwitchRetainsRecords(w, "savePreferences", savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "savePreferences", savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> stepRestoringKeepsEveryRecord(w, "savePreferences", savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "savePreferences", savePreferences(w, by_)))
  ensures (inv(w) ==> canSavePreferences(w, by_) ==> stepAHeldTaskDoesNotAdvance(w, "savePreferences", savePreferences(w, by_)))
{
  if inv(w) && canSavePreferences(w, by_) {
    ComponentInvariants(w);
    app__preferences_save_ensures(w.preferences, app__preferences_PreferenceActor.PreferenceUser);
  }
}

lemma preferencesSaved_ensures(w: Workspace, saveToken: int, succeeded: bool, by_: WorkspaceActor)
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> alwaysDeviceRules(preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> alwaysBrowserRules(preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> alwaysAssistantRules(preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> alwaysExecutionRules(preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> alwaysCommitmentRules(preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> alwaysCommitmentRegistryIsCanonical(preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> alwaysCommitmentAssociation(preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> alwaysCommitmentUsesCanonicalIdentity(preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> alwaysCommitmentReviewUsesCurrentContext(preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> alwaysPausedCommitmentCannotSubmit(preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> alwaysOneTask(preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> alwaysPausedTogether(preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> alwaysCurrentBeforeAction(preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> alwaysRecordingHasPermission(preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> alwaysOperationHasVisibleTask(preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> alwaysEvidenceVersionsAreNonnegative(preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> alwaysWakeRules(preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> alwaysActiveWakePausesWebsiteWork(preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> alwaysPreferencesRules(preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> alwaysTheStepLineCountsWithinThePlan(preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> stepInterruptionsKeepTask(w, "preferencesSaved", preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> stepWakeNeverDispatchesWebsite(w, "preferencesSaved", preferencesSaved(w, saveToken, succeeded, by_), []))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> stepFollowingHerPageSendsNothing(w, "preferencesSaved", preferencesSaved(w, saveToken, succeeded, by_), []))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> stepEffectsRequireCurrentContext(w, preferencesSaved(w, saveToken, succeeded, by_), []))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> stepCommitmentSwitchRetainsRecords(w, "preferencesSaved", preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "preferencesSaved", preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> stepRestoringKeepsEveryRecord(w, "preferencesSaved", preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "preferencesSaved", preferencesSaved(w, saveToken, succeeded, by_)))
  ensures (inv(w) ==> canPreferencesSaved(w, saveToken, by_) ==> stepAHeldTaskDoesNotAdvance(w, "preferencesSaved", preferencesSaved(w, saveToken, succeeded, by_)))
{
  if inv(w) && canPreferencesSaved(w, saveToken, by_) {
    ComponentInvariants(w);
    if succeeded { app__preferences_saved_ensures(w.preferences, saveToken, app__preferences_PreferenceActor.PreferenceStore); }
    else { app__preferences_saveFailed_ensures(w.preferences, saveToken, app__preferences_PreferenceActor.PreferenceStore); }
  }
}

lemma preferencesRead_ensures(w: Workspace, settings: app__preferences_DisplayPreferences, by_: WorkspaceActor)
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> alwaysDeviceRules(preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> alwaysBrowserRules(preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> alwaysAssistantRules(preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> alwaysExecutionRules(preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> alwaysCommitmentRules(preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> alwaysCommitmentRegistryIsCanonical(preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> alwaysCommitmentAssociation(preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> alwaysCommitmentUsesCanonicalIdentity(preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> alwaysCommitmentReviewUsesCurrentContext(preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> alwaysPausedCommitmentCannotSubmit(preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> alwaysOneTask(preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> alwaysPausedTogether(preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> alwaysCurrentBeforeAction(preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> alwaysRecordingHasPermission(preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> alwaysOperationHasVisibleTask(preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> alwaysEvidenceVersionsAreNonnegative(preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> alwaysWakeRules(preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> alwaysActiveWakePausesWebsiteWork(preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> alwaysPreferencesRules(preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> alwaysTheStepLineCountsWithinThePlan(preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> stepInterruptionsKeepTask(w, "preferencesRead", preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> stepWakeNeverDispatchesWebsite(w, "preferencesRead", preferencesRead(w, settings, by_), []))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> stepFollowingHerPageSendsNothing(w, "preferencesRead", preferencesRead(w, settings, by_), []))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> stepEffectsRequireCurrentContext(w, preferencesRead(w, settings, by_), []))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> stepCommitmentSwitchRetainsRecords(w, "preferencesRead", preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "preferencesRead", preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> stepRestoringKeepsEveryRecord(w, "preferencesRead", preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "preferencesRead", preferencesRead(w, settings, by_)))
  ensures (inv(w) ==> canPreferencesRead(w, settings, by_) ==> stepAHeldTaskDoesNotAdvance(w, "preferencesRead", preferencesRead(w, settings, by_)))
{
  if inv(w) && canPreferencesRead(w, settings, by_) {
    ComponentInvariants(w);
    app__preferences_readStored_ensures(w.preferences, settings, app__preferences_PreferenceActor.PreferenceStore);
    app__wake_cancel_ensures(w.wake, app__wake_WakeActor.WakeHost);
  }
}

lemma wakeNoSpeech_ensures(w: Workspace, timer: app__wake_WakeTimer, by_: WorkspaceActor)
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> alwaysDeviceRules(wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> alwaysBrowserRules(wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> alwaysAssistantRules(wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> alwaysExecutionRules(wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> alwaysCommitmentRules(wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> alwaysCommitmentRegistryIsCanonical(wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> alwaysCommitmentAssociation(wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> alwaysCommitmentUsesCanonicalIdentity(wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> alwaysCommitmentReviewUsesCurrentContext(wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> alwaysPausedCommitmentCannotSubmit(wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> alwaysOneTask(wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> alwaysPausedTogether(wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> alwaysCurrentBeforeAction(wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> alwaysRecordingHasPermission(wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> alwaysOperationHasVisibleTask(wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> alwaysEvidenceVersionsAreNonnegative(wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> alwaysWakeRules(wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> alwaysActiveWakePausesWebsiteWork(wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> alwaysPreferencesRules(wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> alwaysTheStepLineCountsWithinThePlan(wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> stepInterruptionsKeepTask(w, "wakeNoSpeech", wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> stepWakeNeverDispatchesWebsite(w, "wakeNoSpeech", wakeNoSpeech(w, timer, by_).state, wakeNoSpeech(w, timer, by_).out))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> stepFollowingHerPageSendsNothing(w, "wakeNoSpeech", wakeNoSpeech(w, timer, by_).state, wakeNoSpeech(w, timer, by_).out))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> stepEffectsRequireCurrentContext(w, wakeNoSpeech(w, timer, by_).state, wakeNoSpeech(w, timer, by_).out))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> stepCommitmentSwitchRetainsRecords(w, "wakeNoSpeech", wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "wakeNoSpeech", wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> stepRestoringKeepsEveryRecord(w, "wakeNoSpeech", wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "wakeNoSpeech", wakeNoSpeech(w, timer, by_).state))
  ensures (inv(w) ==> canWakeNoSpeech(w, timer, by_) ==> stepAHeldTaskDoesNotAdvance(w, "wakeNoSpeech", wakeNoSpeech(w, timer, by_).state))
{
  if inv(w) && canWakeNoSpeech(w, timer, by_) {
    ComponentInvariants(w);
    app__wake_noSpeech_ensures(w.wake, timer, app__wake_WakeActor.WakeHost);
    app__conversation_wakeSilence_ensures(w.assistant.conversation, timer.conversationVersion, app__conversation_ConversationActor.ConversationRuntime);
  }
}

lemma wakeReturn_ensures(w: Workspace, timer: app__wake_WakeTimer, by_: WorkspaceActor)
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> alwaysDeviceRules(wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> alwaysBrowserRules(wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> alwaysAssistantRules(wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> alwaysExecutionRules(wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> alwaysCommitmentRules(wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> alwaysCommitmentRegistryIsCanonical(wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> alwaysCommitmentAssociation(wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> alwaysCommitmentUsesCanonicalIdentity(wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> alwaysCommitmentReviewUsesCurrentContext(wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> alwaysPausedCommitmentCannotSubmit(wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> alwaysOneTask(wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> alwaysPausedTogether(wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> alwaysCurrentBeforeAction(wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> alwaysRecordingHasPermission(wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> alwaysOperationHasVisibleTask(wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> alwaysEvidenceVersionsAreNonnegative(wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> alwaysWakeRules(wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> alwaysActiveWakePausesWebsiteWork(wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> alwaysPreferencesRules(wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> alwaysTheStepLineCountsWithinThePlan(wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> stepInterruptionsKeepTask(w, "wakeReturn", wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> stepWakeNeverDispatchesWebsite(w, "wakeReturn", wakeReturn(w, timer, by_), []))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> stepFollowingHerPageSendsNothing(w, "wakeReturn", wakeReturn(w, timer, by_), []))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> stepEffectsRequireCurrentContext(w, wakeReturn(w, timer, by_), []))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> stepCommitmentSwitchRetainsRecords(w, "wakeReturn", wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "wakeReturn", wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> stepRestoringKeepsEveryRecord(w, "wakeReturn", wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "wakeReturn", wakeReturn(w, timer, by_)))
  ensures (inv(w) ==> canWakeReturn(w, timer, by_) ==> stepAHeldTaskDoesNotAdvance(w, "wakeReturn", wakeReturn(w, timer, by_)))
{
  if inv(w) && canWakeReturn(w, timer, by_) {
    ComponentInvariants(w);
    app__wake_returnAfterSilence_ensures(w.wake, timer, app__wake_WakeActor.WakeHost);
    if w.wake.prior.WasClosed? {
      QuietComponents(w);
      app__assistant_close_ensures(w.assistant, app__conversation_ConversationActor.ConversationUser);
    } else {
      app__assistant_resize_ensures(w.assistant, w.wake.prior.WasExpanded?, app__conversation_ConversationActor.ConversationUser);
    }
  }
}

lemma stop_ensures(w: Workspace, by_: WorkspaceActor)
  ensures (inv(w) ==> canStop(w, by_) ==> alwaysDeviceRules(stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> alwaysBrowserRules(stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> alwaysAssistantRules(stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> alwaysExecutionRules(stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> alwaysCommitmentRules(stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> alwaysCommitmentRegistryIsCanonical(stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> alwaysCommitmentAssociation(stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> alwaysCommitmentUsesCanonicalIdentity(stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> alwaysCommitmentReviewUsesCurrentContext(stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> alwaysPausedCommitmentCannotSubmit(stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> alwaysOneTask(stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> alwaysPausedTogether(stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> alwaysCurrentBeforeAction(stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> alwaysRecordingHasPermission(stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> alwaysOperationHasVisibleTask(stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> alwaysEvidenceVersionsAreNonnegative(stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> alwaysWakeRules(stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> alwaysActiveWakePausesWebsiteWork(stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> alwaysPreferencesRules(stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> alwaysTheStepLineCountsWithinThePlan(stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> stepInterruptionsKeepTask(w, "stop", stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> stepWakeNeverDispatchesWebsite(w, "stop", stop(w, by_), []))
  ensures (inv(w) ==> canStop(w, by_) ==> stepFollowingHerPageSendsNothing(w, "stop", stop(w, by_), []))
  ensures (inv(w) ==> canStop(w, by_) ==> stepEffectsRequireCurrentContext(w, stop(w, by_), []))
  ensures (inv(w) ==> canStop(w, by_) ==> stepCommitmentSwitchRetainsRecords(w, "stop", stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "stop", stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> stepRestoringKeepsEveryRecord(w, "stop", stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "stop", stop(w, by_)))
  ensures (inv(w) ==> canStop(w, by_) ==> stepAHeldTaskDoesNotAdvance(w, "stop", stop(w, by_)))
{
  if inv(w) && canStop(w, by_) {
    ComponentInvariants(w);
    InterruptedInvariant(w.device, w.browser, w);
  }
}

lemma RegistryFilterView(w: Workspace)
  ensures alwaysCommitmentRegistryIsCanonical(w) == (forall p :: p in w.otherCommitments ==>
    !p.stage.Empty? && !p.live && !p.fresh_ && !p.readBack &&
    (w.commitment.stage.Empty? || p.key != w.commitment.key) &&
    |ProofLib.Filter((other: app__commitment_Commitment) => (other.key == p.key), w.otherCommitments)| == 1)
{
}

lemma RegistryDistinct(w: Workspace)
  requires alwaysCommitmentRegistryIsCanonical(w)
  ensures ProofLib.DistinctBy(w.otherCommitments, (p: app__commitment_Commitment) => p.key)
{
  RegistryFilterView(w);
  forall i, j | 0 <= i < |w.otherCommitments| && 0 <= j < |w.otherCommitments| && i != j
    ensures w.otherCommitments[i].key != w.otherCommitments[j].key
  {
    var p := w.otherCommitments[i];
    assert p in w.otherCommitments;
    assert |ProofLib.Filter((other: app__commitment_Commitment) => (other.key == p.key), w.otherCommitments)| == 1;
    if w.otherCommitments[j].key == p.key {
      ProofLib.FilterTwo((other: app__commitment_Commitment) => (other.key == p.key), w.otherCommitments, i, j);
    }
  }
}

lemma RegistryFromDistinct(w: Workspace)
  requires ProofLib.DistinctBy(w.otherCommitments, (p: app__commitment_Commitment) => p.key)
  requires forall p :: p in w.otherCommitments ==> (!p.stage.Empty? && !p.live && !p.fresh_ && !p.readBack &&
    (w.commitment.stage.Empty? || p.key != w.commitment.key))
  ensures alwaysCommitmentRegistryIsCanonical(w)
{
  RegistryFilterView(w);
  forall p | p in w.otherCommitments
    ensures |ProofLib.Filter((other: app__commitment_Commitment) => (other.key == p.key), w.otherCommitments)| == 1
  {
    var i :| 0 <= i < |w.otherCommitments| && w.otherCommitments[i] == p;
    ProofLib.FilterOne((other: app__commitment_Commitment) => (other.key == p.key), w.otherCommitments, i);
  }
}

lemma RegistryStoredMember(key: app__task_Subject, records: seq<app__commitment_Commitment>)
  ensures storedCommitment(key, records) == app__commitment_initial ||
    (storedCommitment(key, records) in records && storedCommitment(key, records).key == key)
  ensures (forall p :: p in records ==> p.key != key) ==> storedCommitment(key, records) == app__commitment_initial
  decreases |records|
{
  if |records| > 0 {
    var prefix := records[..|records|-1];
    var last := records[|records|-1];
    RegistryStoredMember(key, prefix);
    ProofLib.FoldLeftAppend((found: app__commitment_Commitment, record: app__commitment_Commitment) => (if (record.key == key) then record else found), app__commitment_initial, prefix, last);
    assert records == prefix + [last];
  }
}

lemma RegistryStoredExact(records: seq<app__commitment_Commitment>, p: app__commitment_Commitment)
  requires ProofLib.DistinctBy(records, (p: app__commitment_Commitment) => p.key)
  requires p in records
  ensures storedCommitment(p.key, records) == p
  decreases |records|
{
  var prefix := records[..|records|-1];
  var last := records[|records|-1];
  ProofLib.FoldLeftAppend((found: app__commitment_Commitment, record: app__commitment_Commitment) => (if (record.key == p.key) then record else found), app__commitment_initial, prefix, last);
  assert records == prefix + [last];
  if last.key == p.key {
    var i :| 0 <= i < |records| && records[i] == p;
    assert i == |records|-1;
  } else {
    RegistryStoredExact(prefix, p);
  }
}

lemma RegistryQuietCommitment(p: app__commitment_Commitment)
  requires app__commitment_validCommitment(p)
  ensures app__commitment_validCommitment(quietCommitment(p))
  ensures quietCommitment(p).key == p.key && quietCommitment(p).attempt == p.attempt &&
    quietCommitment(p).durable == p.durable && quietCommitment(p).result == p.result
  ensures !p.stage.Empty? ==> !quietCommitment(p).stage.Empty? && !quietCommitment(p).live && !quietCommitment(p).fresh_ && !quietCommitment(p).readBack
{
  assert app__commitment_inv(p);
  if app__commitment_canStop(p, app__task_TaskActor.Host) {
    app__commitment_stop_ensures(p, app__task_TaskActor.Host);
  } else if app__commitment_canInvalidate(p, app__task_TaskActor.Host) {
    app__commitment_invalidate_ensures(p, app__task_TaskActor.Host);
  }
}

lemma RegistryBind(w: Workspace, key: app__task_Subject, by_: WorkspaceActor)
  requires alwaysCommitmentRules(w) && alwaysCommitmentRegistryIsCanonical(w)
  requires app__task_validKey(key)
  ensures alwaysCommitmentRules(bindCommitment(w, key, by_))
  ensures alwaysCommitmentRegistryIsCanonical(bindCommitment(w, key, by_))
  ensures stepCommitmentSwitchRetainsRecords(w, "bindCommitment", bindCommitment(w, key, by_))
  ensures bindCommitment(w, key, by_).commitment.key == key && !bindCommitment(w, key, by_).commitment.stage.Empty?
{
  RegistryDistinct(w);
  RegistryFilterView(w);
  RegistryStoredMember(key, w.otherCommitments);
  RegistryQuietCommitment(w.commitment);
  var existing := if !w.commitment.stage.Empty? && w.commitment.key == key then w.commitment else storedCommitment(key, w.otherCommitments);
  if existing.stage.Empty? {
    app__commitment_initialHolds_ensures();
    app__commitment_bind_ensures(app__commitment_initial, key, app__task_TaskActor.Person);
  } else if app__commitment_canResume(existing, app__task_TaskActor.Person) {
    assert app__commitment_inv(existing);
    app__commitment_resume_ensures(existing, app__task_TaskActor.Person);
  }
  var after := bindCommitment(w, key, by_);
  var remaining := ProofLib.Filter((p: app__commitment_Commitment) => (p.key != key), w.otherCommitments);
  assert after.otherCommitments == (if !w.commitment.stage.Empty? && w.commitment.key != key then remaining + [quietCommitment(w.commitment)] else remaining);
  assert after.commitment.key == key && !after.commitment.stage.Empty?;
  ProofLib.FilterKeepsDistinctBy((p: app__commitment_Commitment) => (p.key != key), w.otherCommitments, (p: app__commitment_Commitment) => p.key);
  ProofLib.FilterSubset((p: app__commitment_Commitment) => (p.key != key), w.otherCommitments);
  forall p | p in remaining
    ensures p in w.otherCommitments && p.key != key
  { ProofLib.FilterMember((p: app__commitment_Commitment) => (p.key != key), w.otherCommitments, p); }
  if !w.commitment.stage.Empty? && w.commitment.key != key {
    ProofLib.DistinctByConcat(remaining, [quietCommitment(w.commitment)], (p: app__commitment_Commitment) => p.key);
  }
  RegistryFromDistinct(after);
  forall prior | prior in commitmentRecords(w)
    ensures exists record :: (record in commitmentRecords(after) && record.key == prior.key &&
      record.attempt == prior.attempt && record.durable == prior.durable && record.result == prior.result)
  {
    if prior.key == key {
      if prior in w.otherCommitments {
        RegistryStoredExact(w.otherCommitments, prior);
      }
      assert existing == prior;
      assert after.commitment in commitmentRecords(after);
    } else if prior in w.otherCommitments {
      ProofLib.FilterMember((p: app__commitment_Commitment) => (p.key != key), w.otherCommitments, prior);
      assert prior in commitmentRecords(after);
    } else {
      assert prior == w.commitment;
      assert quietCommitment(prior) in commitmentRecords(after);
    }
  }
}

lemma RegistrySave(w: Workspace, saveReport: SaveReport, by_: WorkspaceActor)
  requires alwaysCommitmentRules(w) && alwaysCommitmentRegistryIsCanonical(w)
  requires canSaveCommitment(w, saveReport, by_)
  ensures alwaysCommitmentRules(saveCommitment(w, saveReport, by_))
  ensures alwaysCommitmentRegistryIsCanonical(saveCommitment(w, saveReport, by_))
{
  RegistryDistinct(w);
  RegistryFilterView(w);
  var after := saveCommitment(w, saveReport, by_);
  if !w.commitment.stage.Empty? && saveReport.key == w.commitment.key {
    assert !w.commitment.stage.Empty?;
    app__commitment_saveOutcome_ensures(w.commitment, saveReport.revision, saveReport.succeeded, app__task_TaskActor.Store);
    RegistryQuietCommitment(app__commitment_saveOutcome(w.commitment, saveReport.revision, saveReport.succeeded, app__task_TaskActor.Store));
    assert after.commitment.key == w.commitment.key;
  } else {
    forall i | 0 <= i < |w.otherCommitments|
      ensures app__commitment_validCommitment(after.otherCommitments[i])
      ensures after.otherCommitments[i].key == w.otherCommitments[i].key
      ensures !after.otherCommitments[i].stage.Empty? && !after.otherCommitments[i].live &&
        !after.otherCommitments[i].fresh_ && !after.otherCommitments[i].readBack
    {
      var p := w.otherCommitments[i];
      assert p in w.otherCommitments;
      if p.key == saveReport.key {
        RegistryStoredExact(w.otherCommitments, p);
        assert app__commitment_canSaveOutcome(p, saveReport.revision, app__task_TaskActor.Store);
        app__commitment_saveOutcome_ensures(p, saveReport.revision, saveReport.succeeded, app__task_TaskActor.Store);
      }
    }
    assert ProofLib.DistinctBy(after.otherCommitments, (p: app__commitment_Commitment) => p.key);
  }
  RegistryFromDistinct(after);
}

lemma RegistryRestart(w: Workspace, lifecycle: Lifecycle, by_: WorkspaceActor)
  requires alwaysCommitmentRules(w) && alwaysCommitmentRegistryIsCanonical(w)
  ensures alwaysCommitmentRules(changeLifecycle(w, lifecycle, by_))
  ensures alwaysCommitmentRegistryIsCanonical(changeLifecycle(w, lifecycle, by_))
{
  RegistryDistinct(w);
  RegistryFilterView(w);
  var after := changeLifecycle(w, lifecycle, by_);
  if lifecycle.RestartDevice? {
    if app__commitment_canRestart(w.commitment, app__task_TaskActor.Store) {
      app__commitment_restart_ensures(w.commitment, app__task_TaskActor.Store);
    }
    forall i | 0 <= i < |w.otherCommitments|
      ensures app__commitment_validCommitment(after.otherCommitments[i])
      ensures after.otherCommitments[i].key == w.otherCommitments[i].key
      ensures !after.otherCommitments[i].stage.Empty? && !after.otherCommitments[i].live &&
        !after.otherCommitments[i].fresh_ && !after.otherCommitments[i].readBack
    {
      var p := w.otherCommitments[i];
      assert p in w.otherCommitments;
      app__commitment_restart_ensures(p, app__task_TaskActor.Store);
    }
    assert ProofLib.DistinctBy(after.otherCommitments, (p: app__commitment_Commitment) => p.key);
  } else {
    RegistryQuietCommitment(w.commitment);
  }
  RegistryFromDistinct(after);
}

lemma newConversation_ensures(w: Workspace, by_: WorkspaceActor)
  ensures (inv(w) ==> canNewConversation(w, by_) ==> alwaysDeviceRules(newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> alwaysBrowserRules(newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> alwaysAssistantRules(newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> alwaysExecutionRules(newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> alwaysCommitmentRules(newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> alwaysCommitmentRegistryIsCanonical(newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> alwaysCommitmentAssociation(newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> alwaysCommitmentUsesCanonicalIdentity(newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> alwaysCommitmentReviewUsesCurrentContext(newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> alwaysPausedCommitmentCannotSubmit(newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> alwaysOneTask(newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> alwaysPausedTogether(newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> alwaysCurrentBeforeAction(newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> alwaysRecordingHasPermission(newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> alwaysOperationHasVisibleTask(newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> alwaysEvidenceVersionsAreNonnegative(newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> alwaysWakeRules(newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> alwaysActiveWakePausesWebsiteWork(newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> alwaysPreferencesRules(newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> alwaysTheStepLineCountsWithinThePlan(newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> stepInterruptionsKeepTask(w, "newConversation", newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> stepWakeNeverDispatchesWebsite(w, "newConversation", newConversation(w, by_), []))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> stepFollowingHerPageSendsNothing(w, "newConversation", newConversation(w, by_), []))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> stepEffectsRequireCurrentContext(w, newConversation(w, by_), []))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> stepCommitmentSwitchRetainsRecords(w, "newConversation", newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "newConversation", newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> stepRestoringKeepsEveryRecord(w, "newConversation", newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "newConversation", newConversation(w, by_)))
  ensures (inv(w) ==> canNewConversation(w, by_) ==> stepAHeldTaskDoesNotAdvance(w, "newConversation", newConversation(w, by_)))
{
  if inv(w) && canNewConversation(w, by_) {
    ComponentInvariants(w);
    app__assistant_newConversation_ensures(w.assistant, app__conversation_ConversationActor.ConversationUser);
    app__wake_cancel_ensures(w.wake, app__wake_WakeActor.WakeUser);
  }
}

lemma requestReplacement_ensures(w: Workspace, requestedTask: string, requestedGoal: string, by_: WorkspaceActor)
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> alwaysDeviceRules(requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> alwaysBrowserRules(requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> alwaysAssistantRules(requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> alwaysExecutionRules(requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> alwaysCommitmentRules(requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> alwaysCommitmentRegistryIsCanonical(requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> alwaysCommitmentAssociation(requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> alwaysCommitmentUsesCanonicalIdentity(requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> alwaysCommitmentReviewUsesCurrentContext(requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> alwaysPausedCommitmentCannotSubmit(requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> alwaysOneTask(requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> alwaysPausedTogether(requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> alwaysCurrentBeforeAction(requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> alwaysRecordingHasPermission(requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> alwaysOperationHasVisibleTask(requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> alwaysEvidenceVersionsAreNonnegative(requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> alwaysWakeRules(requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> alwaysActiveWakePausesWebsiteWork(requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> alwaysPreferencesRules(requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> alwaysTheStepLineCountsWithinThePlan(requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> stepInterruptionsKeepTask(w, "requestReplacement", requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> stepWakeNeverDispatchesWebsite(w, "requestReplacement", requestReplacement(w, requestedTask, requestedGoal, by_), []))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> stepFollowingHerPageSendsNothing(w, "requestReplacement", requestReplacement(w, requestedTask, requestedGoal, by_), []))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> stepEffectsRequireCurrentContext(w, requestReplacement(w, requestedTask, requestedGoal, by_), []))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> stepCommitmentSwitchRetainsRecords(w, "requestReplacement", requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "requestReplacement", requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> stepRestoringKeepsEveryRecord(w, "requestReplacement", requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "requestReplacement", requestReplacement(w, requestedTask, requestedGoal, by_)))
  ensures (inv(w) ==> canRequestReplacement(w, requestedTask, requestedGoal, by_) ==> stepAHeldTaskDoesNotAdvance(w, "requestReplacement", requestReplacement(w, requestedTask, requestedGoal, by_)))
{
  if inv(w) && canRequestReplacement(w, requestedTask, requestedGoal, by_) {
    ComponentInvariants(w);
    QuietComponents(w);
    app__assistant_requestReplacement_ensures(w.assistant, requestedTask, requestedGoal, app__conversation_ConversationActor.ConversationUser);
    app__wake_cancel_ensures(w.wake, app__wake_WakeActor.WakeUser);
  }
}

lemma keepTask_ensures(w: Workspace, by_: WorkspaceActor)
  ensures (inv(w) ==> canKeepTask(w, by_) ==> alwaysDeviceRules(keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> alwaysBrowserRules(keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> alwaysAssistantRules(keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> alwaysExecutionRules(keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> alwaysCommitmentRules(keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> alwaysCommitmentRegistryIsCanonical(keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> alwaysCommitmentAssociation(keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> alwaysCommitmentUsesCanonicalIdentity(keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> alwaysCommitmentReviewUsesCurrentContext(keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> alwaysPausedCommitmentCannotSubmit(keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> alwaysOneTask(keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> alwaysPausedTogether(keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> alwaysCurrentBeforeAction(keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> alwaysRecordingHasPermission(keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> alwaysOperationHasVisibleTask(keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> alwaysEvidenceVersionsAreNonnegative(keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> alwaysWakeRules(keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> alwaysActiveWakePausesWebsiteWork(keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> alwaysPreferencesRules(keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> alwaysTheStepLineCountsWithinThePlan(keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> stepInterruptionsKeepTask(w, "keepTask", keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> stepWakeNeverDispatchesWebsite(w, "keepTask", keepTask(w, by_), []))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> stepFollowingHerPageSendsNothing(w, "keepTask", keepTask(w, by_), []))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> stepEffectsRequireCurrentContext(w, keepTask(w, by_), []))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> stepCommitmentSwitchRetainsRecords(w, "keepTask", keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "keepTask", keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> stepRestoringKeepsEveryRecord(w, "keepTask", keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "keepTask", keepTask(w, by_)))
  ensures (inv(w) ==> canKeepTask(w, by_) ==> stepAHeldTaskDoesNotAdvance(w, "keepTask", keepTask(w, by_)))
{
  if inv(w) && canKeepTask(w, by_) {
    ComponentInvariants(w);
    app__assistant_chooseReplacement_ensures(w.assistant, false, app__conversation_ConversationActor.ConversationUser);
    app__wake_cancel_ensures(w.wake, app__wake_WakeActor.WakeUser);
  }
}

lemma continueTask_ensures(w: Workspace, by_: WorkspaceActor)
  ensures (inv(w) ==> canContinueTask(w, by_) ==> alwaysDeviceRules(continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> alwaysBrowserRules(continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> alwaysAssistantRules(continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> alwaysExecutionRules(continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> alwaysCommitmentRules(continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> alwaysCommitmentRegistryIsCanonical(continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> alwaysCommitmentAssociation(continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> alwaysCommitmentUsesCanonicalIdentity(continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> alwaysCommitmentReviewUsesCurrentContext(continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> alwaysPausedCommitmentCannotSubmit(continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> alwaysOneTask(continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> alwaysPausedTogether(continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> alwaysCurrentBeforeAction(continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> alwaysRecordingHasPermission(continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> alwaysOperationHasVisibleTask(continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> alwaysEvidenceVersionsAreNonnegative(continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> alwaysWakeRules(continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> alwaysActiveWakePausesWebsiteWork(continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> alwaysPreferencesRules(continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> alwaysTheStepLineCountsWithinThePlan(continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> stepInterruptionsKeepTask(w, "continueTask", continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> stepWakeNeverDispatchesWebsite(w, "continueTask", continueTask(w, by_), []))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> stepFollowingHerPageSendsNothing(w, "continueTask", continueTask(w, by_), []))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> stepEffectsRequireCurrentContext(w, continueTask(w, by_), []))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> stepCommitmentSwitchRetainsRecords(w, "continueTask", continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "continueTask", continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> stepRestoringKeepsEveryRecord(w, "continueTask", continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "continueTask", continueTask(w, by_)))
  ensures (inv(w) ==> canContinueTask(w, by_) ==> stepAHeldTaskDoesNotAdvance(w, "continueTask", continueTask(w, by_)))
{
  if inv(w) && canContinueTask(w, by_) {
    ComponentInvariants(w);
    app__assistant_continueTask_ensures(w.assistant, app__conversation_ConversationActor.ConversationUser);
    app__execution_invalidate_ensures(w.execution, app__execution_ExecutionActor.BrowserBridge);
    if app__commitment_canInvalidate(w.commitment, app__task_TaskActor.Host) {
      app__commitment_invalidate_ensures(w.commitment, app__task_TaskActor.Host);
    }
    app__wake_cancel_ensures(w.wake, app__wake_WakeActor.WakeUser);
  }
}

lemma completeOrdinary_ensures(w: Workspace, completion: GoalCompletion, by_: WorkspaceActor)
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> alwaysDeviceRules(completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> alwaysBrowserRules(completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> alwaysAssistantRules(completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> alwaysExecutionRules(completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> alwaysCommitmentRules(completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> alwaysCommitmentRegistryIsCanonical(completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> alwaysCommitmentAssociation(completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> alwaysCommitmentUsesCanonicalIdentity(completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> alwaysCommitmentReviewUsesCurrentContext(completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> alwaysPausedCommitmentCannotSubmit(completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> alwaysOneTask(completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> alwaysPausedTogether(completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> alwaysCurrentBeforeAction(completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> alwaysRecordingHasPermission(completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> alwaysOperationHasVisibleTask(completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> alwaysEvidenceVersionsAreNonnegative(completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> alwaysWakeRules(completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> alwaysActiveWakePausesWebsiteWork(completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> alwaysPreferencesRules(completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> alwaysTheStepLineCountsWithinThePlan(completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> stepInterruptionsKeepTask(w, "completeOrdinary", completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> stepWakeNeverDispatchesWebsite(w, "completeOrdinary", completeOrdinary(w, completion, by_), []))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> stepFollowingHerPageSendsNothing(w, "completeOrdinary", completeOrdinary(w, completion, by_), []))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> stepEffectsRequireCurrentContext(w, completeOrdinary(w, completion, by_), []))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> stepCommitmentSwitchRetainsRecords(w, "completeOrdinary", completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "completeOrdinary", completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> stepRestoringKeepsEveryRecord(w, "completeOrdinary", completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "completeOrdinary", completeOrdinary(w, completion, by_)))
  ensures (inv(w) ==> canCompleteOrdinary(w, completion, by_) ==> stepAHeldTaskDoesNotAdvance(w, "completeOrdinary", completeOrdinary(w, completion, by_)))
{
  if inv(w) && canCompleteOrdinary(w, completion, by_) {
    ComponentInvariants(w);
    app__execution_retire_ensures(w.execution, app__execution_ExecutionActor.BrowserBridge);
    app__assistant_finishTask_ensures(w.assistant, completion.task, completion.taskVersion, app__assistant_TaskOutcome.Completed, completion.evidence, app__conversation_ConversationActor.ConversationRuntime);
  }
}

lemma confirmCommitment_ensures(w: Workspace, commitmentTokens: CommitmentTokens, hasCorrection: bool, by_: WorkspaceActor)
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> alwaysDeviceRules(confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> alwaysBrowserRules(confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> alwaysAssistantRules(confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> alwaysExecutionRules(confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> alwaysCommitmentRules(confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> alwaysCommitmentRegistryIsCanonical(confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> alwaysCommitmentAssociation(confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> alwaysCommitmentUsesCanonicalIdentity(confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> alwaysCommitmentReviewUsesCurrentContext(confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> alwaysPausedCommitmentCannotSubmit(confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> alwaysOneTask(confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> alwaysPausedTogether(confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> alwaysCurrentBeforeAction(confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> alwaysRecordingHasPermission(confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> alwaysOperationHasVisibleTask(confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> alwaysEvidenceVersionsAreNonnegative(confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> alwaysWakeRules(confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> alwaysActiveWakePausesWebsiteWork(confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> alwaysPreferencesRules(confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> alwaysTheStepLineCountsWithinThePlan(confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> stepInterruptionsKeepTask(w, "confirmCommitment", confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> stepWakeNeverDispatchesWebsite(w, "confirmCommitment", confirmCommitment(w, commitmentTokens, hasCorrection, by_), []))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> stepFollowingHerPageSendsNothing(w, "confirmCommitment", confirmCommitment(w, commitmentTokens, hasCorrection, by_), []))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> stepEffectsRequireCurrentContext(w, confirmCommitment(w, commitmentTokens, hasCorrection, by_), []))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> stepCommitmentSwitchRetainsRecords(w, "confirmCommitment", confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "confirmCommitment", confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> stepRestoringKeepsEveryRecord(w, "confirmCommitment", confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "confirmCommitment", confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
  ensures (inv(w) ==> canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) ==> stepAHeldTaskDoesNotAdvance(w, "confirmCommitment", confirmCommitment(w, commitmentTokens, hasCorrection, by_)))
{
  if inv(w) && canConfirmCommitment(w, commitmentTokens, hasCorrection, by_) {
    ComponentInvariants(w);
    app__commitment_confirmReadBack_ensures(w.commitment, commitmentTokens.revision, hasCorrection, app__task_TaskActor.Person);
    app__wake_cancel_ensures(w.wake, app__wake_WakeActor.WakeUser);
  }
}

lemma interact_ensures(w: Workspace, input: app__interaction_Interaction, by_: WorkspaceActor)
  ensures (inv(w) ==> canInteract(w, input, by_) ==> alwaysDeviceRules(interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> alwaysBrowserRules(interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> alwaysAssistantRules(interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> alwaysExecutionRules(interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> alwaysCommitmentRules(interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> alwaysCommitmentRegistryIsCanonical(interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> alwaysCommitmentAssociation(interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> alwaysCommitmentUsesCanonicalIdentity(interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> alwaysCommitmentReviewUsesCurrentContext(interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> alwaysPausedCommitmentCannotSubmit(interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> alwaysOneTask(interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> alwaysPausedTogether(interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> alwaysCurrentBeforeAction(interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> alwaysRecordingHasPermission(interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> alwaysOperationHasVisibleTask(interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> alwaysEvidenceVersionsAreNonnegative(interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> alwaysWakeRules(interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> alwaysActiveWakePausesWebsiteWork(interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> alwaysPreferencesRules(interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> alwaysTheStepLineCountsWithinThePlan(interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> stepInterruptionsKeepTask(w, "interact", interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> stepWakeNeverDispatchesWebsite(w, "interact", interact(w, input, by_), []))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> stepFollowingHerPageSendsNothing(w, "interact", interact(w, input, by_), []))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> stepEffectsRequireCurrentContext(w, interact(w, input, by_), []))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> stepCommitmentSwitchRetainsRecords(w, "interact", interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "interact", interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> stepRestoringKeepsEveryRecord(w, "interact", interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "interact", interact(w, input, by_)))
  ensures (inv(w) ==> canInteract(w, input, by_) ==> stepAHeldTaskDoesNotAdvance(w, "interact", interact(w, input, by_)))
{
  if inv(w) && canInteract(w, input, by_) {
    ComponentInvariants(w);
    var actor := if by_ == WorkspaceActor.Person then app__conversation_ConversationActor.ConversationUser else app__conversation_ConversationActor.ConversationRuntime;
    InteractionFrame(w.assistant, input, actor);
    AfterInteractionInvariant(app__interaction_interact(w.assistant, input, actor), app__interaction_changesGeometry(input), app__interaction_submitsContent(input), w);
  }
}

lemma bindCommitment_ensures(w: Workspace, key: app__task_Subject, by_: WorkspaceActor)
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> alwaysDeviceRules(bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> alwaysBrowserRules(bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> alwaysAssistantRules(bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> alwaysExecutionRules(bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> alwaysCommitmentRules(bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> alwaysCommitmentRegistryIsCanonical(bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> alwaysCommitmentAssociation(bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> alwaysCommitmentUsesCanonicalIdentity(bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> alwaysCommitmentReviewUsesCurrentContext(bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> alwaysPausedCommitmentCannotSubmit(bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> alwaysOneTask(bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> alwaysPausedTogether(bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> alwaysCurrentBeforeAction(bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> alwaysRecordingHasPermission(bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> alwaysOperationHasVisibleTask(bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> alwaysEvidenceVersionsAreNonnegative(bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> alwaysWakeRules(bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> alwaysActiveWakePausesWebsiteWork(bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> alwaysPreferencesRules(bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> alwaysTheStepLineCountsWithinThePlan(bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> stepInterruptionsKeepTask(w, "bindCommitment", bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> stepWakeNeverDispatchesWebsite(w, "bindCommitment", bindCommitment(w, key, by_), []))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> stepFollowingHerPageSendsNothing(w, "bindCommitment", bindCommitment(w, key, by_), []))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> stepEffectsRequireCurrentContext(w, bindCommitment(w, key, by_), []))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> stepCommitmentSwitchRetainsRecords(w, "bindCommitment", bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "bindCommitment", bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> stepRestoringKeepsEveryRecord(w, "bindCommitment", bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "bindCommitment", bindCommitment(w, key, by_)))
  ensures (inv(w) ==> canBindCommitment(w, key, by_) ==> stepAHeldTaskDoesNotAdvance(w, "bindCommitment", bindCommitment(w, key, by_)))
{
  if inv(w) && canBindCommitment(w, key, by_) {
    ComponentInvariants(w);
    RegistryBind(w, key, by_);
  }
}

lemma SaveCommitmentInvariant(w: Workspace, saveReport: SaveReport, by_: WorkspaceActor)
  requires inv(w)
  requires canSaveCommitment(w, saveReport, by_)
  ensures inv(saveCommitment(w, saveReport, by_))
{
  ComponentInvariants(w);
  RegistrySave(w, saveReport, by_);
  if !w.commitment.stage.Empty? && saveReport.key == w.commitment.key {
    var saved := app__commitment_saveOutcome(w.commitment, saveReport.revision, saveReport.succeeded, app__task_TaskActor.Store);
    app__commitment_saveOutcome_ensures(w.commitment, saveReport.revision, saveReport.succeeded, app__task_TaskActor.Store);
    if terminalCommitment(saved.result) && !app__commitment_outcomeNeedsSave(saved) &&
        w.commitmentTask == w.assistant.taskId && app__assistant_unfinished(w.assistant) && !w.assistant.activity.Paused? {
      app__execution_retire_ensures(w.execution, app__execution_ExecutionActor.BrowserBridge);
      app__assistant_finishTask_ensures(w.assistant, w.assistant.taskId, w.assistant.workVersion,
        if app__commitment_positiveOutcome(saved.result) then app__assistant_TaskOutcome.Completed else app__assistant_TaskOutcome.VerifiedFailure,
        saved.evidence, app__conversation_ConversationActor.ConversationRuntime);
    }
  }
}

lemma saveCommitment_ensures(w: Workspace, saveReport: SaveReport, by_: WorkspaceActor)
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> alwaysDeviceRules(saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> alwaysBrowserRules(saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> alwaysAssistantRules(saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> alwaysExecutionRules(saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> alwaysCommitmentRules(saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> alwaysCommitmentRegistryIsCanonical(saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> alwaysCommitmentAssociation(saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> alwaysCommitmentUsesCanonicalIdentity(saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> alwaysCommitmentReviewUsesCurrentContext(saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> alwaysPausedCommitmentCannotSubmit(saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> alwaysOneTask(saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> alwaysPausedTogether(saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> alwaysCurrentBeforeAction(saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> alwaysRecordingHasPermission(saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> alwaysOperationHasVisibleTask(saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> alwaysEvidenceVersionsAreNonnegative(saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> alwaysWakeRules(saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> alwaysActiveWakePausesWebsiteWork(saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> alwaysPreferencesRules(saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> alwaysTheStepLineCountsWithinThePlan(saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> stepInterruptionsKeepTask(w, "saveCommitment", saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> stepWakeNeverDispatchesWebsite(w, "saveCommitment", saveCommitment(w, saveReport, by_), []))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> stepFollowingHerPageSendsNothing(w, "saveCommitment", saveCommitment(w, saveReport, by_), []))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> stepEffectsRequireCurrentContext(w, saveCommitment(w, saveReport, by_), []))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> stepCommitmentSwitchRetainsRecords(w, "saveCommitment", saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "saveCommitment", saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> stepRestoringKeepsEveryRecord(w, "saveCommitment", saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "saveCommitment", saveCommitment(w, saveReport, by_)))
  ensures (inv(w) ==> canSaveCommitment(w, saveReport, by_) ==> stepAHeldTaskDoesNotAdvance(w, "saveCommitment", saveCommitment(w, saveReport, by_)))
{
  if inv(w) && canSaveCommitment(w, saveReport, by_) {
    SaveCommitmentInvariant(w, saveReport, by_);
  }
}

lemma AfterInteractionComponents(changed: app__assistant_Assistant, geometry: bool, content: bool, w: Workspace)
  requires inv(w)
  requires app__assistant_inv(changed)
  ensures alwaysBrowserRules(afterInteraction(changed, geometry, content, w))
  ensures alwaysExecutionRules(afterInteraction(changed, geometry, content, w))
  ensures alwaysCommitmentRules(afterInteraction(changed, geometry, content, w))
  ensures alwaysWakeRules(afterInteraction(changed, geometry, content, w))
  ensures alwaysAssistantRules(afterInteraction(changed, geometry, content, w))
{
  assert app__browser_inv(w.browser);
  assert app__execution_inv(w.execution);
  assert app__commitment_inv(w.commitment);
  assert app__wake_inv(w.wake);
  if geometry || content {
    if app__execution_canInvalidate(w.execution, app__execution_ExecutionActor.BrowserBridge) {
      app__execution_invalidate_ensures(w.execution, app__execution_ExecutionActor.BrowserBridge);
    }
    if app__commitment_canInvalidate(w.commitment, app__task_TaskActor.Host) {
      app__commitment_invalidate_ensures(w.commitment, app__task_TaskActor.Host);
    }
  }
  if geometry && w.browser.editingAddress && !changed.keyboard.WebsiteKeyboard? {
    app__browser_dismissAddress_ensures(w.browser);
  }
  var browser := if geometry && w.browser.editingAddress && !changed.keyboard.WebsiteKeyboard? then app__browser_dismissAddress(w.browser) else w.browser;
  if geometry { app__browser_pageChanged_ensures(browser); }
  app__wake_cancel_ensures(w.wake, app__wake_WakeActor.WakeHost);
  var after := afterInteraction(changed, geometry, content, w);
  assert app__assistant_inv(after.assistant);
}

lemma AfterInteractionInvariant(changed: app__assistant_Assistant, geometry: bool, content: bool, w: Workspace)
  requires inv(w)
  requires app__assistant_inv(changed)
  requires changed.taskId == w.assistant.taskId
  requires app__assistant_unfinished(changed) == app__assistant_unfinished(w.assistant)
  requires changed.activity.Paused? == w.assistant.activity.Paused?
  requires !(geometry || content) ==> changed.activity.DoingWork? == w.assistant.activity.DoingWork?
  requires changed.conversation.voice ==> w.device.readiness.Ready? && w.device.microphoneAllowed && app__shell_mayRequestReasoning(w.device) && app__assistant_isVisible(changed)
  requires w.device.observationAllowed ==> app__assistant_isVisible(changed)
  ensures inv(afterInteraction(changed, geometry, content, w))
{
  AfterInteractionComponents(changed, geometry, content, w);
}

lemma InteractionFrame(a: app__assistant_Assistant, input: app__interaction_Interaction, by_: app__conversation_ConversationActor)
  requires app__assistant_inv(a)
  requires app__interaction_canInteract(a, input, by_)
  ensures app__assistant_inv(app__interaction_interact(a, input, by_))
  ensures app__interaction_interact(a, input, by_).taskId == a.taskId
  ensures app__assistant_unfinished(app__interaction_interact(a, input, by_)) == app__assistant_unfinished(a)
  ensures app__interaction_interact(a, input, by_).activity.Paused? == a.activity.Paused?
  ensures !(app__interaction_changesGeometry(input) || app__interaction_submitsContent(input)) ==> app__interaction_interact(a, input, by_).activity.DoingWork? == a.activity.DoingWork?
  ensures app__interaction_interact(a, input, by_).conversation.voice ==> a.conversation.voice
  ensures app__assistant_isVisible(app__interaction_interact(a, input, by_)) == app__assistant_isVisible(a)
{
  app__interaction_lawInteractionPreservesAssistant_ensures(a, input, by_);
  match input {
    case UnusableSpeech(token, text, owner, audible) => assert a.conversation.voice;
    case _ => assert true;
  }
}

lemma begin_ensures(w: Workspace, taskRequest: TaskRequest, by_: WorkspaceActor)
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> alwaysDeviceRules(begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> alwaysBrowserRules(begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> alwaysAssistantRules(begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> alwaysExecutionRules(begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> alwaysCommitmentRules(begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> alwaysCommitmentRegistryIsCanonical(begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> alwaysCommitmentAssociation(begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> alwaysCommitmentUsesCanonicalIdentity(begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> alwaysCommitmentReviewUsesCurrentContext(begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> alwaysPausedCommitmentCannotSubmit(begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> alwaysOneTask(begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> alwaysPausedTogether(begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> alwaysCurrentBeforeAction(begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> alwaysRecordingHasPermission(begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> alwaysOperationHasVisibleTask(begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> alwaysEvidenceVersionsAreNonnegative(begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> alwaysWakeRules(begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> alwaysActiveWakePausesWebsiteWork(begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> alwaysPreferencesRules(begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> alwaysTheStepLineCountsWithinThePlan(begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> stepInterruptionsKeepTask(w, "begin", begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> stepWakeNeverDispatchesWebsite(w, "begin", begin(w, taskRequest, by_), []))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> stepFollowingHerPageSendsNothing(w, "begin", begin(w, taskRequest, by_), []))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> stepEffectsRequireCurrentContext(w, begin(w, taskRequest, by_), []))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> stepCommitmentSwitchRetainsRecords(w, "begin", begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "begin", begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> stepRestoringKeepsEveryRecord(w, "begin", begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "begin", begin(w, taskRequest, by_)))
  ensures (inv(w) ==> canBegin(w, taskRequest, by_) ==> stepAHeldTaskDoesNotAdvance(w, "begin", begin(w, taskRequest, by_)))
{
  if inv(w) && canBegin(w, taskRequest, by_) {
    ComponentInvariants(w);
    QuietComponents(w);
    app__browser_navigate_ensures(w.browser, taskRequest.origin);
    app__assistant_beginTask_ensures(w.assistant, taskRequest.task, taskRequest.goal, app__conversation_ConversationActor.ConversationUser);
    app__execution_start_ensures(w.execution, taskRequest.owner, taskRequest.task, taskRequest.origin, app__execution_ExecutionActor.User);
    app__wake_cancel_ensures(w.wake, app__wake_WakeActor.WakeUser);
  }
}

lemma beginOpening_ensures(w: Workspace, taskRequest: TaskRequest, by_: WorkspaceActor)
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> alwaysDeviceRules(beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> alwaysBrowserRules(beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> alwaysAssistantRules(beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> alwaysExecutionRules(beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> alwaysCommitmentRules(beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> alwaysCommitmentRegistryIsCanonical(beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> alwaysCommitmentAssociation(beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> alwaysCommitmentUsesCanonicalIdentity(beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> alwaysCommitmentReviewUsesCurrentContext(beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> alwaysPausedCommitmentCannotSubmit(beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> alwaysOneTask(beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> alwaysPausedTogether(beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> alwaysCurrentBeforeAction(beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> alwaysRecordingHasPermission(beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> alwaysOperationHasVisibleTask(beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> alwaysEvidenceVersionsAreNonnegative(beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> alwaysWakeRules(beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> alwaysActiveWakePausesWebsiteWork(beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> alwaysPreferencesRules(beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> alwaysTheStepLineCountsWithinThePlan(beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> stepInterruptionsKeepTask(w, "beginOpening", beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> stepWakeNeverDispatchesWebsite(w, "beginOpening", beginOpening(w, taskRequest, by_), []))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> stepFollowingHerPageSendsNothing(w, "beginOpening", beginOpening(w, taskRequest, by_), []))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> stepEffectsRequireCurrentContext(w, beginOpening(w, taskRequest, by_), []))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> stepCommitmentSwitchRetainsRecords(w, "beginOpening", beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "beginOpening", beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> stepRestoringKeepsEveryRecord(w, "beginOpening", beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "beginOpening", beginOpening(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOpening(w, taskRequest, by_) ==> stepAHeldTaskDoesNotAdvance(w, "beginOpening", beginOpening(w, taskRequest, by_)))
{
  if inv(w) && canBeginOpening(w, taskRequest, by_) {
    ComponentInvariants(w);
    QuietComponents(w);
    app__browser_navigate_ensures(w.browser, taskRequest.origin);
    app__assistant_beginTask_ensures(w.assistant, taskRequest.task, taskRequest.goal, app__conversation_ConversationActor.ConversationUser);
    app__execution_start_ensures(w.execution, taskRequest.owner, taskRequest.task, taskRequest.origin, app__execution_ExecutionActor.User);
    app__wake_cancel_ensures(w.wake, app__wake_WakeActor.WakeUser);
  }
}

lemma beginOnCurrentPage_ensures(w: Workspace, taskRequest: TaskRequest, by_: WorkspaceActor)
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> alwaysDeviceRules(beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> alwaysBrowserRules(beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> alwaysAssistantRules(beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> alwaysExecutionRules(beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> alwaysCommitmentRules(beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> alwaysCommitmentRegistryIsCanonical(beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> alwaysCommitmentAssociation(beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> alwaysCommitmentUsesCanonicalIdentity(beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> alwaysCommitmentReviewUsesCurrentContext(beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> alwaysPausedCommitmentCannotSubmit(beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> alwaysOneTask(beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> alwaysPausedTogether(beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> alwaysCurrentBeforeAction(beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> alwaysRecordingHasPermission(beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> alwaysOperationHasVisibleTask(beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> alwaysEvidenceVersionsAreNonnegative(beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> alwaysWakeRules(beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> alwaysActiveWakePausesWebsiteWork(beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> alwaysPreferencesRules(beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> alwaysTheStepLineCountsWithinThePlan(beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> stepInterruptionsKeepTask(w, "beginOnCurrentPage", beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> stepWakeNeverDispatchesWebsite(w, "beginOnCurrentPage", beginOnCurrentPage(w, taskRequest, by_), []))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> stepFollowingHerPageSendsNothing(w, "beginOnCurrentPage", beginOnCurrentPage(w, taskRequest, by_), []))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> stepEffectsRequireCurrentContext(w, beginOnCurrentPage(w, taskRequest, by_), []))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> stepCommitmentSwitchRetainsRecords(w, "beginOnCurrentPage", beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "beginOnCurrentPage", beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> stepRestoringKeepsEveryRecord(w, "beginOnCurrentPage", beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "beginOnCurrentPage", beginOnCurrentPage(w, taskRequest, by_)))
  ensures (inv(w) ==> canBeginOnCurrentPage(w, taskRequest, by_) ==> stepAHeldTaskDoesNotAdvance(w, "beginOnCurrentPage", beginOnCurrentPage(w, taskRequest, by_)))
{
  if inv(w) && canBeginOnCurrentPage(w, taskRequest, by_) {
    ComponentInvariants(w);
    QuietComponents(w);
    app__assistant_beginTask_ensures(w.assistant, taskRequest.task, taskRequest.goal, app__conversation_ConversationActor.ConversationUser);
    app__execution_start_ensures(w.execution, taskRequest.owner, taskRequest.task, taskRequest.origin, app__execution_ExecutionActor.User);
    app__wake_cancel_ensures(w.wake, app__wake_WakeActor.WakeUser);
  }
}

lemma replaceTask_ensures(w: Workspace, taskRequest: TaskRequest, by_: WorkspaceActor)
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> alwaysDeviceRules(replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> alwaysBrowserRules(replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> alwaysAssistantRules(replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> alwaysExecutionRules(replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> alwaysCommitmentRules(replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> alwaysCommitmentRegistryIsCanonical(replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> alwaysCommitmentAssociation(replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> alwaysCommitmentUsesCanonicalIdentity(replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> alwaysCommitmentReviewUsesCurrentContext(replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> alwaysPausedCommitmentCannotSubmit(replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> alwaysOneTask(replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> alwaysPausedTogether(replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> alwaysCurrentBeforeAction(replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> alwaysRecordingHasPermission(replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> alwaysOperationHasVisibleTask(replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> alwaysEvidenceVersionsAreNonnegative(replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> alwaysWakeRules(replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> alwaysActiveWakePausesWebsiteWork(replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> alwaysPreferencesRules(replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> alwaysTheStepLineCountsWithinThePlan(replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> stepInterruptionsKeepTask(w, "replaceTask", replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> stepWakeNeverDispatchesWebsite(w, "replaceTask", replaceTask(w, taskRequest, by_), []))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> stepFollowingHerPageSendsNothing(w, "replaceTask", replaceTask(w, taskRequest, by_), []))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> stepEffectsRequireCurrentContext(w, replaceTask(w, taskRequest, by_), []))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> stepCommitmentSwitchRetainsRecords(w, "replaceTask", replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "replaceTask", replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> stepRestoringKeepsEveryRecord(w, "replaceTask", replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "replaceTask", replaceTask(w, taskRequest, by_)))
  ensures (inv(w) ==> canReplaceTask(w, taskRequest, by_) ==> stepAHeldTaskDoesNotAdvance(w, "replaceTask", replaceTask(w, taskRequest, by_)))
{
  if inv(w) && canReplaceTask(w, taskRequest, by_) {
    ComponentInvariants(w);
    QuietComponents(w);
    app__browser_navigate_ensures(w.browser, taskRequest.origin);
    app__assistant_chooseReplacement_ensures(w.assistant, true, app__conversation_ConversationActor.ConversationUser);
    if hasNext(w.plan) {
      app__execution_start_ensures(w.execution, taskRequest.owner, taskRequest.task, taskRequest.origin, app__execution_ExecutionActor.User);
    } else {
      app__execution_retire_ensures(w.execution, app__execution_ExecutionActor.User);
      var retired := app__execution_retire(w.execution, app__execution_ExecutionActor.User);
      app__execution_start_ensures(retired, taskRequest.owner, taskRequest.task, taskRequest.origin, app__execution_ExecutionActor.User);
    }
    app__wake_cancel_ensures(w.wake, app__wake_WakeActor.WakeUser);
  }
}

lemma CloseBrowserInvariant(w: Workspace, by_: WorkspaceActor)
  requires inv(w)
  requires canCloseBrowser(w, by_)
  ensures inv(closeBrowser(w, by_))
{
  ComponentInvariants(w);
  app__browser_closeBrowser_ensures(w.browser);
  app__shell_openSurface_ensures(w.device, app__shell_Surface.Home);
  InterruptedInvariant(app__shell_openSurface(w.device, app__shell_Surface.Home), app__browser_closeBrowser(w.browser), w);
}

lemma CloseBrowserTransitionFacts(w: Workspace, by_: WorkspaceActor)
  requires inv(w)
  requires canCloseBrowser(w, by_)
  ensures stepInterruptionsKeepTask(w, "closeBrowser", closeBrowser(w, by_))
  ensures stepWakeNeverDispatchesWebsite(w, "closeBrowser", closeBrowser(w, by_), [])
  ensures stepFollowingHerPageSendsNothing(w, "closeBrowser", closeBrowser(w, by_), [])
  ensures stepEffectsRequireCurrentContext(w, closeBrowser(w, by_), [])
  ensures stepCommitmentSwitchRetainsRecords(w, "closeBrowser", closeBrowser(w, by_))
  ensures stepDepartureKeepsCommitmentAttempt(w, "closeBrowser", closeBrowser(w, by_))
  ensures stepRestoringKeepsEveryRecord(w, "closeBrowser", closeBrowser(w, by_))
  ensures stepAnotherSitesPageNeverMovesTheTask(w, "closeBrowser", closeBrowser(w, by_))
  ensures stepAHeldTaskDoesNotAdvance(w, "closeBrowser", closeBrowser(w, by_))
{
}

lemma closeBrowser_ensures(w: Workspace, by_: WorkspaceActor)
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> alwaysDeviceRules(closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> alwaysBrowserRules(closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> alwaysAssistantRules(closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> alwaysExecutionRules(closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> alwaysCommitmentRules(closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> alwaysCommitmentRegistryIsCanonical(closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> alwaysCommitmentAssociation(closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> alwaysCommitmentUsesCanonicalIdentity(closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> alwaysCommitmentReviewUsesCurrentContext(closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> alwaysPausedCommitmentCannotSubmit(closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> alwaysOneTask(closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> alwaysPausedTogether(closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> alwaysCurrentBeforeAction(closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> alwaysRecordingHasPermission(closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> alwaysOperationHasVisibleTask(closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> alwaysEvidenceVersionsAreNonnegative(closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> alwaysWakeRules(closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> alwaysActiveWakePausesWebsiteWork(closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> alwaysPreferencesRules(closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> alwaysTheStepLineCountsWithinThePlan(closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> stepInterruptionsKeepTask(w, "closeBrowser", closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> stepWakeNeverDispatchesWebsite(w, "closeBrowser", closeBrowser(w, by_), []))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> stepFollowingHerPageSendsNothing(w, "closeBrowser", closeBrowser(w, by_), []))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> stepEffectsRequireCurrentContext(w, closeBrowser(w, by_), []))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> stepCommitmentSwitchRetainsRecords(w, "closeBrowser", closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "closeBrowser", closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> stepRestoringKeepsEveryRecord(w, "closeBrowser", closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "closeBrowser", closeBrowser(w, by_)))
  ensures (inv(w) ==> canCloseBrowser(w, by_) ==> stepAHeldTaskDoesNotAdvance(w, "closeBrowser", closeBrowser(w, by_)))
{
  if inv(w) && canCloseBrowser(w, by_) {
    CloseBrowserInvariant(w, by_);
    CloseBrowserTransitionFacts(w, by_);
  }
}

lemma unexpectedPage_ensures(w: Workspace, unexpected: UnexpectedNavigation, by_: WorkspaceActor)
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> alwaysDeviceRules(unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> alwaysBrowserRules(unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> alwaysAssistantRules(unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> alwaysExecutionRules(unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> alwaysCommitmentRules(unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> alwaysCommitmentRegistryIsCanonical(unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> alwaysCommitmentAssociation(unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> alwaysCommitmentUsesCanonicalIdentity(unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> alwaysCommitmentReviewUsesCurrentContext(unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> alwaysPausedCommitmentCannotSubmit(unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> alwaysOneTask(unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> alwaysPausedTogether(unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> alwaysCurrentBeforeAction(unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> alwaysRecordingHasPermission(unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> alwaysOperationHasVisibleTask(unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> alwaysEvidenceVersionsAreNonnegative(unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> alwaysWakeRules(unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> alwaysActiveWakePausesWebsiteWork(unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> alwaysPreferencesRules(unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> alwaysTheStepLineCountsWithinThePlan(unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> stepInterruptionsKeepTask(w, "unexpectedPage", unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> stepWakeNeverDispatchesWebsite(w, "unexpectedPage", unexpectedPage(w, unexpected, by_), []))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> stepFollowingHerPageSendsNothing(w, "unexpectedPage", unexpectedPage(w, unexpected, by_), []))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> stepEffectsRequireCurrentContext(w, unexpectedPage(w, unexpected, by_), []))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> stepCommitmentSwitchRetainsRecords(w, "unexpectedPage", unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "unexpectedPage", unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> stepRestoringKeepsEveryRecord(w, "unexpectedPage", unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "unexpectedPage", unexpectedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnexpectedPage(w, unexpected, by_) ==> stepAHeldTaskDoesNotAdvance(w, "unexpectedPage", unexpectedPage(w, unexpected, by_)))
{
  if inv(w) && canUnexpectedPage(w, unexpected, by_) {
    ComponentInvariants(w);
    app__browser_pageMoved_ensures(w.browser, unexpected.destination);
    InterruptedInvariant(w.device, app__browser_pageMoved(w.browser, unexpected.destination), w);
  }
}

lemma unwatchedPage_ensures(w: Workspace, unexpected: UnexpectedNavigation, by_: WorkspaceActor)
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> alwaysDeviceRules(unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> alwaysBrowserRules(unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> alwaysAssistantRules(unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> alwaysExecutionRules(unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> alwaysCommitmentRules(unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> alwaysCommitmentRegistryIsCanonical(unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> alwaysCommitmentAssociation(unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> alwaysCommitmentUsesCanonicalIdentity(unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> alwaysCommitmentReviewUsesCurrentContext(unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> alwaysPausedCommitmentCannotSubmit(unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> alwaysOneTask(unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> alwaysPausedTogether(unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> alwaysCurrentBeforeAction(unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> alwaysRecordingHasPermission(unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> alwaysOperationHasVisibleTask(unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> alwaysEvidenceVersionsAreNonnegative(unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> alwaysWakeRules(unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> alwaysActiveWakePausesWebsiteWork(unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> alwaysPreferencesRules(unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> alwaysTheStepLineCountsWithinThePlan(unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> stepInterruptionsKeepTask(w, "unwatchedPage", unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> stepWakeNeverDispatchesWebsite(w, "unwatchedPage", unwatchedPage(w, unexpected, by_), []))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> stepFollowingHerPageSendsNothing(w, "unwatchedPage", unwatchedPage(w, unexpected, by_), []))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> stepEffectsRequireCurrentContext(w, unwatchedPage(w, unexpected, by_), []))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> stepCommitmentSwitchRetainsRecords(w, "unwatchedPage", unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "unwatchedPage", unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> stepRestoringKeepsEveryRecord(w, "unwatchedPage", unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "unwatchedPage", unwatchedPage(w, unexpected, by_)))
  ensures (inv(w) ==> canUnwatchedPage(w, unexpected, by_) ==> stepAHeldTaskDoesNotAdvance(w, "unwatchedPage", unwatchedPage(w, unexpected, by_)))
{
  if inv(w) && canUnwatchedPage(w, unexpected, by_) {
    ComponentInvariants(w);
    app__browser_tabMoved_ensures(w.browser, unexpected.id, unexpected.destination);
    app__browser_lawABackgroundTabMovingKeepsTheSelectedPage_ensures(w.browser, unexpected.id, unexpected.destination);
  }
}

lemma receiveLoad_ensures(w: Workspace, loadReport: LoadReport, by_: WorkspaceActor)
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> alwaysDeviceRules(receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> alwaysBrowserRules(receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> alwaysAssistantRules(receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> alwaysExecutionRules(receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> alwaysCommitmentRules(receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> alwaysCommitmentRegistryIsCanonical(receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> alwaysCommitmentAssociation(receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> alwaysCommitmentUsesCanonicalIdentity(receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> alwaysCommitmentReviewUsesCurrentContext(receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> alwaysPausedCommitmentCannotSubmit(receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> alwaysOneTask(receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> alwaysPausedTogether(receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> alwaysCurrentBeforeAction(receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> alwaysRecordingHasPermission(receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> alwaysOperationHasVisibleTask(receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> alwaysEvidenceVersionsAreNonnegative(receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> alwaysWakeRules(receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> alwaysActiveWakePausesWebsiteWork(receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> alwaysPreferencesRules(receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> alwaysTheStepLineCountsWithinThePlan(receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> stepInterruptionsKeepTask(w, "receiveLoad", receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> stepWakeNeverDispatchesWebsite(w, "receiveLoad", receiveLoad(w, loadReport, by_), []))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> stepFollowingHerPageSendsNothing(w, "receiveLoad", receiveLoad(w, loadReport, by_), []))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> stepEffectsRequireCurrentContext(w, receiveLoad(w, loadReport, by_), []))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> stepCommitmentSwitchRetainsRecords(w, "receiveLoad", receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "receiveLoad", receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> stepRestoringKeepsEveryRecord(w, "receiveLoad", receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "receiveLoad", receiveLoad(w, loadReport, by_)))
  ensures (inv(w) ==> canReceiveLoad(w, loadReport, by_) ==> stepAHeldTaskDoesNotAdvance(w, "receiveLoad", receiveLoad(w, loadReport, by_)))
{
if inv(w) && canReceiveLoad(w, loadReport, by_) {
  ComponentInvariants(w);
  app__browser_finishPageLoad_ensures(w.browser, loadReport.id, loadReport.version, loadReport.result, loadReport.secure, loadReport.endedAt);
  var browser := app__browser_finishPageLoad(w.browser, loadReport.id, loadReport.version, loadReport.result, loadReport.secure, loadReport.endedAt);
  if loadReport.id == w.browser.selected && ((loadReport.result != app__browser_Load.Loaded && app__assistant_unfinished(w.assistant)) || w.execution.phase == app__execution_OperationPhase.Observed || w.execution.phase == app__execution_OperationPhase.Queued || w.execution.phase == app__execution_OperationPhase.InFlight) {
    InterruptedInvariant(w.device, browser, w);
  } else if loadReport.id != w.browser.selected {
    BackgroundLoadKeepsSelected(w.browser, loadReport.id, loadReport.version, loadReport.result, loadReport.secure, loadReport.endedAt);
  }
}
}

lemma stayOnPage_ensures(w: Workspace, stayed: StayedLoad, by_: WorkspaceActor)
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> alwaysDeviceRules(stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> alwaysBrowserRules(stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> alwaysAssistantRules(stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> alwaysExecutionRules(stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> alwaysCommitmentRules(stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> alwaysCommitmentRegistryIsCanonical(stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> alwaysCommitmentAssociation(stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> alwaysCommitmentUsesCanonicalIdentity(stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> alwaysCommitmentReviewUsesCurrentContext(stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> alwaysPausedCommitmentCannotSubmit(stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> alwaysOneTask(stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> alwaysPausedTogether(stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> alwaysCurrentBeforeAction(stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> alwaysRecordingHasPermission(stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> alwaysOperationHasVisibleTask(stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> alwaysEvidenceVersionsAreNonnegative(stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> alwaysWakeRules(stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> alwaysActiveWakePausesWebsiteWork(stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> alwaysPreferencesRules(stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> alwaysTheStepLineCountsWithinThePlan(stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> stepInterruptionsKeepTask(w, "stayOnPage", stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> stepWakeNeverDispatchesWebsite(w, "stayOnPage", stayOnPage(w, stayed, by_), []))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> stepFollowingHerPageSendsNothing(w, "stayOnPage", stayOnPage(w, stayed, by_), []))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> stepEffectsRequireCurrentContext(w, stayOnPage(w, stayed, by_), []))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> stepCommitmentSwitchRetainsRecords(w, "stayOnPage", stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "stayOnPage", stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> stepRestoringKeepsEveryRecord(w, "stayOnPage", stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "stayOnPage", stayOnPage(w, stayed, by_)))
  ensures (inv(w) ==> canStayOnPage(w, stayed, by_) ==> stepAHeldTaskDoesNotAdvance(w, "stayOnPage", stayOnPage(w, stayed, by_)))
{
  if inv(w) && canStayOnPage(w, stayed, by_) {
    ComponentInvariants(w);
    var b := w.browser;
    var after := app__browser_stayOnPage(b, stayed.id, stayed.version);
    app__browser_stayOnPage_ensures(b, stayed.id, stayed.version);
    if stayed.id == b.selected {
      InterruptedInvariant(w.device, after, w);
    } else {
      var selected :| selected in b.tabs && selected.id == b.selected;
      var i :| 0 <= i < |b.tabs| && b.tabs[i] == selected;
      assert after.tabs[i] == selected;
      BrowserLookupMember(b, b.selected, selected);
      BrowserLookupMember(after, b.selected, selected);
      assert app__browser_activeTab(after) == app__browser_activeTab(b);
    }
  }
}

lemma lawATabIsWhereItsLoadEnded_ensures(w: Workspace, loadReport: LoadReport, by_: WorkspaceActor)
  ensures (lawATabIsWhereItsLoadEnded(w, loadReport, by_) == true)
{
  if app__browser_alwaysTabsAreWellFormed(w.browser) && canReceiveLoad(w, loadReport, by_) {
    var b := w.browser;
    var id := loadReport.id;
    var endedAt := loadReport.endedAt;
    var after := app__browser_finishPageLoad(b, id, loadReport.version, loadReport.result, loadReport.secure, endedAt);
    ProofLib.FilterPointwise((t: app__browser_Tab) => (t.id == id), (t: app__browser_Tab) => (t.id == id),
      (x: app__browser_Tab, y: app__browser_Tab) => (x.id == id ==> y == app__browser_endedAtCursor(x, endedAt).(load := loadReport.result, secure := loadReport.secure && loadReport.result == app__browser_Load.Loaded)), b.tabs, after.tabs);
    var received := receiveLoad(w, loadReport, by_).browser;
    assert received.tabs == after.tabs;
    BrowserLookupFilter(b, id);
    BrowserLookupFilter(after, id);
    BrowserLookupFilter(received, id);
    var matches := ProofLib.Filter((t: app__browser_Tab) => (t.id == id), b.tabs);
    var holder :| holder in b.tabs && holder.id == id;
    ProofLib.FilterMember((t: app__browser_Tab) => (t.id == id), b.tabs, holder);
    var found := matches[|matches|-1];
    ProofLib.FilterMember((t: app__browser_Tab) => (t.id == id), b.tabs, found);
    app__browser_lawALoadRecordsWhereItEnded_ensures(found, endedAt);
  }
}

lemma lawAHighlightedLinkFollowsItsLoad_ensures(w: Workspace, loadReport: LoadReport, by_: WorkspaceActor)
  ensures (lawAHighlightedLinkFollowsItsLoad(w, loadReport, by_) == true)
{
  if app__browser_alwaysTabsAreWellFormed(w.browser) && canReceiveLoad(w, loadReport, by_) &&
     loadReport.id == w.browser.selected && w.plan.linkStep == |w.plan.receipts| && w.plan.linkUrl != "" &&
     app__browser_tabUrl(app__browser_activeTab(w.browser)) == w.plan.linkUrl {
    lawATabIsWhereItsLoadEnded_ensures(w, loadReport, by_);
    var after := receiveLoad(w, loadReport, by_);
    assert after.browser.selected == loadReport.id;
    assert after.plan.linkUrl == loadReport.endedAt;
  }
}

lemma receiveProgress_ensures(w: Workspace, progress: ProgressReport, by_: WorkspaceActor)
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> alwaysDeviceRules(receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> alwaysBrowserRules(receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> alwaysAssistantRules(receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> alwaysExecutionRules(receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> alwaysCommitmentRules(receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> alwaysCommitmentRegistryIsCanonical(receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> alwaysCommitmentAssociation(receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> alwaysCommitmentUsesCanonicalIdentity(receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> alwaysCommitmentReviewUsesCurrentContext(receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> alwaysPausedCommitmentCannotSubmit(receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> alwaysOneTask(receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> alwaysPausedTogether(receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> alwaysCurrentBeforeAction(receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> alwaysRecordingHasPermission(receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> alwaysOperationHasVisibleTask(receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> alwaysEvidenceVersionsAreNonnegative(receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> alwaysWakeRules(receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> alwaysActiveWakePausesWebsiteWork(receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> alwaysPreferencesRules(receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> alwaysTheStepLineCountsWithinThePlan(receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> stepInterruptionsKeepTask(w, "receiveProgress", receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> stepWakeNeverDispatchesWebsite(w, "receiveProgress", receiveProgress(w, progress, by_), []))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> stepFollowingHerPageSendsNothing(w, "receiveProgress", receiveProgress(w, progress, by_), []))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> stepEffectsRequireCurrentContext(w, receiveProgress(w, progress, by_), []))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> stepCommitmentSwitchRetainsRecords(w, "receiveProgress", receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "receiveProgress", receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> stepRestoringKeepsEveryRecord(w, "receiveProgress", receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "receiveProgress", receiveProgress(w, progress, by_)))
  ensures (inv(w) ==> canReceiveProgress(w, progress, by_) ==> stepAHeldTaskDoesNotAdvance(w, "receiveProgress", receiveProgress(w, progress, by_)))
{
  if inv(w) && canReceiveProgress(w, progress, by_) {
    ComponentInvariants(w);
    if progress.destination == "" {
      app__browser_pageChanged_ensures(w.browser);
    } else {
      app__browser_navigate_ensures(w.browser, progress.destination);
      assert app__browser_inv(app__browser_pageMoved(w.browser, progress.destination));
    }
    app__execution_invalidate_ensures(w.execution, app__execution_ExecutionActor.BrowserBridge);
    if app__commitment_canInvalidate(w.commitment, app__task_TaskActor.Host) {
      app__commitment_invalidate_ensures(w.commitment, app__task_TaskActor.Host);
    }
    if progress.kind == ProgressKind.OrdinaryProgress {
      app__assistant_receiveStep_ensures(w.assistant, w.assistant.taskId, progress.taskVersion, w.assistant.operation, "Inspect the updated page", false, app__conversation_ConversationActor.ConversationRuntime);
    }
  }
}

lemma ChangePageInvariant(w: Workspace, browserInput: app__browserControls_BrowserInput, by_: WorkspaceActor)
  requires inv(w)
  requires canChangePage(w, browserInput, by_)
  ensures inv(changePage(w, browserInput, by_))
{
  ComponentInvariants(w);
  var actor := if by_ == WorkspaceActor.Person then app__browserControls_BrowserControlActor.BrowserControlUser else app__browserControls_BrowserControlActor.BrowserControlHost;
  app__browserControls_lawControlsPreserveBrowser_ensures(w.browser, browserInput, actor);
  app__browserControls_lawRecentEditsKeepPage_ensures(w.browser, browserInput, actor);
  var browser := app__browserControls_control(w.browser, browserInput, actor);
  if browser.revision == w.browser.revision {
    BrowserControlKeepsPage(w.browser, browserInput, actor);
  } else if reportsFieldFocus(browserInput) && followsHerOnThePage(w) {
    AroundHerPrivateBoxInvariant(browser, w);
  } else {
    InterruptedInvariant(w.device, browser, w);
  }
  var updated := if browser.revision == w.browser.revision then w.(browser := browser, wake := app__wake_cancel(w.wake, app__wake_WakeActor.WakeHost))
    else if reportsFieldFocus(browserInput) && followsHerOnThePage(w) then aroundHerPrivateBox(browser, w)
    else interrupted(w.device, browser, w);
  app__wake_cancel_ensures(w.wake, app__wake_WakeActor.WakeHost);
  assert inv(updated);
  var keyboard := if browser.editingAddress && app__assistant_canFocusWebsite(updated.assistant, app__conversation_ConversationActor.ConversationUser)
    then app__assistant_KeyboardOwner.WebsiteKeyboard
    else if w.browser.editingAddress && !browser.editingAddress && updated.assistant.keyboard == app__assistant_KeyboardOwner.WebsiteKeyboard
    then app__assistant_KeyboardOwner.NoKeyboard else updated.assistant.keyboard;
  KeyboardInvariant(updated, keyboard);
  assert changePage(w, browserInput, by_) == updated.(assistant := updated.assistant.(keyboard := keyboard));
}

lemma ChangePageTransitionFacts(w: Workspace, browserInput: app__browserControls_BrowserInput, by_: WorkspaceActor)
  requires inv(w)
  requires canChangePage(w, browserInput, by_)
  ensures stepInterruptionsKeepTask(w, "changePage", changePage(w, browserInput, by_))
  ensures stepWakeNeverDispatchesWebsite(w, "changePage", changePage(w, browserInput, by_), [])
  ensures stepFollowingHerPageSendsNothing(w, "changePage", changePage(w, browserInput, by_), [])
  ensures stepEffectsRequireCurrentContext(w, changePage(w, browserInput, by_), [])
  ensures stepDepartureKeepsCommitmentAttempt(w, "changePage", changePage(w, browserInput, by_))
  ensures stepRestoringKeepsEveryRecord(w, "changePage", changePage(w, browserInput, by_))
  ensures stepCommitmentSwitchRetainsRecords(w, "changePage", changePage(w, browserInput, by_))
  ensures stepAnotherSitesPageNeverMovesTheTask(w, "changePage", changePage(w, browserInput, by_))
{
  var actor := if by_ == WorkspaceActor.Person then app__browserControls_BrowserControlActor.BrowserControlUser else app__browserControls_BrowserControlActor.BrowserControlHost;
  var browser := app__browserControls_control(w.browser, browserInput, actor);
  if browser.revision != w.browser.revision {
    assert changePage(w, browserInput, by_).commitment == quietCommitment(w.commitment);
  } else {
    assert changePage(w, browserInput, by_).commitment == w.commitment;
  }
}

lemma changePage_ensures(w: Workspace, browserInput: app__browserControls_BrowserInput, by_: WorkspaceActor)
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> alwaysDeviceRules(changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> alwaysBrowserRules(changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> alwaysAssistantRules(changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> alwaysExecutionRules(changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> alwaysCommitmentRules(changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> alwaysCommitmentRegistryIsCanonical(changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> alwaysCommitmentAssociation(changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> alwaysCommitmentUsesCanonicalIdentity(changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> alwaysCommitmentReviewUsesCurrentContext(changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> alwaysPausedCommitmentCannotSubmit(changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> alwaysOneTask(changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> alwaysPausedTogether(changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> alwaysCurrentBeforeAction(changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> alwaysRecordingHasPermission(changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> alwaysOperationHasVisibleTask(changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> alwaysEvidenceVersionsAreNonnegative(changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> alwaysWakeRules(changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> alwaysActiveWakePausesWebsiteWork(changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> alwaysPreferencesRules(changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> alwaysTheStepLineCountsWithinThePlan(changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> stepInterruptionsKeepTask(w, "changePage", changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> stepWakeNeverDispatchesWebsite(w, "changePage", changePage(w, browserInput, by_), []))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> stepFollowingHerPageSendsNothing(w, "changePage", changePage(w, browserInput, by_), []))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> stepEffectsRequireCurrentContext(w, changePage(w, browserInput, by_), []))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> stepCommitmentSwitchRetainsRecords(w, "changePage", changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "changePage", changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> stepRestoringKeepsEveryRecord(w, "changePage", changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "changePage", changePage(w, browserInput, by_)))
  ensures (inv(w) ==> canChangePage(w, browserInput, by_) ==> stepAHeldTaskDoesNotAdvance(w, "changePage", changePage(w, browserInput, by_)))
{
  hide *;
  reveal inv;
  reveal stepAHeldTaskDoesNotAdvance, heldTaskSteps, heldTaskEvidence;
  if inv(w) && canChangePage(w, browserInput, by_) {
    ChangePageInvariant(w, browserInput, by_);
    ChangePageTransitionFacts(w, browserInput, by_);
  }
}

lemma initialHolds_ensures()
  ensures inv(initialHolds())
{
  app__shell_initialHolds_ensures();
  app__browser_initialHolds_ensures();
  app__assistant_initialHolds_ensures();
  app__conversation_initialHolds_ensures();
  app__execution_initialHolds_ensures();
  app__commitment_initialHolds_ensures();
  app__preferences_initialHolds_ensures();
  app__wake_initialHolds_ensures();
}

lemma BrowserLookupFilter(b: app__browser_Browser, id: int)
  ensures app__browser_tabById(b, id) == (var matches := ProofLib.Filter((t: app__browser_Tab) => (t.id == id), b.tabs); if |matches| > 0 then matches[|matches|-1] else app__browser_blankTab(0, 0))
{}
lemma BrowserKeysFilter(b: app__browser_Browser)
  ensures app__browser_alwaysTabIdentifiersAreUnique(b) == !(exists t :: t in b.tabs && !(|ProofLib.Filter((other: app__browser_Tab) => (other.id == t.id), b.tabs)| == 1))
{}
lemma BrowserLookupMember(b: app__browser_Browser, id: int, t: app__browser_Tab)
  requires app__browser_inv(b) && t in b.tabs && t.id == id
  ensures app__browser_tabById(b, id) == t
{
  BrowserLookupFilter(b, id);
  BrowserKeysFilter(b);
  var matches := ProofLib.Filter((t: app__browser_Tab) => (t.id == id), b.tabs);
  ProofLib.FilterMember((t: app__browser_Tab) => (t.id == id), b.tabs, t);
  assert |matches| == 1;
  assert matches[0] == t;
}
lemma BackgroundLoadKeepsSelected(b: app__browser_Browser, id: int, version: int, result: app__browser_Load, secure: bool, endedAt: string)
  requires app__browser_inv(b) && app__browser_canFinishPageLoad(b, id, version, result, endedAt)
  requires id != b.selected
  ensures app__browser_activeTab(app__browser_finishPageLoad(b, id, version, result, secure, endedAt)) == app__browser_activeTab(b)
  ensures app__browser_finishPageLoad(b, id, version, result, secure, endedAt).revision == b.revision
{
  app__browser_finishPageLoad_ensures(b, id, version, result, secure, endedAt);
  var t :| t in b.tabs && t.id == b.selected;
  var i :| 0 <= i < |b.tabs| && b.tabs[i] == t;
  var after := app__browser_finishPageLoad(b, id, version, result, secure, endedAt);
  assert after.tabs[i] == t;
  BrowserLookupMember(b, b.selected, t);
  BrowserLookupMember(after, after.selected, t);
}
lemma BrowserControlKeepsPage(b: app__browser_Browser, input: app__browserControls_BrowserInput, by_: app__browserControls_BrowserControlActor)
  requires app__browser_inv(b) && app__browserControls_canControl(b, input, by_)
  requires app__browserControls_control(b, input, by_).revision == b.revision
  ensures app__browserControls_control(b, input, by_).tabs == b.tabs
  ensures app__browserControls_control(b, input, by_).selected == b.selected
{
  match input {
    case EditAddress(text) => assert b.editingAddress;
    case ExplainEmptyAddress => assert true;
    case RemoveRecent(url) => assert true;
    case RequestClearHistory => assert true;
    case AnswerClearHistory(confirmed) => assert true;
    case _ => assert false;
  }
}

lemma RestartedAssistantInvariant(a: app__assistant_Assistant)
  requires app__assistant_inv(a)
  ensures app__assistant_inv(restartedAssistant(a))
{
  app__assistant_initialHolds_ensures();
  app__conversation_initialHolds_ensures();
}

lemma lawNonRestartKeepsSession_ensures(w: Workspace, lifecycle: Lifecycle, by_: WorkspaceActor)
  ensures (lawNonRestartKeepsSession(w, lifecycle, by_) == true)
{
  if alwaysAssistantRules(w) && canChangeLifecycle(w, lifecycle, by_) && !lifecycle.RestartDevice? {
    var device := changeLifecycle(w, lifecycle, by_).device;
    assert device.surface == w.device.surface && device.homePage == w.device.homePage;
    var stopped := interrupted(device, w.browser, w);
    assert changeLifecycle(w, lifecycle, by_) == pausedLifecycle(device, lifecycle.SleepDevice?, w);
    var quiet := quietAssistant(w.assistant);
    assert quiet.taskId == w.assistant.taskId && quiet.goal == w.assistant.goal && quiet.checkpoint == w.assistant.checkpoint;
    assert quiet.conversation.messages == w.assistant.conversation.messages && quiet.conversation.draft == w.assistant.conversation.draft;
    assert stopped.assistant.taskId == quiet.taskId && stopped.assistant.conversation == quiet.conversation;
    assert stopped.assistant.activity == quiet.activity && stopped.assistant.checkpoint == quiet.checkpoint;
  }
}

lemma lawRestartKeepsCommitmentRecords_ensures(w: Workspace, by_: WorkspaceActor)
  ensures (lawRestartKeepsCommitmentRecords(w, by_) == true)
{
  if canChangeLifecycle(w, Lifecycle.RestartDevice, by_) {
    var after := changeLifecycle(w, Lifecycle.RestartDevice, by_);
    assert |after.otherCommitments| == |w.otherCommitments|;
    forall prior | prior in w.otherCommitments
      ensures (exists restored :: restored in after.otherCommitments && sameDurableCommitmentRecord(prior, restored))
    {
      var i :| 0 <= i < |w.otherCommitments| && w.otherCommitments[i] == prior;
      var restored := after.otherCommitments[i];
      assert restored == app__commitment_restart(prior, app__task_TaskActor.Store);
      assert restored in after.otherCommitments;
      assert sameDurableCommitmentRecord(prior, restored);
    }
    forall restored | restored in after.otherCommitments
      ensures restored.result == restored.durable.result && !restored.live && !restored.fresh_
    {
      var i :| 0 <= i < |after.otherCommitments| && after.otherCommitments[i] == restored;
      assert restored == app__commitment_restart(w.otherCommitments[i], app__task_TaskActor.Store);
    }
  }
}

lemma LifecycleRestartPreservation(w: Workspace, lifecycle: Lifecycle, by_: WorkspaceActor)
  requires inv(w) && canChangeLifecycle(w, lifecycle, by_)
  requires lifecycle.RestartDevice?
  ensures inv(changeLifecycle(w, lifecycle, by_))
  ensures stepInterruptionsKeepTask(w, "changeLifecycle", changeLifecycle(w, lifecycle, by_))
  ensures stepWakeNeverDispatchesWebsite(w, "changeLifecycle", changeLifecycle(w, lifecycle, by_), [])
  ensures stepFollowingHerPageSendsNothing(w, "changeLifecycle", changeLifecycle(w, lifecycle, by_), [])
  ensures stepEffectsRequireCurrentContext(w, changeLifecycle(w, lifecycle, by_), [])
  ensures stepDepartureKeepsCommitmentAttempt(w, "changeLifecycle", changeLifecycle(w, lifecycle, by_))
  ensures stepRestoringKeepsEveryRecord(w, "changeLifecycle", changeLifecycle(w, lifecycle, by_))
  ensures stepCommitmentSwitchRetainsRecords(w, "changeLifecycle", changeLifecycle(w, lifecycle, by_))
{
  ComponentInvariants(w);
  app__shell_restart_ensures(w.device);
  app__browser_closeBrowser_ensures(w.browser);
  RestartedAssistantInvariant(w.assistant);
  if app__execution_canRetire(w.execution, app__execution_ExecutionActor.BrowserBridge) {
    app__execution_retire_ensures(w.execution, app__execution_ExecutionActor.BrowserBridge);
  }
  app__preferences_restart_ensures(w.preferences, app__preferences_PreferenceActor.PreferenceStore);
  app__wake_cancel_ensures(w.wake, app__wake_WakeActor.WakeHost);
  RegistryRestart(w, lifecycle, by_);
  if w.commitment.stage.Empty? && w.commitment.fresh_ {
    assert currentCommitmentContext(w);
    assert app__assistant_unfinished(w.assistant);
    assert w.assistant.taskId != "";
    assert w.commitmentTask != "";
    assert false;
  }
  var after := changeLifecycle(w, lifecycle, by_);
  assert inv(after);
}

lemma LifecycleAdvancePreservation(w: Workspace, lifecycle: Lifecycle, by_: WorkspaceActor)
  requires inv(w) && canChangeLifecycle(w, lifecycle, by_)
  requires !lifecycle.RestartDevice?
  ensures inv(changeLifecycle(w, lifecycle, by_))
  ensures stepInterruptionsKeepTask(w, "changeLifecycle", changeLifecycle(w, lifecycle, by_))
  ensures stepWakeNeverDispatchesWebsite(w, "changeLifecycle", changeLifecycle(w, lifecycle, by_), [])
  ensures stepFollowingHerPageSendsNothing(w, "changeLifecycle", changeLifecycle(w, lifecycle, by_), [])
  ensures stepEffectsRequireCurrentContext(w, changeLifecycle(w, lifecycle, by_), [])
  ensures stepDepartureKeepsCommitmentAttempt(w, "changeLifecycle", changeLifecycle(w, lifecycle, by_))
  ensures stepRestoringKeepsEveryRecord(w, "changeLifecycle", changeLifecycle(w, lifecycle, by_))
  ensures stepCommitmentSwitchRetainsRecords(w, "changeLifecycle", changeLifecycle(w, lifecycle, by_))
{
  ComponentInvariants(w);
  match lifecycle {
    case StartupSucceeded => app__shell_finishStartup_ensures(w.device, true);
    case StartupFailed => app__shell_finishStartup_ensures(w.device, false);
    case RetryStartup => app__shell_retryStartup_ensures(w.device);
    case SleepDevice => app__shell_sleep_ensures(w.device);
    case WakeDevice => app__shell_wake_ensures(w.device);
    case RestartDevice => assert false;
  }
  var device := if lifecycle.StartupSucceeded? then app__shell_finishStartup(w.device, true)
    else if lifecycle.StartupFailed? then app__shell_finishStartup(w.device, false)
    else if lifecycle.RetryStartup? then app__shell_retryStartup(w.device)
    else if lifecycle.SleepDevice? then app__shell_sleep(w.device)
    else if lifecycle.WakeDevice? then app__shell_wake(w.device)
    else app__shell_restart(w.device);
  InterruptedInvariant(device, w.browser, w);
  var stopped := interrupted(device, w.browser, w);
  if lifecycle.SleepDevice? && app__assistant_isVisible(stopped.assistant) {
    assert !app__assistant_unfinished(stopped.assistant) || stopped.assistant.activity.Paused?;
    CloseQuietWorkspace(stopped);
  }
  var after := changeLifecycle(w, lifecycle, by_);
  assert inv(after);
}

lemma changeLifecycle_ensures(w: Workspace, lifecycle: Lifecycle, by_: WorkspaceActor)
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> alwaysDeviceRules(changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> alwaysBrowserRules(changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> alwaysAssistantRules(changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> alwaysExecutionRules(changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> alwaysCommitmentRules(changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> alwaysCommitmentRegistryIsCanonical(changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> alwaysCommitmentAssociation(changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> alwaysCommitmentUsesCanonicalIdentity(changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> alwaysCommitmentReviewUsesCurrentContext(changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> alwaysPausedCommitmentCannotSubmit(changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> alwaysOneTask(changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> alwaysPausedTogether(changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> alwaysCurrentBeforeAction(changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> alwaysRecordingHasPermission(changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> alwaysOperationHasVisibleTask(changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> alwaysEvidenceVersionsAreNonnegative(changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> alwaysWakeRules(changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> alwaysActiveWakePausesWebsiteWork(changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> alwaysPreferencesRules(changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> alwaysTheStepLineCountsWithinThePlan(changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> stepInterruptionsKeepTask(w, "changeLifecycle", changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> stepWakeNeverDispatchesWebsite(w, "changeLifecycle", changeLifecycle(w, lifecycle, by_), []))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> stepFollowingHerPageSendsNothing(w, "changeLifecycle", changeLifecycle(w, lifecycle, by_), []))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> stepEffectsRequireCurrentContext(w, changeLifecycle(w, lifecycle, by_), []))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> stepCommitmentSwitchRetainsRecords(w, "changeLifecycle", changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "changeLifecycle", changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> stepRestoringKeepsEveryRecord(w, "changeLifecycle", changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "changeLifecycle", changeLifecycle(w, lifecycle, by_)))
  ensures (inv(w) ==> canChangeLifecycle(w, lifecycle, by_) ==> stepAHeldTaskDoesNotAdvance(w, "changeLifecycle", changeLifecycle(w, lifecycle, by_)))
{
  if inv(w) && canChangeLifecycle(w, lifecycle, by_) {
    if lifecycle.RestartDevice? {
      LifecycleRestartPreservation(w, lifecycle, by_);
    } else {
      LifecycleAdvancePreservation(w, lifecycle, by_);
    }
  }
}

lemma beginGuided_ensures(w: Workspace, request: GuidedRequest, by_: WorkspaceActor)
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> alwaysDeviceRules(beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> alwaysBrowserRules(beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> alwaysAssistantRules(beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> alwaysExecutionRules(beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> alwaysCommitmentRules(beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> alwaysCommitmentRegistryIsCanonical(beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> alwaysCommitmentAssociation(beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> alwaysCommitmentUsesCanonicalIdentity(beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> alwaysCommitmentReviewUsesCurrentContext(beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> alwaysPausedCommitmentCannotSubmit(beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> alwaysOneTask(beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> alwaysPausedTogether(beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> alwaysCurrentBeforeAction(beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> alwaysRecordingHasPermission(beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> alwaysOperationHasVisibleTask(beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> alwaysEvidenceVersionsAreNonnegative(beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> alwaysWakeRules(beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> alwaysActiveWakePausesWebsiteWork(beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> alwaysPreferencesRules(beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> alwaysTheStepLineCountsWithinThePlan(beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> stepInterruptionsKeepTask(w, "beginGuided", beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> stepWakeNeverDispatchesWebsite(w, "beginGuided", beginGuided(w, request, by_), []))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> stepFollowingHerPageSendsNothing(w, "beginGuided", beginGuided(w, request, by_), []))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> stepEffectsRequireCurrentContext(w, beginGuided(w, request, by_), []))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> stepCommitmentSwitchRetainsRecords(w, "beginGuided", beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "beginGuided", beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> stepRestoringKeepsEveryRecord(w, "beginGuided", beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "beginGuided", beginGuided(w, request, by_)))
  ensures (inv(w) ==> canBeginGuided(w, request, by_) ==> stepAHeldTaskDoesNotAdvance(w, "beginGuided", beginGuided(w, request, by_)))
{
  if inv(w) && canBeginGuided(w, request, by_) {
    ComponentInvariants(w);
    QuietComponents(w);
    app__assistant_beginTask_ensures(w.assistant, request.task, request.goal, app__conversation_ConversationActor.ConversationUser);
    app__wake_cancel_ensures(w.wake, app__wake_WakeActor.WakeUser);
  }
}

lemma GuidedReceiptPreserves(w: Workspace, report: GuidedObservation, by_: WorkspaceActor)
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> alwaysCommitmentAssociation(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> alwaysPausedCommitmentCannotSubmit(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> alwaysOneTask(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> alwaysPausedTogether(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> alwaysRecordingHasPermission(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> alwaysOperationHasVisibleTask(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> alwaysEvidenceVersionsAreNonnegative(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> alwaysWakeRules(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> alwaysActiveWakePausesWebsiteWork(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> alwaysPreferencesRules(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> alwaysDeviceRules(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> alwaysBrowserRules(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> alwaysAssistantRules(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> alwaysExecutionRules(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> alwaysCommitmentRules(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> alwaysCommitmentRegistryIsCanonical(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> alwaysCommitmentUsesCanonicalIdentity(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> alwaysCurrentBeforeAction(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> alwaysCommitmentReviewUsesCurrentContext(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> stepInterruptionsKeepTask(w, "confirmGuided", confirmGuided(w, report, by_)))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> stepWakeNeverDispatchesWebsite(w, "confirmGuided", confirmGuided(w, report, by_), []))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> stepFollowingHerPageSendsNothing(w, "confirmGuided", confirmGuided(w, report, by_), []))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> stepEffectsRequireCurrentContext(w, confirmGuided(w, report, by_), []))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "confirmGuided", confirmGuided(w, report, by_)))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> stepRestoringKeepsEveryRecord(w, "confirmGuided", confirmGuided(w, report, by_)))
  ensures (inv(w) ==> guidedObservationCurrent(w, report, by_) ==> stepCommitmentSwitchRetainsRecords(w, "confirmGuided", confirmGuided(w, report, by_)))
{
  if inv(w) && guidedObservationCurrent(w, report, by_) {
    ComponentInvariants(w);
    var after := confirmGuided(w, report, by_);
    if needsRecoveredPublicTab(after.plan) {
      RegistryQuietCommitment(w.commitment);
    }
    assert |after.plan.receipts| == |w.plan.receipts| + 1;
    if hasNext(after.plan) {
      assert nextOutcome(after.plan) in w.plan.steps;
      assert guidedDetails(nextOutcome(after.plan)).outcome != "";
    } else {
      app__assistant_finishTask_ensures(w.assistant, report.task, report.version, app__assistant_TaskOutcome.Completed, report.evidence, app__conversation_ConversationActor.ConversationRuntime);
    }
  }
}

lemma confirmGuided_ensures(w: Workspace, report: GuidedObservation, by_: WorkspaceActor)
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> alwaysDeviceRules(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> alwaysBrowserRules(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> alwaysAssistantRules(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> alwaysExecutionRules(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> alwaysCommitmentRules(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> alwaysCommitmentRegistryIsCanonical(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> alwaysCommitmentAssociation(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> alwaysCommitmentUsesCanonicalIdentity(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> alwaysCommitmentReviewUsesCurrentContext(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> alwaysPausedCommitmentCannotSubmit(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> alwaysOneTask(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> alwaysPausedTogether(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> alwaysCurrentBeforeAction(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> alwaysRecordingHasPermission(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> alwaysOperationHasVisibleTask(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> alwaysEvidenceVersionsAreNonnegative(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> alwaysWakeRules(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> alwaysActiveWakePausesWebsiteWork(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> alwaysPreferencesRules(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> alwaysTheStepLineCountsWithinThePlan(confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> stepInterruptionsKeepTask(w, "confirmGuided", confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> stepWakeNeverDispatchesWebsite(w, "confirmGuided", confirmGuided(w, report, by_), []))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> stepFollowingHerPageSendsNothing(w, "confirmGuided", confirmGuided(w, report, by_), []))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> stepEffectsRequireCurrentContext(w, confirmGuided(w, report, by_), []))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> stepCommitmentSwitchRetainsRecords(w, "confirmGuided", confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "confirmGuided", confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> stepRestoringKeepsEveryRecord(w, "confirmGuided", confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "confirmGuided", confirmGuided(w, report, by_)))
  ensures (inv(w) ==> canConfirmGuided(w, report, by_) ==> stepAHeldTaskDoesNotAdvance(w, "confirmGuided", confirmGuided(w, report, by_)))
{
  GuidedReceiptPreserves(w, report, by_);
}

lemma confirmGuidedNamedPage_ensures(w: Workspace, pageCheck: GuidedNamedPageCheck, by_: WorkspaceActor)
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> alwaysDeviceRules(confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> alwaysBrowserRules(confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> alwaysAssistantRules(confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> alwaysExecutionRules(confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> alwaysCommitmentRules(confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> alwaysCommitmentRegistryIsCanonical(confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> alwaysCommitmentAssociation(confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> alwaysCommitmentUsesCanonicalIdentity(confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> alwaysCommitmentReviewUsesCurrentContext(confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> alwaysPausedCommitmentCannotSubmit(confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> alwaysOneTask(confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> alwaysPausedTogether(confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> alwaysCurrentBeforeAction(confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> alwaysRecordingHasPermission(confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> alwaysOperationHasVisibleTask(confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> alwaysEvidenceVersionsAreNonnegative(confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> alwaysWakeRules(confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> alwaysActiveWakePausesWebsiteWork(confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> alwaysPreferencesRules(confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> alwaysTheStepLineCountsWithinThePlan(confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> stepInterruptionsKeepTask(w, "confirmGuidedNamedPage", confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> stepWakeNeverDispatchesWebsite(w, "confirmGuidedNamedPage", confirmGuidedNamedPage(w, pageCheck, by_), []))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> stepFollowingHerPageSendsNothing(w, "confirmGuidedNamedPage", confirmGuidedNamedPage(w, pageCheck, by_), []))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> stepEffectsRequireCurrentContext(w, confirmGuidedNamedPage(w, pageCheck, by_), []))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> stepCommitmentSwitchRetainsRecords(w, "confirmGuidedNamedPage", confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "confirmGuidedNamedPage", confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> stepRestoringKeepsEveryRecord(w, "confirmGuidedNamedPage", confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "confirmGuidedNamedPage", confirmGuidedNamedPage(w, pageCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedNamedPage(w, pageCheck, by_) ==> stepAHeldTaskDoesNotAdvance(w, "confirmGuidedNamedPage", confirmGuidedNamedPage(w, pageCheck, by_)))
{
  GuidedReceiptPreserves(w, pageCheck.report, by_);
}

lemma confirmGuidedSearch_ensures(w: Workspace, searchCheck: GuidedSearchCheck, by_: WorkspaceActor)
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> alwaysDeviceRules(confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> alwaysBrowserRules(confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> alwaysAssistantRules(confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> alwaysExecutionRules(confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> alwaysCommitmentRules(confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> alwaysCommitmentRegistryIsCanonical(confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> alwaysCommitmentAssociation(confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> alwaysCommitmentUsesCanonicalIdentity(confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> alwaysCommitmentReviewUsesCurrentContext(confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> alwaysPausedCommitmentCannotSubmit(confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> alwaysOneTask(confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> alwaysPausedTogether(confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> alwaysCurrentBeforeAction(confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> alwaysRecordingHasPermission(confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> alwaysOperationHasVisibleTask(confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> alwaysEvidenceVersionsAreNonnegative(confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> alwaysWakeRules(confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> alwaysActiveWakePausesWebsiteWork(confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> alwaysPreferencesRules(confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> alwaysTheStepLineCountsWithinThePlan(confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> stepInterruptionsKeepTask(w, "confirmGuidedSearch", confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> stepWakeNeverDispatchesWebsite(w, "confirmGuidedSearch", confirmGuidedSearch(w, searchCheck, by_), []))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> stepFollowingHerPageSendsNothing(w, "confirmGuidedSearch", confirmGuidedSearch(w, searchCheck, by_), []))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> stepEffectsRequireCurrentContext(w, confirmGuidedSearch(w, searchCheck, by_), []))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> stepCommitmentSwitchRetainsRecords(w, "confirmGuidedSearch", confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "confirmGuidedSearch", confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> stepRestoringKeepsEveryRecord(w, "confirmGuidedSearch", confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "confirmGuidedSearch", confirmGuidedSearch(w, searchCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedSearch(w, searchCheck, by_) ==> stepAHeldTaskDoesNotAdvance(w, "confirmGuidedSearch", confirmGuidedSearch(w, searchCheck, by_)))
{
  GuidedReceiptPreserves(w, searchCheck.report, by_);
}

lemma confirmGuidedRecord_ensures(w: Workspace, recordCheck: GuidedRecordCheck, by_: WorkspaceActor)
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> alwaysDeviceRules(confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> alwaysBrowserRules(confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> alwaysAssistantRules(confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> alwaysExecutionRules(confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> alwaysCommitmentRules(confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> alwaysCommitmentRegistryIsCanonical(confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> alwaysCommitmentAssociation(confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> alwaysCommitmentUsesCanonicalIdentity(confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> alwaysCommitmentReviewUsesCurrentContext(confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> alwaysPausedCommitmentCannotSubmit(confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> alwaysOneTask(confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> alwaysPausedTogether(confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> alwaysCurrentBeforeAction(confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> alwaysRecordingHasPermission(confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> alwaysOperationHasVisibleTask(confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> alwaysEvidenceVersionsAreNonnegative(confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> alwaysWakeRules(confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> alwaysActiveWakePausesWebsiteWork(confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> alwaysPreferencesRules(confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> alwaysTheStepLineCountsWithinThePlan(confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> stepInterruptionsKeepTask(w, "confirmGuidedRecord", confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> stepWakeNeverDispatchesWebsite(w, "confirmGuidedRecord", confirmGuidedRecord(w, recordCheck, by_), []))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> stepFollowingHerPageSendsNothing(w, "confirmGuidedRecord", confirmGuidedRecord(w, recordCheck, by_), []))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> stepEffectsRequireCurrentContext(w, confirmGuidedRecord(w, recordCheck, by_), []))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> stepCommitmentSwitchRetainsRecords(w, "confirmGuidedRecord", confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "confirmGuidedRecord", confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> stepRestoringKeepsEveryRecord(w, "confirmGuidedRecord", confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "confirmGuidedRecord", confirmGuidedRecord(w, recordCheck, by_)))
  ensures (inv(w) ==> canConfirmGuidedRecord(w, recordCheck, by_) ==> stepAHeldTaskDoesNotAdvance(w, "confirmGuidedRecord", confirmGuidedRecord(w, recordCheck, by_)))
{
  GuidedReceiptPreserves(w, recordCheck.report, by_);
}

lemma resume_ensures(w: Workspace, by_: WorkspaceActor)
  ensures (inv(w) ==> canResume(w, by_) ==> alwaysDeviceRules(resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> alwaysBrowserRules(resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> alwaysAssistantRules(resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> alwaysExecutionRules(resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> alwaysCommitmentRules(resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> alwaysCommitmentRegistryIsCanonical(resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> alwaysCommitmentAssociation(resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> alwaysCommitmentUsesCanonicalIdentity(resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> alwaysCommitmentReviewUsesCurrentContext(resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> alwaysPausedCommitmentCannotSubmit(resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> alwaysOneTask(resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> alwaysPausedTogether(resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> alwaysCurrentBeforeAction(resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> alwaysRecordingHasPermission(resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> alwaysOperationHasVisibleTask(resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> alwaysEvidenceVersionsAreNonnegative(resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> alwaysWakeRules(resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> alwaysActiveWakePausesWebsiteWork(resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> alwaysPreferencesRules(resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> alwaysTheStepLineCountsWithinThePlan(resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> stepInterruptionsKeepTask(w, "resume", resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> stepWakeNeverDispatchesWebsite(w, "resume", resume(w, by_), []))
  ensures (inv(w) ==> canResume(w, by_) ==> stepFollowingHerPageSendsNothing(w, "resume", resume(w, by_), []))
  ensures (inv(w) ==> canResume(w, by_) ==> stepEffectsRequireCurrentContext(w, resume(w, by_), []))
  ensures (inv(w) ==> canResume(w, by_) ==> stepCommitmentSwitchRetainsRecords(w, "resume", resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "resume", resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> stepRestoringKeepsEveryRecord(w, "resume", resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "resume", resume(w, by_)))
  ensures (inv(w) ==> canResume(w, by_) ==> stepAHeldTaskDoesNotAdvance(w, "resume", resume(w, by_)))
{
  if inv(w) && canResume(w, by_) {
    ComponentInvariants(w);
    app__assistant_resume_ensures(w.assistant, app__conversation_ConversationActor.ConversationUser);
    if !hasNext(w.plan) {
      app__execution_resume_ensures(w.execution, app__execution_ExecutionActor.User);
      if app__commitment_canResume(w.commitment, app__task_TaskActor.Person) {
        app__commitment_resume_ensures(w.commitment, app__task_TaskActor.Person);
      }
    }
    app__wake_cancel_ensures(w.wake, app__wake_WakeActor.WakeUser);
  }
}

lemma lawRemainingBalanceReplacesStatementBalance_ensures(due: seq<string>, balances: seq<string>, remaining: seq<string>, value: string)
  ensures (lawRemainingBalanceReplacesStatementBalance(due, balances, remaining, value) == true)
{
  ProofLib.FilterMember((set_x: string) => !((set_x in due)), remaining, value);
}

lemma OnlyBrowserTab(b: app__browser_Browser, tab: app__browser_Tab)
  requires b.tabs == [tab] && b.selected == tab.id
  ensures app__browser_activeTab(b) == tab
{
  var id := b.selected;
  var selected := (candidate: app__browser_Tab) => candidate.id == id;
  assert selected(tab);
  assert b.tabs[0] == tab && b.tabs[1..] == [];
  reveal Std.Collections.Seq.Filter();
  assert Std.Collections.Seq.Filter(selected, b.tabs[1..]) == [];
  assert Std.Collections.Seq.Filter(selected, b.tabs) == [tab];
  assert app__browser_tabById(b, id) == tab;
}

lemma lawPublicSortExampleIsAdmitted_ensures(by_: WorkspaceActor)
  ensures (lawPublicSortExampleIsAdmitted(by_) == true)
{
  if by_.Host? {
    var w := examplePublicSort;
    var check := sampleSortCheck;
    var first := app__browser_blankTab(1, 0);
    var loading := app__browser_navigated(first, sampleSortUrl, 1);
    assert exampleSortLoading.tabs == [loading] && exampleSortLoading.selected == 1;
    OnlyBrowserTab(exampleSortLoading, loading);
    var ended := app__browser_endedAtCursor(loading, sampleSortUrl);
    var tab := ended.(load := app__browser_Load.Loaded, secure := true);
    assert w.browser.tabs == [tab] && w.browser.selected == 1;
    OnlyBrowserTab(w.browser, tab);
    reveal Std.Collections.Seq.FoldLeft();
    assert loading.history == ["", sampleSortUrl] && loading.cursor == 1;
    app__browser_lawALoadRecordsWhereItEnded_ensures(loading, sampleSortUrl);
    assert app__browser_tabUrl(tab) == sampleSortUrl;
    assert w.device.readiness.Ready? && w.device.surface.Browser? && w.device.observationAllowed;
    assert app__assistant_isVisible(w.assistant) && w.assistant.activity.ReadyForStep?;
    assert w.execution.phase.Idle? && w.commitmentTask == "";
    assert !privateSurfaceActive(w);
    assert check.report.step == nextOutcome(w.plan) == sampleSortStep;
    assert guidedDetails(check.report.step).surface == app__shell_Surface.Browser;
    assert w.plan.receipts == [];
    assert !usedSource(w.plan, check.report.sourceKey) by {
      forall prior | prior in w.plan.receipts
        ensures prior.sourceKey != check.report.sourceKey
      {}
    }
    assert guidedReadContextCurrent(w, check.report, by_);
    assert guidedObservationCurrent(w, check.report, by_);
    assert tab.load.Loaded? && tab.secure && tab.id == check.tabId;
    assert app__browser_tabUrl(tab) == check.url && tab.loadVersion == check.loadVersion && tab.loadVersion > w.plan.openingBrowser;
    assert canConfirmGuidedPublicSort(w, check, by_);
  }
}

lemma lawSortNameCorrectionExampleIsCurrent_ensures(by_: WorkspaceActor)
  ensures (lawSortNameCorrectionExampleIsCurrent(by_) == true)
{
  if by_.Person? {
    var ready := examplePublicSort.(device := exampleSortNameDevice);
    var correction := exampleSortName;
    var loading := app__browser_navigated(app__browser_blankTab(1, 0), sampleSortUrl, 1);
    assert exampleSortLoading.tabs == [loading] && exampleSortLoading.selected == 1;
    OnlyBrowserTab(exampleSortLoading, loading);
    var tab := app__browser_endedAtCursor(loading, sampleSortUrl).(load := app__browser_Load.Loaded, secure := true);
    assert ready.browser.tabs == [tab] && ready.browser.selected == 1;
    OnlyBrowserTab(ready.browser, tab);
    reveal Std.Collections.Seq.FoldLeft();
    assert loading.history == ["", sampleSortUrl] && loading.cursor == 1;
    app__browser_lawALoadRecordsWhereItEnded_ensures(loading, sampleSortUrl);
    assert app__browser_tabUrl(tab) == sampleSortUrl;
    assert ready.assistant.presentation.Expanded? && ready.assistant.activity.ReadyForStep?;
    assert !privateSurfaceActive(ready) && app__shell_mayObserveBrowser(ready.device);
    assert mayReadGuidedBrowser(ready);
    assert nextOutcome(ready.plan) == sampleSortStep && !needsRecoveredPublicTab(ready.plan);
    assert correction.loadVersion == tab.loadVersion && publicResultLoad(ready.plan, tab.loadVersion, correction.documentId);
    assert guidedNameCorrectionCurrent(ready, correction);
    assert canOfferGuidedNameCorrection(ready, correction, WorkspaceActor.Host);
    var offered := offerGuidedNameCorrection(ready, correction, WorkspaceActor.Host);
    assert currentGuidedNameCorrection(offered) == PendingGuidedNameCorrection(correction);
    assert canConfirmGuidedNameCorrection(offered, correction, by_);
    assert !canConfirmGuidedNameCorrection(followWebsite(offered, aPermissionWaits, WorkspaceActor.Host), correction, by_);
  }
}

lemma followHerPage_ensures(w: Workspace, herMove: HerPageMove, by_: WorkspaceActor)
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> alwaysDeviceRules(followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> alwaysBrowserRules(followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> alwaysAssistantRules(followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> alwaysExecutionRules(followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> alwaysCommitmentRules(followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> alwaysCommitmentRegistryIsCanonical(followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> alwaysCommitmentAssociation(followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> alwaysCommitmentUsesCanonicalIdentity(followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> alwaysCommitmentReviewUsesCurrentContext(followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> alwaysPausedCommitmentCannotSubmit(followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> alwaysOneTask(followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> alwaysPausedTogether(followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> alwaysCurrentBeforeAction(followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> alwaysRecordingHasPermission(followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> alwaysOperationHasVisibleTask(followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> alwaysEvidenceVersionsAreNonnegative(followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> alwaysWakeRules(followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> alwaysActiveWakePausesWebsiteWork(followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> alwaysPreferencesRules(followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> alwaysTheStepLineCountsWithinThePlan(followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> stepInterruptionsKeepTask(w, "followHerPage", followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> stepWakeNeverDispatchesWebsite(w, "followHerPage", followHerPage(w, herMove, by_), []))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> stepFollowingHerPageSendsNothing(w, "followHerPage", followHerPage(w, herMove, by_), []))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> stepEffectsRequireCurrentContext(w, followHerPage(w, herMove, by_), []))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> stepCommitmentSwitchRetainsRecords(w, "followHerPage", followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "followHerPage", followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> stepRestoringKeepsEveryRecord(w, "followHerPage", followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "followHerPage", followHerPage(w, herMove, by_)))
  ensures (inv(w) ==> canFollowHerPage(w, herMove, by_) ==> stepAHeldTaskDoesNotAdvance(w, "followHerPage", followHerPage(w, herMove, by_)))
{
  if inv(w) && canFollowHerPage(w, herMove, by_) {
    ComponentInvariants(w);
    app__browser_pageMoved_ensures(w.browser, herMove.unexpected.destination);
    var after := followHerPage(w, herMove, by_);
    assert after.browser == app__browser_pageMoved(w.browser, herMove.unexpected.destination);
    assert app__browser_inv(after.browser);
  }
}

lemma RestoredRecords(w: Workspace, savedCommitments: SavedCommitments, by_: WorkspaceActor)
  ensures |restoreCommitments(w, savedCommitments, by_).otherCommitments| == |w.otherCommitments| + |savedCommitments.records|
  ensures forall i :: 0 <= i < |w.otherCommitments| ==>
    (restoreCommitments(w, savedCommitments, by_).otherCommitments[i] == w.otherCommitments[i])
  ensures forall i :: 0 <= i < |savedCommitments.records| ==>
    (restoreCommitments(w, savedCommitments, by_).otherCommitments[|w.otherCommitments| + i] ==
      app__commitment_restart(savedCommitments.records[i], app__task_TaskActor.Store))
  ensures restoreCommitments(w, savedCommitments, by_) ==
    w.(otherCommitments := restoreCommitments(w, savedCommitments, by_).otherCommitments)
{
}

lemma RestoredMember(w: Workspace, savedCommitments: SavedCommitments, by_: WorkspaceActor, p: app__commitment_Commitment)
  requires p in savedCommitments.records
  ensures app__commitment_restart(p, app__task_TaskActor.Store) in restoreCommitments(w, savedCommitments, by_).otherCommitments
  ensures app__commitment_restart(p, app__task_TaskActor.Store) in commitmentRecords(restoreCommitments(w, savedCommitments, by_))
{
  RestoredRecords(w, savedCommitments, by_);
  var after := restoreCommitments(w, savedCommitments, by_);
  var i :| 0 <= i < |savedCommitments.records| && savedCommitments.records[i] == p;
  assert after.otherCommitments[|w.otherCommitments| + i] == app__commitment_restart(p, app__task_TaskActor.Store);
}

lemma SavedRecordsView(w: Workspace, savedCommitments: SavedCommitments, by_: WorkspaceActor)
  requires canRestoreCommitments(w, savedCommitments, by_)
  ensures forall p :: p in savedCommitments.records ==>
    p.key.owner == savedCommitments.owner && !p.stage.Empty? && app__commitment_validCommitment(p) &&
    !p.durable.result.NotSubmitted? && commitmentByKey(w, p.key).stage.Empty? &&
    |ProofLib.Filter((other: app__commitment_Commitment) => (other.key == p.key), savedCommitments.records)| == 1
{
}

lemma SavedRecordsDistinct(w: Workspace, savedCommitments: SavedCommitments, by_: WorkspaceActor)
  requires canRestoreCommitments(w, savedCommitments, by_)
  ensures ProofLib.DistinctBy(savedCommitments.records, (p: app__commitment_Commitment) => p.key)
{
  SavedRecordsView(w, savedCommitments, by_);
  forall i, j | 0 <= i < |savedCommitments.records| && 0 <= j < |savedCommitments.records| && i != j
    ensures savedCommitments.records[i].key != savedCommitments.records[j].key
  {
    var p := savedCommitments.records[i];
    assert p in savedCommitments.records;
    if savedCommitments.records[j].key == p.key {
      ProofLib.FilterTwo((other: app__commitment_Commitment) => (other.key == p.key), savedCommitments.records, i, j);
    }
  }
}

lemma SavedRecordIsNew(w: Workspace, savedCommitments: SavedCommitments, by_: WorkspaceActor, p: app__commitment_Commitment)
  requires alwaysCommitmentRegistryIsCanonical(w)
  requires canRestoreCommitments(w, savedCommitments, by_)
  requires p in savedCommitments.records
  ensures w.commitment.stage.Empty? || w.commitment.key != p.key
  ensures forall q :: q in w.otherCommitments ==> q.key != p.key
{
  SavedRecordsView(w, savedCommitments, by_);
  RegistryFilterView(w);
  RegistryDistinct(w);
  if w.commitment.stage.Empty? || w.commitment.key != p.key {
    forall q | q in w.otherCommitments
      ensures q.key != p.key
    {
      if q.key == p.key {
        RegistryStoredExact(w.otherCommitments, q);
        assert storedCommitment(p.key, w.otherCommitments) == q;
      }
    }
  }
}

lemma RestoredRegistry(w: Workspace, savedCommitments: SavedCommitments, by_: WorkspaceActor)
  requires alwaysCommitmentRegistryIsCanonical(w)
  requires canRestoreCommitments(w, savedCommitments, by_)
  ensures alwaysCommitmentRegistryIsCanonical(restoreCommitments(w, savedCommitments, by_))
{
  var after := restoreCommitments(w, savedCommitments, by_);
  var size := |w.otherCommitments|;
  RestoredRecords(w, savedCommitments, by_);
  RegistryFilterView(w);
  RegistryDistinct(w);
  SavedRecordsView(w, savedCommitments, by_);
  SavedRecordsDistinct(w, savedCommitments, by_);
  forall i, j | 0 <= i < |after.otherCommitments| && 0 <= j < |after.otherCommitments| && i != j
    ensures after.otherCommitments[i].key != after.otherCommitments[j].key
  {
    if i >= size {
      var p := savedCommitments.records[i - size];
      assert after.otherCommitments[size + (i - size)] == app__commitment_restart(p, app__task_TaskActor.Store);
      SavedRecordIsNew(w, savedCommitments, by_, p);
    }
    if j >= size {
      var q := savedCommitments.records[j - size];
      assert after.otherCommitments[size + (j - size)] == app__commitment_restart(q, app__task_TaskActor.Store);
      SavedRecordIsNew(w, savedCommitments, by_, q);
    }
  }
  forall p | p in after.otherCommitments
    ensures !p.stage.Empty? && !p.live && !p.fresh_ && !p.readBack
    ensures after.commitment.stage.Empty? || p.key != after.commitment.key
  {
    var i :| 0 <= i < |after.otherCommitments| && after.otherCommitments[i] == p;
    if i >= size {
      var saved_ := savedCommitments.records[i - size];
      assert after.otherCommitments[size + (i - size)] == app__commitment_restart(saved_, app__task_TaskActor.Store);
      SavedRecordIsNew(w, savedCommitments, by_, saved_);
    } else {
      assert p == w.otherCommitments[i];
    }
  }
  RegistryFromDistinct(after);
}

lemma restoreCommitments_ensures(w: Workspace, savedCommitments: SavedCommitments, by_: WorkspaceActor)
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> alwaysDeviceRules(restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> alwaysBrowserRules(restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> alwaysAssistantRules(restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> alwaysExecutionRules(restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> alwaysCommitmentRules(restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> alwaysCommitmentRegistryIsCanonical(restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> alwaysCommitmentAssociation(restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> alwaysCommitmentUsesCanonicalIdentity(restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> alwaysCommitmentReviewUsesCurrentContext(restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> alwaysPausedCommitmentCannotSubmit(restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> alwaysOneTask(restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> alwaysPausedTogether(restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> alwaysCurrentBeforeAction(restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> alwaysRecordingHasPermission(restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> alwaysOperationHasVisibleTask(restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> alwaysEvidenceVersionsAreNonnegative(restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> alwaysWakeRules(restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> alwaysActiveWakePausesWebsiteWork(restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> alwaysPreferencesRules(restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> alwaysTheStepLineCountsWithinThePlan(restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> stepInterruptionsKeepTask(w, "restoreCommitments", restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> stepWakeNeverDispatchesWebsite(w, "restoreCommitments", restoreCommitments(w, savedCommitments, by_), []))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> stepFollowingHerPageSendsNothing(w, "restoreCommitments", restoreCommitments(w, savedCommitments, by_), []))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> stepEffectsRequireCurrentContext(w, restoreCommitments(w, savedCommitments, by_), []))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> stepCommitmentSwitchRetainsRecords(w, "restoreCommitments", restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "restoreCommitments", restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> stepRestoringKeepsEveryRecord(w, "restoreCommitments", restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "restoreCommitments", restoreCommitments(w, savedCommitments, by_)))
  ensures (inv(w) ==> canRestoreCommitments(w, savedCommitments, by_) ==> stepAHeldTaskDoesNotAdvance(w, "restoreCommitments", restoreCommitments(w, savedCommitments, by_)))
{
  if inv(w) && canRestoreCommitments(w, savedCommitments, by_) {
    ComponentInvariants(w);
    var after := restoreCommitments(w, savedCommitments, by_);
    RestoredRecords(w, savedCommitments, by_);
    RestoredRegistry(w, savedCommitments, by_);
    SavedRecordsView(w, savedCommitments, by_);
    forall p | p in after.otherCommitments
      ensures app__commitment_validCommitment(p)
    {
      var i :| 0 <= i < |after.otherCommitments| && after.otherCommitments[i] == p;
      if i >= |w.otherCommitments| {
        var saved_ := savedCommitments.records[i - |w.otherCommitments|];
        assert after.otherCommitments[|w.otherCommitments| + (i - |w.otherCommitments|)] == app__commitment_restart(saved_, app__task_TaskActor.Store);
        app__commitment_restart_ensures(saved_, app__task_TaskActor.Store);
      } else {
        assert p == w.otherCommitments[i];
      }
    }
    forall prior | prior in commitmentRecords(w)
      ensures exists p :: p in commitmentRecords(after) && p == prior
    {
      if prior in w.otherCommitments {
        var i :| 0 <= i < |w.otherCommitments| && w.otherCommitments[i] == prior;
        assert after.otherCommitments[i] == prior;
        assert prior in after.otherCommitments;
      }
      assert prior in commitmentRecords(after);
    }
  }
}

lemma lawRestoringRecordsSendsNothing_ensures(w: Workspace, savedCommitments: SavedCommitments, by_: WorkspaceActor)
  ensures (lawRestoringRecordsSendsNothing(w, savedCommitments, by_) == true)
{
  if canRestoreCommitments(w, savedCommitments, by_) {
    var after := restoreCommitments(w, savedCommitments, by_);
    RestoredRecords(w, savedCommitments, by_);
    forall prior | prior in savedCommitments.records
      ensures (exists p :: p in after.otherCommitments && (((sameDurableCommitmentRecord(prior, p) && (p.result == prior.durable.result)) && !(p.live)) && !(p.confirmed)))
    {
      RestoredMember(w, savedCommitments, by_, prior);
      var restored := app__commitment_restart(prior, app__task_TaskActor.Store);
      assert restored in after.otherCommitments;
      assert sameDurableCommitmentRecord(prior, restored);
    }
  }
}

lemma AttemptsMember(w: Workspace, owner: string, lookedAt: seq<app__task_Subject>, p: app__commitment_Commitment)
  ensures p in attemptsToLookAt(w, owner, lookedAt) <==>
    (p in commitmentRecords(w) &&
      (((mayHaveBeenSent(p) && (p.key.owner == owner)) && !((p.key in lookedAt))) && (((p.key != w.commitment.key) || (w.commitmentTask == "")) || !(app__assistant_unfinished(w.assistant)))))
{
  assert attemptsToLookAt(w, owner, lookedAt) ==
    ProofLib.Filter((p: app__commitment_Commitment) => (((mayHaveBeenSent(p) && (p.key.owner == owner)) && !((p.key in lookedAt))) && (((p.key != w.commitment.key) || (w.commitmentTask == "")) || !(app__assistant_unfinished(w.assistant)))), commitmentRecords(w));
  ProofLib.FilterMember((p: app__commitment_Commitment) => (((mayHaveBeenSent(p) && (p.key.owner == owner)) && !((p.key in lookedAt))) && (((p.key != w.commitment.key) || (w.commitmentTask == "")) || !(app__assistant_unfinished(w.assistant)))), commitmentRecords(w), p);
}

lemma lawAnAttemptThatMayHaveBeenSentHoldsBackAnother_ensures(w: Workspace, savedCommitments: SavedCommitments, by_: WorkspaceActor, key: app__task_Subject)
  ensures (lawAnAttemptThatMayHaveBeenSentHoldsBackAnother(w, savedCommitments, by_, key) == true)
{
  if canRestoreCommitments(w, savedCommitments, by_) {
    var after := restoreCommitments(w, savedCommitments, by_);
    RestoredRecords(w, savedCommitments, by_);
    forall p | p in savedCommitments.records && p.durable.result.Unknown?
      ensures !(((key != p.key) && (key.owner == p.key.owner))) || !(mayOpenAnotherReview(after, key, [], [p.key.origin]))
      ensures !((exists other :: other in attemptsToLookAt(after, savedCommitments.owner, [p.key]) && !((other.key != p.key))))
    {
      RestoredMember(w, savedCommitments, by_, p);
      var restored := app__commitment_restart(p, app__task_TaskActor.Store);
      assert restored.key == p.key && restored.result.Unknown? && mayHaveBeenSent(restored);
      assert p.key.origin in [p.key.origin];
      forall other | other in attemptsToLookAt(after, savedCommitments.owner, [p.key])
        ensures other.key != p.key
      {
        AttemptsMember(after, savedCommitments.owner, [p.key], other);
        assert p.key in [p.key];
      }
    }
  }
}

lemma lawHerWordThatSheLookedCountsForOneAttempt_ensures(w: Workspace, savedCommitments: SavedCommitments, by_: WorkspaceActor, key: app__task_Subject)
  ensures (lawHerWordThatSheLookedCountsForOneAttempt(w, savedCommitments, by_, key) == true)
{
  if canRestoreCommitments(w, savedCommitments, by_) {
    var after := restoreCommitments(w, savedCommitments, by_);
    RestoredRecords(w, savedCommitments, by_);
    forall p | p in savedCommitments.records && ((p.durable.result.Unknown? && (key != p.key)) && (w.commitment.key != p.key))
      ensures exists other :: other in attemptsToLookAt(after, p.key.owner, [key]) && (other.key == p.key)
    {
      RestoredMember(w, savedCommitments, by_, p);
      var restored := app__commitment_restart(p, app__task_TaskActor.Store);
      assert restored.key == p.key && mayHaveBeenSent(restored);
      AttemptsMember(after, p.key.owner, [key], restored);
      assert restored in attemptsToLookAt(after, p.key.owner, [key]);
    }
  }
}

lemma VerifyFrame(w: Workspace, currentVerification: CurrentVerification, by_: WorkspaceActor)
  requires inv(w)
  requires canVerifyStep(w, currentVerification, by_)
  ensures alwaysDeviceRules(verifyStep(w, currentVerification, by_))
  ensures alwaysBrowserRules(verifyStep(w, currentVerification, by_))
  ensures alwaysEvidenceVersionsAreNonnegative(verifyStep(w, currentVerification, by_))
  ensures alwaysWakeRules(verifyStep(w, currentVerification, by_))
  ensures alwaysPreferencesRules(verifyStep(w, currentVerification, by_))
  ensures alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(verifyStep(w, currentVerification, by_))
  ensures alwaysTheStepLineCountsWithinThePlan(verifyStep(w, currentVerification, by_))
  ensures alwaysRecordingHasPermission(verifyStep(w, currentVerification, by_))
{
}

lemma VerifyTask(w: Workspace, currentVerification: CurrentVerification, by_: WorkspaceActor)
  requires inv(w)
  requires canVerifyStep(w, currentVerification, by_)
  ensures alwaysOneTask(verifyStep(w, currentVerification, by_))
  ensures alwaysPausedTogether(verifyStep(w, currentVerification, by_))
  ensures alwaysCurrentBeforeAction(verifyStep(w, currentVerification, by_))
  ensures alwaysOperationHasVisibleTask(verifyStep(w, currentVerification, by_))
  ensures alwaysActiveWakePausesWebsiteWork(verifyStep(w, currentVerification, by_))
{
}

lemma VerifyExecution(w: Workspace, currentVerification: CurrentVerification, by_: WorkspaceActor)
  requires inv(w)
  requires canVerifyStep(w, currentVerification, by_)
  ensures alwaysExecutionRules(verifyStep(w, currentVerification, by_))
{
  var verified := app__execution_verify(w.execution, currentVerification.website, app__execution_ExecutionActor.BrowserBridge);
  if app__execution_unclear(currentVerification.website) {
    app__execution_invalidate_ensures(w.execution, app__execution_ExecutionActor.BrowserBridge);
  } else if !currentVerification.website.matches {
    assert app__execution_inv(verified);
    app__execution_pause_ensures(verified, app__execution_ExecutionActor.BrowserBridge);
  }
}

lemma VerifyReview(w: Workspace, currentVerification: CurrentVerification, by_: WorkspaceActor)
  requires inv(w)
  requires canVerifyStep(w, currentVerification, by_)
  ensures alwaysCommitmentAssociation(verifyStep(w, currentVerification, by_))
  ensures alwaysCommitmentReviewUsesCurrentContext(verifyStep(w, currentVerification, by_))
  ensures alwaysPausedCommitmentCannotSubmit(verifyStep(w, currentVerification, by_))
{
  assert w.execution.phase.InFlight?;
  assert !w.commitment.fresh_;
  RegistryQuietCommitment(w.commitment);
  var after := verifyStep(w, currentVerification, by_);
  assert !after.commitment.fresh_;
  assert after.commitment.stage.Empty? == w.commitment.stage.Empty?;
  assert after.commitmentTask == w.commitmentTask;
  assert after.assistant.taskId == w.assistant.taskId;
}

lemma VerifyComponents(w: Workspace, currentVerification: CurrentVerification, by_: WorkspaceActor)
  requires inv(w)
  requires canVerifyStep(w, currentVerification, by_)
  ensures alwaysAssistantRules(verifyStep(w, currentVerification, by_))
  ensures alwaysCommitmentRules(verifyStep(w, currentVerification, by_))
  ensures alwaysCommitmentRegistryIsCanonical(verifyStep(w, currentVerification, by_))
  ensures alwaysCommitmentUsesCanonicalIdentity(verifyStep(w, currentVerification, by_))
{
  QuietComponents(w);
  RegistryQuietCommitment(w.commitment);
  if currentVerification.website.matches || app__execution_unclear(currentVerification.website) {
    app__assistant_receiveStep_ensures(w.assistant, w.assistant.taskId, currentVerification.taskVersion, w.assistant.operation, currentVerification.checkpoint, currentVerification.website.matches && currentVerification.needsUser, app__conversation_ConversationActor.ConversationRuntime);
  }
  if app__commitment_canInvalidate(w.commitment, app__task_TaskActor.Host) {
    app__commitment_invalidate_ensures(w.commitment, app__task_TaskActor.Host);
  }
  RegistryFilterView(w);
  RegistryFilterView(verifyStep(w, currentVerification, by_));
}

lemma VerifyInvariant(w: Workspace, currentVerification: CurrentVerification, by_: WorkspaceActor)
  requires inv(w)
  requires canVerifyStep(w, currentVerification, by_)
  ensures inv(verifyStep(w, currentVerification, by_))
{
  hide *;
  reveal inv;
  VerifyFrame(w, currentVerification, by_);
  VerifyReview(w, currentVerification, by_);
  VerifyTask(w, currentVerification, by_);
  VerifyComponents(w, currentVerification, by_);
  VerifyExecution(w, currentVerification, by_);
}

lemma VerifyTransitionFacts(w: Workspace, currentVerification: CurrentVerification, by_: WorkspaceActor)
  requires inv(w)
  requires canVerifyStep(w, currentVerification, by_)
  ensures stepInterruptionsKeepTask(w, "verifyStep", verifyStep(w, currentVerification, by_))
  ensures stepWakeNeverDispatchesWebsite(w, "verifyStep", verifyStep(w, currentVerification, by_), [])
  ensures stepFollowingHerPageSendsNothing(w, "verifyStep", verifyStep(w, currentVerification, by_), [])
  ensures stepEffectsRequireCurrentContext(w, verifyStep(w, currentVerification, by_), [])
  ensures stepCommitmentSwitchRetainsRecords(w, "verifyStep", verifyStep(w, currentVerification, by_))
  ensures stepDepartureKeepsCommitmentAttempt(w, "verifyStep", verifyStep(w, currentVerification, by_))
  ensures stepRestoringKeepsEveryRecord(w, "verifyStep", verifyStep(w, currentVerification, by_))
  ensures stepAnotherSitesPageNeverMovesTheTask(w, "verifyStep", verifyStep(w, currentVerification, by_))
  ensures stepAHeldTaskDoesNotAdvance(w, "verifyStep", verifyStep(w, currentVerification, by_))
{
  RegistryQuietCommitment(w.commitment);
}

lemma verifyStep_ensures(w: Workspace, currentVerification: CurrentVerification, by_: WorkspaceActor)
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> alwaysDeviceRules(verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> alwaysBrowserRules(verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> alwaysAssistantRules(verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> alwaysExecutionRules(verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> alwaysCommitmentRules(verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> alwaysCommitmentRegistryIsCanonical(verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> alwaysCommitmentAssociation(verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> alwaysCommitmentUsesCanonicalIdentity(verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> alwaysCommitmentReviewUsesCurrentContext(verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> alwaysPausedCommitmentCannotSubmit(verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> alwaysOneTask(verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> alwaysPausedTogether(verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> alwaysCurrentBeforeAction(verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> alwaysRecordingHasPermission(verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> alwaysOperationHasVisibleTask(verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> alwaysEvidenceVersionsAreNonnegative(verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> alwaysWakeRules(verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> alwaysActiveWakePausesWebsiteWork(verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> alwaysPreferencesRules(verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> alwaysPageReadingOnlyOnTheBrowserWithGraceOpen(verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> alwaysTheStepLineCountsWithinThePlan(verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> stepInterruptionsKeepTask(w, "verifyStep", verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> stepWakeNeverDispatchesWebsite(w, "verifyStep", verifyStep(w, currentVerification, by_), []))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> stepFollowingHerPageSendsNothing(w, "verifyStep", verifyStep(w, currentVerification, by_), []))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> stepEffectsRequireCurrentContext(w, verifyStep(w, currentVerification, by_), []))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> stepCommitmentSwitchRetainsRecords(w, "verifyStep", verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> stepDepartureKeepsCommitmentAttempt(w, "verifyStep", verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> stepRestoringKeepsEveryRecord(w, "verifyStep", verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> stepAnotherSitesPageNeverMovesTheTask(w, "verifyStep", verifyStep(w, currentVerification, by_)))
  ensures (inv(w) ==> canVerifyStep(w, currentVerification, by_) ==> stepAHeldTaskDoesNotAdvance(w, "verifyStep", verifyStep(w, currentVerification, by_)))
{
  if inv(w) && canVerifyStep(w, currentVerification, by_) {
    VerifyInvariant(w, currentVerification, by_);
    VerifyTransitionFacts(w, currentVerification, by_);
  }
}
