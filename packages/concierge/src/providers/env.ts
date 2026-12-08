// spec/concierge/outboundVoice.md, "Story: Place outbound calls from an A-attested shared pool without spoofing or a dedicated agent number"; spec/concierge/medicationsAndRefills.md, "Story: Keep the list of medicines and look up labels without identity"; spec/concierge/ridePlanning.md, "Story: Book a ride"; spec/concierge/groceryAndErrands.md, "Story: Build, diff, quote, and trigger draft carts without ever silently charging"; spec/concierge/billPayGuardrails.md, "Story: Dispatch portal or Checkbook.io payments with zero server PAN storage"; spec/concierge/homeServices.md, "Story: Find and hire help"
export type ConciergeProvidersHttpEnv = {
  readonly TELNYX_BAA_EXECUTED?: string
  readonly TELNYX_BAA_API_URL?: string
  readonly TELNYX_BAA_API_KEY?: string
  readonly TELNYX_CONNECTION_ID?: string
  readonly TELNYX_VOICE?: string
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
  readonly MEALME_API_URL?: string
  readonly MEALME_BASE_URL?: string
  readonly MEALME_API_KEY?: string
  readonly MEALME_WEBHOOK_SECRET?: string
  readonly CHECKBOOK_API_URL?: string
  readonly CHECKBOOK_API_KEY?: string
  readonly PLAID_API_URL?: string
  readonly PLAID_API_KEY?: string
  readonly GOOGLE_PLACES_API_URL?: string
  readonly GOOGLE_PLACES_API_KEY?: string
  readonly CONCIERGE_HTTP_TIMEOUT_MS?: string
}
