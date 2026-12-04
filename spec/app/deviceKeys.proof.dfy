lemma lawAnsweringHerOnlyQuestionLetsTheTaskGoOn_ensures(r: app__websiteRequests_WebsiteRequests, id: int, choice: app__websiteRequests_Choice, answeredBy: app__websiteRequests_WebsiteActor, workspaceAdmits: bool)
  ensures (lawAnsweringHerOnlyQuestionLetsTheTaskGoOn(r, id, choice, answeredBy, workspaceAdmits) == true)
{
  app__websiteRequests_lawAnsweringTheOnlyMessageReleasesThePage_ensures(r, id, choice, answeredBy);
}

lemma DeviceKeysQuietKeeps(a: app__assistant_Assistant)
  ensures (app__workspace_quietAssistant(a).taskId == a.taskId && app__workspace_quietAssistant(a).goal == a.goal && app__workspace_quietAssistant(a).conversation.messages == a.conversation.messages && app__workspace_quietAssistant(a).conversation.draft == a.conversation.draft)
{
}

lemma DeviceKeysInterruptedKeeps(device: app__shell_Shell, b: app__browser_Browser, w: app__workspace_Workspace)
  ensures (app__workspace_interrupted(device, b, w).assistant.taskId == w.assistant.taskId && app__workspace_interrupted(device, b, w).assistant.goal == w.assistant.goal && app__workspace_interrupted(device, b, w).assistant.conversation.messages == w.assistant.conversation.messages && app__workspace_interrupted(device, b, w).assistant.conversation.draft == (if app__workspace_localPasswordCommands(device) != app__workspace_localPasswordCommands(w.device) then "" else w.assistant.conversation.draft))
{
  hide *;
  reveal app__workspace_interrupted, app__conversation_editDraft, app__assistant_dismissKeyboard;
  DeviceKeysQuietKeeps(w.assistant);
}

lemma DeviceKeysChangePageKeeps(w: app__workspace_Workspace, input: app__browserControls_BrowserInput)
  ensures (app__workspace_changePage(w, input, app__workspace_WorkspaceActor.Person).assistant.taskId == w.assistant.taskId && app__workspace_changePage(w, input, app__workspace_WorkspaceActor.Person).assistant.goal == w.assistant.goal && app__workspace_changePage(w, input, app__workspace_WorkspaceActor.Person).assistant.conversation.messages == w.assistant.conversation.messages && app__workspace_changePage(w, input, app__workspace_WorkspaceActor.Person).assistant.conversation.draft == w.assistant.conversation.draft)
{
  hide *;
  reveal app__workspace_changePage, app__assistant_focusWebsite, app__assistant_dismissKeyboard;
  DeviceKeysInterruptedKeeps(w.device, app__browserControls_control(w.browser, input, app__browserControls_BrowserControlActor.BrowserControlUser), w);
}

lemma DeviceKeysInteractKeeps(w: app__workspace_Workspace, input: app__interaction_Interaction)
  requires input == app__interaction_Interaction.DismissKeyboard || input == Resize(false)
  ensures (app__workspace_interact(w, input, app__workspace_WorkspaceActor.Person).assistant.taskId == w.assistant.taskId && app__workspace_interact(w, input, app__workspace_WorkspaceActor.Person).assistant.goal == w.assistant.goal && app__workspace_interact(w, input, app__workspace_WorkspaceActor.Person).assistant.conversation.messages == w.assistant.conversation.messages && app__workspace_interact(w, input, app__workspace_WorkspaceActor.Person).assistant.conversation.draft == w.assistant.conversation.draft)
{
  hide *;
  reveal app__workspace_interact, app__workspace_afterInteraction, app__interaction_interact, app__assistant_supersede, app__assistant_dismissKeyboard, app__assistant_resize;
}

lemma DeviceKeysVisitHomeKeeps(w: app__workspace_Workspace)
  requires !w.device.surface.Home?
  ensures (app__workspace_visit(w, app__shell_Surface.Home, app__workspace_WorkspaceActor.Person).assistant.taskId == w.assistant.taskId && app__workspace_visit(w, app__shell_Surface.Home, app__workspace_WorkspaceActor.Person).assistant.goal == w.assistant.goal && app__workspace_visit(w, app__shell_Surface.Home, app__workspace_WorkspaceActor.Person).assistant.conversation.messages == w.assistant.conversation.messages && app__workspace_visit(w, app__shell_Surface.Home, app__workspace_WorkspaceActor.Person).assistant.conversation.draft == w.assistant.conversation.draft)
{
  hide *;
  reveal app__workspace_visit, app__workspace_makeRoomForRail, app__assistant_resize, app__shell_isTaskSurface, app__shell_openSurface, app__workspace_localPasswordCommands;
  DeviceKeysInterruptedKeeps(app__shell_openSurface(w.device, app__shell_Surface.Home), w.browser, w);
}

lemma DeviceKeysMainCardsKeeps(w: app__workspace_Workspace)
  requires w.device.surface.Home?
  ensures (app__workspace_chooseHomePage(w, app__shell_HomePage.MainCards, app__workspace_WorkspaceActor.Person).assistant.taskId == w.assistant.taskId && app__workspace_chooseHomePage(w, app__shell_HomePage.MainCards, app__workspace_WorkspaceActor.Person).assistant.goal == w.assistant.goal && app__workspace_chooseHomePage(w, app__shell_HomePage.MainCards, app__workspace_WorkspaceActor.Person).assistant.conversation.messages == w.assistant.conversation.messages && app__workspace_chooseHomePage(w, app__shell_HomePage.MainCards, app__workspace_WorkspaceActor.Person).assistant.conversation.draft == (if w.device.homePage.PasswordsCard? then "" else w.assistant.conversation.draft))
{
  hide *;
  reveal app__workspace_chooseHomePage, app__shell_chooseHomePage, app__workspace_localPasswordCommands;
  DeviceKeysInterruptedKeeps(app__shell_chooseHomePage(w.device, app__shell_HomePage.MainCards), w.browser, w);
}

lemma DeviceKeysPopoverKeeps(w: app__workspace_Workspace)
  ensures (app__workspace_dismissPopover(w, app__workspace_WorkspaceActor.Person).assistant.taskId == w.assistant.taskId && app__workspace_dismissPopover(w, app__workspace_WorkspaceActor.Person).assistant.goal == w.assistant.goal && app__workspace_dismissPopover(w, app__workspace_WorkspaceActor.Person).assistant.conversation.messages == w.assistant.conversation.messages && app__workspace_dismissPopover(w, app__workspace_WorkspaceActor.Person).assistant.conversation.draft == w.assistant.conversation.draft)
{
  hide *;
  reveal app__workspace_dismissPopover, app__shell_dismissPopover, app__workspace_localPasswordCommands;
  DeviceKeysInterruptedKeeps(app__shell_dismissPopover(w.device), w.browser, w);
}

lemma DeviceKeysBackSurface(shell: app__shell_Shell, a: app__assistant_Assistant, b: app__browser_Browser, r: app__websiteRequests_WebsiteRequests, history: app__surface_PrivateHistory)
  ensures backAction(shell, a, b, r, history).GoHome? ==> !shell.surface.Home?
  ensures backAction(shell, a, b, r, history).ShowMainCards? ==> shell.surface.Home?
{
  hide *;
  reveal backAction;
}

lemma lawBackClearsADraftOnlyLeavingThePasswordsCard_ensures(shell: app__shell_Shell, drafting: app__assistant_Assistant, b: app__browser_Browser, r: app__websiteRequests_WebsiteRequests, history: app__surface_PrivateHistory)
  ensures (lawBackClearsADraftOnlyLeavingThePasswordsCard(shell, drafting, b, r, history) == true)
{
  hide *;
  reveal lawBackClearsADraftOnlyLeavingThePasswordsCard, afterBack, workspaceOf;
  var w := workspaceOf(shell, drafting, b);
  assert w.device == shell && w.assistant == drafting;
  DeviceKeysBackSurface(shell, drafting, b, r, history);
  var chosen := backAction(shell, drafting, b, r, history);
  match chosen {
    case DismissPopover => DeviceKeysPopoverKeeps(w);
    case DismissAddress => DeviceKeysChangePageKeeps(w, app__browserControls_BrowserInput.DismissAddress);
    case DismissKeyboard => DeviceKeysInteractKeeps(w, app__interaction_Interaction.DismissKeyboard);
    case CollapseGrace => DeviceKeysInteractKeeps(w, Resize(false));
    case PageBack => DeviceKeysChangePageKeeps(w, app__browserControls_BrowserInput.Back);
    case GoHome => DeviceKeysVisitHomeKeeps(w);
    case ShowMainCards => DeviceKeysMainCardsKeeps(w);
    case _ =>
  }
}
