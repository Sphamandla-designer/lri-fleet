import { SearchX, Users } from 'lucide-react';
import { useState } from 'react';
import { MANAGER_BASE } from '@/app/navigation';
import { paths } from '@/app/paths';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, EmptyState, SkeletonList, StatusChip, TextField } from '@/components/ui';
import { expiryStatus } from '@/domain/compliance';
import { driverStatusMeta, licenceCodeLabel } from '@/domain/labels';
import type { DriverStatus } from '@/domain/types';
import { useNow } from '@/hooks/useNow';
import { FilterTabs, RecordRow } from '../ops/components';
import { matches } from '../ops/formUtils';
import { driverName, useOpsData } from '../ops/useOpsData';
import styles from '../ops/Ops.module.css';

type Filter = 'all' | DriverStatus;
const STATUSES: DriverStatus[] = ['available', 'on_trip', 'off_duty', 'on_leave'];

export function DriversScreen() {
  const now = useNow();
  const state = useOpsData();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  return (
    <>
      <PageHeader title="Drivers" back={{ to: `${MANAGER_BASE}/more`, label: 'More' }} description="Driver register: licences, permits and availability." />
      <QueryBoundary
        state={state}
        compact={false}
        errorTitle="Couldn’t load drivers"
        loading={
          <Card>
            <SkeletonList rows={6} rowHeight={64} label="Loading drivers" />
          </Card>
        }
        isEmpty={(d) => d.drivers.length === 0}
        empty={
          <Card>
            <EmptyState icon={<Users size={22} />} title="No drivers registered" />
          </Card>
        }
      >
        {(d) => {
          const shown = d.drivers
            .filter((x) => filter === 'all' || x.status === filter)
            .filter((x) => matches(query, driverName(x), x.phone, x.licenceCode))
            .sort((a, b) => a.lastName.localeCompare(b.lastName));
          return (
            <>
              <div className={styles.toolbar}>
                <TextField label="Search drivers" type="search" placeholder="Name, phone, licence…" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
              <FilterTabs
                label="Filter by availability"
                value={filter}
                onChange={setFilter}
                tabs={[
                  { value: 'all' as Filter, label: 'All', count: d.drivers.length },
                  ...STATUSES.map((s) => ({ value: s as Filter, label: driverStatusMeta[s].label, count: d.drivers.filter((x) => x.status === s).length })),
                ]}
              />
              <Card padded={false}>
                {shown.length === 0 ? (
                  <EmptyState icon={<SearchX size={22} />} title="No matching drivers" />
                ) : (
                  <ul className={styles.list} aria-label="Drivers">
                    {shown.map((x) => {
                      const meta = driverStatusMeta[x.status];
                      const licence = expiryStatus(x.licenceExpiry, now, d.compliance.documentWarningDays);
                      const pdp = x.pdpExpiry ? expiryStatus(x.pdpExpiry, now, d.compliance.documentWarningDays) : undefined;
                      const vehicle = x.assignedVehicleId ? d.vehicleById.get(x.assignedVehicleId) : undefined;
                      return (
                        <li key={x.id}>
                          <RecordRow
                            to={paths.driver(x.id)}
                            top={
                              <>
                                <span className={styles.rowTitle}>{driverName(x)}</span>
                                <StatusChip tone={meta.tone}>{meta.label}</StatusChip>
                                {licence.tone !== 'success' && <StatusChip tone={licence.tone}>Licence {licence.tone === 'critical' ? 'expired' : 'due'}</StatusChip>}
                                {pdp && pdp.tone !== 'success' && <StatusChip tone={pdp.tone}>PrDP {pdp.tone === 'critical' ? 'expired' : 'due'}</StatusChip>}
                              </>
                            }
                            main={`${licenceCodeLabel[x.licenceCode]} · PrDP ${x.pdpExpiry ? 'on record' : 'not on record'}`}
                            meta={`${x.phone}${vehicle ? ` · usual vehicle ${vehicle.fleetNumber}` : ''}`}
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
