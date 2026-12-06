import type { Driver, Options } from "../../gen/app__files.conformance.ts";
import type { FileActor } from "../../gen/app__files.ts";
import { filesMachineLayer, readFiles, receiveFiles } from "../../src/receipts.vibe";
import { machineDriver } from "./shared/harness.ts";

const fileActors = new Set<string>(["FileUser", "FileHost", "FileStore"]);
const isFileActor = (value: unknown): value is FileActor => typeof value === "string" && fileActors.has(value);

export const options: Options = {
  keys: ["tablet"],
  walks: 20,
  steps: 25,
  receipts: {
    saveFiles: ["save-files"],
    deletePhoto: ["delete-photo"],
    sharePhoto: ["share-photo"],
    findFiles: ["findFile"],
  },
};

export const driver: Driver & AsyncDisposable = machineDriver({
  layer: filesMachineLayer,
  observe: () => readFiles(),
  receive: (_key, raw, by) => (isFileActor(by) ? receiveFiles(raw, by) : undefined),
  hasOutput: true,
});
