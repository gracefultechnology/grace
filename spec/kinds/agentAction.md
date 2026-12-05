# Agent action

A reply action that drives a step of a Grace state machine as a specific sender.
A spec declares each action it offers as an instance, imported with
`import agentAction.* from "../kinds/agentAction"`, and `gen` checks every
instance against the rules below before generating anything.

## An agent action

### An agent action names a reply action, the step it drives, and its sender

`name` identifies the reply action kind, `does` names the machine transition it
drives, and `as` names the sender under whose authority the transition runs.

```quint
import machine.* from "../machine"

type AgentActionBinding = { name: str, does: str, as: str, machine: MachineRef }
```

### Every agent action drives a step of its machine

```quint
pure def wfDrives(a: AgentActionBinding): Set[str] =
  if (a.machine.steps.contains(a.does)) Set() else Set(a.does)
```

### An agent action's sender is admitted by its step's guard

```quint
pure def wfSenderAdmitted(a: AgentActionBinding): Set[(str, str)] =
  if (a.machine.senders.size() == 0) (if (a.as == "") Set() else Set((a.does, a.as)))
  else if (a.machine.admits.contains((a.does, a.as))) Set()
  else Set((a.does, a.as))
```

### No two agent actions in the project share a reply action name

```quint
pure def wfAllDistinct(actions: List[AgentActionBinding]): Set[str] =
  actions.indices().filter(i => actions.indices().exists(j => i != j and actions.nth(i).name == actions.nth(j).name)).map(i => actions.nth(i).name)
```
