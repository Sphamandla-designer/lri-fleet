# LRI Fleet Driver: implementation of the brief

This document covers the work done against *LRI Fleet Driver: implementation prompt*, applied to
`LRI Fleet Driver (standalone).html`. It keeps the earlier audit's architecture: one
`class Component extends DCLogic` with view models, and the domain services on `window.LRI`.
Both were extended in place, not replaced.

**How it was checked:** `implementation/acceptance-test.cjs` is a Playwright script that drives the
real file through every flow below. It ran twice: in the 440 px device frame and full screen at
360×740. Both runs passed 96 of 96 checks with no console errors. The screenshots in
`implementation/` come from those runs.

```bash
node docs/ux-audit/implementation/acceptance-test.cjs
```

```bash
PHONE=1 node docs/ux-audit/implementation/acceptance-test.cjs out360
```

The script needs Node and Playwright with Chromium. It writes screenshots and `results.json` to
`docs/ux-audit/implementation/out` (or the folder you name).

## Where things live

| Part | Where |
|---|---|
| All driver-facing words | `STR` (alias `S`) at the top of the component script. Nothing is translated yet. |
| Status colours | One `STATUS_STYLE` map: blue = available / info, green = on track / delivered, amber = exception / at risk, red = failure / SOS, grey outline = eligibility / inactive |
| Design tokens | CSS variables on `.lri`, with light and dark sets. Light (white) is the default; the dev menu's Theme row switches to Dark or "Follow phone". |
| Business rules, outbox, GPS rules | The services script (`window.LRI`): `JobStore`, `Sync`, `GpsTracker`, `GPS`, `validateSignoff`, `photoRequired` |
| Test conditions | Component props (`gpsMode`, `marketplace`, `historyState`, `network`, `speed`, `distanceToSite`, `windowState`, `expiredJobs`, `theme`), overridden by the dev menu |
| Dev menu | Tap **Version 3.0.0** five times, on Welcome or Profile. This is the only place that mentions simulation, the prototype or a reset. |

## Changelog by phase

### Phase 1: truth and safety
- **Directions follow the job's state.** While the job is claimed, the button reads "Directions to collection: LRI Depot, Germiston" and uses the origin coordinates. From the start onwards it points to the delivery site and uses the destination coordinates.
- **Geofence.** `GEOFENCE_M = 500`, with a per-job `geofenceRadiusM`.
  - Inside it, one swipe confirms arrival. This is the only knob control in the app, and Enter on the knob does the same.
  - Outside it, or with no position, the button reads "Not at site yet". An "I'm at the site" link opens an override sheet, for example: "Your phone shows you 329 km from Lowveld Agri Co-op".
  - The override needs a reason, then is saved and flagged: "Arrival away from site: 1.8 km away. Reason: …".
  - Arrival saves the time, position and accuracy.
- **GPS rules (`GPS` constants, `GpsTracker.signal()`):**
  - Recording · ±X m
  - Stationary: no new fix, but under 10 minutes old
  - Weak signal: worse than 100 m for over 2 minutes
  - No signal for X min: amber banner with Try again
  - Location blocked: red banner with steps
  - Paused: grey banner with Resume
  - GPS off: grey banner with Turn on GPS
  - A parked phone shows "Stationary" and never "Signal lost".
- **SOS.** A red button of at least 56×56 sits on the journey, the active job's detail and sign-off. It opens a full-screen sheet:
  - Emergency 112, SAPS 10111, Ambulance 10177, and Call fleet desk
  - last known location and the TRP reference
  - "Share my location with fleet desk", a placeholder action that is queued in the outbox
  - Profile puts Emergency first, in red.
- **Expired windows can't be claimed:**
  - not from the card, the detail or the confirm sheet
  - the claim service also refuses with `window_passed`
  - they show at the bottom as "Window passed", or are hidden; the `expiredJobs` prop decides
- **Simulated GPS is gone from driver screens.** "Use simulated GPS" is now a dev-menu option.
- **Fixed:** the services could sync before the app had applied an "offline" condition on reload. Sync now waits for `conditions.ready`.

### Phase 2: core loop
- **One "Complete delivery" path.** It opens one confirm sheet (outcome, receiver, quantity, photo count), then saves, ends the job and shows the "Job completed" receipt. This replaces both submit/confirm pairs. A full delivery is: type the name, sign, 1 tap, 1 tap.
- **Delivery statement above the signature:** "I confirm I received 18 pallets of bagged fertiliser (18 000 kg) for TRP-1211." A partial delivery reads "…received 16 of 18 pallets…".
- **Partial quantity** uses a stepper limited to 1 … qty−1. The new job fields are `qty`, `unit`, `goods`, `weightKg`.
- **Photos.** At least one photo is required for Partial, Not delivered or a Damaged reason. Photos are shrunk to 640 px. Offline, each one shows a "Waiting to upload" badge.
- **Feedback is optional:** Happy, Neutral or Unhappy, plus an optional comment. Driver notes are kept.
- **Drafts.**
  - Every change saves the draft to device storage under `lri-fleet-proto-v3:draft:<jobId>`, including the signature and photos.
  - Reopening the app goes straight back to sign-off with the draft restored.
  - The header shows "Draft saved on phone 21:47".
- **Errors.** Changing the outcome resets the error display. The error summary and its "Show" button are kept.
- **Outbox.**
  - Claim, release, start, arrive, complete and share-location are each stored at once, with `{id, jobId, action, at, fix, payload, status}`, and shown in the UI straight away.
  - The sync line reads Synced, Waiting for signal (n items), Sending…, or Sync failed, retrying.
  - It appears in the active job's header, the home card, sign-off, the receipt and History ("Sync pending").
  - Back online, the queue empties front-first.
- **Claims need signal.** Offline, the button reads "Claim needs signal", is disabled, and the reason sits under it.
- **New props:** `network` (online, offline, flaky) and `distanceToSite`.

### Phase 3: finding jobs
- **Header:** a compact truck-photo header: avatar, "Good afternoon" over the first name, notifications, and the search bar 20 px below. The Driver ID lives on Profile, not here.
- **Job card:** three lines only: route ("Germiston → Mbombela"), collection time ("Collect today 13:00–15:00") and distance ("330 km"), plus a chip only when it changes the decision (incentive, "Not for your truck"). Reference, customer, delivery window, truck body and cargo are on the job detail one tap away.
  - New field `collectionWindow`.
  - New field `incentive`, empty in the seed data; it shows as a chip only when set.
- **Eligibility chip** ("Needs a flatbed") is a neutral grey outline. Cards for another truck keep full-contrast text with a dashed outline instead of being faded.
  - The eligible-first sort is kept.
  - The section header is just "Available jobs". The count and "Updated … ago" lines were removed: the cards themselves show how many there are.
- **Refreshing:** pull to refresh on touch, plus a refresh button; a "Job list updated" toast confirms it.
- **Filter chips:** "My truck only" (on by default), "Today" and "Tomorrow". When filters hide everything, an empty state offers "Show all jobs".
- **With an active job,** the list collapses to "4 jobs open: finish TRP-1222 to claim another". It can be expanded; the cards then show dashed outlines and "Finish TRP-1222 first".
- **Lost claim race:** "See similar jobs" lists the same truck and nearest dates. Close is also offered.
- **Notifications:**
  - type labels: New job, Site update, Job changed
  - "Mark all read", saved on the device
  - an empty state

### Phase 4: driving mode
- **Driving view.**
  - The destination is 26 px bold. Distance left (or the planned distance when there's no position) and time driving are 32 px, at 15.7:1 contrast or more.
  - "Deliver Tomorrow 04:30–07:30" carries an On time / At risk / Late pill, estimated at 70 km/h on average.
  - There are 9 elements: GPS chip, SOS, destination, window, 2 figures, Navigate, Call site, and the arrival control.
- **Movement lock.** Above 10 km/h, or with the `speed` prop set to moving, only SOS, Navigate and swipe-arrival work.
  - Call site, opening job details and "I'm at the site" are greyed and labelled "Available when parked".
  - Tapping them anyway shows the same message.
- **Tap targets.** Navigate, Call site and SOS are at least 56×56 with labels, and SOS is red.
- **Start without GPS.** When GPS fails, the options are "Try again" and "Start without GPS".
  - The second needs a reason: Phone issue, No signal at depot, or Other with text.
  - The job is then marked "GPS off" with that reason.
- **Reopening** the app goes straight back to the journey and resumes tracking.
- **New prop:** `speed` (auto, parked, moving).

### Phase 5: sign-in, history, profile, dev menu
- **One entry: Driver ID → Send code.** The words "company code" appear nowhere.
  - An ID not yet activated shows "Is this you? Bongani Mthembu" with "Yes, that's me" and "No, call the fleet desk". The free-typed name match is gone.
  - An active ID goes straight to the code.
  - Activation takes 3 taps.
- **Code screen:**
  - the code is entered automatically at 6 digits
  - the error sits directly under the boxes, with tries left
  - a resend timer
  - the simulated SMS shows as a phone notification; tapping it fills in the code
- **Auth header** keeps the truck photo. When the keyboard leaves less than 560 px of height, the photo header shrinks so the field and Send code stay visible.
- **History:**
  - grouped by week ("This week", "Last week", "Week of …"), each with "n jobs · n exceptions · n km recorded"
  - flags: Arrival away from site, GPS off, Sync pending
  - on finished records, "Call site contact" is a text link
  - seed times are in order, and a dev check (`assertRecordOrder`) throws if they are not
- **Distance:** GPS distance is used only when the track covers at least 80% of the route. Otherwise the record shows "Planned (GPS incomplete)".
- **Profile:**
  - Emergency is first and red
  - Help lists the fleet desk, roadside assistance and "My truck has changed" (which calls the fleet desk); numbers are marked "sample number"
  - "About this prototype" and "Reset" moved to the dev menu
  - signing out keeps the active-job warning

### Phase 6: visual and accessibility pass
- **Style:** a class-based stylesheet on CSS variables. #111418 and #f4f4f4 are kept, as are pills and Inter.
- **Contrast:** the input border went from #e3e4e6 (1.27:1) to #767c84 (4.2:1). The signature box border is now #767c84 too.
- **Dark mode** follows the system setting.
- **Text:** 14 px is the minimum anywhere a driver reads; body text is 16–17 px. A check runs on every screen visited.
- **Tap targets:** at least 48 px everywhere and 56 px on the journey. "View all history" is a 48 px target.
- **Bottom nav:** full width and solid.
- **Live regions:** a polite live region for toasts. The GPS chip and sync lines are live regions too.
- **Toasts:**
  - above the nav or the sticky action bar, never over the header or the main button
  - in the top half on the journey
  - SOS clears any toast when it opens
- **Action bars:** these are now sticky, so "Complete delivery" stays on screen on long forms. Before, it scrolled away.
- **Copy:** short sentences and plain verbs. No "Submit" or "OK". Errors say what happened and what to do.

## Acceptance criteria

Section numbers follow the brief. "Keep" is the list of things that already worked; "DoD" is the Definition of done.

| Section | Check | 440 frame | 360×740 | Measured (440 frame) |
|---|---|---|---|---|
| 4.1 | Unknown Driver ID: says what happened and offers the fleet desk | Pass | Pass | We can't find Driver ID LRI-99. Check your SMS, or call the fleet desk. |
| 4.1 | New ID shows "Is this you?" with the name, no free-typed name field | Pass | Pass | BM  Is this you?  Bongani Mthembu  Driver ID LRI-13 |
| 4.1 | Confirm offers "Yes, that's me" and "No, call the fleet desk" | Pass | Pass |  |
| 4.1 | OTP error sits directly under the code boxes and shows tries left | Pass | Pass | That code is wrong. 2 tries left. |
| 4.1 | OTP shows the resend timer | Pass | Pass |  |
| 4.1 | Activation takes ≤4 taps (Send code, Yes that's me, SMS; auto-submit) | Pass | Pass | 3 taps |
| UI | Sign-in keeps the truck photo header (restored design) | Pass | Pass | 417 px |
| 4.1 | Driver ID field and Send code stay visible with a 300 px keyboard (360×440 visible) | Pass | Pass | field 178, button bottom 365 |
| 4.1 | Active ID continues straight to the code (no confirm step) | Pass | Pass |  |
| UI | Primary buttons keep the arrow-pill style | Pass | Pass |  |
| UI | Home keeps a compact photo header with greeting, bell and search | Pass | Pass | 165 px |
| 4.2 | First job card (ref, route, customer, times) visible without scrolling at 360×740 | Pass | Pass | 2 cards with their top 140 px visible |
| UI | Job card shows only route, collection time and distance (the rest is inside) | Pass | Pass | Germiston → Mbombela / Collect today 13:00–15:00 / 330 km |
| UI | No count or "Updated" small text under Available jobs | Pass | Pass |  |
| 4.2 | "My truck only" filter is on by default | Pass | Pass |  |
| 4.2 | Eligibility chip is a neutral outline (not amber); no amber on available cards | Pass | Pass | chip t-grey |
| 7 | Not-for-your-truck cards keep full text contrast (no opacity dimming) | Pass | Pass | opacity 1,1 |
| 4.2 | Eligible-first sort | Pass | Pass | 5 cards |
| 4.2 | "Tomorrow" filter | Pass | Pass | tomorrow 04:00–05:00 / tomorrow 10:00–11:00 |
| 4.2 | Refresh confirms with a message | Pass | Pass | Job list updated |
| 4.2 | Notifications show type labels and "Mark all read" | Pass | Pass |  |
| 4.2 | Mark all read clears the badge | Pass | Pass |  |
| 4.2 | Expired window shown at the bottom as "Window passed" | Pass | Pass |  |
| 4.2 | Expired job not claimable from detail (no Claim button, reason shown) | Pass | Pass |  |
| 4.2 | Expired job refused by the claim service too | Pass | Pass | window_passed |
| 4.2 | Expired job hidden when the prop says hide | Pass | Pass |  |
| 4.2 | Notifications empty state | Pass | Pass |  |
| 4.3 | Lost claim offers "See similar jobs" (same truck, nearest dates) and Close | Pass | Pass | Similar jobs /  / Same truck, nearest dates. /  / Today / 330 km / Germiston → Mbombela / Lowveld Agri Co-o… |
| 6 | Offline sign-in says what happened and what to do | Pass | Pass | No signal. Move to better signal, then try again. |
| 6 | Offline: claim is disabled with a reason | Pass | Pass |  |
| 7 | Toast sits above the action area and clear of the header | Pass | Pass | toast 840–886, button 906 |
| 4.3 | Claimed: "Directions to collection: LRI Depot, Germiston" with origin coordinates | Pass | Pass |  |
| 4.3 | Stops labelled Collection (with time) and Delivery (with window) | Pass | Pass |  |
| 4.3 | Progress shows only on the driver's own job | Pass | Pass |  |
| 5 | SOS on active job detail (red, ≥56×56) | Pass | Pass |  |
| 4.3 | Route preview falls back to plain when the map fails | Pass | Pass |  |
| 4.4 | GPS failure offers only "Try again" and "Start without GPS" | Pass | Pass |  |
| 4.4 | Starting without GPS is impossible without a reason | Pass | Pass |  |
| 4.4 | "Other" needs text | Pass | Pass |  |
| 4.4 | GPS chip "GPS off"; distance falls back to the planned distance | Pass | Pass |  Leaflet / © OpenStreetMap © CARTO / GPS off / SOS / GPS is off for this job / The planned distance is used… |
| 4.4 | "Simulated GPS" appears on no driver screen | Pass | Pass |  |
| 4.5 | Away from site / no position: "Not at site yet" + "I'm at the site" | Pass | Pass |  |
| 4.5 | Override sheet explains there is no position and needs a reason | Pass | Pass |  |
| 4.6 | Delivery statement above the signature | Pass | Pass | I confirm I received 18 pallets of bagged fertiliser (18 000 kg) for TRP-1211. |
| 7 | Signature box border ≥3:1 (#767c84 on white = 4.4:1) | Pass | Pass | rgb(118, 124, 132) |
| 4.6 | Error summary with "Show" (kept) | Pass | Pass | 2 things need fixing Show |
| 4.6 | Error display resets when the outcome changes | Pass | Pass |  |
| 4.6 | Partial: number stepper and "received 16 of 18 pallets" statement | Pass | Pass |  |
| 4.6 | Photo required for Partial / Damaged | Pass | Pass |  |
| 4.6 | Draft restored after reload, straight back to sign-off (outcome, quantity, name, signature) | Pass | Pass | {"name":"Thandi Mokoena","out":"Part","qty":"16"} sig px 5380 |
| 4.6 | Offline photo shows an upload-pending badge | Pass | Pass |  |
| 4.6 | One confirm sheet: outcome, receiver, quantity, photo count | Pass | Pass |  |
| 6 | Offline: start, arrive, sign off and complete all work; every action is in the outbox | Pass | Pass | claim, start, arrive, complete |
| 4.7 | History record shows "Sync pending" while offline | Pass | Pass |  |
| 6 | Back online: outbox empties in order and shows "Synced" | Pass | Pass | queue 4→3→2→1→1→0, "Synced" |
| 4.5 | Override saved and flagged with reason | Pass | Pass |  |
| 4.4 | Job marked "GPS off" with the start reason | Pass | Pass |  |
| 4.7 | Finished record: "Call site contact" is a text link | Pass | Pass |  |
| 4.5 | Arrival records the time (device time) | Pass | Pass |  |
| 4.4 | Journey shows destination, distance left, elapsed time and the delivery window with On time | Pass | Pass |  Leaflet / © OpenStreetMap © CARTO / Recording · ±7 m / SOS / Delivering TRP-1211 to / Lowveld Agri Co-op /… |
| 4.4 | GPS chip "Recording · ±X m" when moving | Pass | Pass |  |
| 4.4 | "Simulated GPS" appears on no driver screen | Pass | Pass |  |
| 7 | Journey figures ≥28 px | Pass | Pass | 32px |
| 4.4 | Driving mode has fewer than 10 elements | Pass | Pass | 9 elements (incl. lock note) |
| 4.4 | SOS, Navigate and Call site are ≥56×56 | Pass | Pass | [[".sos-btn",69,56],[".jr-actions a.tool",66,66],[".jr-actions button.tool",66,66],[".jr-dest-btn",408,59]] |
| 4.4 | Moving: only SOS, Navigate and arrival work; others greyed "Available when parked" | Pass | Pass |  |
| 5 | SOS: full screen, 112 / SAPS 10111 / Ambulance 10177 / fleet desk, location and TRP ref | Pass | Pass | Emergency /  / Calls open in your phone app. /  / Emergency / 112 / SAPS police / 10111 / Ambulance / 10177… |
| 5 | Emergency 112 reachable in 2 taps from an active-job screen | Pass | Pass |  |
| 5 | Share my location with fleet desk (placeholder action, queued) | Pass | Pass |  |
| 4.4 | Reopen goes straight back to the journey and resumes tracking | Pass | Pass |  |
| 4.4 | Parked device shows "Stationary", never "Signal lost" | Pass | Pass |  |
| 4.4 | GPS rules: no new fix for 9.9 min = Stationary; over 10 min = No signal | Pass | Pass | stationary → nosignal |
| 4.5 | Override sheet: "Your phone shows you 329 km from Lowveld Agri Co-op" | Pass | Pass |  |
| 4.5 | Override reasons: GPS wrong / Site moved / Receiver met me elsewhere / Other | Pass | Pass |  |
| 4.5 | Within 500 m: swipe-to-confirm (works while moving) | Pass | Pass |  |
| 4.5 | One swipe, no sheet, goes to sign-off | Pass | Pass |  |
| 4.5 | Arrival records time, position and accuracy | Pass | Pass | {"lat":-26.205722475338444,"lng":28.269947019948948,"acc":12,"t":1797164621209} |
| 4.6 | Full delivery: type name, sign, 1 tap, 1 tap confirm → "Job completed" | Pass | Pass |  |
| 4.7 | History grouped by week, without summary small text | Pass | Pass | This week Germiston → eMalahleni / Last week Germiston → Kimberley |
| 4.7 | Flags "Arrival away from site" and "GPS off" | Pass | Pass |  |
| 4.7 | Dev check throws when record times are out of order | Pass | Pass |  |
| 5 | Profile: Emergency first and red | Pass | Pass | Emergency rgb(196, 31, 31) |
| 5 | "About this prototype" and "Reset" are not on the profile | Pass | Pass |  |
| 5 | "My truck has changed" row; fleet desk numbers marked as samples | Pass | Pass |  |
| 5 | "My truck has changed" → call fleet desk | Pass | Pass |  |
| 5 | Tapping the version 5 times opens the dev menu (simulated GPS, network, speed, distance, windows, reset, about) | Pass | Pass |  |
| 4.2 | With an active job the list collapses to "4 jobs open: finish TRP-1222 to claim another" | Pass | Pass | 4 jobs open: finish TRP-1222 to claim another Show |
| 4.2 | Expanded cards are visibly not claimable | Pass | Pass | 2 cards, all muted with "Finish TRP-1222 first" |
| 5 | Sign out keeps the active-job warning | Pass | Pass |  |
| 7 | Light (white) theme by default, even when the phone is in dark mode | Pass | Pass | rgb(244, 244, 244) |
| 7 | "Follow phone" theme turns dark when the phone is in dark mode | Pass | Pass | rgb(12, 14, 17) |
| Keep | Focus moves into sheets, stays there, Escape closes and restores focus | Pass | Pass | Claim job |
| 7 | No "company code", "Submit", "OK", simulated, prototype or debug wording on driver screens | Pass | Pass |  |
| 7 | No text below 14 px | Pass | Pass |  |
| 7 | Tap targets ≥48 px | Pass | Pass |  |
| DoD | No console errors | Pass | Pass |  |

## Measured contrast ratios

> These were measured for the earlier palette. For the current black, white and grey palette, see [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md#contrast-measured).

Computed with the WCAG 2.x relative-luminance formula from the CSS token values, rounded to one decimal.

| Pair | Light | Dark | Needs |
|---|---|---|---|
| Body text (ink) on background | 16.8:1 | 17.4:1 | 4.5:1 |
| Body text (ink) on card | 18.5:1 | 15.7:1 | 4.5:1 |
| Secondary text (ink-2) on card | 10.0:1 | 10.7:1 | 4.5:1 |
| Secondary text (ink-2) on background | 9.1:1 | 11.8:1 | 4.5:1 |
| Tertiary text (ink-3, TRP ref) on card | 6.6:1 | 7.5:1 | 4.5:1 |
| Tertiary text (ink-3) on background | 6.0:1 | 8.3:1 | 4.5:1 |
| Text on grey panel (ink-2 on surface-2) | 8.6:1 | 9.3:1 | 4.5:1 |
| Journey figures (ink on card) | 18.5:1 | 15.7:1 | 7:1 |
| Journey destination (ink on background) | 16.8:1 | 17.4:1 | 7:1 |
| Input / outline border (field-border) on card | 4.2:1 | 5.7:1 | 3:1 |
| Input / outline border on background | 3.8:1 | 6.3:1 | 3:1 |
| Signature box border on white | 4.2:1 | 4.2:1 | 3:1 |
| Blue chip text | 6.6:1 | 8.8:1 | 4.5:1 |
| Green chip text | 5.8:1 | 9.3:1 | 4.5:1 |
| Amber chip text | 6.5:1 | 9.6:1 | 4.5:1 |
| Red chip / error text | 5.6:1 | 8.9:1 | 4.5:1 |
| Error text on background | 6.0:1 | 10.7:1 | 4.5:1 |
| Eligibility chip (ink-2, grey outline) on card | 10.0:1 | 10.7:1 | 4.5:1 |
| Disabled-look button text (on-muted on muted) | 7.8:1 | 8.0:1 | 4.5:1 |
| White on SOS red | 5.9:1 | 5.9:1 | 4.5:1 |
| Primary button (white on #111418 / #111418 on #f1f3f5) | 18.5:1 | 16.6:1 | 4.5:1 |

| Not-for-your-truck card text (before: 72% opacity, TRP ref) | 3.4:1 | | 4.5:1, so fixed: dashed outline, full-opacity text (6.0:1) |

## Screens

All of these are in `implementation/`. Most are in the 440 frame; files with 360 in the name are full screen at 360×740.

- `implementation/activate-confirm.png`
- `implementation/arrival-override-329km.png`
- `implementation/claim-lost.png`
- `implementation/claimed-toast.png`
- `implementation/complete-confirm.png`
- `implementation/detail-claim-offline.png`
- `implementation/detail-dark-360.png`
- `implementation/dev-menu.png`
- `implementation/done-receipt.png`
- `implementation/gps-blocked.png`
- `implementation/gps-reason.png`
- `implementation/history.png`
- `implementation/home-360x740.png`
- `implementation/home-collapsed-expanded.png`
- `implementation/home-dark-360.png`
- `implementation/home-window-passed.png`
- `implementation/journey-at-site-swipe.png`
- `implementation/journey-gps-off.png`
- `implementation/journey-moving-locked.png`
- `implementation/otp-wrong.png`
- `implementation/profile.png`
- `implementation/signin-keyboard-360x440.png`
- `implementation/signin.png`
- `implementation/signoff-errors.png`
- `implementation/signoff-partial-filled.png`
- `implementation/similar-jobs.png`
- `implementation/sos.png`

## Visual design restored

After review, the original LRI look was brought back. Everything the brief changed in behaviour, safety, copy and data stays; only the presentation returned to the earlier design:

- truck-photo headers on Sign in, Home (with avatar, bell and search bar), History (with the filter inside the photo), Profile, Job detail and Sign-off; content sits on a rounded panel that overlaps the photo
- the floating white pill navigation, with the current tab in a black pill
- large rounded white cards; job cards with route, collection time and distance and a round chevron
- black pill buttons with the white arrow knob for the main action on each screen
- pill-shaped input fields, the labelled progress stepper (Open → Done) on job detail, round Navigate and Call buttons on the driving screen, and Cancel / confirm side by side in sheets

Kept from the brief inside that look: SOS placement, Emergency first on Profile, 14 px minimum text, 48 px targets, dark mode (now opt-in: the app opens in the light theme), field borders at 4.2:1, and the dashed outline (not fading) for cards that don't fit your truck. Four checks that only described the brief's flatter visual style (no photo, compact header, no knob buttons, card order) were replaced with checks for the restored design. The home header is now compact (about 190 px), so at 360×740 the first job cards sit fully above the navigation.

## Things I could not do, or did differently

- **Map tiles** (CARTO) are blocked in the sandbox I tested in, so the screenshots show the plain fallback. On a phone with internet the tiles load. If they fail, the job detail drops the route preview, which is the fallback the brief asks for.
- **Weak signal** only appears after 2 minutes of poor accuracy, so it was checked through the rule and the "Weak" dev option, not in a screenshot. Stationary versus No signal was checked at 9.9 and 10.5 minutes.
- **Driving view element count:** 9 normally. A GPS problem banner (no signal, blocked or off) adds a 10th while it shows. Hiding a safety message to keep the count under 10 seemed wrong.
- **Pull to refresh** works on touch only. Mouse users have the refresh button.
- **Photos** are stored on the device as compressed JPEGs, up to 4 per job, to stay inside browser storage limits. A real app would upload them in the background.
- **On time / At risk** uses an assumed 70 km/h average over the straight-line share of the planned distance. It needs LRI's own ETA source.
- **Arrival position** comes from the browser, so in a web build it is only as good as the phone's last fix.

## Open questions for LRI

1. **Incentives.** Do jobs carry an incentive or bonus? If so, what is it (amount, rule or label), and should it appear on the card or only on the detail? The `incentive` field exists but is empty in the seed data.
2. **Phone numbers.** What are the real fleet desk and roadside assistance numbers, and their hours? The app shows the samples 011 555 0100 and 0800 555 010, marked as samples.
3. **Silent SOS.** Should SOS also send a silent alert to the fleet desk, for example during a hijacking, without the driver having to call? Today "Share my location with fleet desk" is a queued placeholder.
4. **Geofence radius.** Is 500 m right everywhere, or does each site need its own (large yards, ports, farms)? Who maintains the site coordinates?
5. **Production tracking.** A browser can only track while the app is open on screen. Pick one of these for reliable distance:
   - a native wrapper with background location
   - truck telematics
   - route-based distance with checkpoint pings (start, arrival, finish)

   The prototype applies the 80% coverage rule and falls back to the planned distance.
6. **Languages.** Which languages do drivers need (isiZulu, Sesotho, Afrikaans, others)? All strings are in one dictionary, ready for translation.
7. **Proof of delivery.**
   - When are photos required, and how many?
   - Does the receiver's ID number need to be captured?
   - Is a signature on the phone legally enough, or does a paper delivery note still go with the load?
   - How long must records be kept?
8. **Delivery estimate.** Is there a better ETA source than the assumed 70 km/h average?
9. **Expired jobs.** Should jobs whose window has passed stay visible at the bottom as "Window passed", or disappear? Both are built and a prop decides.
10. **Claims and the server.** The claim race is simulated. The real server must reserve claims atomically and return "already taken" quickly. What should happen if a claim succeeds on the server but the reply is lost?
11. **Truck changes.** "My truck has changed" calls the fleet desk. Should drivers be able to request the change in the app instead?

## Decluttering (cards and home header)

Requested after driver review: drop small text that adds little, keep cards clean, and close the gap between the greeting and the search bar.

- **Removed:** "3 for your truck · 5 open", "Updated 10 min ago", the History summary ("1 job · 1 exception · 0 km recorded"), the Driver ID under the greeting, the Profile sub line, and the step and sub lines on the active-job card.
- **Job cards** show route, collection time and distance. Everything else is on the detail screen (progressive disclosure: one decision per card, details on demand).
- **History rows** show route, a status chip and the date.
- **Home header** shrank from about 300 px to about 190 px; the greeting sits 20 px above the search bar.
- **Principles applied:** signal over noise (every line on a card must help pick a job), progressive disclosure, Gestalt proximity (greeting and search grouped), clear hierarchy (route at 17 px bold, the rest at 15 px), and scannability: drivers compare routes and times down a single column.

## Editorial design system

The app now follows the editorial design spec supplied in December 2026: photo headers with one uppercase display headline, a black, white and grey interface, pill controls, square flat cards and no drop shadows. Tokens, type, radii, contrast and the places where the app departs from the spec for drivers are in [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md).

- The display font (Anton, open licence) is embedded, so the file still works offline.
- The welcome headline now sits on the photo. The job detail headline is the route.
- The floating pill navigation was replaced by a flat tab bar with an underline under the current tab.
- The arrow knob was removed from the main buttons. The loading spinner still shows inside the button while it works.
- The checks that encoded the old colours (background, SOS red, rounded nav) were updated to the new values.
