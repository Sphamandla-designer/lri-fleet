# LRI Fleet Driver: driver build

`LRI Fleet Driver.html` (repo root) is the version drivers see:

- no App versions panel and no developer menu (tapping the version number does nothing)
- no phone frame: full screen on a phone; a 480 px column on a computer
- light theme

`LRI Fleet Driver (standalone).html` stays as the review copy, with the App versions panel and
the developer menu.

Check: `node docs/ux-audit/driver-build-check.cjs` (14 of 14 pass at 1400 px and 390 px, no
console errors).

## Before real drivers use it

The screens are finished, but nothing behind them is connected yet. The file makes no network
calls. Everything happens inside the driver's own browser:

| Part | Today | Needed for real use |
|---|---|---|
| Sign-in | The text-message code appears on screen; no SMS is sent. Only 4 sample drivers exist (LRI-12, LRI-13, LRI-22, LRI-30). | An LRI sign-in service that checks the real driver list and sends the code by SMS |
| Jobs | Sample jobs created in the browser | Jobs from LRI's dispatch system; claims checked by the server so two drivers can't take the same job |
| Updates (claim, start, arrival, sign-off, photos) | Kept in a queue on the phone and marked "sent" by a pretend server | An API that stores them, so the fleet desk can see deliveries and proof of delivery |
| Fleet desk and roadside numbers | Sample numbers, labelled as samples | LRI's real numbers |
| Emergency numbers (112, SAPS 10111, Ambulance 10177) | Real | — |
| Hosting | A file opened from disk | A secure (https) web address. Phones only allow GPS on secure pages. |
| GPS while the screen is off | Stops: browsers pause web pages in the background | A native app, or truck telematics (see Open questions in IMPLEMENTATION.md) |

Until the services above are connected, use this file to try the app with drivers (usability
testing), not for real jobs: a delivery recorded in it is saved only on that phone and nobody at LRI
sees it.

### Suggested order

1. Host the file on an https address LRI controls.
2. Build or connect the 3 services: sign-in with SMS, the job list and claim, and an updates
   endpoint. The app already keeps these behind `window.LRI` (`AuthService`, `JobStore`, `Sync`),
   so only that layer changes; the screens stay the same.
3. Replace the sample phone numbers.
4. Pilot with a few drivers on real jobs, with the fleet desk checking each record, before
   rolling out.
