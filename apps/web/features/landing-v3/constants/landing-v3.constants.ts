import type {
  TDeckSection,
  TFeatureSlide,
  TPhoneScreenId,
  TWorkStep,
} from "../types/landing-v3.types";

export const TAGLINE = "Where fair work keeps you Highrable.";

/** The hero promise: the whole product in five words, readable in under three seconds. */
export const HERO_HEADLINE = "Funded first. Paid on approval.";

export const HERO_LINE = "Highrable is a freelance marketplace on Stellar.";

/** Spells out the headline. Shown from `sm` up; phones keep to the headline and `HERO_LINE`. */
export const HERO_LINE_DETAIL =
  "Clients set the pay aside before work starts. Freelancers get paid when the work is approved.";

/** The hero's notification: proof of the promise on a real-looking job list. Sample data. */
export const HERO_CHIP = { title: "Verified Funded", detail: "Logo refresh · 150 USDC" } as const;

/** Accessible description of each recreated app screen shown in the phone. */
export const PHONE_SCREEN_LABELS: Record<TPhoneScreenId, string> = {
  marketplace: "Highrable app preview: the Find work list with open and funded jobs.",
  funded:
    "Highrable app preview: a job whose payment hold is Verified Funded and whose agreement is accepted.",
  release:
    "Highrable app preview: the Confirm Payment Release sheet a client sees before approving and releasing payment.",
  wallet:
    "Highrable app preview: a passkey wallet showing USDC and XLM balances and recent transfers.",
  feed: "Highrable app preview: the newsfeed with Sparks and a post with reactions.",
  profile:
    "Highrable app preview: a freelancer's public profile with completed jobs and work history.",
};

/**
 * One idea per screen. Every claim maps to a flow in the app: escrow funding gates new work,
 * approval calls approve_and_release (disputes stay available), USDC is the default stablecoin with
 * optional XLM, the newsfeed and messages are live, and release records completion in the
 * reputation contract. Chip amounts and names are sample data.
 */
export const FEATURE_SLIDES: readonly TFeatureSlide[] = [
  {
    id: "funded",
    label: "Funded work",
    screen: "funded",
    headline: "The pay is set aside first.",
    line: "Before work starts, the client funds a payment hold on Stellar. No hold, no start.",
    chip: { title: "Verified Funded", detail: "150 USDC is in the hold" },
  },
  {
    id: "release",
    label: "Paid on approval",
    screen: "release",
    headline: "Approve the work. Pay releases.",
    line: "Clients can ask for a revision or approve. Approving sends the pay to the freelancer. Disagree? Either side can open a dispute.",
    chip: { title: "Payment released", detail: "+150 USDC to your wallet" },
  },
  {
    id: "stablecoin",
    label: "Digital dollars",
    screen: "wallet",
    headline: "Paid in digital dollars.",
    line: "Most jobs pay in USDC, a stablecoin worth about one US dollar, so your pay doesn't swing.",
    chip: { title: "1 USDC ≈ 1 USD", detail: "XLM jobs show a price warning" },
  },
  {
    id: "connections",
    label: "Your circle",
    screen: "feed",
    headline: "Meet people. Talk first.",
    line: "Post updates and Sparks, follow people, and message clients before you work together.",
    chip: { title: "New message", detail: "“Free for a quick call?”" },
  },
  {
    id: "record",
    label: "Your record",
    screen: "profile",
    headline: "A record no one can edit.",
    line: "Every paid job grows your public profile and adds a completion record on Stellar.",
    chip: { title: "Completion recorded", detail: "Saved on Stellar" },
  },
];

export const FREELANCER_STEPS: readonly TWorkStep[] = [
  { title: "Join", body: "Use a Stellar wallet or a passkey. Add your skills." },
  { title: "Apply", body: "Send a proposal and accept the client's terms." },
  { title: "Start when funded", body: "Verified Funded means the pay is already in the hold." },
  { title: "Get paid", body: "Submit your work. Approval sends the pay to your wallet." },
];

export const CLIENT_STEPS: readonly TWorkStep[] = [
  { title: "Post a job", body: "A quick job or a project with milestones." },
  { title: "Pick a freelancer", body: "Check proposals, profiles and past work." },
  { title: "Fund the hold", body: "Set the pay aside on Stellar, one milestone at a time." },
  { title: "Approve", body: "Ask for a revision, or approve to release the pay." },
];

/** Every full-screen section in scroll order, for the section rail. */
export const DECK_SECTIONS: readonly TDeckSection[] = [
  { id: "top", label: "Highrable" },
  ...FEATURE_SLIDES.map(({ id, label }) => ({ id, label })),
  { id: "how-it-works", label: "How it works" },
  { id: "join", label: "Join" },
];
