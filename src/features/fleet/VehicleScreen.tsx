import { SearchX, Wrench } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { paths } from '@/app/paths';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, ButtonLink, Card, CardHeader, ChoiceGroup, Dialog, EmptyState, Notice, SkeletonList, StatusChip, TextArea } from '@/components/ui';
import { expiryStatus } from '@/domain/compliance';
import type { ManagedVehicleStatus } from '@/domain/fleet';
import { vehicleStatusMeta, vehicleTypeLabel } from '@/domain/labels';
import type { Vehicle } from '@/domain/types';
import { useNow } from '@/hooks/useNow';
import { formatDate, formatNumber } from '@/lib/format';
import { describeError } from '@/services/api/errors';
import { useSetVehicleStatus } from '@/services/queries';
import { flash } from '@/state/flash';
import { useSessionUser } from '@/state/useAuth';
import { Facts } from '../ops/components';
import { driverName, useOpsData, type OpsData } from '../ops/useOpsData';
import { TripHistoryList } from './TripHistoryList';
import styles from '../ops/Ops.module.css';

export function VehicleScreen() {
  const { vehicleId } = useParams();
  const state = useOpsData();
  const back = { to: paths.fleet, label: 'Fleet' };
  return (
    <QueryBoundary
      state={state}
      compact={false}
      loading={
        <>
          <PageHeader title="Vehicle" back={back} />
          <Card>
            <SkeletonList rows={4} rowHeight={56} label="Loading vehicle" />
          </Card>
        </>
      }
      isEmpty={(d) => !d.vehicleById.has(vehicleId ?? '')}
      empty={
        <>
          <PageHeader title="Vehicle not found" back={back} />
          <Card>
            <EmptyState icon={<SearchX size={22} />} title="This vehicle doesn’t exist" action={<ButtonLink to={paths.fleet}>Back to fleet</ButtonLink>} />
          </Card>
        </>
      }
    >
      {(d) => <VehicleDetail data={d} vehicle={d.vehicleById.get(vehicleId!)!} back={back} />}
    </QueryBoundary>
  );
}

const STATUS_CHOICES: { value: ManagedVehicleStatus; label: string }[] = [
  { value: 'available', label: 'Available' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'out_of_service', label: 'Out of service' },
];

function VehicleDetail({ data, vehicle: v, back }: { data: OpsData; vehicle: Vehicle; back: { to: string; label: string } }) {
  const now = useNow();
  const [open, setOpen] = useState(false);
  const meta = vehicleStatusMeta[v.status];
  const disc = expiryStatus(v.licenceDiscExpiry, now, data.compliance.discWarningDays);
  const serviceLeft = v.nextServiceDueKm - v.odometerKm;
  const trips = data.trips.filter((t) => t.vehicleId === v.id);
  const onTrip = trips.some((t) => ['loading', 'in_transit', 'delayed', 'delivering'].includes(t.status));
  const driver = v.assignedDriverId ? data.driverById.get(v.assignedDriverId) : undefined;

  return (
    <>
      <PageHeader
        title={v.fleetNumber}
        back={back}
        description={
          <span className={styles.inline}>
            <StatusChip tone={meta.tone}>{meta.label}</StatusChip>
            {v.registration} · {vehicleTypeLabel[v.type]}
          </span>
        }
        actions={
          <Button variant="secondary" icon={<Wrench size={18} aria-hidden="true" />} onClick={() => setOpen(true)} disabled={onTrip}>
            Change availability
          </Button>
        }
      />
      <div className={styles.twoCol}>
        <div className={styles.stack}>
          {onTrip && <Notice tone="info">On a trip. Availability changes once the trip is completed.</Notice>}
          {v.statusNote && v.status !== 'available' && (
            <Notice tone={v.status === 'out_of_service' ? 'critical' : 'warning'} title={meta.label}>
              {v.statusNote}
            </Notice>
          )}
          <Card as="section" aria-labelledby="vehicle-trips">
            <CardHeader title="Trip history" titleId="vehicle-trips" count={trips.length} />
            <TripHistoryList trips={trips} label="Vehicle trips" describe={(t) => driverName(t.driverId ? data.driverById.get(t.driverId) : undefined)} />
          </Card>
        </div>
        <div className={styles.stack}>
          <Card as="section" aria-labelledby="vehicle-details">
            <CardHeader title="Details" titleId="vehicle-details" />
            <Facts
              items={[
                ['Make and model', `${v.make} ${v.model} (${v.year})`],
                ['Payload capacity', v.payloadCapacityKg !== undefined ? `${formatNumber(v.payloadCapacityKg)} kg` : undefined, 'Not recorded — capacity can’t be checked'],
                ['Usual driver', driver ? <Link to={paths.driver(driver.id)}>{driverName(driver)}</Link> : undefined, 'None'],
                ['Odometer', `${formatNumber(v.odometerKm)} km`],
              ]}
            />
          </Card>
          <Card as="section" aria-labelledby="vehicle-compliance">
            <CardHeader title="Compliance and maintenance" titleId="vehicle-compliance" />
            <Facts
              items={[
                [
                  'Licence disc',
                  <span className={styles.inline}>
                    {formatDate(v.licenceDiscExpiry)} <StatusChip tone={disc.tone}>{disc.label}</StatusChip>
                  </span>,
                ],
                [
                  'Next service',
                  <span className={styles.inline}>
                    at {formatNumber(v.nextServiceDueKm)} km
                    <StatusChip tone={serviceLeft < 0 ? 'critical' : serviceLeft < 2000 ? 'warning' : 'success'}>
                      {serviceLeft < 0 ? `Overdue by ${formatNumber(-serviceLeft)} km` : `${formatNumber(serviceLeft)} km to go`}
                    </StatusChip>
                  </span>,
                ],
              ]}
            />
          </Card>
        </div>
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} title={`Availability of ${v.fleetNumber}`} description="Vehicles in maintenance or out of service can’t be dispatched.">
        <StatusForm vehicle={v} onDone={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

function StatusForm({ vehicle, onDone }: { vehicle: Vehicle; onDone: () => void }) {
  const user = useSessionUser();
  const mutation = useSetVehicleStatus(user);
  const [status, setStatus] = useState<ManagedVehicleStatus>(vehicle.status === 'on_trip' ? 'available' : vehicle.status);
  const [note, setNote] = useState(vehicle.statusNote ?? '');
  const [error, setError] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);
  return (
    <form
      noValidate
      className={styles.form}
      onSubmit={async (e) => {
        e.preventDefault();
        if (status !== 'available' && note.trim().length < 3) return setNoteError('Say why the vehicle is unavailable.');
        try {
          await mutation.mutateAsync({ id: vehicle.id, status, note });
          flash.show(`${vehicle.fleetNumber} is now ${vehicleStatusMeta[status].label.toLowerCase()}.`);
          onDone();
        } catch (err) {
          setError(describeError(err));
        }
      }}
    >
      {error && (
        <Notice tone="critical" role="alert" title="Not saved">
          {error}
        </Notice>
      )}
      <ChoiceGroup legend="Status" name="vehicle-status" options={STATUS_CHOICES} value={status} onChange={setStatus} columns={1} />
      {status !== 'available' && (
        <TextArea
          label="Reason *"
          hint="e.g. brake inspection, awaiting parts"
          maxLength={200}
          value={note}
          error={noteError ?? undefined}
          onChange={(e) => {
            setNote(e.target.value);
            setNoteError(null);
          }}
        />
      )}
      <div className={styles.actionBar} style={{ justifyContent: 'flex-end' }}>
        <Button variant="secondary" onClick={onDone} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button type="submit" loading={mutation.isPending}>
          Save
        </Button>
      </div>
    </form>
  );
}
