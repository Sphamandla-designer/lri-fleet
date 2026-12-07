import { UserX } from 'lucide-react';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { AccountCard } from '@/components/layout/AccountCard';
import { PageHeader } from '@/components/layout/PageHeader';
import { PrototypeTools } from '@/components/prototype/PrototypeTools';
import { Card, CardHeader, EmptyState, SkeletonList, StatusChip } from '@/components/ui';
import { licenceCodeLabel } from '@/domain/labels';
import { expiryStatus } from '@/domain/compliance';
import { useNow } from '@/hooks/useNow';
import { formatDate } from '@/lib/format';
import { useDriverData } from './useDriverData';
import styles from './Driver.module.css';


function Expiry({ iso, now }: { iso: string | undefined; now: Date }) {
  if (!iso) return <dd>Not on record</dd>;
  const s = expiryStatus(iso, now);
  return (
    <dd className={styles.factWithChip}>
      {formatDate(iso)}
      <StatusChip tone={s.tone}>{s.label}</StatusChip>
    </dd>
  );
}

export function DriverProfileScreen() {
  const now = useNow();
  const state = useDriverData();

  return (
    <>
      <PageHeader title="Profile" />
      <div className={styles.stack}>
        <QueryBoundary
          state={state}
          errorTitle="Couldn’t load your profile"
          loading={
            <Card>
              <SkeletonList rows={3} rowHeight={40} label="Loading your profile" />
            </Card>
          }
          isEmpty={(v) => !v.me}
          empty={
            <Card>
              <EmptyState icon={<UserX size={22} />} title="Driver record not found" description="Ask your fleet manager to check your driver profile." />
            </Card>
          }
        >
          {(view) => {
            const me = view.me!;
            const vehicle = me.assignedVehicleId ? view.vehicleById.get(me.assignedVehicleId) : undefined;
            return (
              <>
                <Card as="section" aria-labelledby="licence-heading">
                  <CardHeader title="Licence and permits" titleId="licence-heading" />
                  <dl className={styles.facts}>
                    <dt>Licence</dt>
                    <dd>{licenceCodeLabel[me.licenceCode]}</dd>
                    <dt>Licence expiry</dt>
                    <Expiry iso={me.licenceExpiry} now={now} />
                    <dt>PrDP expiry</dt>
                    <Expiry iso={me.pdpExpiry} now={now} />
                    <dt>Phone</dt>
                    <dd>{me.phone}</dd>
                  </dl>
                </Card>
                {vehicle && (
                  <Card as="section" aria-labelledby="assigned-vehicle-heading">
                    <CardHeader title="Assigned vehicle" titleId="assigned-vehicle-heading" />
                    <dl className={styles.facts}>
                      <dt>Vehicle</dt>
                      <dd>
                        {vehicle.fleetNumber} · {vehicle.registration}
                      </dd>
                      <dt>Model</dt>
                      <dd>
                        {vehicle.make} {vehicle.model} ({vehicle.year})
                      </dd>
                      <dt>Licence disc</dt>
                      <Expiry iso={vehicle.licenceDiscExpiry} now={now} />
                    </dl>
                  </Card>
                )}
              </>
            );
          }}
        </QueryBoundary>

        <AccountCard />

        <PrototypeTools />
      </div>
    </>
  );
}
