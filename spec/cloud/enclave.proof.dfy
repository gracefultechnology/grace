// spec/cloud/enclave.md, "Story: Keep a household's photos and papers in one place"
lemma AfterSending(files: seq<HouseholdFile>, sent: HouseholdFile)
  ensures filesAfterSending(files, sent) ==
    (if mediaAdmission(ProofLib.Filter((f: HouseholdFile) => (f.id == sent.id), files), |files|, sent).NewMedia? then files + [sent] else files)
{
}

lemma AfterRemoving(files: seq<HouseholdFile>, id: string)
  ensures filesAfterRemoving(files, id) == ProofLib.Filter((f: HouseholdFile) => (f.id != id), files)
{
}

lemma lawSendingAFileNeverChangesAnother_ensures(files: seq<HouseholdFile>, sent: HouseholdFile)
  ensures (lawSendingAFileNeverChangesAnother(files, sent) == true)
{
  AfterSending(files, sent);
  forall f | f in files
    ensures exists kept :: kept in filesAfterSending(files, sent) && kept == f
  {
    assert f in filesAfterSending(files, sent);
  }
}

lemma lawSendingAFileTwiceKeepsOneRecord_ensures(files: seq<HouseholdFile>, sent: HouseholdFile)
  ensures (lawSendingAFileTwiceKeepsOneRecord(files, sent) == true)
{
  AfterSending(files, sent);
  var sameId := ProofLib.Filter((f: HouseholdFile) => (f.id == sent.id), files);
  if mediaAdmission(sameId, |files|, sent).NewMedia? {
    AfterSending(files + [sent], sent);
    ProofLib.FilterAppend((f: HouseholdFile) => (f.id == sent.id), files, sent);
    assert sameId == [];
    assert ProofLib.Filter((f: HouseholdFile) => (f.id == sent.id), files + [sent]) == [sent];
    assert isSameMedia(sent, sent);
  }
}

lemma lawRemovingAFileLeavesTheOthers_ensures(files: seq<HouseholdFile>, sent: HouseholdFile)
  ensures (lawRemovingAFileLeavesTheOthers(files, sent) == true)
{
  AfterRemoving(files, sent.id);
  forall f | f in files && f.id != sent.id
    ensures exists kept :: kept in filesAfterRemoving(files, sent.id) && kept == f
  {
    ProofLib.FilterMember((g: HouseholdFile) => (g.id != sent.id), files, f);
    assert f in filesAfterRemoving(files, sent.id);
  }
}
