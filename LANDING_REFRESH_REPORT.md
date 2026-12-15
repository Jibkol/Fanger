# FANGER landing-page refresh — delivery report

**Date:** 10 December 2026  
**Scope:** landing page only. No onboarding, chat, matching, backend/database, owner-console, or other-screen behavior was changed. The main hero CTA reuses the existing onboarding entry point.

## What changed

- Kept FANGER's existing Chelsea-blue identity (`#034694`) and illustration-led, two-column hero. Tightened the hero's minimum-height treatment and moved its primary action into a distinct, centered CTA row directly beneath the hero content.
- Updated hero copy to explain the international fan community, one-to-one conversation, broader interests beyond football, and pseudonymous fan identity. The CTA now reads **“Create your Fan Identity”** and opens the existing onboarding flow.
- Added two independent, automatically moving local-photo marquees: **clubs / teams / supporter culture** and **players / moments**. They move in opposite directions at a slow pace, pause on hover or keyboard focus, and become a static browseable grid for reduced-motion users.
- Improved the landing-only mobile navigation semantics and close-on-selection behavior; preserved the existing How it works, safety, final CTA, footer and owner-access link.
- Added responsive dimensions, lazy loading, async decoding, alt text, repeated-track accessibility handling and linked photographer/license credits. All image requests are local; no runtime hotlinks or new dependencies were introduced.

## Curated image library

- **16 unique photographs:** 8 team / supporters / culture and 8 players / moments.
- **Sources:** individual Wikimedia Commons file pages. Every included file has a linked Commons source and version-specific Creative Commons license, with attribution recorded in [`public/images/fan-gallery/ATTRIBUTION.md`](public/images/fan-gallery/ATTRIBUTION.md) and linked from its gallery card.
- **License mix:** 13 CC BY-SA assets (3 × BY-SA 4.0, 6 × BY-SA 3.0, 4 × BY-SA 2.0) and 3 CC BY assets (2 × BY 2.0, 1 × BY 4.0). Share-alike derivatives are documented as remaining under their source license version.
- **Formats and optimization:** 16 WebP; all resized to a maximum 800 px on the long edge, auto-oriented, stripped of embedded metadata and re-encoded. The `ATTRIBUTION.md` file documents those changes.
- **Image payload:** 973,622 bytes / 0.929 MiB total; **59.4 KiB average**, with a 10.3–126.2 KiB range. A SHA-256 comparison found **zero exact duplicates** among the 16 curated images, so zero duplicates were removed from this selected set. The separate `/home/user/image-search/` search-result folder was not imported or counted as a vetted library.
- **Library directory:** 979,445 bytes / 0.934 MiB including the attribution document. **Public directory:** 981,050 bytes / 0.936 MiB.

The 300–500-image aspiration is **not met** in this pass. I kept the set small rather than treating search results or API image URLs as permission. The selected Commons copyright licenses are recorded, but that does not establish every relevant trademark, personality/publicity, privacy, or market-specific right; review those separately before broader commercial use. Club crests are not presented as a bulk logo pack.

## Storage and bundle footprints

These measurements use explicit boundaries so the source, built app, image library, screenshots, and ignored development dependencies are not conflated:

| Footprint | Bytes | MiB | Notes |
|---|---:|---:|---|
| Curated `.webp` images | 973,622 | 0.929 | 16 files only |
| Gallery library folder | 981,050 | 0.936 | Images plus `ATTRIBUTION.md` |
| Maintained source + `public/` | 1,140,072 | 1.087 | Excludes `node_modules`, `.git`, `dist`, screenshots, test results and `.env.local` |
| Production `dist/` | 1,406,016 | 1.341 | Built app, public files and images |
| Screenshot folder | 2,695,542 | 2.571 | Three full-page PNGs |
| Existing `node_modules/` | 139,536,702 | 133.073 | Ignored/generated dependency directory; no dependency was added for this refresh |
| FANGER folder, excluding `.env.local` | 144,778,377 | 138.071 | Includes ignored dependencies, build output and screenshots |

**Budget note:** the shipped/source-and-asset footprints are well below 128 MiB. The full live workspace folder is **138.063 MiB** if the already-present `node_modules/` cache, build output and screenshots are counted, so that broader transient-workspace interpretation is over the 128 MiB budget. `node_modules/` alone was already about 136 MB in the prior inspection and is not part of the production deliverable; I did not delete the existing development cache. If the cap is intended to apply to all local working files rather than the app/library deliverable, that cache must be excluded or cleaned separately.

## Build, tests and responsive checks

- `npm run build` — **passed**. Vite production output: 35.22 KB CSS (8.36 KB gzip), 389.00 KB JS (111.00 KB gzip); complete `dist/` measured 1.341 MiB.
- `npm test` — **6/6 Playwright tests passed**, covering local/cloud-auth truthfulness, landing-to-onboarding, local profile/chat flow, owner-console safeguards, mobile CTA availability and chat-preview limits.
- Browser verification at 320, 390, 768 and 1440 px: no horizontal overflow at 320 px; hero art and primary CTA remain visible; all 32 repeated `<img>` nodes resolved with **zero broken images** across 16 unique source URLs; no browser page errors.
- Verified the mobile menu expands, the hero CTA opens onboarding, hover pauses the marquee, the two rows use opposite 72s / 78s motion, and reduced-motion mode removes the animation and lays out the photos statically.

Screenshots:
- [Desktop full page — 1440 px](screenshots/landing-desktop.png)
- [Mobile full page — 390 px](screenshots/landing-mobile.png)
- [Mobile reduced-motion full page — 390 px](screenshots/landing-mobile-reduced-motion.png)

## Later football-data provider considerations (research only; nothing activated)

### API-Football

The official pricing page currently lists a free plan with 100 requests/day (season-limited), Pro at **$16/month / 7,500 requests per day**, Ultra at $26 / 75,000 and Mega at $36 / 150,000; VAT is extra. The docs describe team, league, country and player endpoints, unique team IDs, API-key authentication, daily and per-minute rate limits, and recommend caching logo/image responses. Logo/image calls do not count against the daily quota but are still rate-limited. The provider explicitly says it does **not** own those third-party visual assets and that separate authorization may be required. No API key or account was created. [Pricing](https://www.api-football.com/pricing) · [Documentation](https://www.api-football.com/documentation-v3) · [Terms](https://www.api-football.com/terms).

### Sportmonks

The current official pricing page lists Starter from **€29/month** for 5 leagues and 2,000 API calls per entity per hour; Growth is €99/month for 30 leagues and 2,500 calls/entity/hour; Pro is €249/month for 120 leagues and 3,000 calls/entity/hour. It advertises a free tier; the 14-day paid trial requires a payment card and the terms describe auto-renewal unless cancelled. Its terms say the provider does not own the logos/profile pictures/videos and users must arrange usage rights directly with the rights holder. No trial or paid service was activated. [Pricing](https://www.sportmonks.com/football-api/plans-pricing/) · [Terms](https://www.sportmonks.com/terms-of-service/).

### What a later integration would require

1. Choose a provider and verify the specific competitions, countries, seasons, coverage, current limits and contractual display/cache rules for the intended FANGER use.
2. Obtain separate written permission or another documented rights basis for any team crest, player portrait or league logo; API access is not an image license.
3. Keep API keys on a server-side service, never in browser code; add request caching, quotas, error handling and a minimal team/league/player ID mapping. Reuse locally hosted media only when its rights permit it.
4. Estimate recurring cost, peak usage and any rights-holder fees before activating paid access. No provider has been selected or enabled here.

## Remaining limitations

- This is an initial 16-photo marquee, not the requested 300–500-image library.
- Commons license metadata was checked per included photo, but local legal review of personality/publicity, privacy, trademarks and any commercial campaign context remains necessary.
- No club-selection or other onboarding changes, live match data, provider integration, API key, deployment, ads, paid service, or production image-rights clearance was performed.
