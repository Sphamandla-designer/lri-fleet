import { findMoreItem, findPrimaryItem, MANAGER_BASE, type NavItem } from '@/app/navigation';

export interface PlannedSection {
  item: NavItem;
  plannedScope: string[];
  back?: { to: string; label: string };
}

const backToMore = { to: `${MANAGER_BASE}/more`, label: 'More' };

/** Scope notes for sections that are placeholders in Stage 1. */
export const PLANNED_SECTIONS = {
  orders: {
    item: findPrimaryItem('orders'),
    plannedScope: [
      'Create and edit transport orders with validation',
      'Filter by status, client and priority',
      'Order detail: cargo, weight, pickup and drop-off',
      'Turn pending orders into dispatched trips',
    ],
  },
  trips: {
    item: findPrimaryItem('trips'),
    plannedScope: [
      'Dispatch: assign a vehicle and driver to one or more orders',
      'Trip detail with status history and timeline',
      'Delay reporting and revised ETAs',
      'One trip record shared with the driver app',
    ],
  },
  tracking: {
    item: findPrimaryItem('tracking'),
    plannedScope: [
      'Map of vehicle positions and active routes',
      'Simulated GPS feed for demonstration, always labelled as simulated',
      'Adapter for LRI’s existing GPS provider once the provider and API are confirmed',
      'Position freshness and signal-loss indicators',
    ],
  },
  fleet: {
    item: findPrimaryItem('fleet'),
    plannedScope: [
      'Vehicle register and vehicle detail',
      'Availability and status changes',
      'Service intervals and licence-disc compliance',
      'Driver assignment history',
    ],
  },
  drivers: {
    item: findMoreItem('drivers'),
    back: backToMore,
    plannedScope: ['Driver profiles and contact details', 'Licence and PrDP expiry tracking', 'Availability and current assignment'],
  },
  clients: {
    item: findMoreItem('clients'),
    back: backToMore,
    plannedScope: ['Client accounts and contacts', 'Order history per client', 'Frequent pickup and drop-off locations'],
  },
  deliveries: {
    item: findMoreItem('deliveries'),
    back: backToMore,
    plannedScope: ['Proof of delivery captured in the driver app', 'Delivery history and exceptions', 'Signed delivery documents'],
  },
  reports: {
    item: findMoreItem('reports'),
    back: backToMore,
    plannedScope: ['Fleet utilisation', 'On-time delivery performance', 'Order volumes by client', 'Export for finance and operations'],
  },
  settings: {
    item: findMoreItem('settings'),
    back: backToMore,
    plannedScope: [
      'Profile and notification preferences',
      'Organisation details',
      'User and role management (requires a production identity provider)',
    ],
  },
} satisfies Record<string, PlannedSection>;

export type PlannedSectionId = keyof typeof PLANNED_SECTIONS;
