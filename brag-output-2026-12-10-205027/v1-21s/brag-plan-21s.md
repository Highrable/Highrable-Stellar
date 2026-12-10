# Highrable — launch video plan

**Format:** landscape 1920×1080, 30fps, 21.0s · **Tone:** confident, modern, short (nearest preset `app-store`: clean feature cards, smooth slides, firm holds)

## Inspection answers
- **What is it:** A freelance marketplace where the client funds a payment hold before work starts, and the freelancer is paid in USDC or XLM on Stellar.
- **Who for:** Freelancers anywhere who have chased unpaid invoices and lost a cut of every payout to fees.
- **What sets it apart:** Escrow-first workflow ("built on contracts, not promises"), stablecoin payouts, plus a social layer (posts, reactions, follows, messages).
- **Hook line:** "Funded first. Keep more. Get seen." (one beat per feature; eyebrow "Freelance work, made fair" from `v2-hero.tsx`)
- **Visual hook:** the three-part line slamming in on the beat over the warm orange wave horizon, "Get Paid." in the brand gradient.
- **Real UI shown:** trust notice copy + colors from `trust-safety-notice.tsx` (amber `selected_unfunded` → green `verified_funded`), the "Stablecoin Payments" feature copy and the cited 6.49% remittance stat from `landing-v2.constants.ts`, newsfeed post with the real reaction art (`public/newsfeed/reactions/*.png`), the real logo.
- **Tone:** confident, modern — no jokes, firm statements.
- **Share caption:** "Clients fund first. Keep more of your pay. Get seen. Join Highrable."

## Angle
Three promises, three proofs. The hook line *is* the structure: **Funded first** (scene 2) → **Keep more** (scene 3) → **Get seen** (scene 4). Plain language throughout; no blockchain jargon beyond naming USDC/XLM. Each scene: one short headline on the left, the product doing it on the right.

## Visual identity (from source)
- Horizon `#FFF8F1`, wave `#FFE0C2`, crest `#FF8C42` (hero `GradientWaves` props); text `#1A1A1A`, muted `#7F7F7F`.
- Text gradient = button gradient `#FF8703 → #FE6002`; accent `#B94A00` / `#E85D00`.
- Success emerald-500/50, warning amber-400/50 (trust notice classes).
- Type: Plus Jakarta Sans 700–800, tracking −0.055em (hero h1); JetBrains Mono uppercase eyebrows.
- Cards: white, rounded, hard offset shadow.

## Privacy
All people and records are fictional placeholders: freelancer "Maya Reyes · Brand designer", client "Northwind Studio", job "Logo refresh". The payout amount (600 USDC) is illustrative UI text. No real users, wallets, or contract IDs.

## Music
120 BPM (beat 0.5s, bar 2s), A minor, warm minimal electronic: soft kick on beats, off-beat hat, sub bass on roots (Am–F–C–G), plucked chord stabs. Everything on one grid from frame 0. SFX tuned to A minor, under the music: soft ticks on hook lines, low "lock" thump on funding, a bright two-note chime on payout, light pops on reactions, rising swell into outro, final chord ring-out.

## Storyboard (sums to 21.0s; every cut on a beat)

| # | Time | Scene | On screen | Motion | Sound |
|---|---|---|---|---|---|
| 1 | 0.0–3.0 | **Hook** | Eyebrow `FREELANCE WORK, MADE FAIR`; "Funded first." / "Keep more." / "**Get seen.**" (gradient) over wave horizon | lines slam in at 0.0 / 0.5 / 1.0; hold settled to 2.75 | tick per line, kick enters |
| 2 | 3.0–8.0 | **Funded first** | Eyebrow `01 · FUNDED FIRST`; "Work starts when the money's locked." / sub "Clients fund first. You never go unpaid." Right: job card "Logo refresh · Northwind Studio · 600 USDC" with amber notice "You were selected, but do not start yet…" → cursor clicks **Fund payment hold** → green "Payment Secured: the money is set aside and held safely." + "Start work" button unlocks | card slides in; click 5.0; flip 5.25 | lock thump 5.25 |
| 3 | 8.0–13.0 | **Paid in stablecoins** | Eyebrow `02 · KEEP MORE`; "Keep more of what you earn." / sub "Get paid in USDC or XLM. Tiny fees, more in your pocket." Right: wallet card, USDC ⇄ XLM toggle, "Milestone approved" → balance counts to **+600.00 USDC**; footnote row: "Avg. remittance cost 6.49% (World Bank, 2025)" struck vs "Stellar · near-zero fees" | card rises; toggle 9.0→9.5; count 9.5–11.0 | chime 11.0 |
| 4 | 13.0–17.5 | **Build credibility** | Eyebrow `03 · GET SEEN`; "Post. Message. Connect." / sub "Build credibility clients can see." Right: post card (Maya Reyes · Brand designer · "Shipped the Northwind logo refresh. Paid on approval."), reactions pop (Kudos, Spark, Amazing), Follow → Following, DM bubble "Loved the work — next project?" | staggered pops on beats | soft pops |
| 5 | 17.5–21.0 | **Outro** | Highrable logo only (no "Join" text; VO says "Join Highrable."), mono `FUNDED FIRST · KEEP MORE · GET SEEN` | dip through warm background, scale-settle, hold ≥2s | swell, final chord |

Transitions: stagger (old out ~0.25s, new in), never a crossfade of two busy layouts.

Readability: headlines ≤6 words hold ≥3s settled; subs ≤8 words hold ≥3s; outro holds 2.5s.

## Voiceover (Kokoro `af_heart`, music ducked to ~40% under voice)
| Start | Line |
|---|---|
| 0.35s | "Freelancing should feel fair." |
| 3.30s | "Clients fund the project before you start, so you never work for free." |
| 8.30s | "Get paid in USDC or XLM, and keep more of every payment." |
| 13.25s | "Share your work, connect with clients, and build a name people trust." (speed 1.1) |
| 18.00s | "Join Highrable." |
