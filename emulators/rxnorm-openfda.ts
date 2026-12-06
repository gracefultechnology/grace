import {
  createEmulatorServer,
  sendJson,
  type EmulatorOptions,
  type RunningEmulator,
} from "vibestack/emulate";

export interface DrugCatalogEntry {
  readonly rxcui: string;
  readonly genericName: string;
  readonly indications: string;
  readonly storage: string;
}

export interface RxNormOpenFdaEmulatorState {
  drugs: Record<string, DrugCatalogEntry>;
  rxNormLookups: number;
  openFdaLookups: number;
}

export type RxNormOpenFdaEmulatorOptions = EmulatorOptions;

function createSeedDrugs(): Record<string, DrugCatalogEntry> {
  return {
    "314076": {
      rxcui: "314076",
      genericName: "lisinopril 10 MG Oral Tablet",
      indications: "Indicated for the treatment of hypertension in adults to lower blood pressure.",
      storage: "Store at 20°C to 25°C (68°F to 77°F); protect from moisture and freezing.",
    },
    "860975": {
      rxcui: "860975",
      genericName: "metformin hydrochloride 500 MG Oral Tablet",
      indications: "Indicated as an adjunct to diet and exercise to improve glycemic control in adults.",
      storage: "Store at controlled room temperature 20°C to 25°C (68°F to 77°F) in a tight, light-resistant container.",
    },
    "617314": {
      rxcui: "617314",
      genericName: "atorvastatin 20 MG Oral Tablet",
      indications: "Indicated to reduce the risk of cardiovascular events and manage hyperlipidemia.",
      storage: "Store at 20°C to 25°C (68°F to 77°F).",
    },
    "197361": {
      rxcui: "197361",
      genericName: "amlodipine 5 MG Oral Tablet",
      indications: "Indicated for the treatment of hypertension and coronary artery disease.",
      storage: "Store at room temperature away from light and moisture.",
    },
  };
}

export async function createRxNormOpenFdaEmulator(
  options: RxNormOpenFdaEmulatorOptions = {},
): Promise<RunningEmulator<RxNormOpenFdaEmulatorState>> {
  return createEmulatorServer<RxNormOpenFdaEmulatorState>({
    options,
    createInitial: () => ({
      drugs: createSeedDrugs(),
      rxNormLookups: 0,
      openFdaLookups: 0,
    }),
    onRequest: (req, res, ctx) => {
      const state = ctx.getState();

      const rxMatch = /^\/REST\/rxcui\/([^/]+)\/properties\.json$/.exec(req.pathname);
      if (req.method === "GET" && rxMatch && rxMatch[1]) {
        state.rxNormLookups += 1;
        const rxcui = decodeURIComponent(rxMatch[1]);
        const drug = state.drugs[rxcui];
        if (!drug) {
          sendJson(res, 200, { properties: {} });
          return;
        }
        sendJson(res, 200, {
          properties: {
            rxcui: drug.rxcui,
            name: drug.genericName,
            synonym: "",
            tty: "SCD",
            language: "ENG",
            suppress: "N",
            umlscui: "",
          },
        });
        return;
      }

      if (req.method === "GET" && req.pathname === "/drug/label.json") {
        state.openFdaLookups += 1;
        const search = req.query.search ?? "";
        const match = /rxcui:"?(\d+)"?/.exec(search);
        const rxcui = match?.[1];
        const drug = rxcui ? state.drugs[rxcui] : undefined;
        if (!drug) {
          sendJson(res, 404, { error: { code: "NOT_FOUND", message: "No matches found!" } });
          return;
        }
        sendJson(res, 200, {
          meta: {
            disclaimer: "Do not rely on openFDA to make decisions regarding medical care.",
            terms: "https://open.fda.gov/terms/",
            license: "https://open.fda.gov/license/",
            last_updated: "2026-01-01",
            results: { limit: 1, skip: 0, total: 1 },
          },
          results: [
            {
              id: `emu-spl-${drug.rxcui}`,
              set_id: `emu-set-${drug.rxcui}`,
              version: "1",
              effective_time: "20260101",
              openfda: {
                rxcui: [drug.rxcui],
                generic_name: [drug.genericName],
              },
              indications_and_usage: [drug.indications],
              storage_and_handling: [drug.storage],
            },
          ],
        });
        return;
      }

      sendJson(res, 404, { error: `Unhandled RxNorm/openFDA route: ${req.method} ${req.pathname}` });
    },
  });
}
