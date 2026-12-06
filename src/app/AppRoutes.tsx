import { Route, Routes } from 'react-router';
import { ManagerShell } from '@/components/layout/ManagerShell';
import { SignInScreen } from '@/features/auth/SignInScreen';
import { WelcomeScreen } from '@/features/auth/WelcomeScreen';
import { DashboardScreen } from '@/features/dashboard/DashboardScreen';
import { DriverHome } from '@/features/driver/DriverHome';
import { MoreScreen } from '@/features/manager/MoreScreen';
import { NotificationsScreen } from '@/features/manager/NotificationsScreen';
import { PlannedSectionScreen } from '@/features/manager/PlannedSectionScreen';
import { NotFoundScreen } from '@/features/system/NotFoundScreen';
import { RedirectIfSignedIn, RequireRole, RootRedirect } from './guards';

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
        <Route path="orders" element={<PlannedSectionScreen key="orders" id="orders" />} />
        <Route path="trips" element={<PlannedSectionScreen key="trips" id="trips" />} />
        <Route path="tracking" element={<PlannedSectionScreen key="tracking" id="tracking" />} />
        <Route path="fleet" element={<PlannedSectionScreen key="fleet" id="fleet" />} />
        <Route path="more" element={<MoreScreen />} />
        <Route path="more/drivers" element={<PlannedSectionScreen key="drivers" id="drivers" />} />
        <Route path="more/clients" element={<PlannedSectionScreen key="clients" id="clients" />} />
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
            <DriverHome />
          </RequireRole>
        }
      />

      <Route path="*" element={<NotFoundScreen />} />
    </Routes>
  );
}
