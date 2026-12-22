// spec/app/execution.md, "Story: Open a well-known website by its name"
import { knownSiteAnswer, type KnownSite, type KnownSiteAnswer } from "../gen/app__execution.ts";
import { hostBaseDomain } from "./origin.ts";

type ReviewedSite = {
  readonly title: string;
  readonly also: readonly string[];
  readonly address: string;
  readonly kind: "Health" | "Benefits" | "Pharmacy" | "Bank" | "Utility" | "Shopping" | "Mail" | "News" | "Travel" | "Streaming" | "Social";
  readonly checked: string;
  readonly evidence: string;
  readonly barsAutomation?: { readonly terms: string; readonly read: string };
};

export const reviewedSites: readonly ReviewedSite[] = [
  { title: "Medicare", also: [], address: "https://www.medicare.gov/", kind: "Health", checked: "2026-12-21", evidence: "https://www.usa.gov/medicare" },
  { title: "Medicaid", also: [], address: "https://www.medicaid.gov/", kind: "Health", checked: "2026-12-21", evidence: "https://www.usa.gov/medicaid-chip-insurance" },
  { title: "HealthCare.gov", also: ["Health care.gov", "Obamacare"], address: "https://www.healthcare.gov/", kind: "Health", checked: "2026-12-21", evidence: "https://www.usa.gov/health-insurance-marketplace" },
  { title: "MyChart", also: ["My Chart"], address: "https://www.mychart.org/", kind: "Health", checked: "2026-12-21", evidence: "https://www.epic.com/software/mychart/" },
  { title: "MedlinePlus", also: ["Medline Plus"], address: "https://medlineplus.gov/", kind: "Health", checked: "2026-12-21", evidence: "https://www.nlm.nih.gov/" },
  { title: "CDC", also: ["Centers for Disease Control"], address: "https://www.cdc.gov/", kind: "Health", checked: "2026-12-21", evidence: "https://www.usa.gov/agencies/centers-for-disease-control-and-prevention" },
  { title: "Mayo Clinic", also: [], address: "https://www.mayoclinic.org/", kind: "Health", checked: "2026-12-21", evidence: "https://medlineplus.gov/highbloodpressure.html" },
  { title: "Cleveland Clinic", also: [], address: "https://my.clevelandclinic.org/", kind: "Health", checked: "2026-12-21", evidence: "https://clevelandcliniclondon.uk/" },
  { title: "WebMD", also: ["Web MD"], address: "https://www.webmd.com/", kind: "Health", checked: "2026-12-21", evidence: "https://www.medicinenet.com/" },
  { title: "Kaiser Permanente", also: ["Kaiser"], address: "https://healthy.kaiserpermanente.org/", kind: "Health", checked: "2026-12-21", evidence: "https://permanente.org/" },
  { title: "UnitedHealthcare", also: ["United Healthcare", "United"], address: "https://www.uhc.com/", kind: "Health", checked: "2026-12-21", evidence: "https://www.unitedhealthgroup.com/" },
  { title: "Humana", also: [], address: "https://www.humana.com/", kind: "Health", checked: "2026-12-21", evidence: "https://www.humanamilitary.com/" },
  { title: "Aetna", also: [], address: "https://www.aetna.com/", kind: "Health", checked: "2026-12-21", evidence: "https://www.cvshealth.com/" },
  { title: "Cigna", also: ["Cigna Healthcare"], address: "https://www.cigna.com/", kind: "Health", checked: "2026-12-21", evidence: "https://www.thecignagroup.com/" },
  { title: "Anthem", also: ["Anthem Blue Cross", "Blue Cross"], address: "https://www.anthem.com/", kind: "Health", checked: "2026-12-21", evidence: "https://www.elevancehealth.com/who-we-are/companies" },
  { title: "Blue Cross Blue Shield", also: ["Blue Cross", "BCBS"], address: "https://www.bcbs.com/", kind: "Health", checked: "2026-12-21", evidence: "https://www.fepblue.org/contact-us" },
  { title: "Delta Dental", also: ["Delta"], address: "https://www.deltadental.com/", kind: "Health", checked: "2026-12-21", evidence: "https://www1.deltadentalins.com/about.html" },
  { title: "Quest Diagnostics", also: ["Quest"], address: "https://www.questdiagnostics.com/", kind: "Health", checked: "2026-12-21", evidence: "https://www.questhealth.com/" },
  { title: "Labcorp", also: [], address: "https://www.labcorp.com/", kind: "Health", checked: "2026-12-21", evidence: "https://www.invitae.com/" },
  { title: "Social Security", also: ["Social Security Administration", "SSA"], address: "https://www.ssa.gov/", kind: "Benefits", checked: "2026-12-21", evidence: "https://www.usa.gov/agencies/social-security-administration" },
  { title: "Veterans Affairs", also: ["VA", "Department of Veterans Affairs"], address: "https://www.va.gov/", kind: "Benefits", checked: "2026-12-21", evidence: "https://www.usa.gov/agencies/u-s-department-of-veterans-affairs" },
  { title: "IRS", also: ["Internal Revenue Service"], address: "https://www.irs.gov/", kind: "Benefits", checked: "2026-12-21", evidence: "https://www.usa.gov/agencies/internal-revenue-service" },
  { title: "USA.gov", also: [], address: "https://www.usa.gov/", kind: "Benefits", checked: "2026-12-21", evidence: "https://www.gsa.gov/" },
  { title: "AARP", also: [], address: "https://www.aarp.org/", kind: "Benefits", checked: "2026-12-21", evidence: "https://www.irs.gov/individuals/free-tax-return-preparation-for-qualifying-taxpayers" },
  { title: "BenefitsCheckUp", also: ["Benefits Check Up"], address: "https://benefitscheckup.org/", kind: "Benefits", checked: "2026-12-21", evidence: "https://www.ncoa.org/" },
  { title: "National Council on Aging", also: ["NCOA"], address: "https://www.ncoa.org/", kind: "Benefits", checked: "2026-12-21", evidence: "https://acl.gov/programs/health-wellness/disease-prevention" },
  { title: "Login.gov", also: [], address: "https://www.login.gov/", kind: "Benefits", checked: "2026-12-21", evidence: "https://www.va.gov/resources/creating-an-account-for-vagov/" },
  { title: "ID.me", also: [], address: "https://www.id.me/", kind: "Benefits", checked: "2026-12-21", evidence: "https://www.irs.gov/help/creating-an-account-for-irsgov" },
  { title: "TreasuryDirect", also: ["Treasury Direct"], address: "https://www.treasurydirect.gov/", kind: "Benefits", checked: "2026-12-21", evidence: "https://www.usa.gov/agencies/bureau-of-the-fiscal-service" },
  { title: "Annual Credit Report", also: [], address: "https://www.annualcreditreport.com/", kind: "Benefits", checked: "2026-12-21", evidence: "https://www.usa.gov/credit-reports" },
  { title: "Railroad Retirement Board", also: ["Railroad Retirement"], address: "https://www.rrb.gov/", kind: "Benefits", checked: "2026-12-21", evidence: "https://www.usa.gov/agencies/railroad-retirement-board" },
  { title: "Office of Personnel Management", also: ["OPM"], address: "https://www.opm.gov/", kind: "Benefits", checked: "2026-12-21", evidence: "https://www.usa.gov/agencies/office-of-personnel-management" },
  { title: "New York State", also: [], address: "https://www.ny.gov/", kind: "Benefits", checked: "2026-12-21", evidence: "https://www.usa.gov/states/new-york" },
  { title: "CVS", also: ["CVS Pharmacy"], address: "https://www.cvs.com/", kind: "Pharmacy", checked: "2026-12-21", evidence: "https://www.cvshealth.com/" },
  { title: "Walgreens", also: [], address: "https://www.walgreens.com/", kind: "Pharmacy", checked: "2026-12-21", evidence: "https://www.sec.gov/Archives/edgar/data/1618921/000161892124000084/wba-20240831.htm" },
  { title: "Express Scripts", also: [], address: "https://www.express-scripts.com/", kind: "Pharmacy", checked: "2026-12-21", evidence: "https://www.tricare.mil/CoveredServices/Pharmacy" },
  { title: "Caremark", also: ["CVS Caremark"], address: "https://www.caremark.com/", kind: "Pharmacy", checked: "2026-12-21", evidence: "https://www.cvshealth.com/" },
  { title: "Optum", also: [], address: "https://www.optum.com/", kind: "Health", checked: "2026-12-21", evidence: "https://www.unitedhealthgroup.com/" },
  { title: "Optum Rx", also: ["OptumRx"], address: "https://www.optumrx.com/", kind: "Pharmacy", checked: "2026-12-21", evidence: "https://www.optum.com/en/" },
  { title: "GoodRx", also: ["Good Rx"], address: "https://www.goodrx.com/", kind: "Pharmacy", checked: "2026-12-21", evidence: "https://www.sec.gov/Archives/edgar/data/1809519/000180951926000031/gdrx-20251231.htm" },
  { title: "Chase", also: ["Chase Bank", "JPMorgan Chase"], address: "https://www.chase.com/", kind: "Bank", checked: "2026-12-21", evidence: "https://www.jpmorganchase.com/" },
  { title: "Bank of America", also: ["BofA"], address: "https://www.bankofamerica.com/", kind: "Bank", checked: "2026-12-21", evidence: "https://banks.data.fdic.gov/bankfind-suite/bankfind/details/3510" },
  { title: "Wells Fargo", also: [], address: "https://www.wellsfargo.com/", kind: "Bank", checked: "2026-12-21", evidence: "https://banks.data.fdic.gov/bankfind-suite/bankfind/details/3511" },
  { title: "Citi", also: ["Citibank"], address: "https://www.citi.com/", kind: "Bank", checked: "2026-12-21", evidence: "https://www.citigroup.com/global" },
  { title: "Capital One", also: [], address: "https://www.capitalone.com/", kind: "Bank", checked: "2026-12-21", evidence: "https://banks.data.fdic.gov/bankfind-suite/bankfind/details/4297" },
  { title: "U.S. Bank", also: ["US Bank"], address: "https://www.usbank.com/", kind: "Bank", checked: "2026-12-21", evidence: "https://banks.data.fdic.gov/bankfind-suite/bankfind/details/6548" },
  { title: "PNC", also: ["PNC Bank"], address: "https://www.pnc.com/", kind: "Bank", checked: "2026-12-21", evidence: "https://banks.data.fdic.gov/bankfind-suite/bankfind/details/6384" },
  { title: "Truist", also: ["Truist Bank"], address: "https://www.truist.com/", kind: "Bank", checked: "2026-12-21", evidence: "https://banks.data.fdic.gov/bankfind-suite/bankfind/details/9846" },
  { title: "TD Bank", also: ["TD"], address: "https://www.td.com/", kind: "Bank", checked: "2026-12-21", evidence: "https://banks.data.fdic.gov/bankfind-suite/bankfind/details/18409" },
  { title: "American Express", also: ["Amex", "American"], address: "https://www.americanexpress.com/", kind: "Bank", checked: "2026-12-21", evidence: "https://banks.data.fdic.gov/bankfind-suite/bankfind/details/27471" },
  { title: "Discover", also: ["Discover Card"], address: "https://www.discover.com/", kind: "Bank", checked: "2026-12-21", evidence: "https://www.dinersclub.com/" },
  { title: "USAA", also: [], address: "https://www.usaa.com/", kind: "Bank", checked: "2026-12-21", evidence: "https://banks.data.fdic.gov/bankfind-suite/bankfind/details/32188" },
  { title: "Navy Federal", also: ["Navy Federal Credit Union"], address: "https://www.navyfederal.org/", kind: "Bank", checked: "2026-12-21", evidence: "https://mapping.ncua.gov/CreditUnionDetails/5536" },
  { title: "Ally", also: ["Ally Bank"], address: "https://www.ally.com/", kind: "Bank", checked: "2026-12-21", evidence: "https://banks.data.fdic.gov/bankfind-suite/bankfind/details/57803" },
  { title: "Citizens", also: ["Citizens Bank"], address: "https://www.citizensbank.com/", kind: "Bank", checked: "2026-12-21", evidence: "https://banks.data.fdic.gov/bankfind-suite/bankfind/details/57957" },
  { title: "Fifth Third", also: ["Fifth Third Bank"], address: "https://www.53.com/", kind: "Bank", checked: "2026-12-21", evidence: "https://banks.data.fdic.gov/bankfind-suite/bankfind/details/6672" },
  { title: "Regions", also: ["Regions Bank"], address: "https://www.regions.com/", kind: "Bank", checked: "2026-12-21", evidence: "https://banks.data.fdic.gov/bankfind-suite/bankfind/details/12368" },
  { title: "KeyBank", also: ["Key Bank"], address: "https://www.key.com/", kind: "Bank", checked: "2026-12-21", evidence: "https://banks.data.fdic.gov/bankfind-suite/bankfind/details/17534" },
  { title: "Huntington", also: ["Huntington Bank"], address: "https://www.huntington.com/", kind: "Bank", checked: "2026-12-21", evidence: "https://banks.data.fdic.gov/bankfind-suite/bankfind/details/6560" },
  { title: "M&T Bank", also: ["M&T"], address: "https://www.mtb.com/", kind: "Bank", checked: "2026-12-21", evidence: "https://banks.data.fdic.gov/bankfind-suite/bankfind/details/588" },
  { title: "Fidelity", also: ["Fidelity Investments"], address: "https://www.fidelity.com/", kind: "Bank", checked: "2026-12-21", evidence: "https://fidelitylabs.com/" },
  { title: "Vanguard", also: [], address: "https://investor.vanguard.com/", kind: "Bank", checked: "2026-12-21", evidence: "https://www.vanguardjobs.com/" },
  { title: "Charles Schwab", also: ["Schwab"], address: "https://www.schwab.com/", kind: "Bank", checked: "2026-12-21", evidence: "https://www.aboutschwab.com/" },
  { title: "PayPal", also: ["Pay Pal"], address: "https://www.paypal.com/", kind: "Bank", checked: "2026-12-21", evidence: "https://newsroom.paypal-corp.com/" },
  { title: "AT&T", also: ["ATT"], address: "https://www.att.com/", kind: "Utility", checked: "2026-12-21", evidence: "https://www.firstnet.com/" },
  { title: "Verizon", also: [], address: "https://www.verizon.com/", kind: "Utility", checked: "2026-12-21", evidence: "https://www.tracfone.com/home" },
  { title: "T-Mobile", also: [], address: "https://www.t-mobile.com/", kind: "Utility", checked: "2026-12-21", evidence: "https://www.metrobyt-mobile.com/" },
  { title: "Xfinity", also: ["Comcast"], address: "https://www.xfinity.com/", kind: "Utility", checked: "2026-12-21", evidence: "https://corporate.comcast.com/" },
  { title: "Spectrum", also: [], address: "https://www.spectrum.com/", kind: "Utility", checked: "2026-12-21", evidence: "https://corporate.charter.com/" },
  { title: "Optimum", also: [], address: "https://www.optimum.com/", kind: "Utility", checked: "2026-12-21", evidence: "https://longisland.news12.com/" },
  { title: "Con Edison", also: ["Con Ed", "ConEd"], address: "https://www.coned.com/", kind: "Utility", checked: "2026-12-21", evidence: "https://www.conedison.com/en/" },
  { title: "National Grid", also: [], address: "https://www.nationalgridus.com/", kind: "Utility", checked: "2026-12-21", evidence: "https://www.mass.gov/info-details/help-paying-your-utility-bill" },
  { title: "PSE&G", also: ["PSEG"], address: "https://nj.pseg.com/", kind: "Utility", checked: "2026-12-21", evidence: "https://www.psegliny.com/" },
  { title: "PSEG Long Island", also: ["PSEG"], address: "https://www.psegliny.com/", kind: "Utility", checked: "2026-12-21", evidence: "https://www.lipower.org/" },
  { title: "PG&E", also: ["Pacific Gas and Electric"], address: "https://www.pge.com/", kind: "Utility", checked: "2026-12-21", evidence: "https://www.pgecorp.com/" },
  { title: "Southern California Edison", also: ["SCE"], address: "https://www.sce.com/", kind: "Utility", checked: "2026-12-21", evidence: "https://www.edison.com/" },
  { title: "Duke Energy", also: [], address: "https://www.duke-energy.com/", kind: "Utility", checked: "2026-12-21", evidence: "https://www.piedmontng.com/home" },
  { title: "Florida Power & Light", also: ["FPL"], address: "https://www.fpl.com/", kind: "Utility", checked: "2026-12-21", evidence: "https://www.nexteraenergy.com/" },
  { title: "Dominion Energy", also: [], address: "https://www.dominionenergy.com/", kind: "Utility", checked: "2026-12-21", evidence: "https://coastalvawind.com/" },
  { title: "ComEd", also: ["Commonwealth Edison"], address: "https://www.comed.com/", kind: "Utility", checked: "2026-12-21", evidence: "https://www.exeloncorp.com/companies" },
  { title: "Amazon", also: [], address: "https://www.amazon.com/", kind: "Shopping", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q3884" },
  { title: "Walmart", also: [], address: "https://www.walmart.com/", kind: "Shopping", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q483551" },
  { title: "Target", also: [], address: "https://www.target.com/", kind: "Shopping", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q1046951" },
  { title: "Costco", also: [], address: "https://www.costco.com/", kind: "Shopping", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q715583" },
  { title: "Sam's Club", also: [], address: "https://www.samsclub.com/", kind: "Shopping", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q1972120" },
  { title: "Kroger", also: [], address: "https://www.kroger.com/", kind: "Shopping", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q153417" },
  { title: "Instacart", also: [], address: "https://www.instacart.com/", kind: "Shopping", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q22909236", barsAutomation: { terms: "https://www.instacart.com/terms", read: "2026-12-22" } },
  { title: "DoorDash", also: ["Door Dash"], address: "https://www.doordash.com/", kind: "Shopping", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q20714323", barsAutomation: { terms: "https://help.doordash.com/legal/document?type=cx-terms-and-conditions&region=US&locale=en-US", read: "2026-12-22" } },
  { title: "eBay", also: [], address: "https://www.ebay.com/", kind: "Shopping", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q58024" },
  { title: "Home Depot", also: [], address: "https://www.homedepot.com/", kind: "Shopping", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q864407" },
  { title: "Lowe's", also: [], address: "https://www.lowes.com/", kind: "Shopping", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q1373493" },
  { title: "Best Buy", also: [], address: "https://www.bestbuy.com/", kind: "Shopping", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q533415" },
  { title: "Macy's", also: [], address: "https://www.macys.com/", kind: "Shopping", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q629269" },
  { title: "Kohl's", also: [], address: "https://www.kohls.com/", kind: "Shopping", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q967265" },
  { title: "QVC", also: [], address: "https://www.qvc.com/", kind: "Shopping", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q440774" },
  { title: "Chewy", also: [], address: "https://www.chewy.com/", kind: "Shopping", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q28130158" },
  { title: "TaskRabbit", also: ["Task Rabbit"], address: "https://www.taskrabbit.com/", kind: "Shopping", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q7687267", barsAutomation: { terms: "https://support.taskrabbit.com/hc/en-us/articles/22213002089613-Taskrabbit-Platform-Acceptable-Use-Policy", read: "2026-12-22" } },
  { title: "USPS", also: ["Post Office", "Postal Service"], address: "https://www.usps.com/", kind: "Mail", checked: "2026-12-21", evidence: "https://www.usa.gov/agencies/u-s-postal-service" },
  { title: "UPS", also: [], address: "https://www.ups.com/", kind: "Mail", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q155026" },
  { title: "FedEx", also: ["Fed Ex", "Federal Express"], address: "https://www.fedex.com/", kind: "Mail", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q459477" },
  { title: "Yahoo", also: ["Yahoo Mail"], address: "https://www.yahoo.com/", kind: "Mail", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q37093" },
  { title: "Outlook", also: ["Hotmail"], address: "https://outlook.live.com/", kind: "Mail", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q219136" },
  { title: "AOL", also: [], address: "https://www.aol.com/", kind: "Mail", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q27585" },
  { title: "Associated Press", also: ["AP News"], address: "https://apnews.com/", kind: "News", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q138330477" },
  { title: "NPR", also: [], address: "https://www.npr.org/", kind: "News", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q671510" },
  { title: "PBS", also: [], address: "https://www.pbs.org/", kind: "News", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q215616" },
  { title: "CNN", also: [], address: "https://www.cnn.com/", kind: "News", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q48340" },
  { title: "Fox News", also: [], address: "https://www.foxnews.com/", kind: "News", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q186068" },
  { title: "NBC News", also: [], address: "https://www.nbcnews.com/", kind: "News", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q2877626" },
  { title: "CBS News", also: [], address: "https://www.cbsnews.com/", kind: "News", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q861764" },
  { title: "New York Times", also: [], address: "https://www.nytimes.com/", kind: "News", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q9684" },
  { title: "Washington Post", also: [], address: "https://www.washingtonpost.com/", kind: "News", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q166032" },
  { title: "USA Today", also: [], address: "https://www.usatoday.com/", kind: "News", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q39681" },
  { title: "Weather Channel", also: ["Weather"], address: "https://weather.com/", kind: "News", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q2043935" },
  { title: "National Weather Service", also: ["Weather"], address: "https://www.weather.gov/", kind: "News", checked: "2026-12-21", evidence: "https://www.usa.gov/agencies/national-weather-service" },
  { title: "Wikipedia", also: [], address: "https://en.wikipedia.org/", kind: "News", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q328" },
  { title: "Google", also: [], address: "https://www.google.com/", kind: "News", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q9366" },
  { title: "Uber", also: [], address: "https://m.uber.com/", kind: "Travel", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q780442", barsAutomation: { terms: "https://www.uber.com/legal/en/document/?name=general-terms-of-use&country=united-states&lang=en", read: "2026-12-22" } },
  { title: "Lyft", also: [], address: "https://www.lyft.com/", kind: "Travel", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q17077936", barsAutomation: { terms: "https://www.lyft.com/terms", read: "2026-12-22" } },
  { title: "Amtrak", also: [], address: "https://www.amtrak.com/", kind: "Travel", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q23239" },
  { title: "Delta Air Lines", also: ["Delta Airlines", "Delta"], address: "https://www.delta.com/", kind: "Travel", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q188920" },
  { title: "United Airlines", also: ["United"], address: "https://www.united.com/", kind: "Travel", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q174769" },
  { title: "American Airlines", also: ["American"], address: "https://www.aa.com/", kind: "Travel", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q32396" },
  { title: "Southwest", also: ["Southwest Airlines"], address: "https://www.southwest.com/", kind: "Travel", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q503308" },
  { title: "JetBlue", also: ["Jet Blue"], address: "https://www.jetblue.com/", kind: "Travel", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q161086" },
  { title: "Expedia", also: [], address: "https://www.expedia.com/", kind: "Travel", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q1418432" },
  { title: "YouTube", also: ["You Tube"], address: "https://www.youtube.com/", kind: "Streaming", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q866", barsAutomation: { terms: "https://www.youtube.com/t/terms", read: "2026-12-22" } },
  { title: "Netflix", also: [], address: "https://www.netflix.com/", kind: "Streaming", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q907311", barsAutomation: { terms: "https://help.netflix.com/legal/termsofuse", read: "2026-12-22" } },
  { title: "Spotify", also: [], address: "https://open.spotify.com/", kind: "Streaming", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q689141", barsAutomation: { terms: "https://developer.spotify.com/policy", read: "2026-12-22" } },
  { title: "Hulu", also: [], address: "https://www.hulu.com/", kind: "Streaming", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q1630304" },
  { title: "Disney Plus", also: ["Disney+"], address: "https://www.disneyplus.com/", kind: "Streaming", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q54958752" },
  { title: "Prime Video", also: ["Amazon Prime Video"], address: "https://www.primevideo.com/", kind: "Streaming", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q4740856" },
  { title: "Peacock", also: [], address: "https://www.peacocktv.com/", kind: "Streaming", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q67765302" },
  { title: "Paramount Plus", also: ["Paramount+"], address: "https://www.paramountplus.com/", kind: "Streaming", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q27903045" },
  { title: "Pandora", also: [], address: "https://www.pandora.com/", kind: "Streaming", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q1196431" },
  { title: "Facebook", also: [], address: "https://www.facebook.com/", kind: "Social", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q355", barsAutomation: { terms: "https://www.facebook.com/legal/terms", read: "2026-12-22" } },
  { title: "Instagram", also: [], address: "https://www.instagram.com/", kind: "Social", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q209330", barsAutomation: { terms: "https://www.facebook.com/help/instagram/581066165581870", read: "2026-12-22" } },
  { title: "Pinterest", also: [], address: "https://www.pinterest.com/", kind: "Social", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q255381" },
  { title: "Zoom", also: [], address: "https://www.zoom.com/", kind: "Social", checked: "2026-12-21", evidence: "https://www.wikidata.org/wiki/Q17460900" },
];

// spec/app/execution.md, "On a website whose terms bar automation, Grace only speaks and points"
const pointOnlyDomains: ReadonlySet<string> = new Set(reviewedSites.flatMap(({ address, barsAutomation }) => barsAutomation === undefined ? [] : [hostBaseDomain(new URL(address).hostname)]));

/** @throws {never} */
export const termsBarAutomation = (address: string): boolean => pointOnlyDomains.has(hostBaseDomain(URL.parse(address)?.hostname ?? ""));

export const spokenName = (name: string) => name.toLowerCase()
  .replace(/['‘’]/gu, "").replace(/&/gu, " and ").replace(/\+/gu, " plus ").replace(/\bdot\b/gu, ".").replace(/[^a-z0-9]+/gu, " ").trim()
  .replace(/^(?:the )?(?:https? )?(?:www )?/u, "").replace(/ web ?site$/u, "");

const knownSites: KnownSite[] = reviewedSites.map(({ title, also, address }) => {
  const { hostname } = new URL(address);
  return { title, address, names: [title, ...also, hostname, hostBaseDomain(hostname)].map(spokenName) };
});

export function siteByName(name: string): KnownSiteAnswer {
  return knownSiteAnswer(knownSites, spokenName(name));
}
