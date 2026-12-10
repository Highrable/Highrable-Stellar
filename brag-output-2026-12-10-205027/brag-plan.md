# Highrable — launch video plan (v2, 62s)

**Format:** landscape 1920×1080, 30fps, 62.0s (user asked for at least 60s) · **Tone:** confident, modern, plain language (nearest preset `app-store`: clean feature cards, smooth slides) · **Audience:** freelancers in general

The earlier 21s cut is kept in `v1-21s/`.

## Angle
A calm walk through one freelancer's job on Highrable, from sign-up to getting paid to getting seen, one feature per scene. Each scene has a short headline on the left and the product doing it on the right. No blockchain jargon: USDC/XLM are named once; everything else is "money set aside", "receipt", "review".

## Features shown (each grounded in the codebase)
| Scene | Feature | Source |
|---|---|---|
| 01 Get started | Role choice (Client/Freelancer), profile with skills, passkey sign-in | `features/onboarding` ("Choose Client or Freelancer to continue", skills, passkey smart account) |
| 02 Find work | Job list with funding status badges, apply | `features/marketplace` (`job-card`, `job-safety-badge`, "Funds set aside") |
| 03 Funded first | Amber "do not start yet" → green "Payment Secured" | `trust-safety-notice.tsx` |
| 04 Deliver | Milestones, file submission, deadline reminders | `milestone-card`, `features/work-submissions`, `features/deadlines` (reminders scanned every 15 min) |
| 05 Keep more | USDC/XLM payout; 6.49% remittance stat | `landing-v2.constants.ts` (Stablecoin Payments, World Bank stat) |
| 06 Proof of work | Delivery receipt timeline, shareable proof link, reviews tied to paid jobs | `features/proof` ("Delivery receipt", "Copy Proof Link"), reputation contract, landing "On-Chain Reviews" copy |
| 07 Fair disputes | Open dispute, add evidence, reviewer settles, funds held | `features/disputes`, admin dispute review, escrow dispute marking |
| 08 Get seen | Post, reactions, follow, message | `features/newsfeed`, reaction images |

## Visual identity (from source)
- Horizon `#FFF8F1`, waves `#FFE0C2` / crest `#FF8C42→#FF6B6B` (hero `GradientWaves`).
- **Text gradient = button gradient `#FF8703 → #FE6002`** (`--highrable-button-gradient`).
- Success emerald, warning amber; Plus Jakarta Sans 800 tight; JetBrains Mono eyebrows; white cards with hard offset shadow.

## Privacy
All people and records are fictional placeholders: "Maya Reyes", "Northwind Studio", "Brightleaf", "Juniper & Co."; amounts and dates are illustrative UI text.

## Storyboard (sums to 62.0s; every cut on the 120 BPM beat grid)
| # | Time | On screen | Key motion |
|---|---|---|---|
| Hook | 0–4.5 | Eyebrow `FREELANCE WORK, MADE FAIR`; "Freelancing, / without the **worry.**" | lines slam in on beats |
| 01 | 4.5–10.5 | "Set up in **minutes.**" / "Pick a role, add your skills, and sign in with your face or fingerprint." Profile card | Freelancer selected, name types, skill chips pop, passkey → "You're in" |
| 02 | 10.5–17 | "Find jobs that are ready to **pay.**" / "See which clients already set the money aside, then apply in a tap." Job list | search types, rows slide in, Apply → Applied |
| 03 | 17–23.5 | "Work starts when the money's **locked.**" / "Clients fund first. You never go unpaid." | cursor clicks Fund project, notice turns green, Start work unlocks |
| 04 | 23.5–30 | "Deliver step by **step.**" / "Hand in each milestone, with reminders before every deadline." | reminder drops in, file uploads, Submit → In review |
| 05 | 30–36.5 | "Keep more of what you **earn.**" / "Get paid in USDC or XLM. Tiny fees, more in your pocket." | toggle, balance counts to 600.00, 6.49% struck |
| 06 | 36.5–43 | "Your work, on the **record.**" / "Every paid job becomes a receipt you can share, and a review no one can fake." | receipt steps tick, stars fill, Copy proof link → Copied |
| 07 | 43–49.5 | "If things go wrong, it's still **fair.**" / "Add your proof, and a neutral reviewer helps settle it. The money stays safe." | dispute timeline steps, Under review → Resolved |
| 08 | 49.5–56 | "Post. Message. **Connect.**" / "Build credibility clients can see." | reactions pop, Follow → Following, message bubble |
| Outro | 56–62 | Highrable logo only, slogan `WHERE FAIR WORK KEEPS YOU HIGHRABLE` | dip through warm bg, logo settles; hold |

## Voiceover (Kokoro `af_heart`, music ducked to ~40% under voice)
| Start | Line |
|---|---|
| 0.35s | "Freelancing should feel fair. So we built Highrable." |
| 4.85s | "Pick your role, add your skills, and sign in with your face or fingerprint." |
| 10.85s | "Browse jobs where the client has already set the money aside, and apply in a tap." |
| 17.35s | "Work only starts once the client funds the project, so you never work for free." |
| 23.85s | "Hand in your work milestone by milestone, with reminders so no deadline slips." |
| 30.35s | "Get paid in USDC or XLM, and keep more of every payment." |
| 36.85s | "Every finished job becomes a receipt you can share, and a review no one can fake." |
| 43.35s | "And if something goes wrong, add your proof. A neutral reviewer helps settle it fairly." |
| 49.85s | "Share your work, connect with clients, and build a name people trust." |
| 56.60s | "Join Highrable." |

## Music
120 BPM, A minor (Am–F–C–G), warm minimal electronic; arp pattern changes every 8 bars, extra soft hats 30–54s for lift; final Am(add9) hit at 56s rings out, 2s fade. SFX (ticks, pops, lock thump, payout chimes, whooshes into each cut) tuned to A minor and kept under the voice.
