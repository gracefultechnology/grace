// spec/concierge/outboundVoice.md, "Story: Place outbound calls from an A-attested shared pool without spoofing or a dedicated agent number"; spec/concierge/medicationsAndRefills.md, "Story: Track verified medication schedules, adherence and non-SaMD drug lookups"; spec/concierge/ridePlanning.md, "Story: Plan an appointment-linked ride with mobility buffers and zero driver PHI"; spec/concierge/groceryAndErrands.md, "Story: Build a shared grocery list and reviewable cart with clinical note isolation"; spec/concierge/billPayGuardrails.md, "Story: Dispatch portal or Checkbook.io payments with zero server PAN storage"; spec/concierge/homeServices.md, "Story: Vet home-service quotes without exposing address or personal phone"
export type ConciergeProvidersHttpEnv = {
  readonly TELNYX_BAA_EXECUTED?: string
  readonly TELNYX_BAA_API_URL?: string
  readonly TELNYX_BAA_API_KEY?: string
  readonly TELNYX_CONNECTION_ID?: string
  readonly LIVEKIT_BAA_URL?: string
  readonly RXNAV_BASE_URL?: string
  readonly OPENFDA_BASE_URL?: string
  readonly OPENFDA_API_KEY?: string
  readonly UBER_HEALTH_API_URL?: string
  readonly UBER_HEALTH_API_KEY?: string
  readonly LYFT_HEALTHCARE_API_URL?: string
  readonly LYFT_HEALTHCARE_API_KEY?: string
  readonly GROCERY_API_URL?: string
  readonly GROCERY_API_KEY?: string
  readonly CHECKBOOK_API_URL?: string
  readonly CHECKBOOK_API_KEY?: string
  readonly PLAID_API_URL?: string
  readonly PLAID_API_KEY?: string
  readonly GOOGLE_PLACES_API_URL?: string
  readonly GOOGLE_PLACES_API_KEY?: string
  readonly CONCIERGE_HTTP_TIMEOUT_MS?: string
}
