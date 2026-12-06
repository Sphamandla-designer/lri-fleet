# LRI Fleet — prototype

Mobile-first fleet logistics app for Lash Ramush Investment (LRI). It connects
fleet managers and drivers through shared operational records.

> **Prototype.** All companies, people, vehicles and figures are fictional
> sample data. Sign-in is demo-only and **not secure**. GPS tracking is **not
> connected**.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit + integration tests (Vitest)
npm run build      # typecheck + production build
npm run lint
```

Demo accounts (also shown on the sign-in screen):

| Role          | Email                   | Password   |
| ------------- | ----------------------- | ---------- |
| Fleet Manager | manager@demo.lri.test   | demo1234   |
| Driver        | driver@demo.lri.test    | demo1234   |

## Deploying to GitHub Pages

`.github/workflows/deploy-pages.yml` builds the app for the `/<repo>/` sub-path
(`VITE_BASE_PATH`) and deploys it. In the repository's **Settings → Pages**, set
**Source** to **GitHub Actions**. `404.html` is a copy of `index.html` so deep links work.

To review loading, empty and error states, open **More → Prototype tools**
(manager) or **Profile → Prototype tools** (driver).

### Seeing manager and driver connected

Demo data is saved in the browser (`localStorage`) and shared between tabs,
standing in for a real server:

1. Tab 1: sign in as **Fleet Manager**.
2. Tab 2: sign in as **Driver** (the demo driver is Sipho Ndlovu, trip TRP-1187).
3. In tab 2, report a delay or move the trip forward. Tab 1 updates without a
   reload: a new alert, the trip status, the activity feed and vehicle availability.

**Reset demo data** in Prototype tools restores the original sample data.

## Driver workflow

`planned → loading → in transit ⇄ delayed → delivering → completed`

| Driver action        | Effect on shared records                                              |
| -------------------- | --------------------------------------------------------------------- |
| Start loading        | Trip loading; vehicle and driver on trip; orders in progress          |
| Depart               | Trip in transit; departure time recorded                              |
| Update progress      | Driver-estimated progress (25 / 50 / 75 %) — not GPS                  |
| Report delay         | Trip delayed; ETA moved; manager alert (critical if past the deadline) |
| Delay cleared        | Back to in transit (or loading if not yet departed)                   |
| Arrived              | Trip delivering; arrival time recorded                                |
| Complete delivery    | Receiver name recorded; orders delivered; vehicle and driver available |

Rules live in `src/domain/tripWorkflow.ts` (pure, unit-tested). The data
service applies them and rejects a step from anyone but the assigned driver,
or a step that no longer fits the trip's status. A future backend should enforce
the same rules.

## Stack

| Concern        | Choice                                   |
| -------------- | ---------------------------------------- |
| Build / dev    | Vite, TypeScript (strict)                |
| UI             | React 19, CSS Modules + CSS-variable design tokens |
| Routing        | React Router (role-guarded route trees)  |
| Server state   | TanStack Query over a `FleetApi` interface |
| Icons / font   | lucide-react, self-hosted Inter Variable |
| Tests          | Vitest, Testing Library, jsdom           |

No backend, database or GPS provider has been selected.

## Structure

```
src/
  app/            routes, providers, role guards, navigation config
  components/
    ui/           design-system components (Button, Card, StatusChip, KpiTile, TextField…)
    layout/       AppShell (shared by roles), ManagerShell, DriverShell, PageHeader, placeholders
    prototype/    review-only tools (scenario, latency, reset demo data)
    data/         QueryBoundary — one loading / empty / error / content pattern
  domain/         shared types, labels, selectors, trip workflow rules, compliance
  data/           fictional sample dataset (timestamps relative to "now")
  services/
    api/          FleetApi contract + mock implementation
    auth/         demo-only authentication
    tracking/     TrackingSource abstraction (currently "not connected")
    queries.ts    TanStack Query hooks and cache keys
  state/          auth session, query client, prototype settings
  features/       screens: auth, dashboard, alerts, manager, driver, trips (shared), system
  styles/         tokens.css, global.css
```

## Integration points

- **Backend:** implement `FleetApi` (`src/services/api/FleetApi.ts`) with an
  HTTP client and select it in `src/services/api/index.ts` (`VITE_DATA_SOURCE`).
  Screens use the hooks in `services/queries.ts` and do not change.
  `FleetApi.subscribe` is the push channel (cross-tab today; WebSocket or
  server-sent events later) that refreshes every open view.
- **Authentication:** replace `services/auth/demoAuth.ts` with a real identity
  provider; `AuthProvider` and the role guards stay the same.
- **GPS:** implement `TrackingSource`. Every position carries
  `source: 'none' | 'simulated' | 'live'` so the UI can always label simulated
  data.
- **Shared records:** managers and drivers read the same `Trip`, `Vehicle`,
  `Driver` and `TransportOrder` records through the same query cache. Role
  views are derived with selectors, never stored as copies.
