import type { Driver, Options } from "../../gen/app__files.conformance.ts";
import { filesMachineLayer, readFiles, receiveFiles } from "../../src/receipts.vibe";
import { singleMachineDriver, tabletWalks } from "./shared/harness.ts";

export const options: Options = {
  ...tabletWalks,
  receipts: {
    saveFiles: ["save-files"],
    deletePhoto: ["delete-photo"],
    sharePhoto: ["share-photo"],
    findFiles: ["findFile"],
  },
};

export const driver: Driver & AsyncDisposable = singleMachineDriver({
  layer: filesMachineLayer,
  actors: ["FileUser", "FileHost", "FileStore"] as const,
  read: readFiles,
  receive: receiveFiles,
  hasOutput: true,
});
