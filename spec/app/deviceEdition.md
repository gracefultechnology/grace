# What this tablet lets Grace do

The same Grace runs in three places: as an app on Android as it came, as the
managed kiosk on a tablet she owns as Android's device owner, and inside the
Grace OS image. What she may do differs, and so does what she should offer.
Each feature used to work that out for itself. This library is the one answer:
the tablet reports a few facts, the edition and its abilities follow from
them, and [updates](./updates.md) and Settings read them from here. It holds
no state.

The facts come from Android, never from a build flag or a choice in Settings:
whether this is the Grace OS image, whether Grace is the device owner, whether
the image lets Grace install her own updates, whether one of Grace's own
screen-reading services is on, and whether this build can capture the screen.
No build has such a service or such a capture today, so both of those facts
are reported as off. A feature that adds one reports it here and nowhere else.

## Story: Know what Grace can do on this tablet

> As an older adult, I am offered only what my tablet can really do, so Grace
> never tells me she did something this tablet does not let her do.

### Grace OS, a managed tablet and an ordinary tablet are told apart by what Android reports

The Grace OS image is Grace OS whether or not Grace also owns the device. Any
other tablet is managed when Grace is its device owner, and an ordinary tablet
otherwise. About this tablet names the edition.

```quint
type DeviceEdition = OrdinaryTablet | ManagedTablet | GraceOsTablet
type DeviceFacts = { osImage: bool, managed: bool, selfUpdates: bool, otherAppAccess: bool, screenCapture: bool }
pure def editionOf(facts: DeviceFacts): DeviceEdition =
  if (facts.osImage) GraceOsTablet else if (facts.managed) ManagedTablet else OrdinaryTablet
pure def lawEditionFollowsAndroid(facts: DeviceFacts): bool =
  (editionOf(facts) == GraceOsTablet iff facts.osImage) and
  (editionOf(facts) == ManagedTablet iff (facts.managed and not(facts.osImage)))
pure val factsValues: Set[DeviceFacts] = {
  val images = Set(true, false).map(osImage => { osImage: osImage, managed: false, selfUpdates: false, otherAppAccess: false, screenCapture: false })
  val owned = images.union(images.map(facts => { ...facts, managed: true }))
  val updating = owned.union(owned.map(facts => { ...facts, selfUpdates: true }))
  val seeing = updating.union(updating.map(facts => { ...facts, otherAppAccess: true }))
  seeing.union(seeing.map(facts => { ...facts, screenCapture: true }))
}
```

### Being Grace OS is not enough: each ability needs the right Android gives for it

Grace [stays pinned](./shell.md) and [joins Wi-Fi networks](./network.md) only
where she is the device owner, on Grace OS too. She sees other apps only while
her own screen-reading service is on, and shares the screen only where the
build can capture it. She installs updates without asking where she is the
device owner, or on a Grace OS image that gives her that right. An ordinary
tablet gives her none of the first two and always asks before an update,
unless its owner has allowed Grace to install apps.

```quint
type Abilities = { staysPinned: bool, joinsNetworks: bool, seesOtherApps: bool, sharesScreen: bool, updatesSilently: bool }
pure def abilitiesOf(facts: DeviceFacts): Abilities = {
  staysPinned: facts.managed,
  joinsNetworks: facts.managed,
  seesOtherApps: facts.otherAppAccess,
  sharesScreen: facts.screenCapture,
  updatesSilently: facts.managed or (facts.osImage and facts.selfUpdates)
}
pure def lawAnOrdinaryTabletStaysAndroids(facts: DeviceFacts): bool =
  editionOf(facts) == OrdinaryTablet implies
    not(abilitiesOf(facts).staysPinned) and not(abilitiesOf(facts).joinsNetworks) and not(abilitiesOf(facts).updatesSilently)
pure def lawAManagedTabletIsAKiosk(facts: DeviceFacts): bool =
  editionOf(facts) == ManagedTablet implies
    abilitiesOf(facts).staysPinned and abilitiesOf(facts).joinsNetworks and abilitiesOf(facts).updatesSilently
pure def lawOtherAppsAndTheScreenNeedTheirOwnAccess(facts: DeviceFacts): bool =
  (abilitiesOf(facts).seesOtherApps iff facts.otherAppAccess) and (abilitiesOf(facts).sharesScreen iff facts.screenCapture)
```
