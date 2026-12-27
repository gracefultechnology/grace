// spec/app/siteGuides.md, "Story: Get the right steps for the website I am on"
type Step = { readonly labels: readonly string[]; readonly typed?: true; readonly hers?: true; readonly say: string };
export type ReviewedGuide = {
  readonly domain: string;
  readonly checked: string;
  readonly source: string;
  readonly checkedOnTablet: false | string;
  readonly tasks: readonly { readonly name: string; readonly steps: readonly Step[] }[];
};

export const reviewedGuides: readonly ReviewedGuide[] = [
  { domain: "wikipedia.org", checked: "2026-12-22", source: "https://en.wikipedia.org/wiki/Help:Searching", checkedOnTablet: false, tasks: [
    { name: "Read about something", steps: [
      { labels: ["Search Wikipedia"], typed: true, say: "Type the subject in the search box." },
      { labels: ["Search"], say: "Choose Search, then the article that fits." },
    ] },
  ] },
  { domain: "youtube.com", checked: "2026-12-22", source: "https://www.youtube.com/", checkedOnTablet: false, tasks: [
    { name: "Watch a video", steps: [
      { labels: ["Search", "Search YouTube"], typed: true, say: "Type what they want to watch in the box at the top, then tap Search and choose a video." },
      { labels: ["Full screen (f)"], say: "Make the video fill the screen." },
      { labels: ["Pause (k)"], say: "Pause the video." },
    ] },
  ] },
  { domain: "spotify.com", checked: "2026-12-22", source: "https://open.spotify.com/search", checkedOnTablet: false, tasks: [
    { name: "Find music", steps: [
      { labels: ["What do you want to play?"], typed: true, say: "Type a song or a singer, then choose from the list." },
    ] },
  ] },
  { domain: "instacart.com", checked: "2026-12-22", source: "https://www.instacart.com/", checkedOnTablet: false, tasks: [
    { name: "Find a grocery store", steps: [
      { labels: ["Grocery"], say: "Show only grocery stores, then choose the store they like." },
    ] },
  ] },
  { domain: "uber.com", checked: "2026-12-22", source: "https://m.uber.com/go/home", checkedOnTablet: false, tasks: [
    { name: "See rides", steps: [
      { labels: ["Search"], say: "Fill in where they are and where they are going, then tap Search." },
    ] },
  ] },
  { domain: "taskrabbit.com", checked: "2026-12-22", source: "https://www.taskrabbit.com/", checkedOnTablet: false, tasks: [
    { name: "Find a helper", steps: [
      { labels: ["What do you need help with?"], typed: true, say: "Type the job, such as hanging a picture, then choose the closest match." },
    ] },
  ] },
  { domain: "medicare.gov", checked: "2026-12-22", source: "https://www.medicare.gov/", checkedOnTablet: false, tasks: [
    { name: "Find a doctor, hospital or nursing home", steps: [
      { labels: ["Find care providers"], say: "Open Find care providers." },
      { labels: ["Provider Type"], say: "Choose the kind of care they need." },
    ] },
    { name: "Compare health or drug plans", steps: [{ labels: ["Find health & drug plans"], say: "Open Find health & drug plans." }] },
    { name: "Reach a person at Medicare", steps: [
      { labels: ["Talk to someone"], say: "Open Talk to someone for the phone numbers." },
      { labels: ["Start a live chat"], hers: true, say: "Tap Start a live chat if they would rather type." },
    ] },
    { name: "Open their Medicare account", steps: [{ labels: ["Log in/create account"], hers: true, say: "Tap Log in/create account and sign in." }] },
  ] },
  { domain: "ssa.gov", checked: "2026-12-22", source: "https://www.ssa.gov/", checkedOnTablet: false, tasks: [
    { name: "See what they could receive", steps: [{ labels: ["Get a benefits estimate"], say: "Open Get a benefits estimate." }] },
    { name: "See whether they can apply", steps: [{ labels: ["Check eligibility"], say: "Open Check eligibility." }] },
    { name: "Follow an application", steps: [{ labels: ["Check your status"], say: "Open Check your status." }] },
    { name: "Replace a Social Security card", steps: [{ labels: ["Replace your card"], say: "Open Replace your card." }] },
    { name: "Open their Social Security account", steps: [{ labels: ["Sign in or create an account"], hers: true, say: "Tap Sign in or create an account." }] },
  ] },
  { domain: "medlineplus.gov", checked: "2026-12-22", source: "https://medlineplus.gov/", checkedOnTablet: false, tasks: [
    { name: "Read about an illness", steps: [{ labels: ["Health Topics"], say: "Open Health Topics." }] },
    { name: "Read about a medicine", steps: [{ labels: ["Drugs & Supplements"], say: "Open Drugs & Supplements." }] },
    { name: "Read about a test", steps: [{ labels: ["Medical Tests"], say: "Open Medical Tests." }] },
  ] },
  { domain: "mychart.org", checked: "2026-12-22", source: "https://www.mychart.org/l/en-us/login/", checkedOnTablet: false, tasks: [
    { name: "Find their own hospital’s MyChart", steps: [
      { labels: ["Find your MyChart"], say: "Open Find your MyChart." },
      { labels: ["Search organizations by name, state, or country"], typed: true, say: "Type the name of the hospital or doctor’s office, then choose it. They sign in on that office’s own page." },
    ] },
  ] },
  { domain: "usa.gov", checked: "2026-12-22", source: "https://www.usa.gov/", checkedOnTablet: false, tasks: [
    { name: "Look for government help with money", steps: [{ labels: ["Find benefits"], say: "Open Find benefits, then choose the kind of help." }] },
  ] },
  { domain: "usps.com", checked: "2026-12-22", source: "https://www.usps.com/", checkedOnTablet: false, tasks: [
    { name: "Track a package", steps: [
      { labels: ["USPS.com Search Bar", "Search USPS.com or Enter Tracking Number(s)"], typed: true, say: "Type the tracking number in the search box." },
    ] },
    { name: "Find a post office", steps: [
      { labels: ["Find USPS Locations"], say: "Open Find USPS Locations." },
      { labels: ["City and State, or ZIP Code™"], typed: true, say: "Type the town or the ZIP code." },
    ] },
  ] },
  { domain: "weather.gov", checked: "2026-12-24", source: "https://www.weather.gov/", checkedOnTablet: false, tasks: [
    { name: "See the weather for their town", steps: [
      { labels: ["Local forecast by \"City, St\" or ZIP code"], typed: true, say: "Type the town and state, or the ZIP code, then tap Go." },
    ] },
    { name: "See warnings", steps: [{ labels: ["ACTIVE ALERTS"], say: "Open Active Alerts." }] },
  ] },
  { domain: "healthcare.gov", checked: "2026-12-24", source: "https://www.healthcare.gov/", checkedOnTablet: false, tasks: [
    { name: "Look at plans and prices", steps: [{ labels: ["Browse plans & costs"], say: "Open Browse plans & costs. Looking does not sign them up." }] },
    { name: "See whether they could pay less", steps: [{ labels: ["Check if you qualify for savings"], say: "Open Check if you qualify for savings." }] },
    { name: "Reach a person", steps: [{ labels: ["Contact us"], say: "Open Contact us for the phone number." }] },
    { name: "Open their account", steps: [{ labels: ["Log in"], hers: true, say: "Tap Log in and sign in." }] },
  ] },
  { domain: "irs.gov", checked: "2026-12-24", source: "https://www.irs.gov/", checkedOnTablet: false, tasks: [
    { name: "File for free", steps: [{ labels: ["IRS Free File Explore your free filing options."], say: "Open IRS Free File." }] },
    { name: "Find a local tax office", steps: [{ labels: ["Find a Local Office"], say: "Open Find a Local Office." }] },
  ] },
  { domain: "va.gov", checked: "2026-12-24", source: "https://www.va.gov/", checkedOnTablet: false, tasks: [
    { name: "See what help veterans can get", steps: [{ labels: ["Get started with VA"], say: "Open Get started with VA." }] },
    { name: "Open their VA account", steps: [{ labels: ["Sign in to VA.gov"], hers: true, say: "Tap Sign in to VA.gov." }] },
  ] },
  { domain: "treasurydirect.gov", checked: "2026-12-24", source: "https://www.treasurydirect.gov/", checkedOnTablet: false, tasks: [
    { name: "See what an old savings bond is worth", steps: [{ labels: ["Find the Value of My Bond"], say: "Open Find the Value of My Bond." }] },
    { name: "Learn how to cash in a savings bond", steps: [{ labels: ["Cash In a Savings Bond"], say: "Open Cash In a Savings Bond to read how it works." }] },
    { name: "Open their account", steps: [{ labels: ["Log In"], hers: true, say: "Tap Log In and sign in." }] },
  ] },
  { domain: "annualcreditreport.com", checked: "2026-12-24", source: "https://www.annualcreditreport.com/", checkedOnTablet: false, tasks: [
    { name: "Understand the free credit reports", steps: [{ labels: ["How it works"], say: "Open How it works." }] },
    { name: "Put right a mistake on a credit report", steps: [{ labels: ["How do I fix mistakes on my credit report?"], say: "Open How do I fix mistakes on my credit report?" }] },
    { name: "Watch for identity theft", steps: [{ labels: ["Spotting identity theft"], say: "Open Spotting identity theft." }] },
  ] },
  { domain: "login.gov", checked: "2026-12-24", source: "https://www.login.gov/", checkedOnTablet: false, tasks: [
    { name: "Learn how to make an account", steps: [{ labels: ["Learn how to create an account"], say: "Open Learn how to create an account to read the steps." }] },
    { name: "Get help signing in", steps: [{ labels: ["Help center"], say: "Open Help center." }] },
    { name: "Sign in", steps: [{ labels: ["Sign in with Login.gov"], hers: true, say: "Tap Sign in with Login.gov." }] },
  ] },
  { domain: "clevelandclinic.org", checked: "2026-12-24", source: "https://my.clevelandclinic.org/", checkedOnTablet: false, tasks: [
    { name: "Find a doctor", steps: [{ labels: ["Find a Provider"], say: "Open Find a Provider." }] },
    { name: "Find a hospital or office", steps: [{ labels: ["Locations and Directions"], say: "Open Locations and Directions." }] },
    { name: "Open their Cleveland Clinic MyChart", steps: [{ labels: ["Access MyChart"], hers: true, say: "Tap Access MyChart and sign in there." }] },
  ] },
  { domain: "pbs.org", checked: "2026-12-24", source: "https://www.pbs.org/", checkedOnTablet: false, tasks: [
    { name: "Watch the station now", steps: [{ labels: ["Live TV"], say: "Open Live TV." }] },
    { name: "Find a show", steps: [{ labels: ["Shows"], say: "Open Shows, then choose one." }] },
  ] },
];
