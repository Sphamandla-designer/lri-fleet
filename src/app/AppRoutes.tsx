import { lazy } from 'react';
import { Route, Routes } from 'react-router';
import { ManagerShell } from '@/components/layout/ManagerShell';
import { SignInScreen } from '@/features/auth/SignInScreen';
import { WelcomeScreen } from '@/features/auth/WelcomeScreen';
import { DashboardScreen } from '@/features/dashboard/DashboardScreen';
import { DriverShell } from '@/components/layout/DriverShell';
import { DriverProfileScreen } from '@/features/driver/DriverProfileScreen';
import { DriverTodayScreen } from '@/features/driver/DriverTodayScreen';
import { DriverTripScreen } from '@/features/driver/DriverTripScreen';
import { DriverTripsScreen } from '@/features/driver/DriverTripsScreen';
import { MoreScreen } from '@/features/manager/MoreScreen';
import { NotificationsScreen } from '@/features/manager/NotificationsScreen';
import { PlannedSectionScreen } from '@/features/manager/PlannedSectionScreen';
import { NotFoundScreen } from '@/features/system/NotFoundScreen';
import { RedirectIfSignedIn, RequireRole, RootRedirect } from './guards';

/** Operations screens load on first use, keeping the driver app and sign-in light. */
const ClientFormScreen = lazy(() => import('@/features/clients/ClientFormScreen').then((m) => ({ default: m.ClientFormScreen })));
const ClientScreen = lazy(() => import('@/features/clients/ClientScreen').then((m) => ({ default: m.ClientScreen })));
const ClientsScreen = lazy(() => import('@/features/clients/ClientsScreen').then((m) => ({ default: m.ClientsScreen })));
const AuditLogScreen = lazy(() => import('@/features/admin/AuditLogScreen').then((m) => ({ default: m.AuditLogScreen })));
const ComplianceScreen = lazy(() => import('@/features/admin/ComplianceScreen').then((m) => ({ default: m.ComplianceScreen })));
const DriverRecordScreen = lazy(() => import('@/features/fleet/DriverRecordScreen').then((m) => ({ default: m.DriverRecordScreen })));
const DriversScreen = lazy(() => import('@/features/fleet/DriversScreen').then((m) => ({ default: m.DriversScreen })));
const FleetScreen = lazy(() => import('@/features/fleet/FleetScreen').then((m) => ({ default: m.FleetScreen })));
const VehicleScreen = lazy(() => import('@/features/fleet/VehicleScreen').then((m) => ({ default: m.VehicleScreen })));
const OrderFormScreen = lazy(() => import('@/features/orders/OrderFormScreen').then((m) => ({ default: m.OrderFormScreen })));
const OrderScreen = lazy(() => import('@/features/orders/OrderScreen').then((m) => ({ default: m.OrderScreen })));
const OrdersScreen = lazy(() => import('@/features/orders/OrdersScreen').then((m) => ({ default: m.OrdersScreen })));
const DispatchScreen = lazy(() => import('@/features/planning/DispatchScreen').then((m) => ({ default: m.DispatchScreen })));
const ManagerTripScreen = lazy(() => import('@/features/planning/ManagerTripScreen').then((m) => ({ default: m.ManagerTripScreen })));
const TripPlanScreen = lazy(() => import('@/features/planning/TripPlanScreen').then((m) => ({ default: m.TripPlanScreen })));
const TripsScreen = lazy(() => import('@/features/planning/TripsScreen').then((m) => ({ default: m.TripsScreen })));

export function AppRoutes() {
  return (
    <Routes>
      <Route index element={<RootRedirect />} />
      <Route
        path="welcome"
        element={
          <RedirectIfSignedIn>
            <WelcomeScreen />
          </RedirectIfSignedIn>
        }
      />
      <Route
        path="sign-in/:role"
        element={
          <RedirectIfSignedIn>
            <SignInScreen />
          </RedirectIfSignedIn>
        }
      />

      <Route
        path="manager"
        element={
          <RequireRole role="manager">
            <ManagerShell />
          </RequireRole>
        }
      >
        <Route index element={<DashboardScreen />} />
        <Route path="orders" element={<OrdersScreen />} />
        <Route path="orders/new" element={<OrderFormScreen key="new" />} />
        <Route path="orders/:orderId" element={<OrderScreen />} />
        <Route path="orders/:orderId/edit" element={<OrderFormScreen />} />
        <Route path="trips" element={<TripsScreen />} />
        <Route path="trips/new" element={<TripPlanScreen key="new" />} />
        <Route path="trips/:tripId" element={<ManagerTripScreen />} />
        <Route path="trips/:tripId/edit" element={<TripPlanScreen />} />
        <Route path="trips/:tripId/dispatch" element={<DispatchScreen />} />
        <Route path="tracking" element={<PlannedSectionScreen key="tracking" id="tracking" />} />
        <Route path="fleet" element={<FleetScreen />} />
        <Route path="fleet/:vehicleId" element={<VehicleScreen />} />
        <Route path="more" element={<MoreScreen />} />
        <Route path="more/drivers" element={<DriversScreen />} />
        <Route path="more/drivers/:driverId" element={<DriverRecordScreen />} />
        <Route path="more/compliance" element={<ComplianceScreen />} />
        <Route path="more/audit" element={<AuditLogScreen />} />
        <Route path="more/clients" element={<ClientsScreen />} />
        <Route path="more/clients/new" element={<ClientFormScreen key="new" />} />
        <Route path="more/clients/:clientId" element={<ClientScreen />} />
        <Route path="more/clients/:clientId/edit" element={<ClientFormScreen />} />
        <Route path="more/deliveries" element={<PlannedSectionScreen key="deliveries" id="deliveries" />} />
        <Route path="more/reports" element={<PlannedSectionScreen key="reports" id="reports" />} />
        <Route path="more/notifications" element={<NotificationsScreen />} />
        <Route path="more/settings" element={<PlannedSectionScreen key="settings" id="settings" />} />
        <Route path="*" element={<NotFoundScreen homePath="/manager" />} />
      </Route>

      <Route
        path="driver"
        element={
          <RequireRole role="driver">
            <DriverShell />
          </RequireRole>
        }
      >
        <Route index element={<DriverTodayScreen />} />
        <Route path="trips" element={<DriverTripsScreen />} />
        <Route path="trips/:tripId" element={<DriverTripScreen />} />
        <Route path="profile" element={<DriverProfileScreen />} />
        <Route path="*" element={<NotFoundScreen homePath="/driver" />} />
      </Route>

      <Route path="*" element={<NotFoundScreen />} />
    </Routes>
  );
}
