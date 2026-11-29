# Grace Caregiver Companion App

The Caregiver Companion App (`apps/companion`) is a first-class iOS and Android mobile application built on Capacitor 8, React 19, Tailwind CSS v4, `@repo/ui`, VibeLang on Effect 4, and the Quint-generated state machines under `gen/`. All real-time calling, remote screen rendering, zero-knowledge cryptography, document scanning, and critical alert delivery execute in five thin native Swift and Kotlin plugins (`GraceVoip`, `GraceRtc`, `GraceVault`, `GraceScanner`, and `GraceAlerts`) rather than inside WebView JavaScript. The companion app declares zero Android `AccessibilityService` permissions and zero `MediaProjection` capture permissions, acting strictly as a viewer and remote DataChannel client.

The app locks a five-tab bottom navigation structure — **Today**, **Calendar**, **Services**, **Help & Screen**, and **Vault & Circle** — unifying the visual clarity of Companion Prototypes 1 and 2 into the single shared token source `packages/design-system/tokens.json` with no second token set. Headers and copy always render the senior's chosen display name rather than hardcoding `"Mum"`, so the interface adapts cleanly to any family relationship or paid `CareHelper`. Semantic colors assign `#9D8BF0` periwinkle to primary actions, `#3266AD` info blue to Grace delivery receipts and reminders, `#E9F47C` chartreuse strictly to live signals (`Today`, `Now`, unread/task badges), `#5E9E4B` to visits, `#4A3428` espresso to secondary keylines, and reserve `#141414` Ink exclusively for Stop Sharing and Emergency Cancel controls across both the senior tablet and caregiver companion.

- [Today daily rhythm digest and tablet health](./todayDigest.md)
- [Shared senior and caregiver calendar with private external sync](./sharedCalendar.md)
- [Services hub for concierge tasks, quotes and caregiver co-sign](./servicesHub.md)
- [Help and Screen remote assistance, calling and emergency response](./remoteHelp.md)
- [Vault and Circle passwords, documents, scopes and audit log](./vaultManager.md)
- [Push notifications, alert tiers and zero-PHI relay routing](./notifications.md)

## Story: Keep companion navigation, naming and semantic tokens consistent

> As a family caregiver or care helper on iOS or Android, I want predictable five-tab navigation, the senior's real name in every header, and unambiguous Stop and Cancel colors matching the senior tablet so I never misread an urgent control.

### The companion app exposes the five locked primary tabs on distinct routes

The bottom bar always exposes exactly five primary destinations: Today, Calendar, Services, Help & Screen, and Vault & Circle. Every tab resolves to its own distinct route slug so deep links from push notifications and handoffs land unambiguously on the intended destination.

```quint
type CompanionTab = TodayTab | CalendarTab | ServicesTab | HelpScreenTab | VaultCircleTab

pure def tabRoute(tab: CompanionTab): str =
  match tab {
    | TodayTab => "today"
    | CalendarTab => "calendar"
    | ServicesTab => "services"
    | HelpScreenTab => "help-screen"
    | VaultCircleTab => "vault-circle"
  }

pure def lawEachTabHasDistinctRoute(leftTab: CompanionTab, rightTab: CompanionTab): bool =
  (tabRoute(leftTab) == tabRoute(rightTab)) iff (leftTab == rightTab)
```

### Headers display the senior's chosen name and never hardcode Mum

Every caregiver header, notification preview template, and calendar announcement prompt reads the senior's configured display name dynamically. When a profile has not yet stored a display name, the companion falls back to a neutral generic label and never substitutes a hardcoded `"Mum"`.

```quint
pure val fallbackSeniorLabel: str = "Care recipient"

pure def resolvedSeniorLabel(chosenName: str): str =
  if (chosenName != "") chosenName else fallbackSeniorLabel

pure def lawFallbackNeverHardcodesMum(chosenName: str): bool =
  (chosenName == "" implies resolvedSeniorLabel(chosenName) != "Mum") and
  (chosenName != "" implies resolvedSeniorLabel(chosenName) == chosenName)

pure val chosenNameValues = Set("", "Margaret", "Arthur", "Mum")
```

### Ink black #141414 is reserved exclusively for Stop and Emergency Cancel

All companion styles come from `packages/design-system/tokens.json`. Because `#141414` Ink carries Stop Sharing and Emergency Cancel meaning on the senior tablet, no routine primary CTA, receipt, visit card, or signal badge in the companion app may use `#141414`.

```quint
type SemanticTokenRole = PrimaryActionToken | GraceReceiptToken | LiveSignalToken
  | VisitAccentToken | SecondaryKeylineToken | StopCancelToken

pure val inkStopHex: str = "#141414"

pure def semanticTokenHex(role: SemanticTokenRole): str =
  match role {
    | PrimaryActionToken => "#9D8BF0"
    | GraceReceiptToken => "#3266AD"
    | LiveSignalToken => "#E9F47C"
    | VisitAccentToken => "#5E9E4B"
    | SecondaryKeylineToken => "#4A3428"
    | StopCancelToken => "#141414"
  }

pure def lawInkReservedForStopOnly(role: SemanticTokenRole): bool =
  (semanticTokenHex(role) == inkStopHex) iff (role == StopCancelToken)
```
