# LRI Fleet Driver: app versions

The standalone app (`LRI Fleet Driver (standalone).html`) can be opened as different drivers at
different moments, so a reviewer can see every situation without playing through the whole flow.

## How to switch

- **On a computer:** open the file in a wide window. An **App versions** list appears beside the
  phone. Click any version.
- **On a phone or narrow window:** tap **Version 3.0.0** five times (on the Welcome or Profile
  screen). The developer menu opens with the same list at the top.

Picking a version replaces what the app has saved in that browser, then reloads. The theme you
chose (Light, Dark or Follow phone) is kept.

## The versions

| Group | Version | Who and where | Opens on |
|---|---|---|---|
| Getting started | First time on the app | Nobody has signed in on this phone. Activate with Driver ID **LRI-13**. | Welcome, with "How a job works" in 3 steps |
| Getting started | First day, just activated | Bongani (LRI-13), flatbed truck, no jobs done yet | Home, with the "New to LRI Fleet?" guide ("Got it" hides it for good) |
| Getting started | Returning driver, signed out | Sipho (LRI-12). His Driver ID is remembered on this phone. | "Welcome back, Sipho" with **Continue as Sipho**, which goes straight to the SMS code |
| Getting started | Account not active | Mandla (LRI-30), suspended | "Welcome back, Mandla". Continuing explains the account isn't active and offers the fleet desk. |
| Day to day | Signed in, looking for work | Sipho, with jobs and past deliveries | Home |
| Day to day | Quiet day, no jobs | Nothing on the shared list | Home, empty list |
| Day to day | No signal | Offline | Home, with the no-signal note. Claims wait for signal. |
| On a job | Job claimed, not started | TRP-1211 reserved 25 minutes ago | Home, with the current job card ("Start job") |
| On a job | On the road | About a quarter of the way to Mbombela, 70 minutes in | Driving screen |
| On a job | Arrived, needs sign-off | At the customer, 6 minutes ago | Sign-off form |
| On a job | Sign-off half done | Receiver name typed, not signed | Sign-off form with the draft restored |
| After a job | Just finished a delivery | TRP-1211 delivered and signed 20 minutes ago | Home, with it under "Recently finished" |
| After a job | Finished with no signal | Same delivery, 4 updates not sent yet | Home: "No signal. 4 updates are saved on this phone and will send when signal is back." |

## New behaviour for real drivers (not only for reviewers)

- **Returning drivers** don't retype their Driver ID. After signing out, the app says
  "Welcome back, *name*" and offers **Continue as *name*** or **Not *name*? Use another Driver ID**.
- **First-time visitors** see the 3 steps of a job (Claim, Drive, Sign off) on the Welcome screen.
- **New drivers** see a one-time "New to LRI Fleet?" guide on Home until they tap **Got it** or
  finish their first job.
- **Offline home** says how many updates are waiting to send.

## Checking it

`versions-test.cjs` opens every version from the side panel and checks that it lands on the right
screen. It also checks Continue as Sipho, "Got it", "Welcome back" after sign-out, and that the
list is in the developer menu on a phone (18 of 18 pass, no console errors). The screenshots in
this folder come from that run.

```bash
node docs/ux-audit/versions/versions-test.cjs
```
