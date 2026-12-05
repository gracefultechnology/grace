export type SeedMapPlace = {
  readonly slug: string;
  readonly name: string;
  readonly canonicalLabel: string;
  readonly category: string;
  readonly address: string;
  readonly phone: string;
  readonly hours: string;
  readonly lat: number;
  readonly lon: number;
  readonly aliases: string;
  readonly notes: string;
};

export type SeedMapRoute = {
  readonly fromSlug: string;
  readonly toSlug: string;
  readonly mode: "bike" | "car" | "foot";
  readonly distanceKm: string;
  readonly durationText: string;
  readonly steps: readonly string[];
};

export const MAP_PLACES: readonly SeedMapPlace[] = [
  {
    slug: "carnegie-mellon-university",
    name: "Carnegie Mellon University",
    canonicalLabel: "Carnegie Mellon University, 5000, Forbes Avenue, Squirrel Hill North, Pittsburgh, Allegheny County, 15213, United States",
    category: "university",
    address: "5000 Forbes Avenue, Squirrel Hill North, Pittsburgh, Allegheny County, 15213, United States",
    phone: "4122682000",
    hours: "Open 24 hours",
    lat: 40.4433,
    lon: -79.9436,
    aliases: "cmu carnegie mellon forbes avenue pittsburgh",
    notes: "Nearest pharmacy within 20 min walk: Schiller's Pharmacy (811 South Aiken Avenue, Shadyside, Pittsburgh — 14 min walk, 1.1km). UPMC Shadyside hospital is a 1.7km walk.",
  },
  {
    slug: "schillers-pharmacy",
    name: "Schiller's Pharmacy",
    canonicalLabel: "Schiller's Pharmacy, 811, South Aiken Avenue, Shadyside, Pittsburgh, Allegheny County, 15232, United States",
    category: "pharmacy",
    address: "811, South Aiken Avenue, Shadyside, Pittsburgh, Allegheny County, 15232, United States",
    phone: "4126215900",
    hours: "Mon-Fri 9:00 AM - 6:00 PM, Sat 9:00 AM - 2:00 PM",
    lat: 40.4525,
    lon: -79.9369,
    aliases: "pharmacy drugstore nearest pharmacy carnegie mellon shadyside aiken",
    notes: "Independent neighborhood pharmacy in Shadyside. Walking distance from Carnegie Mellon University: 1.1km (14 minutes walk, within 20 minutes).",
  },
  {
    slug: "cvs-pharmacy-centre",
    name: "CVS Pharmacy (North Oakland)",
    canonicalLabel: "CVS Pharmacy, 4610, Centre Avenue, North Oakland, Pittsburgh, Allegheny County, 15213, United States",
    category: "pharmacy",
    address: "4610, Centre Avenue, North Oakland, Pittsburgh, Allegheny County, 15213, United States",
    phone: "4126815333",
    hours: "Daily 8:00 AM - 9:00 PM",
    lat: 40.4526,
    lon: -79.9516,
    aliases: "pharmacy cvs centre avenue oakland",
    notes: "Walking distance from Carnegie Mellon University: 1.8km (23 minutes walk).",
  },
  {
    slug: "rite-aid-squirrel-hill",
    name: "Rite Aid Pharmacy (Squirrel Hill)",
    canonicalLabel: "Rite Aid Pharmacy, 5800, Forbes Avenue, Squirrel Hill, Pittsburgh, Allegheny County, 15217, United States",
    category: "pharmacy",
    address: "5800, Forbes Avenue, Squirrel Hill, Pittsburgh, Allegheny County, 15217, United States",
    phone: "4124212600",
    hours: "Daily 8:00 AM - 10:00 PM",
    lat: 40.4381,
    lon: -79.9228,
    aliases: "pharmacy rite aid squirrel hill forbes",
    notes: "Walking distance from Carnegie Mellon University: 1.9km (24 minutes walk).",
  },
  {
    slug: "western-pennsylvania-hospital",
    name: "Western Pennsylvania Hospital",
    canonicalLabel: "Western Pennsylvania Hospital, 4800, Friendship Avenue, Bloomfield, Pittsburgh, Allegheny County, 15224, United States",
    category: "hospital",
    address: "4800, Friendship Avenue, Bloomfield, Pittsburgh, Allegheny County, 15224, United States",
    phone: "4125785000",
    hours: "Open 24 hours",
    lat: 40.4616,
    lon: -79.9469,
    aliases: "west penn hospital bloomfield friendship avenue",
    notes: "Full-service Allegheny Health Network hospital in Bloomfield, Pittsburgh. Main telephone number: 4125785000.",
  },
  {
    slug: "upmc-shadyside",
    name: "UPMC Shadyside",
    canonicalLabel: "UPMC Shadyside, 5230, Centre Avenue, Shadyside, Pittsburgh, Allegheny County, 15232, United States",
    category: "hospital",
    address: "5230, Centre Avenue, Shadyside, Pittsburgh, Allegheny County, 15232, United States",
    phone: "4126232121",
    hours: "Open 24 hours",
    lat: 40.4547,
    lon: -79.9395,
    aliases: "shadyside hospital upmc centre avenue",
    notes: "Tertiary care hospital in Shadyside. Walking distance from Carnegie Mellon University: 1.7km (21 minutes).",
  },
  {
    slug: "401-shady-ave-pittsburgh",
    name: "401 Shady Avenue",
    canonicalLabel: "401, Shady Avenue, Shadyside, Pittsburgh, Allegheny County, 15206, United States",
    category: "address",
    address: "401, Shady Avenue, Shadyside, Pittsburgh, Allegheny County, 15206, United States",
    phone: "",
    hours: "",
    lat: 40.4565,
    lon: -79.9225,
    aliases: "401 shady ave pittsburgh 401 shady avenue shadyside",
    notes: "Residential address on Shady Avenue in Shadyside, Pittsburgh. Closest Trader Joe's is at 6343 Penn Avenue, East Liberty (1.3km walk).",
  },
  {
    slug: "trader-joes-east-liberty",
    name: "Trader Joe's",
    canonicalLabel: "Trader Joe's, 6343, Penn Avenue, East Liberty, Pittsburgh, Allegheny County, 15206, United States",
    category: "supermarket",
    address: "6343, Penn Avenue, East Liberty, Pittsburgh, Allegheny County, 15206, United States",
    phone: "4123635748",
    hours: "Daily 8:00 AM - 9:00 PM",
    lat: 40.4596,
    lon: -79.9175,
    aliases: "trader joes grocery supermarket penn avenue east liberty",
    notes: "Closest Trader Joe's grocery store to Shadyside and East Liberty.",
  },
  {
    slug: "pittsburgh",
    name: "Pittsburgh",
    canonicalLabel: "Pittsburgh, Allegheny County, Pennsylvania, United States",
    category: "city",
    address: "Pittsburgh, Allegheny County, Pennsylvania, United States",
    phone: "",
    hours: "",
    lat: 40.4406,
    lon: -79.9959,
    aliases: "pittsburgh pa allegheny county wqed mr rogers",
    notes: "City in western Pennsylvania at the confluence of the Allegheny, Monongahela, and Ohio rivers. Home to WQED Studios where Mister Rogers' Neighborhood was filmed, Carnegie Mellon University, and UPMC.",
  },
  {
    slug: "boston",
    name: "Boston",
    canonicalLabel: "Boston, Suffolk County, Massachusetts, United States",
    category: "city",
    address: "Boston, Suffolk County, Massachusetts, United States",
    phone: "",
    hours: "",
    lat: 42.3601,
    lon: -71.0589,
    aliases: "boston ma massachusetts suffolk county",
    notes: "Capital city of Massachusetts. Closest U.S. National Park is Acadia National Park in Maine (457km driving distance).",
  },
  {
    slug: "acadia-national-park",
    name: "Acadia National Park",
    canonicalLabel: "Acadia National Park, Mount Desert Island, Hancock County, Maine, United States",
    category: "national_park",
    address: "Acadia National Park, Mount Desert Island, Hancock County, Maine, United States",
    phone: "2072883338",
    hours: "Open 24 hours",
    lat: 44.3386,
    lon: -68.2733,
    aliases: "acadia national park maine bar harbor mount desert island",
    notes: "Coastal national park in Maine and the closest U.S. National Park to Boston (457km driving via I-95 N and US-1A).",
  },
];

export const MAP_ROUTES: readonly SeedMapRoute[] = [
  {
    fromSlug: "carnegie-mellon-university",
    toSlug: "upmc-shadyside",
    mode: "foot",
    distanceKm: "1.7km",
    durationText: "21 min",
    steps: [
      "Head north from Forbes Avenue onto Morewood Avenue (0.9km).",
      "Turn right onto Baum Boulevard and continue onto Centre Avenue (0.6km).",
      "Arrive at UPMC Shadyside, 5230 Centre Avenue on the left (0.2km).",
    ],
  },
  {
    fromSlug: "carnegie-mellon-university",
    toSlug: "upmc-shadyside",
    mode: "car",
    distanceKm: "2.1km",
    durationText: "6 min",
    steps: [
      "Drive north on Morewood Avenue toward Centre Avenue (1.2km).",
      "Turn right onto Centre Avenue and arrive at UPMC Shadyside (0.9km).",
    ],
  },
  {
    fromSlug: "carnegie-mellon-university",
    toSlug: "schillers-pharmacy",
    mode: "foot",
    distanceKm: "1.1km",
    durationText: "14 min",
    steps: [
      "Walk northeast on Forbes Avenue to South Aiken Avenue (0.6km).",
      "Turn left onto South Aiken Avenue and continue into Shadyside (0.5km).",
      "Arrive at Schiller's Pharmacy, 811 South Aiken Avenue.",
    ],
  },
  {
    fromSlug: "401-shady-ave-pittsburgh",
    toSlug: "trader-joes-east-liberty",
    mode: "foot",
    distanceKm: "1.3km",
    durationText: "16 min",
    steps: [
      "Walk north along Shady Avenue toward Penn Avenue (0.8km).",
      "Turn right onto Penn Avenue toward East Liberty (0.5km).",
      "Arrive at Trader Joe's, 6343 Penn Avenue on the left.",
    ],
  },
  {
    fromSlug: "401-shady-ave-pittsburgh",
    toSlug: "trader-joes-east-liberty",
    mode: "car",
    distanceKm: "1.6km",
    durationText: "5 min",
    steps: [
      "Drive north on Shady Avenue to Penn Avenue (0.9km).",
      "Turn right onto Penn Avenue to 6343 Penn Avenue (0.7km).",
    ],
  },
  {
    fromSlug: "boston",
    toSlug: "acadia-national-park",
    mode: "car",
    distanceKm: "457km",
    durationText: "4 hours 45 min",
    steps: [
      "Take I-95 North out of Boston through New Hampshire into Maine (365km).",
      "Continue via US-1A East and ME-3 South across the Mount Desert Island bridge (92km).",
      "Arrive at Acadia National Park, Hulls Cove Visitor Center (Total distance: 457km).",
    ],
  },
];
