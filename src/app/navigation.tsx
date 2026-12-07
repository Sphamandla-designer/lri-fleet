import type { LucideIcon } from 'lucide-react';
import {
  Bell,
  Building2,
  ChartColumn,
  ClipboardList,
  Ellipsis,
  House,
  List,
  MapPin,
  PackageCheck,
  Route as RouteIcon,
  ScrollText,
  Settings,
  ShieldCheck,
  Truck,
  UserRound,
  Users,
} from 'lucide-react';

export interface NavItem {
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
  /** True when the section is a placeholder until its development stage. */
  planned?: boolean;
  description: string;
}

export const MANAGER_BASE = '/manager';

/** Primary manager navigation — bottom bar on mobile, side rail on desktop. */
export const managerPrimaryNav: NavItem[] = [
  { id: 'home', label: 'Home', path: MANAGER_BASE, icon: House, description: 'Operations overview' },
  { id: 'orders', label: 'Orders', path: `${MANAGER_BASE}/orders`, icon: ClipboardList, description: 'Transport orders and client requests' },
  { id: 'trips', label: 'Trips', path: `${MANAGER_BASE}/trips`, icon: RouteIcon, description: 'Trip planning and dispatch' },
  { id: 'tracking', label: 'Tracking', path: `${MANAGER_BASE}/tracking`, icon: MapPin, planned: true, description: 'Vehicle positions and route progress' },
  { id: 'fleet', label: 'Fleet', path: `${MANAGER_BASE}/fleet`, icon: Truck, description: 'Vehicles, availability and compliance' },
  { id: 'more', label: 'More', path: `${MANAGER_BASE}/more`, icon: Ellipsis, description: 'Drivers, clients, reports and settings' },
];

/** Sections listed under "More". */
export const managerMoreNav: NavItem[] = [
  { id: 'drivers', label: 'Drivers', path: `${MANAGER_BASE}/more/drivers`, icon: Users, description: 'Driver profiles, licences and availability' },
  { id: 'clients', label: 'Clients', path: `${MANAGER_BASE}/more/clients`, icon: Building2, description: 'Client organisations, contacts and order history' },
  { id: 'deliveries', label: 'Deliveries', path: `${MANAGER_BASE}/more/deliveries`, icon: PackageCheck, planned: true, description: 'Proof of delivery and delivery history' },
  { id: 'reports', label: 'Reports', path: `${MANAGER_BASE}/more/reports`, icon: ChartColumn, planned: true, description: 'Operational performance reporting' },
  { id: 'compliance', label: 'Compliance rules', path: `${MANAGER_BASE}/more/compliance`, icon: ShieldCheck, description: 'Licence and vehicle compatibility, expiry warnings' },
  { id: 'audit', label: 'Audit log', path: `${MANAGER_BASE}/more/audit`, icon: ScrollText, description: 'Who changed what, and when' },
  { id: 'notifications', label: 'Notifications', path: `${MANAGER_BASE}/more/notifications`, icon: Bell, description: 'Operational alerts' },
  { id: 'settings', label: 'Settings', path: `${MANAGER_BASE}/more/settings`, icon: Settings, planned: true, description: 'Account and organisation settings' },
];

export const findMoreItem = (id: string) => managerMoreNav.find((n) => n.id === id)!;
export const findPrimaryItem = (id: string) => managerPrimaryNav.find((n) => n.id === id)!;

export const DRIVER_BASE = '/driver';

/** Driver navigation — bottom bar at every width. */
export const driverNav: NavItem[] = [
  { id: 'today', label: 'Today', path: DRIVER_BASE, icon: House, description: 'Your current trip and next step' },
  { id: 'trips', label: 'My trips', path: `${DRIVER_BASE}/trips`, icon: List, description: 'Active, upcoming and completed trips' },
  { id: 'profile', label: 'Profile', path: `${DRIVER_BASE}/profile`, icon: UserRound, description: 'Licence, vehicle and account' },
];
