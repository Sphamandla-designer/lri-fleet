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

To review loading, empty and error states, open **More → Prototype tools**.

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
    layout/       ManagerShell (top bar, bottom nav, side nav), PageHeader, placeholders
    data/         QueryBoundary — one loading / empty / error / content pattern
  domain/         shared types, status labels, pure selectors
  data/           fictional sample dataset (timestamps relative to "now")
  services/
    api/          FleetApi contract + mock implementation
    auth/         demo-only authentication
    tracking/     TrackingSource abstraction (currently "not connected")
    queries.ts    TanStack Query hooks and cache keys
  state/          auth session, query client, prototype settings
  features/       screens: auth, dashboard, alerts, manager, driver, system
  styles/         tokens.css, global.css
```

## Integration points

- **Backend:** implement `FleetApi` (`src/services/api/FleetApi.ts`) with an
  HTTP client and select it in `src/services/api/index.ts` (`VITE_DATA_SOURCE`).
  Screens use the hooks in `services/queries.ts` and do not change.
- **Authentication:** replace `services/auth/demoAuth.ts` with a real identity
  provider; `AuthProvider` and the role guards stay the same.
- **GPS:** implement `TrackingSource`. Every position carries
  `source: 'none' | 'simulated' | 'live'` so the UI can always label simulated
  data.
- **Shared records:** managers and drivers read the same `Trip`, `Vehicle`,
  `Driver` and `TransportOrder` records through the same query cache. Role
  views are derived with selectors, never stored as copies.
