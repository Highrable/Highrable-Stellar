# Highrable — launch video plan

**Format:** landscape 1920×1080, 30fps, ~21s · **Tone:** confident, modern, short (nearest preset: `polished` pacing with `app-store` feature-card clarity)

## Inspection answers
- **What is it:** A freelance marketplace where clients fund a payment hold before work starts, and freelancers get paid in USDC or XLM on Stellar.
- **Who for:** Freelancers tired of unpaid invoices and fee cuts; clients who want trustworthy hires.
- **What sets it apart:** Escrow-first workflow ("built on contracts, not promises"), stablecoin payouts, plus a social layer (posts, messages, follows, reactions).
- **Boldest claim (own copy):** "Get Funded. Do the Work. Get Paid."
- **Visual hook:** The hero line typing in, with "Get Paid." landing in the orange gradient.
- **Real UI shown:** the trust notice states from `trust-safety-notice.tsx` (amber "do not start yet" → green "Payment Secured"), USDC/XLM asset picker from the wallet panel, newsfeed post card with the real reaction art (`public/newsfeed/reactions/*.png`).
- **Share caption:** "Clients fund first. You get paid in USDC. Join Highrable."

## Visual identity (from source)
- Background `#FAFAFA` / `#FFF8F1` warm horizon, text `#1A1A1A`, muted `#7F7F7F`.
- Brand gradient `#FF8C42 → #FF6B6B`; button gradient `#FF8703 → #FE6002`; accent `#B94A00`.
- Success green (emerald-500 / emerald-50), warning amber (amber-400 / amber-50).
- Type: Plus Jakarta Sans (headings, bold, tight -0.055em tracking), JetBrains Mono (uppercase eyebrows, buttons).
- Cards: white, 1.5rem radius, hard shadow `5.67px 5.67px 0 rgba(0,0,0,.08)`.

## Privacy
All people/records are fictional placeholders (e.g. "Maya Reyes · Brand designer", "Client: Northwind Studio"). No real users, wallets or contract IDs.

## Music
120 BPM (beat 0.5s, bar 2s), warm minimal electronic: soft kick on beats, bass on the root, plucked chord stabs. Cuts land on bar lines. SFX: soft tick on each word in the hook, a low "lock" thump when funding lands, a bright coin chime on the USDC payout, light pops on reactions, a rising swell into the outro. All are tuned to the track's key (A minor) and kept under the music.

## Storyboard (sums to 21.0s)

| # | Time | Scene | On screen | Motion / cut | Sound |
|---|---|---|---|---|---|
| 1 | 0.0–3.0 | **Hook** | Eyebrow `FREELANCE WORK, MADE FAIR`; "Get Funded." / "Do the Work." / "**Get Paid.**" (gradient) | Words slam in on beats 0.5/1.0/1.5; hold to 3.0 | ticks on each line, kick enters |
| 2 | 3.0–8.0 | **Highlight 1: funded first** | Left: headline "Work starts when the money's locked." + sub "Clients fund first. You never go unpaid." Right: job card ("Logo refresh · 2 milestones · 1,200 USDC") with amber notice "You were selected, but do not start yet…" → cursor clicks **Fund payment hold** → green "Payment Secured: the money is set aside and held safely." + lock badge | Slide in from right; click at 5.0; status flips at 5.25 | "lock" thump at 5.25 |
| 3 | 8.0–13.0 | **Highlight 2: stablecoin pay** | Headline "Paid in USDC or XLM." + sub "Near-zero transfer fees. More money in your pocket." Wallet card: asset toggle USDC ⇄ XLM, "Milestone approved" → balance counts up to `+1,200.00 USDC`; Stellar mark | Card rises; toggle at 9.0; count-up 9.5–11.0 | coin chime at 11.0 |
| 4 | 13.0–17.5 | **Highlight 3: connect** | Headline "Post. Message. Connect." + sub "Build credibility where clients can see it." Newsfeed post card (Maya Reyes · Brand designer, "Shipped the Northwind logo refresh 🎉"), reactions pop in (spark, kudos, boost), follow button → "Following", message bubble "Loved the work — next project?" | Staggered pops on beats | soft pops |
| 5 | 17.5–21.0 | **Outro** | Highrable logo, big "**Join Highrable**", mono line `GET FUNDED · DO THE WORK · GET PAID` | Dip through warm background, scale-settle; hold 2s | swell, final chord ring-out |

Transitions: stagger (old out 0.25s → new in), never a crossfade of two busy layouts.

Readability check: every headline (≤7 words) holds ≥2.5s settled; subs (≤9 words) hold ≥2.5s.
