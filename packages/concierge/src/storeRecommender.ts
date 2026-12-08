// spec/concierge/groceryAndErrands.md, "Store recommendation scores candidates deterministically by match rate, landed cost, ETA, preferences, and order minimum"
import { detectPhiLeak } from "@repo/platform"
import {
  type FulfillmentMode,
  type StoreCandidate,
  type StorePriority,
  scoreStoreCandidate,
} from "../gen/concierge__groceryAndErrands.ts"
import type {
  MealMeCartSearchProduct,
  MealMeCartSearchResult,
  MealMeScheduledTime,
  MealMeStoreSummary,
} from "./providers/mealme.vibe"

export type CalendarBusyWindow = {
  readonly startEpochSec: number
  readonly endEpochSec: number
  readonly label?: string
}

export type StoreRecommendationInput = {
  readonly stores: readonly MealMeStoreSummary[]
  readonly carts: readonly MealMeCartSearchResult[]
  readonly requestedItems: Readonly<Record<string, number>>
  readonly fulfillmentMode: FulfillmentMode
  readonly priority?: StorePriority
  readonly requestedStoreName?: string
  readonly favoriteStoreIds?: readonly string[]
  readonly priorOrderStoreIds?: readonly string[]
  readonly dietaryTags?: readonly string[]
  readonly busyWindows?: readonly CalendarBusyWindow[]
  readonly nowEpochSec?: number
}

export type UnavailableStoreContrast = {
  readonly storeId: string
  readonly storeName: string
  readonly reason: string
}

export type RankedStoreRecommendation = {
  readonly storeId: string
  readonly menuId: string
  readonly storeName: string
  readonly storeType: "grocery" | "restaurant"
  readonly score: number
  readonly candidate: StoreCandidate
  readonly matchedItems: number
  readonly requestedItems: number
  readonly missingItems: readonly string[]
  readonly matchedProducts: Readonly<Record<string, MealMeCartSearchProduct>>
  readonly subtotalCents: number
  readonly landedCostCents: number
  readonly orderMinimumCents: number
  readonly minimumMet: boolean
  readonly shortfallCents: number
  readonly etaMin: number
  readonly etaMax: number
  readonly miles: number
  readonly rating: number
  readonly dietaryMatchCount: number
  readonly isFavorite: boolean
  readonly avoidsBusyWindow: boolean
  readonly recommendedScheduledSlot?: MealMeScheduledTime
  readonly summaryLine: string
}

export type StoreRecommendationResult = {
  readonly recommended: RankedStoreRecommendation | null
  readonly alternatives: readonly RankedStoreRecommendation[]
  readonly unavailableRequestedStore?: UnavailableStoreContrast
  readonly explanation: string
}

function formatUsd(cents: number): string {
  const abs = Math.abs(Math.round(cents))
  const dollars = Math.floor(abs / 100)
  const rem = String(abs % 100).padStart(2, "0")
  return `$${String(dollars)}.${rem}`
}

function windowsOverlap(startA: number, endA: number, startB: number, endB: number): boolean {
  return startA < endB && startB < endA
}

function overlapsAnyBusy(startSec: number, endSec: number, busyWindows: readonly CalendarBusyWindow[]): boolean {
  return busyWindows.some((w) => windowsOverlap(startSec, endSec, w.startEpochSec, w.endEpochSec))
}

function selectCalendarSafeSlot(
  cart: MealMeCartSearchResult,
  busyWindows: readonly CalendarBusyWindow[],
  nowEpochSec: number | undefined,
): { readonly avoidsBusyWindow: boolean; readonly slot?: MealMeScheduledTime } {
  if (busyWindows.length === 0) {
    return { avoidsBusyWindow: true }
  }
  const scheduled = cart.quote.time_estimate.scheduled
  const baseNow = nowEpochSec ?? (scheduled[0] !== undefined ? scheduled[0].minimum - 3600 : 0)
  const asapStart = baseNow + cart.quote.time_estimate.minimum * 60
  const asapEnd = baseNow + Math.max(cart.quote.time_estimate.maximum, cart.quote.time_estimate.minimum + 15) * 60
  if (!overlapsAnyBusy(asapStart, asapEnd, busyWindows)) {
    return { avoidsBusyWindow: true }
  }
  const freeSlot = scheduled.find((slot) => !overlapsAnyBusy(slot.minimum, slot.maximum, busyWindows))
  if (freeSlot !== undefined) {
    return { avoidsBusyWindow: true, slot: freeSlot }
  }
  return { avoidsBusyWindow: false }
}

function findUnavailableRequestedStore(
  stores: readonly MealMeStoreSummary[],
  requestedStoreName: string | undefined,
  fulfillmentMode: FulfillmentMode,
): UnavailableStoreContrast | undefined {
  const query = requestedStoreName?.trim().toLowerCase() ?? ""
  const isPickup = fulfillmentMode === "Pickup"
  const check = (store: MealMeStoreSummary): UnavailableStoreContrast | undefined => {
    if (!store.is_open) {
      return { storeId: store._id, storeName: store.name, reason: `${store.name} is currently closed` }
    }
    if (isPickup && !store.pickup_enabled) {
      return { storeId: store._id, storeName: store.name, reason: `${store.name} doesn't offer pickup here` }
    }
    if (!isPickup && !store.delivery_enabled) {
      return { storeId: store._id, storeName: store.name, reason: `${store.name} doesn't offer delivery here` }
    }
    return undefined
  }
  if (query !== "") {
    const named = stores.find((s) => s.name.toLowerCase().includes(query))
    if (named !== undefined) {
      return check(named)
    }
    return {
      storeId: "",
      storeName: requestedStoreName?.trim() ?? query,
      reason: `${requestedStoreName?.trim() ?? query} doesn't offer ${isPickup ? "pickup" : "delivery"} here`,
    }
  }
  return undefined
}

function buildExplanation(
  best: RankedStoreRecommendation | null,
  runnerUp: RankedStoreRecommendation | undefined,
  unavailable: UnavailableStoreContrast | undefined,
  fulfillmentMode: FulfillmentMode,
): string {
  if (best === null) {
    if (unavailable !== undefined) {
      return `${unavailable.reason}, and no other open stores matched your list.`
    }
    return "No open stores nearby matched your shopping list right now."
  }
  const verb = fulfillmentMode === "Pickup" ? "is ready for pickup" : "delivers"
  const itemPhrase = best.matchedItems === best.requestedItems
    ? `has all ${String(best.requestedItems)} items`
    : `has ${String(best.matchedItems)} of ${String(best.requestedItems)} items`
  const parts: string[] = [`${best.storeName} ${itemPhrase}`, `${verb} in ${String(best.etaMin)} min`]
  if (runnerUp !== undefined) {
    const savings = runnerUp.landedCostCents - best.landedCostCents
    if (savings > 0) {
      parts.push(`is ${formatUsd(savings)} less than ${runnerUp.storeName}`)
    } else if (best.etaMin < runnerUp.etaMin) {
      parts.push(`is ${String(runnerUp.etaMin - best.etaMin)} min faster than ${runnerUp.storeName}`)
    } else {
      parts.push(`totals about ${formatUsd(best.landedCostCents)}`)
    }
  } else {
    parts.push(`totals about ${formatUsd(best.landedCostCents)}`)
  }
  const body = parts.length === 3
    ? `${parts[0]}, ${parts[1]}, and ${parts[2]}.`
    : `${parts.join(", ")}.`
  const prefix = unavailable !== undefined ? `${unavailable.reason}, but ` : ""
  const slotSuffix = best.recommendedScheduledSlot !== undefined
    ? " Scheduled in an open window around your calendar."
    : !best.avoidsBusyWindow
      ? " Note: delivery may overlap a calendar event."
      : ""
  return `${prefix}${body}${slotSuffix}`
}

/** @throws {never} */
export function recommendStores(input: StoreRecommendationInput): StoreRecommendationResult {
  const priority: StorePriority = input.priority ?? "BestOverall"
  const requestedKeys = Object.keys(input.requestedItems)
  const requestedCount = requestedKeys.length
  const favorites = new Set(input.favoriteStoreIds ?? [])
  const priorOrders = new Set(input.priorOrderStoreIds ?? [])
  const safeDietaryTags = (input.dietaryTags ?? [])
    .map((tag) => tag.trim().toLowerCase())
    .filter((tag) => tag !== "" && !detectPhiLeak(tag))
  const busyWindows = input.busyWindows ?? []

  const unavailableRequestedStore = findUnavailableRequestedStore(
    input.stores,
    input.requestedStoreName,
    input.fulfillmentMode,
  )

  const ranked: RankedStoreRecommendation[] = []
  for (const cart of input.carts) {
    const isPickup = input.fulfillmentMode === "Pickup"
    if (!cart.store.is_open) continue
    if (isPickup ? !cart.store.pickup_enabled : !cart.store.delivery_enabled) continue

    const matchedProducts: Record<string, MealMeCartSearchProduct> = {}
    const missingItems: string[] = []
    let subtotalCents = 0
    let dietaryMatchCount = 0

    for (const itemKey of requestedKeys) {
      const qty = input.requestedItems[itemKey] ?? 1
      const options = cart.products[itemKey] ?? []
      const preferred = safeDietaryTags.length > 0
        ? options.find((p) =>
            safeDietaryTags.every((tag) => p.attributes.some((attr) => attr.toLowerCase().includes(tag))),
          )
        : undefined
      const chosen = preferred ?? options[0]
      if (chosen !== undefined) {
        matchedProducts[itemKey] = chosen
        subtotalCents += chosen.price * qty
        if (preferred !== undefined) dietaryMatchCount += 1
      } else {
        missingItems.push(itemKey)
      }
    }

    const matchedItems = requestedCount - missingItems.length
    const orderMinimumCents = cart.quote.order_minimum
    const minimumMet = subtotalCents >= orderMinimumCents
    const shortfallCents = Math.max(0, orderMinimumCents - subtotalCents)
    const isFavorite = favorites.has(cart.store._id)
    const calendarCheck = selectCalendarSafeSlot(cart, busyWindows, input.nowEpochSec)

    const preferenceBoost =
      (isFavorite ? 15 : 0) +
      (priorOrders.has(cart.store._id) ? 8 : 0) +
      dietaryMatchCount * 4 +
      (calendarCheck.avoidsBusyWindow ? 10 : -20)

    const etaMin = cart.quote.time_estimate.minimum
    const etaMax = cart.quote.time_estimate.maximum
    const candidate: StoreCandidate = {
      storeId: cart.store._id,
      matchedItems,
      requestedItems: requestedCount,
      landedCostCents: cart.grand_total,
      etaMin,
      preferenceBoost,
      minimumMet,
    }
    const score = scoreStoreCandidate(candidate, priority)
    const summaryLine = `${cart.store.name}: ${String(matchedItems)}/${String(requestedCount)} items, ~${formatUsd(cart.grand_total)}, ${String(etaMin)}-${String(etaMax)} min`

    ranked.push({
      storeId: cart.store._id,
      menuId: cart.store.menu_id,
      storeName: cart.store.name,
      storeType: cart.store.type,
      score,
      candidate,
      matchedItems,
      requestedItems: requestedCount,
      missingItems,
      matchedProducts,
      subtotalCents,
      landedCostCents: cart.grand_total,
      orderMinimumCents,
      minimumMet,
      shortfallCents,
      etaMin,
      etaMax,
      miles: cart.store.miles,
      rating: cart.store.weighted_rating_value,
      dietaryMatchCount,
      isFavorite,
      avoidsBusyWindow: calendarCheck.avoidsBusyWindow,
      ...(calendarCheck.slot !== undefined ? { recommendedScheduledSlot: calendarCheck.slot } : {}),
      summaryLine,
    })
  }

  ranked.sort((a, b) => b.score - a.score || a.landedCostCents - b.landedCostCents || a.storeId.localeCompare(b.storeId))
  const recommended = ranked[0] ?? null
  const alternatives = ranked.slice(1)
  const explanation = buildExplanation(recommended, alternatives[0], unavailableRequestedStore, input.fulfillmentMode)

  return {
    recommended,
    alternatives,
    ...(unavailableRequestedStore !== undefined ? { unavailableRequestedStore } : {}),
    explanation,
  }
}
