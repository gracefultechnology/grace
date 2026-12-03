# Cloud concierge, outbound voice pool and service fulfillment

Grace extends her tablet assistance with a cloud concierge that coordinates real-world services on behalf of an older adult and their care circle: rides, delivery of groceries, medicine and meals, medicine refills, guarded bill payments, home services and human escalation. Grace prepares each one, finds the price and points at the button; only the person's own tap on the tablet, or a caregiver's in the Companion, books a ride, places an order, hires help, asks for a refill, submits a task or pays a bill. Each device acts only as itself. A service that is not set up says so. Rides, Delivery and Services each give the Home card one line about what matters now.

Every workflow in this area upholds four non-negotiable invariants inherited from Grace's core contract:

- **Zero dedicated user-facing agent phone number.** Grace never assigns a personal phone number to the AI agent, never publishes an agent callback number in any interface and never spoofs the older adult's personal caller ID. All external calls originate from a shared, unpublished, carrier-owned STIR/SHAKEN A-attested outbound DID pool with Branded Calling, giving the older adult's or primary caregiver's real callback number and connected email or bridging a live WebRTC warm conference. Cold inbound calls to the shared pool are rejected.
- **Evidence is never authority.** External web pages, spoken phone responses, IVR prompts, text messages and extracted document fields supply evidence to review, never permission to spend money or commit on the household's behalf.
- **Explicit approval before spend.** Every consequential submission or expenditure requires the person's or a caregiver's own tap on current, scoped terms bound to the exact quote, with mandatory caregiver co-sign above household caps, on bill anomalies or new payees, on paid concierge orders under `Collaborative`, and on all workflows under `ManagedMemorySupport`.
- **Observed provider outcome only.** Only observed provider confirmation establishes completion. Any pending or uncertain submission stays locked against duplicate execution across retries, handoffs and restarts.

All workflows also enforce strict two-zone data separation: Zone-1 HIPAA BAA enclave handling with `0`-second raw call audio retention by default, fail-closed Zone-2 PHI scrubbing before non-BAA consumer vendors, non-SaMD boundaries on medication guidance and a hard deny on Shared Password Vault access for both AI and human concierge agents.

- [Concierge task orchestration and commitment guardrails](./orchestration.md)
- [External outbound voice pool, disclosures and zero-PHI voicemail](./outboundVoice.md)
- [Rides: Grace sets a ride up, the person's own tap books it](./ridePlanning.md)
- [Delivery: groceries, medicine and meals ordered by the person's own tap](./groceryAndErrands.md)
- [Medicines, supply and pharmacy refills](./medicationsAndRefills.md)
- [Household bill-pay guardrails, anomaly alerts and Checkbook dispatch](./billPayGuardrails.md)
- [Services: find, price and hire home help with the person's own tap](./homeServices.md)
- [HIPAA human-in-the-loop concierge desk and JIT context revocation](./humanDesk.md)
