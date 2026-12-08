// spec/concierge/groceryAndErrands.md, "Story: Set up stores, spending limits, staples, and standing order plans"; spec/concierge/groceryAndErrands.md, "Story: Build, diff, quote, and trigger draft carts without ever silently charging"; spec/concierge/groceryAndErrands.md, "Story: Track live fulfillment, shopper substitutions, arrival, and post-delivery refunds"
import type {
  DeliveryKind,
  FulfillmentMode,
  StorePriority,
  SubstitutionPolicy,
} from "@repo/concierge"

export type DropoffPreference = "LeaveAtDoor" | "HandToMe" | "RingBell" | "CallOnArrival" | "MeetOutside"

export type RecommendGroceryStoresInput = {
  readonly items: Readonly<Record<string, number>>
  readonly requestedStoreName?: string
  readonly storeType?: "grocery" | "restaurant"
  readonly pickup?: boolean
  readonly priority?: StorePriority
  readonly dietaryTags?: readonly string[]
  readonly autoSelect?: boolean
}

export type ObserveGroceryStageInput = {
  readonly id: string
  readonly stage: "StoreAccepted" | "Shopping" | "OnTheWay" | "Delivered"
  readonly courierEtaMin?: number
  readonly trackingUrl?: string
  readonly courierName?: string
  readonly courierVehicle?: string
  readonly missingItems?: number
  readonly finalTotalCents?: number
}

export type DeliveryPreferences = {
  readonly deliveryAddress: string
  readonly dropoffPreference: DropoffPreference
  readonly deliveryNote: string
  readonly preferredGroceryStoreId: string
  readonly preferredMealStoreId: string
  readonly hasAccessCode: boolean
}

export type SavedPaymentMethod = {
  readonly id: string
  readonly brand: string
  readonly last4: string
  readonly expMonth?: number
  readonly expYear?: number
  readonly isDefault?: boolean
}

export type GroceryScheduledSlot = {
  readonly scheduledId: string
  readonly startTimeSec: number
  readonly endTimeSec: number
  readonly deliveryFeeCents: number
  readonly label: string
}

export type GroceryStoreSummary = {
  readonly storeId: string
  readonly menuId: string
  readonly name: string
  readonly storeType: "grocery" | "restaurant"
  readonly isOpen: boolean
  readonly deliveryEnabled: boolean
  readonly pickupEnabled: boolean
  readonly miles: number
  readonly rating: number
  readonly deliveryFeeCents: number
  readonly etaMin: number
  readonly etaMax: number
  readonly orderMinimumCents: number
}

export type GroceryCustomizationOption = {
  readonly optionId: string
  readonly name: string
  readonly priceCents: number
  readonly defaultQty: number
  readonly minQty: number
  readonly maxQty: number
  readonly isRequired: boolean
  readonly chargeThreshold: number
  readonly isAvailable: boolean
}

export type GroceryCustomizationGroup = {
  readonly customizationId: string
  readonly name: string
  readonly minChoiceOptions: number
  readonly maxChoiceOptions: number
  readonly chargeThreshold: number
  readonly options: readonly GroceryCustomizationOption[]
}

export type GroceryCatalogProduct = {
  readonly productId: string
  readonly name: string
  readonly priceCents: number
  readonly originalPriceCents: number | null
  readonly unitLabel: string
  readonly description: string
  readonly category: string
  readonly subcategoryId: string
  readonly attributes: readonly string[]
  readonly isAlcoholic: boolean
  readonly isWeighted: boolean
  readonly isAvailable: boolean
  readonly maxQty: number
  readonly customizations: readonly GroceryCustomizationGroup[]
}

export type GroceryCatalogCategory = {
  readonly name: string
  readonly subcategoryId: string
  readonly products: readonly GroceryCatalogProduct[]
}

export type GrocerySelectedOption = {
  readonly optionId: string
  readonly name: string
  readonly priceCents: number
  readonly quantity: number
}

export type ItemSubstitutionRule = "Default" | SubstitutionPolicy

export type GroceryCartItem = {
  readonly productId: string
  readonly name: string
  readonly quantity: number
  readonly unitPriceCents: number
  readonly originalPriceCents: number | null
  readonly unitLabel: string
  readonly category: string
  readonly attributes: readonly string[]
  readonly isAlcoholic: boolean
  readonly isWeighted: boolean
  readonly selectedOptions: readonly GrocerySelectedOption[]
  readonly notes: string
  readonly substitutionRule: ItemSubstitutionRule
  readonly backupItemName: string
  readonly customizations: readonly GroceryCustomizationGroup[]
}

export type GroceryRankedStore = {
  readonly storeId: string
  readonly menuId: string
  readonly storeName: string
  readonly storeType: "grocery" | "restaurant"
  readonly matchedItems: number
  readonly requestedItems: number
  readonly missingItems: readonly string[]
  readonly subtotalCents: number
  readonly landedCostCents: number
  readonly orderMinimumCents: number
  readonly minimumMet: boolean
  readonly shortfallCents: number
  readonly etaMin: number
  readonly etaMax: number
  readonly miles: number
  readonly rating: number
  readonly isFavorite: boolean
  readonly avoidsBusyWindow: boolean
  readonly summaryLine: string
}

export type GroceryStoreRecommendation = {
  readonly priority: StorePriority
  readonly recommended: GroceryRankedStore | null
  readonly alternatives: readonly GroceryRankedStore[]
  readonly unavailableStore?: { readonly storeName: string; readonly reason: string }
  readonly explanation: string
}

export type GroceryLiveQuote = {
  readonly orderId: string
  readonly mealmeOrderId: string
  readonly storeId: string
  readonly storeName: string
  readonly quoteHash: string
  readonly quoteExpiresAt: number
  readonly rev?: number
  readonly subtotalCents: number
  readonly deliveryFeeCents: number
  readonly serviceFeeCents: number
  readonly smallOrderFeeCents: number
  readonly taxCents: number
  readonly tipCents: number
  readonly promoDiscountCents: number
  readonly estWeightBufferCents: number
  readonly totalCents: number
  readonly preAuthHoldCents: number
  readonly minimumOrderCents: number
  readonly minimumMet: boolean
  readonly deliveryTimeMin: number
  readonly deliveryTimeMax: number
  readonly scheduledSlots: readonly GroceryScheduledSlot[]
  readonly quoteDrifted?: boolean
  readonly previousTotalCents?: number
}

export type GroceryOrderMeta = {
  readonly storeId: string
  readonly storeName: string
  readonly items: readonly GroceryCartItem[]
  readonly courierName?: string
  readonly courierVehicle?: string
  readonly paymentBrand?: string
  readonly paymentLast4?: string
  readonly scheduledLabel?: string
  readonly issueNote?: string
}

export type GroceryBusyWindow = {
  readonly startMin: number
  readonly endMin: number
  readonly label: string
}

export type GroceryCartDiffOp =
  | {
      readonly op: "add"
      readonly productId?: string
      readonly name: string
      readonly quantity?: number
      readonly unitPriceCents?: number
      readonly notes?: string
      readonly substitutionRule?: ItemSubstitutionRule
      readonly backupItemName?: string
      readonly isAlcoholic?: boolean
      readonly isWeighted?: boolean
      readonly selectedOptions?: readonly GrocerySelectedOption[]
    }
  | {
      readonly op: "remove"
      readonly productId?: string
      readonly name?: string
    }
  | {
      readonly op: "setQty"
      readonly productId?: string
      readonly name?: string
      readonly quantity: number
    }
  | {
      readonly op: "swap"
      readonly targetName: string
      readonly replacementProductId?: string
      readonly replacementName: string
      readonly replacementPriceCents?: number
      readonly quantity?: number
    }
  | {
      readonly op: "setNote"
      readonly productId?: string
      readonly name?: string
      readonly notes: string
    }
  | {
      readonly op: "setSubstitution"
      readonly productId?: string
      readonly name?: string
      readonly substitutionRule: ItemSubstitutionRule
      readonly backupItemName?: string
    }
  | {
      readonly op: "setOptions"
      readonly productId?: string
      readonly name?: string
      readonly selectedOptions: readonly GrocerySelectedOption[]
    }

export type TipPreset = "0" | "10" | "15" | "20" | "custom"

export type GroceryWorkspace = {
  readonly deliveryPreferences: DeliveryPreferences
  readonly paymentMethods: readonly SavedPaymentMethod[]
  readonly selectedPaymentMethodId: string
  readonly activeKind: DeliveryKind
  readonly fulfillmentMode: FulfillmentMode
  readonly stores: readonly GroceryStoreSummary[]
  readonly selectedStoreId: string
  readonly selectedStoreName: string
  readonly selectedMenuId: string
  readonly favoriteStoreIds: readonly string[]
  readonly recommendation: GroceryStoreRecommendation | null
  readonly catalogCategories: readonly GroceryCatalogCategory[]
  readonly searchQuery: string
  readonly searchResults: readonly GroceryCatalogProduct[]
  readonly activeOrderId: string | null
  readonly cartItems: readonly GroceryCartItem[]
  readonly tipCents: number
  readonly tipPreset: TipPreset
  readonly promoCode: string
  readonly scheduledSlotId: string
  readonly scheduledSlots: readonly GroceryScheduledSlot[]
  readonly activeQuote: GroceryLiveQuote | null
  readonly orderMetaById: Readonly<Record<string, GroceryOrderMeta>>
  readonly busyWindows: readonly GroceryBusyWindow[]
}

export const initialGroceryWorkspace: GroceryWorkspace = {
  deliveryPreferences: {
    deliveryAddress: "",
    dropoffPreference: "LeaveAtDoor",
    deliveryNote: "",
    preferredGroceryStoreId: "",
    preferredMealStoreId: "",
    hasAccessCode: false,
  },
  paymentMethods: [],
  selectedPaymentMethodId: "",
  activeKind: "Groceries",
  fulfillmentMode: "Delivery",
  stores: [],
  selectedStoreId: "",
  selectedStoreName: "",
  selectedMenuId: "",
  favoriteStoreIds: [],
  recommendation: null,
  catalogCategories: [],
  searchQuery: "",
  searchResults: [],
  activeOrderId: null,
  cartItems: [],
  tipCents: 0,
  tipPreset: "10",
  promoCode: "",
  scheduledSlotId: "",
  scheduledSlots: [],
  activeQuote: null,
  orderMetaById: {},
  busyWindows: [],
}

/** @throws {never} */
export function formatMoneyCents(cents: number): string {
  const negative = cents < 0
  const abs = Math.abs(Math.round(cents))
  const dollars = Math.floor(abs / 100)
  const rem = String(abs % 100).padStart(2, "0")
  return `${negative ? "-" : ""}$${String(dollars)}.${rem}`
}

/** @throws {never} */
export function formatDropoffPreference(pref: string): string {
  switch (pref) {
    case "HandToMe": return "Hand to me"
    case "RingBell": return "Ring the bell"
    case "CallOnArrival": return "Call when arriving"
    case "MeetOutside": return "Meet outside"
    default: return "Leave at door"
  }
}

/** @throws {never} */
export function normalizeDropoffPreference(raw: unknown): DropoffPreference {
  if (raw === "HandToMe" || raw === "RingBell" || raw === "CallOnArrival" || raw === "MeetOutside" || raw === "LeaveAtDoor") return raw
  return "LeaveAtDoor"
}

/** @throws {never} */
export function formatSlotWindow(startSec: number, endSec: number): string {
  const fmt = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" })
  const start = startSec > 1_000_000_000 ? fmt.format(startSec * 1000) : formatMinutesOfDay(startSec)
  const end = endSec > 1_000_000_000 ? fmt.format(endSec * 1000) : formatMinutesOfDay(endSec)
  return `${start} – ${end}`
}

/** @throws {never} */
export function formatMinutesOfDay(totalMin: number): string {
  const clamped = ((Math.round(totalMin) % 1440) + 1440) % 1440
  const hours24 = Math.floor(clamped / 60)
  const mins = clamped % 60
  const period = hours24 >= 12 ? "PM" : "AM"
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12
  return `${String(hours12)}:${String(mins).padStart(2, "0")} ${period}`
}

/** @throws {never} */
export function slotOverlapsBusyWindow(slot: GroceryScheduledSlot, busyWindows: readonly GroceryBusyWindow[]): GroceryBusyWindow | undefined {
  if (busyWindows.length === 0) return undefined
  const toMin = (sec: number): number => {
    if (sec <= 1440) return sec
    const d = new Date(sec * 1000)
    return d.getHours() * 60 + d.getMinutes()
  }
  const startMin = toMin(slot.startTimeSec)
  const endMin = toMin(slot.endTimeSec)
  return busyWindows.find((busy) => startMin < busy.endMin && busy.startMin < endMin)
}

/** @throws {never} */
export function cartLineOptionDeltaCents(item: GroceryCartItem): number {
  let extra = 0
  const byGroup = new Map<string, GroceryCustomizationGroup>()
  for (const group of item.customizations) {
    for (const opt of group.options) {
      byGroup.set(opt.optionId, group)
    }
  }
  const groupUsed = new Map<string, number>()
  for (const selected of item.selectedOptions) {
    if (selected.quantity <= 0) continue
    const group = byGroup.get(selected.optionId)
    const threshold = group?.chargeThreshold ?? 0
    const used = group ? (groupUsed.get(group.customizationId) ?? 0) : 0
    const freeRemaining = Math.max(0, threshold - used)
    const chargeableQty = Math.max(0, selected.quantity - freeRemaining)
    extra += selected.priceCents * chargeableQty
    if (group) groupUsed.set(group.customizationId, used + selected.quantity)
  }
  return extra
}

/** @throws {never} */
export function cartSubtotalCents(items: readonly GroceryCartItem[]): number {
  return items.reduce((sum, item) => sum + (item.unitPriceCents + cartLineOptionDeltaCents(item)) * item.quantity, 0)
}

/** @throws {never} */
export function cartItemCount(items: readonly GroceryCartItem[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0)
}

/** @throws {never} */
export function computeTipCentsForPreset(subtotalCents: number, preset: TipPreset, customCents: number): number {
  if (preset === "custom") return Math.max(0, Math.round(customCents))
  const pct = Number(preset)
  return Math.max(0, Math.round((subtotalCents * pct) / 100))
}

function asObj(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

function strVal(obj: Record<string, unknown> | undefined, key: string, fallback = ""): string {
  const v = obj?.[key]
  return typeof v === "string" ? v.trim() : fallback
}

function numVal(obj: Record<string, unknown> | undefined, key: string, fallback = 0): number {
  const v = obj?.[key]
  return typeof v === "number" && Number.isFinite(v) ? v : fallback
}

function boolVal(obj: Record<string, unknown> | undefined, key: string, fallback = false): boolean {
  const v = obj?.[key]
  return typeof v === "boolean" ? v : fallback
}

/** @throws {never} */
export function parseDeliveryPreferences(raw: unknown): DeliveryPreferences | undefined {
  const obj = asObj(raw)
  if (!obj) return undefined
  return {
    deliveryAddress: strVal(obj, "deliveryAddress"),
    dropoffPreference: normalizeDropoffPreference(obj.dropoffPreference),
    deliveryNote: strVal(obj, "deliveryNote"),
    preferredGroceryStoreId: strVal(obj, "preferredGroceryStoreId"),
    preferredMealStoreId: strVal(obj, "preferredMealStoreId"),
    hasAccessCode: boolVal(obj, "hasAccessCode", false),
  }
}

/** @throws {never} */
export function parsePaymentMethods(raw: unknown): readonly SavedPaymentMethod[] {
  if (!Array.isArray(raw)) return []
  const methods: SavedPaymentMethod[] = []
  for (const entry of raw) {
    const obj = asObj(entry)
    if (!obj) continue
    const id = strVal(obj, "id")
    const brand = strVal(obj, "brand")
    const last4 = strVal(obj, "last4")
    if (id === "" || brand === "" || last4 === "") continue
    methods.push({
      id,
      brand,
      last4,
      ...(typeof obj.expMonth === "number" ? { expMonth: obj.expMonth } : {}),
      ...(typeof obj.expYear === "number" ? { expYear: obj.expYear } : {}),
      ...(typeof obj.isDefault === "boolean" ? { isDefault: obj.isDefault } : {}),
    })
  }
  return methods
}

/** @throws {never} */
export function parseScheduledSlots(raw: unknown): readonly GroceryScheduledSlot[] {
  if (!Array.isArray(raw)) return []
  const slots: GroceryScheduledSlot[] = []
  for (const entry of raw) {
    const obj = asObj(entry)
    if (!obj) continue
    const scheduledId = strVal(obj, "scheduled_id") || strVal(obj, "scheduledId")
    const startTimeSec = numVal(obj, "minimum", numVal(obj, "startTimeSec", numVal(obj, "startTime", 0)))
    const endTimeSec = numVal(obj, "maximum", numVal(obj, "endTimeSec", numVal(obj, "endTime", 0)))
    if (scheduledId === "" || endTimeSec <= startTimeSec) continue
    const deliveryFeeCents = numVal(obj, "delivery_fee", numVal(obj, "deliveryFeeCents", 0))
    const label = strVal(obj, "label") || formatSlotWindow(startTimeSec, endTimeSec)
    slots.push({ scheduledId, startTimeSec, endTimeSec, deliveryFeeCents, label })
  }
  return slots
}

/** @throws {never} */
export function parseStoreSummaries(raw: unknown): readonly GroceryStoreSummary[] {
  if (!Array.isArray(raw)) return []
  const stores: GroceryStoreSummary[] = []
  for (const entry of raw) {
    const obj = asObj(entry)
    if (!obj) continue
    const storeId = strVal(obj, "_id") || strVal(obj, "storeId")
    const name = strVal(obj, "name")
    if (storeId === "" || name === "") continue
    const quotes = asObj(obj.quotes)
    const deliveryQuote = asObj(quotes?.delivery)
    const deliveryFee = asObj(deliveryQuote?.delivery_fee)
    const timeEst = asObj(deliveryQuote?.time_estimate)
    stores.push({
      storeId,
      menuId: strVal(obj, "menu_id") || strVal(obj, "menuId") || `menu-${storeId}`,
      name,
      storeType: strVal(obj, "type") === "restaurant" || strVal(obj, "storeType") === "restaurant" ? "restaurant" : "grocery",
      isOpen: boolVal(obj, "is_open", boolVal(obj, "isOpen", true)),
      deliveryEnabled: boolVal(obj, "delivery_enabled", boolVal(obj, "deliveryEnabled", true)),
      pickupEnabled: boolVal(obj, "pickup_enabled", boolVal(obj, "pickupEnabled", false)),
      miles: numVal(obj, "miles", 1.2),
      rating: numVal(obj, "weighted_rating_value", numVal(obj, "rating", 4.6)),
      deliveryFeeCents: numVal(obj, "estimated_delivery_fee_cents", numVal(deliveryFee, "delivery_fee_flat", numVal(obj, "deliveryFeeCents", 399))),
      etaMin: numVal(obj, "estimated_time_min", numVal(timeEst, "minimum", numVal(obj, "etaMin", 35))),
      etaMax: numVal(obj, "estimated_time_max", numVal(timeEst, "maximum", numVal(obj, "etaMax", 50))),
      orderMinimumCents: numVal(deliveryQuote, "order_minimum", numVal(obj, "orderMinimumCents", 1500)),
    })
  }
  return stores
}

function parseCustomizations(raw: unknown): readonly GroceryCustomizationGroup[] {
  if (!Array.isArray(raw)) return []
  const groups: GroceryCustomizationGroup[] = []
  for (const entry of raw) {
    const obj = asObj(entry)
    if (!obj) continue
    const customizationId = strVal(obj, "customization_id") || strVal(obj, "customizationId")
    const name = strVal(obj, "name")
    if (customizationId === "" || name === "") continue
    const rawOpts = Array.isArray(obj.options) ? obj.options : []
    const options: GroceryCustomizationOption[] = []
    for (const rawOpt of rawOpts) {
      const optObj = asObj(rawOpt)
      if (!optObj) continue
      const optionId = strVal(optObj, "option_id") || strVal(optObj, "optionId")
      const optName = strVal(optObj, "name")
      if (optionId === "" || optName === "") continue
      options.push({
        optionId,
        name: optName,
        priceCents: numVal(optObj, "price", numVal(optObj, "priceCents", 0)),
        defaultQty: numVal(optObj, "default_qty", numVal(optObj, "defaultQty", 0)),
        minQty: numVal(optObj, "min_qty", numVal(optObj, "minQty", 0)),
        maxQty: numVal(optObj, "max_qty", numVal(optObj, "maxQty", 1)),
        isRequired: boolVal(optObj, "is_required", boolVal(optObj, "isRequired", false)),
        chargeThreshold: numVal(optObj, "charge_threshold", numVal(optObj, "chargeThreshold", 0)),
        isAvailable: boolVal(optObj, "is_available", boolVal(optObj, "isAvailable", true)),
      })
    }
    groups.push({
      customizationId,
      name,
      minChoiceOptions: numVal(obj, "min_choice_options", numVal(obj, "minChoiceOptions", 0)),
      maxChoiceOptions: numVal(obj, "max_choice_options", numVal(obj, "maxChoiceOptions", 1)),
      chargeThreshold: numVal(obj, "charge_threshold", numVal(obj, "chargeThreshold", 0)),
      options,
    })
  }
  return groups
}

/** @throws {never} */
export function parseCatalogProduct(raw: unknown, fallbackCategory = "Groceries"): GroceryCatalogProduct | undefined {
  const obj = asObj(raw)
  if (!obj) return undefined
  const productId = strVal(obj, "product_id") || strVal(obj, "productId")
  const name = strVal(obj, "name") || strVal(obj, "item_name")
  if (productId === "" || name === "") return undefined
  const unitSize = numVal(obj, "unit_size", 0)
  const unitMeasure = strVal(obj, "unit_of_measurement")
  const unitLabel = strVal(obj, "unitLabel") || (unitSize > 0 && unitMeasure !== "" ? `${String(unitSize)} ${unitMeasure}` : "")
  const origRaw = obj.original_price ?? obj.originalPriceCents
  const originalPriceCents = typeof origRaw === "number" && Number.isFinite(origRaw) ? origRaw : null
  const attrs = Array.isArray(obj.attributes)
    ? obj.attributes.filter((a): a is string => typeof a === "string" && a.trim() !== "")
    : []
  return {
    productId,
    name,
    priceCents: numVal(obj, "price", numVal(obj, "priceCents", 0)),
    originalPriceCents,
    unitLabel,
    description: strVal(obj, "description"),
    category: strVal(obj, "category") || fallbackCategory,
    subcategoryId: strVal(obj, "subcategory_id") || strVal(obj, "subcategoryId"),
    attributes: attrs,
    isAlcoholic: boolVal(obj, "is_alcoholic", boolVal(obj, "isAlcoholic", false)),
    isWeighted: boolVal(obj, "is_weighted", boolVal(obj, "isWeighted", false)),
    isAvailable: boolVal(obj, "is_available", boolVal(obj, "isAvailable", true)),
    maxQty: numVal(obj, "max_qty", numVal(obj, "maxQty", 12)),
    customizations: parseCustomizations(obj.customizations),
  }
}

/** @throws {never} */
export function parseInventoryCategories(raw: unknown): readonly GroceryCatalogCategory[] {
  if (!Array.isArray(raw)) return []
  const categories: GroceryCatalogCategory[] = []
  for (const entry of raw) {
    const obj = asObj(entry)
    if (!obj) continue
    const name = strVal(obj, "name")
    const subcategoryId = strVal(obj, "subcategory_id") || strVal(obj, "subcategoryId") || name.toLowerCase().replace(/\s+/g, "-")
    const rawItems = Array.isArray(obj.menu_item_list)
      ? obj.menu_item_list
      : Array.isArray(obj.products)
        ? obj.products
        : []
    const products: GroceryCatalogProduct[] = []
    for (const rawItem of rawItems) {
      const parsed = parseCatalogProduct(rawItem, name || "Groceries")
      if (parsed !== undefined) products.push(parsed)
    }
    if (name !== "" && products.length > 0) {
      categories.push({ name, subcategoryId, products })
    }
  }
  return categories
}

function parseRankedStore(raw: unknown): GroceryRankedStore | undefined {
  const obj = asObj(raw)
  if (!obj) return undefined
  const storeId = strVal(obj, "storeId")
  const storeName = strVal(obj, "storeName")
  if (storeId === "" || storeName === "") return undefined
  const missingItems = Array.isArray(obj.missingItems)
    ? obj.missingItems.filter((m): m is string => typeof m === "string")
    : []
  return {
    storeId,
    menuId: strVal(obj, "menuId") || `menu-${storeId}`,
    storeName,
    storeType: strVal(obj, "storeType") === "restaurant" ? "restaurant" : "grocery",
    matchedItems: numVal(obj, "matchedItems", 0),
    requestedItems: numVal(obj, "requestedItems", 0),
    missingItems,
    subtotalCents: numVal(obj, "subtotalCents", 0),
    landedCostCents: numVal(obj, "landedCostCents", 0),
    orderMinimumCents: numVal(obj, "orderMinimumCents", 0),
    minimumMet: boolVal(obj, "minimumMet", true),
    shortfallCents: numVal(obj, "shortfallCents", 0),
    etaMin: numVal(obj, "etaMin", 35),
    etaMax: numVal(obj, "etaMax", 50),
    miles: numVal(obj, "miles", 1.2),
    rating: numVal(obj, "rating", 4.6),
    isFavorite: boolVal(obj, "isFavorite", false),
    avoidsBusyWindow: boolVal(obj, "avoidsBusyWindow", true),
    summaryLine: strVal(obj, "summaryLine"),
  }
}

/** @throws {never} */
export function parseStoreRecommendation(raw: unknown, priority: StorePriority): GroceryStoreRecommendation | null {
  const obj = asObj(raw)
  if (!obj) return null
  const recommended = parseRankedStore(obj.recommended) ?? null
  const alternatives = Array.isArray(obj.alternatives)
    ? obj.alternatives.map(parseRankedStore).filter((item): item is GroceryRankedStore => item !== undefined)
    : []
  const unavailObj = asObj(obj.unavailableRequestedStore)
  const unavailableStore = unavailObj !== undefined && strVal(unavailObj, "storeName") !== ""
    ? { storeName: strVal(unavailObj, "storeName"), reason: strVal(unavailObj, "reason") }
    : undefined
  const explanation = strVal(obj, "explanation")
  if (recommended === null && alternatives.length === 0 && explanation === "") return null
  return {
    priority,
    recommended,
    alternatives,
    ...(unavailableStore !== undefined ? { unavailableStore } : {}),
    explanation,
  }
}

function promoFromMiscFees(raw: unknown): number {
  if (!Array.isArray(raw)) return 0
  let total = 0
  for (const entry of raw) {
    const obj = asObj(entry)
    const amt = numVal(obj, "amount_cents", 0)
    if (amt < 0) total += Math.abs(amt)
  }
  return total
}

function cloudOrderFromEnvelope(obj: Record<string, unknown>, orderId: string): Record<string, unknown> | undefined {
  const stateObj = asObj(obj.state)
  if (!stateObj || !Array.isArray(stateObj.orders)) return undefined
  for (const entry of stateObj.orders) {
    const order = asObj(entry)
    if (order && strVal(order, "id") === orderId) return order
  }
  return undefined
}

export type LiveQuoteFallback = {
  readonly orderId?: string
  readonly mealmeOrderId?: string
  readonly quoteHash?: string
  readonly quoteExpiresAt?: number
  readonly rev?: number
}

/** @throws {never} */
export function parseLiveQuote(
  raw: unknown,
  fallbackStoreId: string,
  fallbackStoreName: string,
  fallback?: LiveQuoteFallback,
): GroceryLiveQuote | null {
  const obj = asObj(raw)
  if (!obj) return null
  const quoteObj = asObj(obj.quote) ?? obj
  const orderId = strVal(obj, "orderId") || strVal(quoteObj, "orderId") || fallback?.orderId || ""
  const cloudOrder = orderId !== "" ? cloudOrderFromEnvelope(obj, orderId) : undefined
  const quoteHash =
    strVal(obj, "quoteHash") ||
    strVal(quoteObj, "quoteHash") ||
    strVal(cloudOrder, "quoteHash") ||
    strVal(obj, "quote_id") ||
    fallback?.quoteHash ||
    ""
  if (orderId === "" || quoteHash === "") return null
  const subtotalCents = numVal(quoteObj, "subtotalCents", numVal(quoteObj, "subtotal", 0))
  const deliveryFeeCents = numVal(quoteObj, "deliveryFeeCents", numVal(quoteObj, "delivery_fee_cents", 0))
  const serviceFeeCents = numVal(quoteObj, "serviceFeeCents", numVal(quoteObj, "service_fee_cents", 0))
  const smallOrderFeeCents = numVal(quoteObj, "smallOrderFeeCents", numVal(quoteObj, "small_order_fee_cents", 0))
  const taxCents = numVal(quoteObj, "taxCents", numVal(quoteObj, "sales_tax_cents", 0))
  const tipCents = numVal(quoteObj, "tipCents", numVal(obj, "tip", 0))
  const promoDiscountCents = numVal(quoteObj, "promoDiscountCents", promoFromMiscFees(obj.misc_fees))
  const estWeightBufferCents = numVal(quoteObj, "estWeightBufferCents", numVal(obj, "est_weight_buffer_cents", 0))
  const computedFallbackTotal = Math.max(
    0,
    subtotalCents + deliveryFeeCents + serviceFeeCents + smallOrderFeeCents + taxCents + tipCents - promoDiscountCents,
  )
  const totalCents = numVal(
    quoteObj,
    "totalCents",
    numVal(obj, "total_with_tip", numVal(quoteObj, "total_without_tips", computedFallbackTotal)),
  )
  const preAuthHoldCents = numVal(quoteObj, "preAuthHoldCents", totalCents + estWeightBufferCents)
  const rawRev = typeof obj.rev === "number" && Number.isFinite(obj.rev)
    ? obj.rev
    : typeof quoteObj.rev === "number" && Number.isFinite(quoteObj.rev)
      ? quoteObj.rev
      : typeof cloudOrder?.revision === "number" && Number.isFinite(cloudOrder.revision)
        ? cloudOrder.revision
        : fallback?.rev
  return {
    orderId,
    mealmeOrderId: strVal(obj, "mealmeOrderId") || strVal(quoteObj, "mealmeOrderId") || strVal(cloudOrder, "mealmeOrderId") || fallback?.mealmeOrderId || "",
    storeId: strVal(obj, "storeId") || strVal(obj, "store_id") || fallbackStoreId,
    storeName: strVal(obj, "storeName") || strVal(obj, "store") || fallbackStoreName,
    quoteHash,
    quoteExpiresAt: numVal(
      obj,
      "quoteExpiresAt",
      numVal(quoteObj, "quoteExpiresAt", numVal(cloudOrder, "quoteExpiresAt", numVal(obj, "quote_expires_at", fallback?.quoteExpiresAt ?? 0))),
    ),
    ...(rawRev !== undefined ? { rev: rawRev } : {}),
    subtotalCents,
    deliveryFeeCents,
    serviceFeeCents,
    smallOrderFeeCents,
    taxCents,
    tipCents,
    promoDiscountCents,
    estWeightBufferCents,
    totalCents,
    preAuthHoldCents,
    minimumOrderCents: numVal(quoteObj, "minimumOrderCents", 0),
    minimumMet: boolVal(quoteObj, "minimumMet", true),
    deliveryTimeMin: numVal(quoteObj, "deliveryTimeMin", numVal(quoteObj, "delivery_time_min", 35)),
    deliveryTimeMax: numVal(quoteObj, "deliveryTimeMax", numVal(quoteObj, "delivery_time_max", 50)),
    scheduledSlots: parseScheduledSlots(quoteObj.scheduledSlots),
  }
}

/** @throws {never} */
export function productToCartItem(product: GroceryCatalogProduct, quantity = 1): GroceryCartItem {
  const defaultOpts: GrocerySelectedOption[] = []
  for (const group of product.customizations) {
    for (const opt of group.options) {
      if (opt.defaultQty > 0 && opt.isAvailable) {
        defaultOpts.push({
          optionId: opt.optionId,
          name: opt.name,
          priceCents: opt.priceCents,
          quantity: opt.defaultQty,
        })
      }
    }
  }
  return {
    productId: product.productId,
    name: product.name,
    quantity: Math.max(1, Math.min(product.maxQty, quantity)),
    unitPriceCents: product.priceCents,
    originalPriceCents: product.originalPriceCents,
    unitLabel: product.unitLabel,
    category: product.category,
    attributes: product.attributes,
    isAlcoholic: product.isAlcoholic,
    isWeighted: product.isWeighted,
    selectedOptions: defaultOpts,
    notes: "",
    substitutionRule: "Default",
    backupItemName: "",
    customizations: product.customizations,
  }
}

/** @throws {never} */
export function applyCartDiff(
  current: readonly GroceryCartItem[],
  catalog: readonly GroceryCatalogProduct[],
  ops: readonly GroceryCartDiffOp[],
): readonly GroceryCartItem[] {
  let items = [...current]
  const findCatalog = (productId?: string, name?: string) => {
    const cleanId = productId?.trim() ?? ""
    if (cleanId !== "") {
      const byId = catalog.find((p) => p.productId === cleanId)
      if (byId !== undefined) return byId
    }
    const cleanName = name?.trim().toLowerCase() ?? ""
    if (cleanName === "") return undefined
    return (
      catalog.find((p) => p.name.toLowerCase() === cleanName) ??
      catalog.find((p) => p.name.toLowerCase().includes(cleanName) || cleanName.includes(p.name.toLowerCase()))
    )
  }
  const matchIndex = (productId?: string, name?: string): number => {
    const cleanId = productId?.trim() ?? ""
    if (cleanId !== "") {
      const idx = items.findIndex((item) => item.productId === cleanId)
      if (idx >= 0) return idx
    }
    const cleanName = name?.trim().toLowerCase() ?? ""
    if (cleanName === "") return -1
    const exact = items.findIndex((item) => item.name.toLowerCase() === cleanName)
    if (exact >= 0) return exact
    return items.findIndex((item) => item.name.toLowerCase().includes(cleanName) || cleanName.includes(item.name.toLowerCase()))
  }

  const applyAddOverrides = (
    base: GroceryCartItem,
    op: Extract<GroceryCartDiffOp, { readonly op: "add" }>,
    quantity: number,
  ): GroceryCartItem => ({
    ...base,
    quantity,
    ...(op.notes !== undefined ? { notes: op.notes } : {}),
    ...(op.substitutionRule !== undefined ? { substitutionRule: op.substitutionRule } : {}),
    ...(op.backupItemName !== undefined ? { backupItemName: op.backupItemName } : {}),
    ...(op.selectedOptions !== undefined ? { selectedOptions: op.selectedOptions } : {}),
  })

  for (const op of ops) {
    switch (op.op) {
      case "add": {
        const matched = findCatalog(op.productId, op.name)
        const qty = Math.max(1, Math.round(op.quantity ?? 1))
        const existingIdx = matchIndex(matched?.productId ?? op.productId, matched?.name ?? op.name)
        if (existingIdx >= 0) {
          const prev = items[existingIdx]
          items[existingIdx] = applyAddOverrides(prev, op, prev.quantity + qty)
        } else if (matched !== undefined) {
          items.push(applyAddOverrides(productToCartItem(matched, qty), op, qty))
        } else {
          const slug = op.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "item"
          items.push({
            productId: op.productId ?? `item-${slug}`,
            name: op.name.trim(),
            quantity: qty,
            unitPriceCents: op.unitPriceCents ?? 0,
            originalPriceCents: null,
            unitLabel: "",
            category: "Groceries",
            attributes: [],
            isAlcoholic: op.isAlcoholic ?? false,
            isWeighted: op.isWeighted ?? false,
            selectedOptions: op.selectedOptions ?? [],
            notes: op.notes ?? "",
            substitutionRule: op.substitutionRule ?? "Default",
            backupItemName: op.backupItemName ?? "",
            customizations: [],
          })
        }
        break
      }
      case "remove": {
        const idx = matchIndex(op.productId, op.name)
        if (idx >= 0) items = items.filter((_, i) => i !== idx)
        break
      }
      case "setQty": {
        const idx = matchIndex(op.productId, op.name)
        const nextQty = Math.max(0, Math.round(op.quantity))
        if (idx >= 0) {
          if (nextQty === 0) items = items.filter((_, i) => i !== idx)
          else items[idx] = { ...items[idx], quantity: nextQty }
        }
        break
      }
      case "swap": {
        const idx = matchIndex(undefined, op.targetName)
        const prevQty = idx >= 0 ? items[idx].quantity : 1
        const nextQty = Math.max(1, Math.round(op.quantity ?? prevQty))
        const matched = findCatalog(op.replacementProductId, op.replacementName)
        const replacement: GroceryCartItem = matched !== undefined
          ? productToCartItem(matched, nextQty)
          : {
              productId: op.replacementProductId ?? `item-${op.replacementName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
              name: op.replacementName.trim(),
              quantity: nextQty,
              unitPriceCents: op.replacementPriceCents ?? 0,
              originalPriceCents: null,
              unitLabel: "",
              category: "Groceries",
              attributes: [],
              isAlcoholic: false,
              isWeighted: false,
              selectedOptions: [],
              notes: "",
              substitutionRule: "Default",
              backupItemName: "",
              customizations: [],
            }
        if (idx >= 0) items[idx] = replacement
        else items.push(replacement)
        break
      }
      case "setNote": {
        const idx = matchIndex(op.productId, op.name)
        if (idx >= 0) items[idx] = { ...items[idx], notes: op.notes.trim() }
        break
      }
      case "setSubstitution": {
        const idx = matchIndex(op.productId, op.name)
        if (idx >= 0) {
          items[idx] = {
            ...items[idx],
            substitutionRule: op.substitutionRule,
            ...(op.backupItemName !== undefined ? { backupItemName: op.backupItemName.trim() } : {}),
          }
        }
        break
      }
      case "setOptions": {
        const idx = matchIndex(op.productId, op.name)
        if (idx >= 0) items[idx] = { ...items[idx], selectedOptions: op.selectedOptions }
        break
      }
    }
  }
  return items
}
