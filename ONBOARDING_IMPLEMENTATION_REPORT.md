# FANGER setup page implementation report

## Implemented

- Replaced the three-screen setup wizard with one responsive, scrollable setup page containing all five questions and a single final action: **Create My Fan Identity**.
- Added the required exact 12 featured clubs in a desktop 3-column × 4-row grid. When the user searches, matching club/logo cards replace the featured grid in that same position; clearing the search restores the 12 featured clubs. Search covers all 1,306 clubs; result cards show country only, with aliases, single selection, and a visible selected-club summary.
- The favorite-player question is a single required name field. Fans can type any footballer's name; there is no player directory, picker card, or player photo in onboarding.
- Added five required supported-years choices, four optional photographed GOAT choices, optional memory textarea and counter.
- Added inline required-field validation, focus to the first invalid answer group, keyboard-visible focus, responsive mobile layout and reduced-motion-compatible transitions.
- Replaced the site’s blue palette with a forest-green and soft-coral brand pair over warm neutral surfaces. The player question remains a plain name field; optional GOAT portraits are separate.
- Kept profile storage on the existing Supabase/localStorage architecture. Local storage failure leaves the user on setup with an error. A successful local save followed by cloud failure is reported explicitly as **device-only**; the UI does not claim a cloud save. On successful setup, the user now enters the chat page directly.
- Capped memory at 180 characters to match the existing `why_support` database constraint. No migration was needed.

- Redesigned the chat page to show a country flag and club crest/name, remove block/video-call/report controls, keep incoming messages left and black, and align the user’s messages right in club colors. Added a simulated incoming typing animation and an integrated, compact composer with send and drag-to-skip together in one box (also keyboard operable). The active-user display uses an em dash and explains that live counts are unavailable until telemetry is connected; it does not invent a number. The shown conversation is explicitly a local sample, not a real match.
- Replaced the landing stadium artwork with the user-supplied footballer illustration, recolored its background to the site’s soft green neutral and added a gentle juggling/bobbing animation; preserved the headline, copy and CTA.

## Catalogue and image coverage

- Local club search catalogue: **1,306** clubs across **108** countries, from the user-approved Global Football Club Atlas snapshot dated 10 December 2026. The 12 specified featured clubs are in the requested order and the full catalogue is searchable locally.
- Local marks: **1,294** unique WebP files for 1,306 club records (content-deduplicated), with an individual source URL retained on every record in `src/clubCatalogData.json`. Featured crests are fully populated. Club images are local and are never third-party runtime hotlinks.
- Common aliases are included for the featured clubs and several prominent global clubs. Full names, country, competition, source record, and tier are retained for all entries.
- Rights caveat: FootyLogos says downloads do not grant a license; the supplemental GitHub repository's MIT license does not automatically clear club marks. The user authorized local prototype use, but individual rights remain with the clubs and are not claimed cleared for deployment. A visible notice is placed directly below the featured crest grid; expanded notes/source links are in `public/images/fan-gallery/ATTRIBUTION.md`.
- Footballer photo catalogue: **8** (Lionel Messi, Cristiano Ronaldo, Mohamed Salah, Kylian Mbappé, Neymar, Marta, Diego Maradona, Pelé). Photos are locally hosted and have individual photo credits/licenses in `src/onboardingData.js` and the attribution document. The roster snapshot identifies current clubs where known; Marta is shown as out of contract, and Maradona/Pelé as retired.
- Current club/status facts were checked against current reporting as of 10 December 2026: Messi — Inter Miami [ESPN](https://www.espn.com/soccer/story/_/id/50718135/messi-reaffirms-inter-miami-commitment-2027-sprint-season); Ronaldo — Al-Nassr [profile](https://en.wikipedia.org/wiki/Cristiano_Ronaldo); Salah — Trabzonspor [AS USA](https://en.as.com/soccer/where-is-mohamed-salah-now-why-the-liverpool-legend-is-not-playing-against-porto-f202612-n/); Mbappé — Real Madrid [Sofascore](https://www.sofascore.com/football/player/kylian-mbappe/826643); Neymar — Santos [Tribuna](https://tribuna.com/en/news/2026-12-03-santos-prepare-new-contract-for-neymar-with-one-condition-still-to-be-met/); Marta — contract expired after the 2026 season [Orlando Pride](https://www.orlandocitysc.com/pride/news/orlando-pride-announces-2026-end-of-season-contract-updates).

## Verification

- `npm run build`: **passed**.
- Playwright specs cover one-page selection/validation, optional fields, mobile layout, local/cloud messaging, direct-to-chat flow, country/club display, drag-to-skip and respectful blocking. The prior Playwright run did **not** complete: browser/page fixture startup hung in this environment and timed out. The new UI specs have not yet been rerun successfully.
- No deployment or paid services were used.

## Outstanding

1. Confirm individual club-mark permissions before public/commercial distribution or production deployment; the current explicit approval covers local prototype use only.
2. Expand aliases beyond the featured and prominent global clubs where a vetted alias list is available.
3. Re-run Playwright in an environment where Chromium fixture startup succeeds.

## Global football gallery and chat composer refinement (10 December 2026)

- Expanded the locally hosted global club-story strip with highly visible Chelsea and Arsenal moments: Chelsea’s 2012 UEFA Champions League celebration, Arsenal’s 2015 FA Cup winners’ parade, and Chelsea Women lifting the 2020 FA Women’s League Cup. Credit and license links appear on each card and full attribution is recorded in `public/images/fan-gallery/ATTRIBUTION.md`. All files are bundled; no image is hotlinked.
- Reworked chat composer as one flat outer box, with the swipe-to-skip handle starting at the far left and traveling across the full composer toward the message/send area on the right. The text field and send action are not separate boxed controls; keyboard slider operation remains available.
- No live matching, actual sending, or deployment was added.

## Interface colour correction (10 December 2026)

- Reserved blue and green for the FANGER logo mark/dot only. The wider interface now uses neutral charcoal, stone and gray for controls, section accents, focus rings, chat bubbles, and buttons.
- Removed club-specific blue/green chat bubble tinting so the message UI follows the logo-only color direction.
- Kept existing privacy wording accurate; no end-to-end encryption or encrypted-message claim was added. Removed the lock icon from the local chat-preview disclaimer.

## Skip affordance visibility correction (10 December 2026)

- Moved the skip rail to the composer’s lower edge so it no longer runs through the typed message line.
- Made the hint/handle translucent while a message is focused or drafted. When idle, the handle nudges only a few pixels to signal that it can be dragged; the full-width drag action is unchanged.

## Composer alignment follow-up (10 December 2026)

- The skip control is now an unboxed left-side swipe rail, separate from the only bordered element: the message-entry box on the right (with its send action). The swipe rail no longer overlays or dims the message text; it remains visible during typing.

- Moved the skip instruction below the left swipe rail, keeping it away from the message field.

## Matching speed and leave/skip messaging (10 December 2026)

- Recorded the user's requested live-service target as a goal: introduce fans in under five seconds, explicitly marked as not active in the local preview.
- When the user skips in the current demo, the chat says: “You skipped this sample fan. A different preview is shown below.” It does not falsely report that a real stranger left. A future connected service should show a chat-ended/left notice only when the server confirms that event.
