import {
  asRecord,
  asString,
  createEmulatorServer,
  sendJson,
  type EmulatorOptions,
  type RunningEmulator,
} from "vibestack/emulate";

export interface EmulatedPlace {
  readonly id: string;
  readonly displayName: { readonly text: string };
  readonly primaryType: string;
  readonly rating: number;
  readonly keywords: readonly string[];
}

export interface GooglePlacesEmulatorState {
  places: EmulatedPlace[];
  searches: string[];
}

export interface GooglePlacesEmulatorOptions extends EmulatorOptions {
  readonly requireApiKey?: boolean;
}

function createSeedPlaces(): EmulatedPlace[] {
  return [
    {
      id: "place-riverview-plumbing",
      displayName: { text: "Riverview Plumbing & Drain" },
      primaryType: "plumber",
      rating: 4.9,
      keywords: ["plumber", "plumbing", "leak", "drain", "pipe", "water", "sink", "toilet"],
    },
    {
      id: "place-oakridge-electric",
      displayName: { text: "Oakridge Electrical Services" },
      primaryType: "electrician",
      rating: 4.8,
      keywords: ["electrician", "electrical", "outlet", "breaker", "light", "wiring"],
    },
    {
      id: "place-maple-handyman",
      displayName: { text: "Maple Street Home Repair" },
      primaryType: "handyman",
      rating: 4.7,
      keywords: ["handyman", "repair", "door", "shelf", "home", "fix", "lock"],
    },
    {
      id: "place-comfort-hvac",
      displayName: { text: "Comfort First Heating & Cooling" },
      primaryType: "hvac_contractor",
      rating: 4.8,
      keywords: ["hvac", "heating", "cooling", "furnace", "air", "ac", "thermostat"],
    },
  ];
}

export async function createGooglePlacesEmulator(
  options: GooglePlacesEmulatorOptions = {},
): Promise<RunningEmulator<GooglePlacesEmulatorState>> {
  const requireApiKey = options.requireApiKey ?? true;

  return createEmulatorServer<GooglePlacesEmulatorState>({
    options,
    createInitial: () => ({
      places: createSeedPlaces(),
      searches: [],
    }),
    onRequest: (req, res, ctx) => {
      if (req.method === "POST" && req.pathname === "/v1/places:searchText") {
        const apiKey = req.headers["x-goog-api-key"];
        const fieldMask = req.headers["x-goog-fieldmask"];
        if (requireApiKey && (typeof apiKey !== "string" || apiKey.trim() === "")) {
          sendJson(res, 403, { error: { code: 403, message: "X-Goog-Api-Key header is required" } });
          return;
        }
        if (typeof fieldMask !== "string" || fieldMask.trim() === "") {
          sendJson(res, 400, { error: { code: 400, message: "X-Goog-FieldMask header is required" } });
          return;
        }
        const body = asRecord(req.body);
        const query = (asString(body?.textQuery) ?? "").trim();
        const state = ctx.getState();
        state.searches.push(query);
        const lower = query.toLowerCase();
        const tokens = lower.split(/\s+/).filter(Boolean);
        const matched = tokens.length === 0
          ? state.places
          : state.places.filter((place) => {
              const haystack = `${place.displayName.text} ${place.primaryType} ${place.keywords.join(" ")}`.toLowerCase();
              return tokens.some((token) => haystack.includes(token));
            });
        const results = matched.length > 0 ? matched : state.places.slice(0, 2);
        sendJson(res, 200, {
          places: results.map((p) => ({
            id: p.id,
            displayName: p.displayName,
            primaryType: p.primaryType,
            rating: p.rating,
          })),
        });
        return;
      }

      sendJson(res, 404, { error: `Unhandled Google Places route: ${req.method} ${req.pathname}` });
    },
  });
}
