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
  readonly drugInteractions: string;
  readonly warnings: string;
  readonly boxedWarning?: string;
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
      drugInteractions: "Potassium-sparing diuretics and potassium supplements may increase risk of hyperkalemia; NSAIDs may attenuate antihypertensive effect.",
      warnings: "Monitor serum potassium and renal function periodically; discontinue promptly if angioedema occurs.",
    },
    "860975": {
      rxcui: "860975",
      genericName: "metformin hydrochloride 500 MG Oral Tablet",
      indications: "Indicated as an adjunct to diet and exercise to improve glycemic control in adults.",
      storage: "Store at controlled room temperature 20°C to 25°C (68°F to 77°F) in a tight, light-resistant container.",
      drugInteractions: "Carbonic anhydrase inhibitors and iodinated contrast agents may increase risk of lactic acidosis.",
      warnings: "Assess renal function before initiation and periodically thereafter; temporarily discontinue prior to iodinated contrast procedures.",
      boxedWarning: "WARNING: LACTIC ACIDOSIS. Postmarketing cases of metformin-associated lactic acidosis have resulted in death, hypothermia, hypotension, and resistant bradyarrhythmias.",
    },
    "617310": {
      rxcui: "617310",
      genericName: "atorvastatin 20 MG Oral Tablet",
      indications: "Indicated to reduce the risk of cardiovascular events and manage hyperlipidemia.",
      storage: "Store at 20°C to 25°C (68°F to 77°F).",
      drugInteractions: "Strong CYP3A4 inhibitors (clarithromycin, itraconazole) and large quantities of grapefruit juice increase atorvastatin exposure and myopathy risk.",
      warnings: "Report unexplained muscle pain, tenderness, or weakness promptly to a clinician.",
    },
    "197361": {
      rxcui: "197361",
      genericName: "amlodipine 5 MG Oral Tablet",
      indications: "Indicated for the treatment of hypertension and coronary artery disease.",
      storage: "Store at room temperature away from light and moisture.",
      drugInteractions: "Co-administration with simvastatin may require limiting simvastatin daily dose; CYP3A4 inhibitors can increase amlodipine plasma concentrations.",
      warnings: "Symptomatic hypotension is possible, particularly in patients with severe aortic stenosis; peripheral edema may occur.",
    },
    "11289": {
      rxcui: "11289",
      genericName: "warfarin sodium 5 MG Oral Tablet",
      indications: "Indicated for the prophylaxis and treatment of venous thrombosis and thromboembolic complications associated with atrial fibrillation.",
      storage: "Store at 20°C to 25°C (68°F to 77°F); protect from light and moisture.",
      drugInteractions: "Concomitant use with aspirin, NSAIDs, antiplatelet agents, or CYP2C9 inhibitors significantly increases the risk of major bleeding and elevated INR.",
      warnings: "Perform regular INR monitoring; evaluate any signs of unusual bruising, dark stools, or prolonged bleeding immediately with a prescriber.",
      boxedWarning: "WARNING: BLEEDING RISK. Warfarin sodium can cause major or fatal bleeding. Perform regular monitoring of INR in all treated patients.",
    },
    "1191": {
      rxcui: "1191",
      genericName: "aspirin 81 MG Delayed Release Oral Tablet",
      indications: "Indicated for antiplatelet therapy and secondary prevention of cardiovascular events as directed by a physician.",
      storage: "Store at room temperature 20°C to 25°C (68°F to 77°F) in a dry place.",
      drugInteractions: "Concomitant administration with warfarin or other anticoagulants increases gastrointestinal and systemic bleeding risk; ibuprofen may interfere with antiplatelet effect.",
      warnings: "Stomach bleeding warning: this product contains an NSAID, which may cause severe stomach bleeding, especially in adults age 60 or older or those taking blood thinners such as warfarin.",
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

      if (req.method === "GET" && req.pathname === "/REST/drugs.json") {
        state.rxNormLookups += 1;
        const name = (req.query.name ?? "").trim().toLowerCase();
        const found = name === "" ? [] : Object.values(state.drugs).filter((drug) => drug.genericName.toLowerCase().startsWith(name));
        sendJson(res, 200, {
          drugGroup: found.length === 0
            ? { name: null }
            : {
                name: null,
                conceptGroup: [
                  { tty: "SBD" },
                  { tty: "SCD", conceptProperties: found.map((drug) => ({ rxcui: drug.rxcui, name: drug.genericName, tty: "SCD" })) },
                ],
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
              drug_interactions: [drug.drugInteractions],
              warnings: [drug.warnings],
              ...(drug.boxedWarning ? { boxed_warning: [drug.boxedWarning] } : {}),
            },
          ],
        });
        return;
      }

      sendJson(res, 404, { error: `Unhandled RxNorm/openFDA route: ${req.method} ${req.pathname}` });
    },
  });
}
