import type { Driver, Options } from "../../gen/app__music.conformance.ts";
import { musicMachineLayer, readMusic, receiveMusic } from "../../src/receipts.vibe";
import { singleMachineDriver, tabletWalks } from "./shared/harness.ts";

export const options: Options = {
  ...tabletWalks,
  receipts: {
    play: ["play-music"],
    chooseStations: ["choose-stations"],
  },
};

export const driver: Driver & AsyncDisposable = singleMachineDriver({
  layer: musicMachineLayer,
  actors: ["Listener", "MusicPlayer", "MusicHost"] as const,
  read: readMusic,
  receive: receiveMusic,
});
