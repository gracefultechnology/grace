lemma SwitchLawForm(c: shared__calling_Call, me: string)
  ensures lawSwitchOnlyWhileSharingWithMe(c, me) == (((((!(showsFacesScreenSwitch(c.(sharePhase := shared__calling_SharePhase.NotSharing), me)) && !(showsFacesScreenSwitch(c.(sharePhase := shared__calling_SharePhase.ShareAsked), me))) && !(showsFacesScreenSwitch(c.(sharePhase := shared__calling_SharePhase.ShareCountdown), me))) && !(showsFacesScreenSwitch(c.(viewers := ProofLib.Filter((set_x: string) => !((set_x in [me])), c.viewers)), me))) && !(showsFacesScreenSwitch(c.(remoteControlEnabled := false, sharePhase := shared__calling_SharePhase.Sharing, viewers := (c.viewers + ProofLib.Filter((set_x: string) => !((set_x in c.viewers)), [me]))), me))) && showsFacesScreenSwitch(c.(videoCallingEnabled := true, remoteControlEnabled := true, sharePhase := shared__calling_SharePhase.Sharing, viewers := (c.viewers + ProofLib.Filter((set_x: string) => !((set_x in c.viewers)), [me]))), me))
{
}

lemma lawSwitchOnlyWhileSharingWithMe_ensures(c: shared__calling_Call, me: string)
  ensures (lawSwitchOnlyWhileSharingWithMe(c, me) == true)
{
  SwitchLawForm(c, me);
  ProofLib.FilterMember((set_x: string) => !((set_x in [me])), c.viewers, me);
  ProofLib.FilterMember((set_x: string) => !((set_x in c.viewers)), [me], me);
}
