import { findMoreItem, findPrimaryItem, MANAGER_BASE, type NavItem } from '@/app/navigation';

export interface PlannedSection {
  item: NavItem;
  plannedScope: string[];
  back?: { to: string; label: string };
}

const backToMore = { to: `${MANAGER_BASE}/more`, label: 'More' };

/** Scope notes for sections that are still placeholders. */
export const PLANNED_SECTIONS = {
  tracking: {
    item: findPrimaryItem('tracking'),
    plannedScope: [
      'Map of vehicle positions and active routes',
      'Simulated GPS feed for demonstration, always labelled as simulated',
      'Adapter for LRI’s existing GPS provider once the provider and API are confirmed',
      'Position freshness and signal-loss indicators',
    ],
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
