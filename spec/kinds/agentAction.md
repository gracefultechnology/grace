# AgentAction

An action Grace's assistant may dispatch onto a state machine, declared as an
instance in the owning machine's spec (`import agentAction.* from "../kinds/agentAction"`).
Generation checks every instance against the machine's steps and admitted
senders before emitting code.

## An agent action

### An agent action names one transition, one sender and whether it is irreversible

```quint
import machine.* from "../machine"
type AgentAction = { name: str, machine: MachineRef, does: str, as: str, irreversible: bool }
```

### Every agent action has a non-empty name

```quint
pure def wfNamed(a: AgentAction): Set[str] =
  if (a.name != "") Set() else Set(a.does)
```

### Every agent action drives a transition of its machine

```quint
pure def wfDrives(a: AgentAction): Set[str] =
  if (a.machine.steps.contains(a.does)) Set() else Set(a.does)
```

### Every agent action's sender is admitted by its transition's guard

```quint
pure def wfSenderAdmitted(a: AgentAction): Set[(str, str)] =
  if (a.machine.senders.size() == 0) (if (a.as == "") Set() else Set((a.does, a.as)))
  else if (a.machine.admits.contains((a.does, a.as))) Set()
  else Set((a.does, a.as))
```

### Irreversible agent actions run only as a person or explicit consent sender

```quint
pure val personSenders: Set[str] = Set(
  "Person",
  "User",
  "AccountPerson",
  "BrowserControlUser",
  "CalendarUser",
  "ViewUser",
  "ViewConsent",
  "ConversationUser",
  "MailUser",
  "MessageUser",
  "FileUser",
  "RegistryUser",
  "PasswordsPerson",
  "MemoryUser",
  "PreferenceUser",
  "WakeUser",
  "WebsitePerson",
)

pure def wfNoIrreversibleAssistant(a: AgentAction): Set[(str, str)] =
  if (a.irreversible and not(personSenders.contains(a.as))) Set((a.name, a.as))
  else Set()
```

### No two agent actions in the project share a name

```quint
pure def wfAllDistinct(actions: List[AgentAction]): Set[str] =
  actions.indices().filter(i => actions.indices().exists(j => i != j and actions.nth(i).name == actions.nth(j).name)).map(i => actions.nth(i).name)
```
