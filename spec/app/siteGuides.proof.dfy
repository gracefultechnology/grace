lemma ControlsLabelledFilter(guideStep: GuideStep, guidePage: GuidePage)
  ensures controlsLabelled(guideStep, guidePage) == ProofLib.Filter((el: app__billCues_SiteElement) => (((el.visible && (el.label_ != "")) && (el.label_ in guideStep.labels)) && (!(guideStep.typed) || app__billCues_siteGraceMayFill(el.kind))), guidePage.elements)
{
}

lemma lawATypedStepNamesABox_ensures(siteGuide: SiteGuide, guideStep: GuideStep, guidePage: GuidePage)
  ensures (lawATypedStepNamesABox(siteGuide, guideStep, guidePage) == true)
{
  ControlsLabelledFilter(guideStep, guidePage);
  var found := controlsLabelled(guideStep, guidePage);
  if |found| == 1 {
    assert found[0] in found;
    ProofLib.FilterMember((el: app__billCues_SiteElement) => (((el.visible && (el.label_ != "")) && (el.label_ in guideStep.labels)) && (!(guideStep.typed) || app__billCues_siteGraceMayFill(el.kind))), guidePage.elements, found[0]);
    assert found[0] in guidePage.elements;
  }
}
