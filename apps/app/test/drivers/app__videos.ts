import type { Driver, Options } from "../../gen/app__videos.conformance.ts";
import { readVideos, receiveVideos, videosMachineLayer } from "../../src/receipts.vibe";
import { singleMachineDriver, tabletWalks } from "./shared/harness.ts";

export const options: Options = {
  ...tabletWalks,
  receipts: {
    playVideo: ["play-video"],
    setCaptions: ["set-video-captions"],
  },
};

export const driver: Driver & AsyncDisposable = singleMachineDriver({
  layer: videosMachineLayer,
  actors: ["Viewer", "VideoPlayer", "VideoHost"] as const,
  read: readVideos,
  receive: receiveVideos,
});
