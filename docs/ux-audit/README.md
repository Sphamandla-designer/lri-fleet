# LRI Fleet driver app: product and UX audit

**Scope:** the driver mobile prototype (`LRI Fleet Driver (standalone).html`) and the
26 mockups it produces (`01-Loading.png` … `26-Notifications.png`). The journey covered
is: sign in → find job → claim → start → drive → arrive → client sign-off → end job
→ history, plus profile and notifications.
The older React app in `src/` was not changed.

> **Follow-up:** the implementation brief that came after this audit is covered in [IMPLEMENTATION.md](IMPLEMENTATION.md): changelog by phase, acceptance results, contrast ratios and open questions for LRI.
>
> **Design system:** the current look (photo headers, black, white and grey interface, pill controls) is described in [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md).

**Method:** a heuristic evaluation by one reviewer (Nielsen's 10 heuristics with 0–4
severity, Laws of UX, Cooper's excise and posture analysis, and WCAG 2.2). It also checked
the driver-specific guidance listed under Sources. Every finding below was reproduced in a
scripted Playwright run of the whole journey, and each fix was checked in a second run.
That second run completed all 29 steps with no console errors. Keyboard behaviour was
tested separately.

## Who this is for, and what that means for design

| Context | Design consequence |
|---|---|
| A truck driver, often in a cab, sometimes in gloves or bright sun, sometimes stressed | Large targets, high contrast, glanceable status: the state should be readable in about 2 s |
| Short, repeated tasks: a *transient* posture | One obvious next action per screen, few choices, no ceremony |
| Weak signal on long routes | Honest sync and offline states, nothing lost |
| Records are used as proof of delivery | Errors are prevented rather than corrected later, and steps that can't be undone are confirmed |

The prototype already does many things well. It has a clear "Next step" model and a 6-step
progress tracker. It confirms every irreversible step, shows real empty, loading and error
states, labels simulated GPS and SMS honestly, respects `prefers-reduced-motion`, and its
OTP flow shows the attempts left.

## Findings and fixes

Severity uses Nielsen's scale: 4 = catastrophe, 3 = major, 2 = minor, 1 = cosmetic.

### Fixed in this pass

| # | Sev | Finding | Principle | Fix |
|---|---|---|---|---|
| 1 | **4** | A driver with a Tautliner could claim Flatbed-only jobs (TRP-1216, TRP-1219). The job would then fail at the depot. | H5 Error prevention | Jobs are checked against the driver's truck. On cards, a job that doesn't fit shows a **"Needs a flatbed"** chip and is sorted last. On the job page, claiming is blocked with an explanation. The data service also rejects the claim (`truck_mismatch`), so the rule doesn't depend on the UI. The count reads "3 for your truck · 5 open". |
| 2 | **3** | Once a job was claimed there was no way to give it back, short of phoning someone. | H3 User control and freedom | Claimed jobs now have a **"Can't do this job? Release it"** link. It is deliberately quiet ("hide the ejector seat") and leads to a red confirm sheet. A new `release` transition is allowed only from `claimed`. |
| 3 | **3** | Error toasts used the green success tick: a failure looked like a success. | H1 Visibility of status, H9 | Toasts now have a tone. Errors use a red "!" icon and stay up for 5 s instead of 2.8 s. |
| 4 | **3** | Toasts appeared over the back button, the job reference and the GPS-status pill: the controls a driver needs right after an action. | Fitts's Law, H1 | Toasts now sit below the header controls (104 px from the top) and clear both the controls and the bottom CTAs. |
| 5 | **3** | When sign-off failed validation, it said "3 required items need attention" over the signature box and didn't take the driver to the problem. | H9, Working memory | The summary is now a legible pill with **Show**. Submitting with errors scrolls to the first missing item and focuses it. Fields set `aria-invalid`. |
| 6 | **3** | The journey screen had no delivery window and no way to call the site. These are what a driver needs most on the road. | H6 Recognition rather than recall, Tesler's Law | Added **"Delivery window: Today, 12:00 – 15:00"** and a **call site** button next to directions. The window also shows on the job page. |
| 7 | **3** | Bottom sheets were announced as dialogs, but focus didn't move into them, Tab could leave them, and focus was lost on close. | WCAG 2.4.3 Focus order, 2.1.2 No keyboard trap | Focus moves into the sheet on open and Tab is kept inside it. Escape closes the sheet and returns focus to the button that opened it. |
| 8 | 2 | "Slide or tap to begin": a slide-to-unlock control on a welcome screen. The knob looked like a separate button, and the control was a `div` with `role=button`. | Jakob's Law, H4 | Replaced with a real `<button>` styled like every other primary CTA. The hint now sets expectations instead: "You'll need your LRI company code." |
| 9 | 2 | The ↗ "external link" icon was used on every in-app CTA (Continue, Claim, Verify, Submit). | H2, H4 | Changed to → for in-app progress. |
| 10 | 2 | Job cards had a 28 px, 11 px-text "View" pill inside a card that is already a button, which gave two targets. Every card also had a redundant "Available" chip. | Fitts's Law, H8 | The whole card is the target, with a 40 px chevron as the affordance. The chip slot now carries useful information: truck fit. |
| 11 | 2 | The bottom navigation showed text only for the active tab, so History and Profile were icon-only. The history icon is ambiguous. | IA: icon-only labels | All three tabs are labelled, the bar is wider, and each tab is at least 60 px tall. |
| 12 | 2 | The register screen was titled "Activate your account", but the link to it said "Register" and its button said "Continue". "Change code" next to the OTP field read as "change the verification code". | H4 Consistency, H2 | One label per concept: **Activate account**, **Send code** (on both sign-in and activation), **Edit company code**. Inputs set `aria-invalid`/`aria-describedby`. The helper text shows the format: "e.g. LRI-12". |
| 13 | 2 | The job page buried *Site notes* ("use gate 3", "flags required") and the site contact below the job details. | Serial position effect | Site notes and the contact now come straight after the Route card. |
| 14 | 2 | Touch targets under 44 px: Clear signature (36), Remove photo (36), Clear search (36), text links (~37). | WCAG 2.5.8, Fitts's Law | All raised to 44 px or more. "Remove" became "Remove photo". |
| 15 | 2 | The splash screen enforced 1.5 s, and another 1.2 s splash followed sign-in. | Krug's "goodwill" (sizzle blocking content), Doherty threshold | Reduced to 0.7 s and 0.5 s. |
| 16 | 1 | Step labels were 10.5 px. "Sign above the line" was #8a8f96, about 3.3:1 contrast. | Glanceability, WCAG 1.4.3 | Step labels are 12 px. Hint text is #5d636b (above 4.5:1). |
| 17 | 1 | The photo picker's file input had no visible focus. | WCAG 2.4.7 | Added a `:focus-within` ring. |
| 18 | 1 | "Arrived" on the button read as a status, not an action. | Verb-first CTAs | Renamed **Confirm arrival**, matching the confirm sheet. |

Before and after: [welcome](welcome.png) · [job cards](home-jobs.png) ·
[truck fit](truck-fit.png) · [journey](journey.png) ·
[sign-off errors](signoff-errors.png) · [claimed / release](claimed-release.png)

### Recommended next (not changed here: needs product decisions or a backend)

| Sev | Recommendation | Why |
|---|---|---|
| **4** | **Offline action queue.** Claim, arrive, sign-off and end should queue locally and sync later, with a per-record "pending sync" badge. | Long routes lose signal, and proof of delivery must never be lost. Today the app shows a banner, but there is no queue. |
| **3** | **Report a delay / problem while en route.** The React app has this; the prototype doesn't. | Without it, the driver's only way to tell dispatch about a breakdown or delay is a phone call. |
| **3** | **Safety: lock non-essential interaction while the vehicle is moving.** Keep only call and navigation, with targets of at least 76 dp per Google's car guidelines. | Reduces distraction. A legal and safety exposure for LRI. |
| 3 | **Receiver hand-off mode for signing.** A full-screen landscape signature pad that hides driver data, plus a typed-name fallback. | The signature canvas has no alternative to touch (WCAG 2.1.1, 2.5.1), and receivers sign on the driver's phone. |
| 2 | **Is "Client feedback" really required?** It's mandatory on full deliveries, with a "no feedback" escape. | This is excise on every job. Keep it only if operations actually use it. |
| 2 | **Compact header after first use.** The truck photo takes 190–290 px on every screen. | H8: the current job should always be above the fold. |
| 2 | **Notification dot colours** (blue for "new job", black for everything else) have no legend. | Use an icon per type or a text label. |
| 2 | **Languages:** isiZulu, Afrikaans, Sesotho. | Many South African drivers have English as a second language. |
| — | **Test with 5–6 real drivers** in a cab: first claim, the sign-off hand-off, recovering from GPS blocked, and the truck-mismatch message. | This audit is expert review. Behaviour evidence should come next. |

## Sources

Research on design skills and frameworks used for this audit:

- Nielsen's 10 usability heuristics, and the [Laws of UX](https://github.com/Laith0003/ux-skill/wiki/The-30-Laws-of-UX) (30 laws: Fitts, Hick, Miller, Jakob and others).
- Top-ranked Claude Code design skills, reviewed for their checklists: [UI/UX Pro Max and frontend-design](https://claudemarketplaces.com/best/skills/design-ui), [Vercel web-design guidelines and Impeccable](https://snyk.io/articles/top-claude-skills-ui-ux-engineers/), the [LibreUIUX Claude Code system](https://github.com/HermeticOrmus/LibreUIUX-Claude-Code), and [the builder.io overview](https://www.builder.io/blog/claude-skills-for-designers). Installed skills applied: design-critique (heuristics, UX laws, excise, IA, content), accessibility-audit (WCAG 2.2), and the VectorLab UX set (verbs, errors, labels, forms, keyboard).
- Checklists: [gschema/awesome-ux](https://www.context-awesome.com/list/gschema/awesome-ux), [UX Project Checklist](https://github.com/orepras/uxchecklist.github.io).
- Driver context: [Google — design for cars, visual principles](https://developers.google.com/cars/design/design-foundations/visual-principles?hl=en) (the 2-second glance and 76 dp targets), [Android for Cars design principles](https://docs.partner.android.com/drivingux/foundations/design-principles), [TomTom — designing experiences for drivers](https://developer.tomtom.com/tomtom-digital-cockpit/designers/design-guidance/designing-experiences-for-drivers), and [delivery-driver app patterns](https://vp0.com/blogs/delivery-driver-route-app-ui-template), a vendor article.

**App versions:** [versions/README.md](versions/README.md) lists the 13 ready-made situations (first-time driver, returning driver, on the road, sign-off, offline and more) and how to switch between them.
