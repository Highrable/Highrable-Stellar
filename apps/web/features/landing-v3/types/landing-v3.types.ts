export type TPhoneScreenId = "marketplace" | "funded" | "release" | "wallet" | "feed" | "profile";

/** One full-screen feature slide: a single idea that reads in one glance. */
export type TFeatureSlide = {
  readonly id: string;
  /** Short label used in the section rail and the eyebrow. */
  readonly label: string;
  readonly screen: TPhoneScreenId;
  readonly headline: string;
  readonly line: string;
  /** The notification-style chip that pops over the phone. */
  readonly chip: { readonly title: string; readonly detail: string };
};

export type TWorkStep = {
  readonly title: string;
  readonly body: string;
};

export type TDeckSection = {
  readonly id: string;
  readonly label: string;
};
