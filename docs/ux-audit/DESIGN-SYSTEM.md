# LRI Fleet design system

The app follows the editorial design spec supplied in December 2026: the photos do the talking and the interface stays quiet. It is LRI's own product. No third-party names, logos or fonts are used.

## Principles

- **Photo headers, plain everything else.** Each main screen opens with the truck photo and one uppercase display headline (SIPHO, HISTORY, PROFILE, GERMISTON → MBOMBELA). Below the photo the interface is black, white and one grey.
- **Two shapes only.** Buttons, chips, fields and toasts are pills. Round icon buttons are the only other control shape. Cards, panels, sheets and headers have square corners.
- **No drop shadows.** Depth comes from the photo and from 1 px inset lines under sticky bars (the tab bar, the action dock, sheets).
- **Colour only when it means something.** Green for done or on time, red for failure and SOS, blue for "Available". Chips are white with a thin grey outline; only their text is coloured.
- **One black button per screen.** The main action is black. "Cancel" and other second choices are grey.

## Tokens

| Token | Light | Dark | Use |
|---|---|---|---|
| ink | #111111 | #ffffff | Headings, body text, primary button, current tab |
| charcoal (ink-2) | #39393b | #cacacb | Secondary text: collection time, distance |
| mute (ink-3) | #707072 | #9e9ea0 | Labels, metadata, inactive tabs, field borders |
| canvas (bg) | #ffffff | #111111 | Page background |
| soft cloud (surface) | #f5f5f5 | #1f1f21 | Cards, search, inputs, secondary buttons |
| hairline | #cacacb | #4b4b4d | Chip outlines, filter chips |
| hairline soft (line) | #e5e5e5 | #39393b | Dividers, inset lines under sticky bars |
| success | #007d48 | #1eaa52 | Delivered, on time, synced |
| red | #d30005 | #ff5c55 | Not delivered, errors, SOS (white on #d30005) |
| info | #1151ff | #8aa8ff | Available |

| Type | Font | Size / line height | Use |
|---|---|---|---|
| Display | Anton (open licence, embedded) | 48 / 0.9, uppercase | Photo-header headline only |
| Heading | Inter 500 | 24 / 1.2 | Section titles, sheet titles, "Claim this job" |
| Body strong | Inter 500 | 16 / 1.5 | Card route, labels, buttons |
| Body | Inter 400 | 16 / 1.5 | Explanations |
| Caption | Inter 500 | 14 / 1.5 | Time, distance, chips, metadata (the smallest size used) |

| Radius | Value | Use |
|---|---|---|
| none | 0 | Cards, headers, panels, sheets, tab bar |
| sm | 18 px | Avatar-style boxes, the six code boxes |
| md | 24 px | Search bar and text fields |
| lg | 30 px | All pill buttons, chips, toasts |
| full | 50% | Icon buttons, journey tools |

Spacing works on an 8 px grid: 8 px between cards, 16 px page edges, 24 px inside cards and between sections.

## Where the app departs from the spec, and why

- **Button height.** The spec's pills are 48 px. Full-width main actions (Claim job, Send code, Complete delivery) are 56 px, because drivers tap them in a cab, sometimes wearing gloves. Every other target is at least 48 px.
- **Pressed state.** The spec shrinks a pressed button to half size at 50% opacity. Here it drops to 50% opacity and shrinks only to 97%, so the button stays under the driver's finger.
- **Smallest text.** The spec uses 12 px and 9 px captions. The app never goes below 14 px, for reading at arm's length in sunlight.
- **Field borders.** The spec's search pill has no border. The app's text fields keep a 1 px mute border (4.9:1), because a borderless grey field on white fails the 3:1 contrast rule for controls. On focus the field turns white with a 2 px black border.
- **"Part delivered" and other warnings.** The palette has no amber, so these chips use black text with a small amber dot.
- **Bottom tab bar.** The spec only covers website navigation. The app uses a flat white tab bar with an inset hairline on top, and a 2 px black underline under the current tab.

## Contrast (measured)

| Pair | Light | Dark | Needed |
|---|---|---|---|
| Ink on soft cloud (card text) | 17.3:1 | 16.5:1 | 4.5:1 |
| Charcoal on soft cloud (card time, distance) | 10.6:1 | 10.0:1 | 4.5:1 |
| Mute on soft cloud (card labels) | 4.5:1 | 6.2:1 | 4.5:1 |
| Mute on white (field border, inactive tab) | 4.9:1 | 7.1:1 | 3:1 / 4.5:1 |
| Success text on white | 5.2:1 | 6.2:1 | 4.5:1 |
| Red text on white | 5.6:1 | 6.2:1 | 4.5:1 |
| White on SOS red | 5.6:1 | 5.6:1 | 4.5:1 |
| Info text on white | 5.8:1 | | 4.5:1 |

## Screens

![Overview](design-system/overview.png)

All screens are in [design-system/](design-system/). Regenerate them with `node docs/ux-audit/design-system-tour.cjs docs/ux-audit/design-system` (`DSF=2` for 2x, `DARK=1` for the dark theme).
