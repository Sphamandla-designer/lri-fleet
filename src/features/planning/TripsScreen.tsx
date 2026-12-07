import { Plus, Route as RouteIcon, SearchX } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { paths } from '@/app/paths';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { PageHeader } from '@/components/layout/PageHeader';
import { ButtonLink, Card, EmptyState, SkeletonList, StatusChip, TextField } from '@/components/ui';
import { tripStatusMeta } from '@/domain/labels';
import { stopCounts } from '@/domain/tripWorkflow';
import type { Trip, TripStatus } from '@/domain/types';
import { useNow } from '@/hooks/useNow';
import { formatClock } from '@/lib/format';
import { FilterTabs, RecordRow } from '../ops/components';
import { matches } from '../ops/formUtils';
import { driverName, useOpsData } from '../ops/useOpsData';
import styles from '../ops/Ops.module.css';

type Filter = 'to_dispatch' | 'assigned' | 'under_way' | 'completed' | 'cancelled' | 'all';
const GROUPS: Record<Exclude<Filter, 'all'>, TripStatus[]> = {
  to_dispatch: ['planned'],
  assigned: ['dispatched', 'accepted'],
  under_way: ['loading', 'in_transit', 'delayed', 'delivering'],
  completed: ['completed'],
  cancelled: ['cancelled'],
};
const LABEL: Record<Filter, string> = {
  to_dispatch: 'To dispatch',
  assigned: 'Dispatched',
  under_way: 'Under way',
  completed: 'Completed',
  cancelled: 'Cancelled',
  all: 'All',
};
const FILTERS = Object.keys(LABEL) as Filter[];
const inFilter = (f: Filter, t: Trip) => f === 'all' || GROUPS[f].includes(t.status);

export function TripsScreen() {
  const now = useNow();
  const state = useOpsData();
  const [params, setParams] = useSearchParams();
  const filter = (FILTERS as string[]).includes(params.get('status') ?? '') ? (params.get('status') as Filter) : 'to_dispatch';
  const [query, setQuery] = useState('');

  return (
    <>
      <PageHeader
        title="Trips"
        description="Plan trips from confirmed orders, then dispatch them to a driver and vehicle."
        actions={
          <ButtonLink to={paths.tripNew()} icon={<Plus size={18} aria-hidden="true" />}>
            Plan trip
          </ButtonLink>
        }
      />
      <QueryBoundary
        state={state}
        compact={false}
        errorTitle="Couldn’t load trips"
        loading={
          <Card>
            <SkeletonList rows={5} rowHeight={64} label="Loading trips" />
          </Card>
        }
        isEmpty={(d) => d.trips.length === 0}
        empty={
          <Card>
            <EmptyState icon={<RouteIcon size={22} />} title="No trips yet" description="Plan a trip from a confirmed order." action={<ButtonLink to={paths.tripNew()}>Plan trip</ButtonLink>} />
          </Card>
        }
      >
        {(d) => {
          const shown = d.trips
            .filter((t) => inFilter(filter, t))
            .filter((t) => {
              const refs = t.stops.map((s) => d.orderById.get(s.orderId)?.reference);
              const driver = t.driverId ? driverName(d.driverById.get(t.driverId)) : undefined;
              return matches(query, t.reference, t.origin.city, ...t.stops.map((s) => s.place.city), ...refs, driver, t.vehicleId ? d.vehicleById.get(t.vehicleId)?.fleetNumber : undefined);
            })
            .sort((a, b) =>
              filter === 'completed' || filter === 'cancelled' || filter === 'all'
                ? Date.parse(b.plannedDepartureAt) - Date.parse(a.plannedDepartureAt)
                : Date.parse(a.plannedDepartureAt) - Date.parse(b.plannedDepartureAt),
            );
          return (
            <>
              <div className={styles.toolbar}>
                <TextField label="Search trips" type="search" placeholder="Reference, order, city, driver…" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
              <FilterTabs
                label="Filter trips"
                value={filter}
                onChange={(f) => setParams(f === 'to_dispatch' ? {} : { status: f }, { replace: true })}
                tabs={FILTERS.map((f) => ({ value: f, label: LABEL[f], count: d.trips.filter((t) => inFilter(f, t)).length }))}
              />
              <Card padded={false}>
                {shown.length === 0 ? (
                  <EmptyState icon={<SearchX size={22} />} title="No trips here" description={filter === 'to_dispatch' ? 'Every planned trip has been dispatched.' : 'Try another filter or search.'} />
                ) : (
                  <ul className={styles.list} aria-label="Trips">
                    {shown.map((t) => {
                      const meta = tripStatusMeta[t.status];
                      const { total, done } = stopCounts(t);
                      const vehicle = t.vehicleId ? d.vehicleById.get(t.vehicleId) : undefined;
                      const refs = [...new Set(t.stops.map((s) => d.orderById.get(s.orderId)?.reference))].join(', ');
                      return (
                        <li key={t.id}>
                          <RecordRow
                            to={paths.trip(t.id)}
                            top={
                              <>
                                <span className={styles.rowTitle}>{t.reference}</span>
                                <StatusChip tone={meta.tone}>{meta.label}</StatusChip>
                                {t.replanRequired && <StatusChip tone="critical">Re-plan required</StatusChip>}
                                {t.status === 'planned' && <StatusChip tone="warning">Needs vehicle & driver</StatusChip>}
                              </>
                            }
                            main={`${t.origin.city} → ${t.stops.at(-1)?.place.city}${total > 1 ? ` · ${total} stops` : ''}`}
                            meta={[
                              refs,
                              t.status === 'planned' ? `Departs ${formatClock(t.plannedDepartureAt, now)}` : `${driverName(t.driverId ? d.driverById.get(t.driverId) : undefined)} · ${vehicle?.fleetNumber ?? '—'}`,
                              ['loading', 'in_transit', 'delayed', 'delivering'].includes(t.status) ? `${done}/${total} delivered · ETA ${formatClock(t.estimatedArrivalAt, now)}` : null,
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
