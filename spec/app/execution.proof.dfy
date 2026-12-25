lemma AddressCandidatesWithTheSource(addressCandidates: seq<AddressCandidate>, wantedDomain: string, addressSource: AddressSource)
  ensures addressFrom(addressCandidates, wantedDomain, addressSource) == nthOr0_app__execution(ProofLib.Filter((c: AddressCandidate) => ((c.domain == wantedDomain) && (c.source == addressSource)), addressCandidates), 0, noAddressCandidate).address
{
}

lemma AnAddressComesFromACandidate(addressCandidates: seq<AddressCandidate>, wantedDomain: string, addressSource: AddressSource)
  ensures addressFrom(addressCandidates, wantedDomain, addressSource) != "" ==> exists c :: c in addressCandidates && ((c.address == addressFrom(addressCandidates, wantedDomain, addressSource)) && (c.domain == wantedDomain))
{
  AddressCandidatesWithTheSource(addressCandidates, wantedDomain, addressSource);
  var found := ProofLib.Filter((c: AddressCandidate) => ((c.domain == wantedDomain) && (c.source == addressSource)), addressCandidates);
  if |found| > 0 {
    assert found[0] in found;
    ProofLib.FilterMember((c: AddressCandidate) => ((c.domain == wantedDomain) && (c.source == addressSource)), addressCandidates, found[0]);
    assert found[0].address == addressFrom(addressCandidates, wantedDomain, addressSource);
  }
}

lemma lawOnlyACandidateOfThatWebsiteOpens_ensures(addressCandidates: seq<AddressCandidate>, wantedDomain: string)
  ensures (lawOnlyACandidateOfThatWebsiteOpens(addressCandidates, wantedDomain) == true)
{
  AnAddressComesFromACandidate(addressCandidates, wantedDomain, FromBill);
  AnAddressComesFromACandidate(addressCandidates, wantedDomain, FromSavedLogin);
  AnAddressComesFromACandidate(addressCandidates, wantedDomain, FromHerWords);
  AnAddressComesFromACandidate(addressCandidates, wantedDomain, FromHerShortcut);
  AnAddressComesFromACandidate(addressCandidates, wantedDomain, FromKnownSite);
}
