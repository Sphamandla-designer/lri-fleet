import { SearchX, Truck } from 'lucide-react';
import { useState } from 'react';
import { paths } from '@/app/paths';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, EmptyState, SkeletonList, StatusChip, TextField } from '@/components/ui';
import { expiryStatus } from '@/domain/compliance';
import { vehicleStatusMeta, vehicleTypeLabel } from '@/domain/labels';
import { VEHICLE_STATUS_ORDER } from '@/domain/selectors';
import type { VehicleStatus } from '@/domain/types';
import { useNow } from '@/hooks/useNow';
import { formatNumber } from '@/lib/format';
import { FilterTabs, RecordRow } from '../ops/components';
import { matches } from '../ops/formUtils';
import { driverName, useOpsData } from '../ops/useOpsData';
import styles from '../ops/Ops.module.css';

type Filter = 'all' | VehicleStatus;

export function FleetScreen() {
  const now = useNow();
  const state = useOpsData();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  return (
    <>
      <PageHeader title="Fleet" description="Vehicle register: availability, capacity and compliance." />
      <QueryBoundary
        state={state}
        compact={false}
        errorTitle="Couldn’t load the fleet"
        loading={
          <Card>
            <SkeletonList rows={6} rowHeight={64} label="Loading vehicles" />
          </Card>
        }
        isEmpty={(d) => d.vehicles.length === 0}
        empty={
          <Card>
            <EmptyState icon={<Truck size={22} />} title="No vehicles registered" description="Vehicles added to the register will appear here." />
          </Card>
        }
      >
        {(d) => {
          const shown = d.vehicles
            .filter((v) => filter === 'all' || v.status === filter)
            .filter((v) => matches(query, v.fleetNumber, v.registration, v.make, v.model, vehicleTypeLabel[v.type]))
            .sort((a, b) => a.fleetNumber.localeCompare(b.fleetNumber));
          return (
            <>
              <div className={styles.toolbar}>
                <TextField label="Search vehicles" type="search" placeholder="Fleet number, registration, make…" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
              <FilterTabs
                label="Filter by status"
                value={filter}
                onChange={setFilter}
                tabs={[
                  { value: 'all' as Filter, label: 'All', count: d.vehicles.length },
                  ...VEHICLE_STATUS_ORDER.map((s) => ({ value: s as Filter, label: vehicleStatusMeta[s].label, count: d.vehicles.filter((v) => v.status === s).length })),
                ]}
              />
              <Card padded={false}>
                {shown.length === 0 ? (
                  <EmptyState icon={<SearchX size={22} />} title="No matching vehicles" />
                ) : (
                  <ul className={styles.list} aria-label="Vehicles">
                    {shown.map((v) => {
                      const meta = vehicleStatusMeta[v.status];
                      const disc = expiryStatus(v.licenceDiscExpiry, now, d.compliance.discWarningDays);
                      const trip = d.trips.find((t) => t.vehicleId === v.id && ['loading', 'in_transit', 'delayed', 'delivering'].includes(t.status));
                      return (
                        <li key={v.id}>
                          <RecordRow
                            to={paths.vehicle(v.id)}
                            top={
                              <>
                                <span className={styles.rowTitle}>{v.fleetNumber}</span>
                                <StatusChip tone={meta.tone}>{meta.label}</StatusChip>
                                {disc.tone !== 'success' && <StatusChip tone={disc.tone}>{disc.tone === 'critical' ? 'Disc expired' : 'Disc due'}</StatusChip>}
                              </>
                            }
                            main={`${v.registration} · ${vehicleTypeLabel[v.type]} · ${v.make} ${v.model}`}
                            meta={[
                              v.payloadCapacityKg !== undefined ? `${formatNumber(v.payloadCapacityKg)} kg payload` : 'Payload not recorded',
                              v.assignedDriverId ? driverName(d.driverById.get(v.assignedDriverId)) : null,
                              trip ? `On ${trip.reference}` : v.statusNote,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          />
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            </>
          );
        }}
      </QueryBoundary>
    </>
  );
}
