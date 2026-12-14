# EnclaveEndpoint

A route of the Grace Zone-1 HIPAA PHI Enclave HTTP interface, declared as an
instance in `spec/cloud/enclave.md` (`import enclaveEndpoint.* from "../kinds/enclaveEndpoint"`).
Generation checks every instance against the Zone-1 BAA, path, anonymous-access,
step-binding, and sender-admission rules below before emitting code.

## An enclave endpoint

### An enclave endpoint names a method, path, step, sender, zone, BAA requirement, audit category, and anonymous policy

`does` names the transition the route drives and `as` who sends it. A `Get`
only reads: it drives no transition and has no sender, both empty. A mutating
method (`Post`, `Put`, `Patch`, or `Delete`) drives a transition of its machine
as a sender that transition's guard admits.

```quint
import machine.* from "../machine"
type Method = Get | Post | Put | Patch | Delete
type Zone = Zone1 | Zone2
type EnclaveEndpoint = {
  method: Method,
  path: str,
  does: str,
  as: str,
  machine: MachineRef,
  zone: Zone,
  baaRequired: bool,
  auditCategory: str,
  allowAnonymous: bool,
}
```

### Every enclave endpoint has a non-empty path

```quint
pure def wfValidPath(e: EnclaveEndpoint): Set[str] =
  if (e.path != "") Set() else Set(e.does)
```

### A mutating enclave endpoint drives a transition of its machine, and a GET drives none

```quint
pure def wfDrives(e: EnclaveEndpoint): Set[str] =
  if (e.method == Get) (if (e.does == "") Set() else Set(e.does))
  else (if (e.machine.steps.contains(e.does)) Set() else Set(e.does))
```

### Every enclave endpoint's sender is admitted by its transition's guard

```quint
pure def wfSenderAdmitted(e: EnclaveEndpoint): Set[(str, str)] =
  if (e.method == Get) (if (e.as == "") Set() else Set((e.does, e.as)))
  else if (e.machine.senders.size() == 0) (if (e.as == "") Set() else Set((e.does, e.as)))
  else if (e.machine.admits.contains((e.does, e.as))) Set()
  else Set((e.does, e.as))
```

### Every enclave endpoint operates in Zone 1 with an executed BAA and an audit category

Every Zone-1 enclave endpoint must declare `zone: Zone1`, `baaRequired: true`, and an `auditCategory` belonging to the five WORM audit categories (`Phi`, `Vault`, `RemoteControl`, `VoiceCall`, or `Auth`).

```quint
pure val validAuditCategories: Set[str] = Set("Phi", "Vault", "RemoteControl", "VoiceCall", "Auth")

pure def wfZone1RequiresBaa(e: EnclaveEndpoint): Set[str] =
  if (e.zone == Zone1 and e.baaRequired and validAuditCategories.contains(e.auditCategory)) Set() else Set(e.path)
```

### Non-session access is permitted only on the liveness probe, invite-code pairing lookup, carrier voice webhook, and signed provider adapter event intake

```quint
pure def wfNoAnonymousPhi(e: EnclaveEndpoint): Set[str] =
  if (e.allowAnonymous)
    (if ((e.method == Get and e.path == "/health") or (e.method == Get and e.path == "/api/product/enclave/companion/pairing/invite") or e.as == "CarrierWebhook" or e.as == "ProviderAdapter") Set() else Set(e.path))
  else
    (if (e.path == "/health" or e.path == "/api/product/enclave/companion/pairing/invite" or e.as == "CarrierWebhook" or e.as == "ProviderAdapter") Set(e.path) else Set())
```

### No two enclave endpoints in the project share a method and a path

```quint
pure def wfAllDistinct(es: List[EnclaveEndpoint]): Set[str] =
  es.indices().filter(i => es.indices().exists(j => i != j and es.nth(i).method == es.nth(j).method and es.nth(i).path == es.nth(j).path)).map(i => es.nth(i).path)
```
