// spec/app/music.md, "The six default stations are there from the first start, and Not set up lasts only until the radio list answers"
import { Option, Schema } from "effect";
import type { Station } from "../../gen/app__music.ts";

export const builtInStationStreams: Readonly<Record<string, string>> = {
  "npr-news": "https://npr-ice.streamguys1.com/live.mp3",
  "classical-mpr": "https://cms.stream.publicradio.org/cms.mp3",
  wqxr: "https://stream.wqxr.org/wqxr",
  wbgo: "https://ais-sa8.cdnstream1.com/3630_128.mp3",
  wwoz: "https://wwoz-sc.streamguys1.com/wwoz-hi.mp3",
  "bluegrass-country": "https://ice24.securenetsystems.net/WAMU",
};

const Text = Schema.String.check(Schema.isPattern(/\S/));
const StreamUrl = Schema.String.check(Schema.isPattern(/^https:\/\/[^\s/?#]+(?:[/?#]\S*)?$/));

const SavedStationsRecord = Schema.Struct({
  revision: Schema.Int,
  data: Schema.Struct({
    stations: Schema.Array(Schema.Struct({
      id: Text,
      name: Text,
      genre: Schema.String,
      streamUrl: StreamUrl,
      addedBy: Schema.String,
    })).check(Schema.isMinLength(1)),
    onTablet: Schema.optionalKey(Schema.Array(Schema.String)),
  }),
});

const RecordRevision = Schema.Struct({ revision: Schema.Int });

export type SavedStations = {
  readonly revision: number;
  readonly stations: readonly Station[];
  readonly streams: Readonly<Record<string, string>>;
  readonly onTablet: readonly string[];
};

/** @throws {never} */
export function readSavedStations(payload: unknown): SavedStations | undefined {
  const decoded = Schema.decodeUnknownOption(SavedStationsRecord)(payload);
  if (Option.isNone(decoded)) return undefined;
  const { revision, data } = decoded.value;
  return {
    revision,
    stations: data.stations.map(({ id, name, genre, addedBy }) => ({ id, name, genre, addedBy })),
    streams: Object.fromEntries(data.stations.map((s) => [s.id, s.streamUrl])),
    onTablet: data.onTablet ?? [],
  };
}

/** @throws {never} */
export function readRecordRevision(payload: unknown): number {
  const decoded = Schema.decodeUnknownOption(RecordRevision)(payload);
  return Option.isSome(decoded) ? decoded.value.revision : 0;
}

/** @throws {never} */
export function savedStationsBody(
  action: string,
  revision: number,
  stations: readonly Station[],
  streams: Readonly<Record<string, string>>,
): Record<string, unknown> {
  const kept = stations.flatMap((s) => {
    const streamUrl = streams[s.id];
    return streamUrl === undefined ? [] : [{ ...s, streamUrl }];
  });
  return {
    action,
    expectedRevision: revision,
    data: { stations: kept, onTablet: kept.map((s) => s.id) },
  };
}

/** @throws {never} */
export function sameStations(a: readonly Station[], b: readonly Station[]): boolean {
  return a.length === b.length && a.every((s, i) => {
    const other = b[i];
    return other !== undefined && other.id === s.id && other.name === s.name && other.genre === s.genre && other.addedBy === s.addedBy;
  });
}
