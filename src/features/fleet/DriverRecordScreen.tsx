import { IdCard, Pencil, SearchX } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { paths } from '@/app/paths';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, ButtonLink, Card, CardHeader, ChoiceGroup, Dialog, EmptyState, Notice, Select, SkeletonList, StatusChip, TextField } from '@/components/ui';
import { expiryStatus } from '@/domain/compliance';
import { canEditDriverCompliance, PRDP_CATEGORY_LABEL } from '@/domain/fleet';
import { validateDriverUpdate, type DriverUpdateInput, type ManagedDriverStatus } from '@/domain/fleet';
import { DriverLicenceForm } from './DriverLicenceForm';
import { HistoryList } from '../ops/HistoryList';
import { driverStatusMeta, licenceCodeLabel } from '@/domain/labels';
import type { Driver } from '@/domain/types';
import { useNow } from '@/hooks/useNow';
import { formatDate } from '@/lib/format';
import { describeError, fieldErrorsOf } from '@/services/api/errors';
import { useUpdateDriver } from '@/services/queries';
import { flash } from '@/state/flash';
import { useSessionUser } from '@/state/useAuth';
import { Facts } from '../ops/components';
import { driverName, useOpsData, type OpsData } from '../ops/useOpsData';
import { TripHistoryList } from './TripHistoryList';
import styles from '../ops/Ops.module.css';

export function DriverRecordScreen() {
  const { driverId } = useParams();
  const state = useOpsData();
  const back = { to: paths.drivers, label: 'Drivers' };
  return (
    <QueryBoundary
      state={state}
      compact={false}
      loading={
        <>
          <PageHeader title="Driver" back={back} />
          <Card>
            <SkeletonList rows={4} rowHeight={56} label="Loading driver" />
          </Card>
        </>
      }
      isEmpty={(d) => !d.driverById.has(driverId ?? '')}
      empty={
        <>
          <PageHeader title="Driver not found" back={back} />
          <Card>
            <EmptyState icon={<SearchX size={22} />} title="This driver doesn’t exist" action={<ButtonLink to={paths.drivers}>Back to drivers</ButtonLink>} />
          </Card>
        </>
      }
    >
      {(d) => <DriverDetail data={d} driver={d.driverById.get(driverId!)!} back={back} />}
    </QueryBoundary>
  );
}

function Expiry({ iso, now, warnDays }: { iso?: string; now: Date; warnDays: number }) {
  if (!iso) return undefined;
  const s = expiryStatus(iso, now, warnDays);
  return (
    <span className={styles.inline}>
      {formatDate(iso)} <StatusChip tone={s.tone}>{s.label}</StatusChip>
    </span>
  );
}

function DriverDetail({ data, driver: x, back }: { data: OpsData; driver: Driver; back: { to: string; label: string } }) {
  const now = useNow();
  const user = useSessionUser();
  const [open, setOpen] = useState(false);
  const [licenceOpen, setLicenceOpen] = useState(false);
  const warnDays = data.compliance.documentWarningDays;
  const meta = driverStatusMeta[x.status];
  const trips = data.trips.filter((t) => t.driverId === x.id);
  const vehicle = x.assignedVehicleId ? data.vehicleById.get(x.assignedVehicleId) : undefined;
  const pdpNeeded = vehicle ? data.compliance.prdpRequired[vehicle.type] : true;
  return (
    <>
      <PageHeader
        title={driverName(x)}
        back={back}
        description={
          <span className={styles.inline}>
            <StatusChip tone={meta.tone}>{meta.label}</StatusChip>
            {licenceCodeLabel[x.licenceCode]}
          </span>
        }
        actions={
          <Button variant="secondary" icon={<Pencil size={18} aria-hidden="true" />} onClick={() => setOpen(true)}>
            Edit
          </Button>
        }
      />
      <div className={styles.twoCol}>
        <div className={styles.stack}>
          {!x.pdpExpiry && pdpNeeded && (
            <Notice tone="warning" title="No PrDP on record">
              Under the current compliance rules, this driver can only be dispatched on vehicle types that don’t require a PrDP.
            </Notice>
          )}
          <Card as="section" aria-labelledby="driver-trips">
            <CardHeader title="Assignment history" titleId="driver-trips" count={trips.length} />
            <TripHistoryList
              trips={trips}
              label="Driver trips"
              describe={(t) => (t.vehicleId ? data.vehicleById.get(t.vehicleId)?.fleetNumber ?? '' : 'No vehicle')}
            />
          </Card>
        </div>
        <div className={styles.stack}>
          <Card as="section" aria-labelledby="driver-contact">
            <CardHeader title="Contact" titleId="driver-contact" />
            <Facts
              items={[
                ['Phone', <a href={`tel:${x.phone.replace(/\s/g, '')}`}>{x.phone}</a>],
                ['Email', x.email],
                ['Usual vehicle', vehicle ? <Link to={paths.vehicle(vehicle.id)}>{`${vehicle.fleetNumber} · ${vehicle.registration}`}</Link> : undefined, 'None'],
              ]}
            />
          </Card>
          <Card as="section" aria-labelledby="driver-licence">
            <CardHeader title="Licence and permits" titleId="driver-licence" />
            <Facts
              items={[
                ['Licence code', licenceCodeLabel[x.licenceCode]],
                ['Licence number', x.licenceNumber],
                ['Licence expiry', <Expiry iso={x.licenceExpiry} now={now} warnDays={warnDays} />],
                ['PrDP', x.pdpExpiry ? (x.pdpCategories?.length ? x.pdpCategories.map((c) => PRDP_CATEGORY_LABEL[c]).join(', ') : 'Held') : undefined, 'Not on record'],
                ['PrDP number', x.pdpExpiry ? x.pdpNumber : undefined, x.pdpExpiry ? 'Not recorded' : '—'],
                ['PrDP expiry', x.pdpExpiry ? <Expiry iso={x.pdpExpiry} now={now} warnDays={warnDays} /> : undefined, '—'],
              ]}
            />
            {canEditDriverCompliance(user) && (
              <div style={{ marginTop: 12 }}>
                <Button variant="secondary" icon={<IdCard size={18} aria-hidden="true" />} onClick={() => setLicenceOpen(true)}>
                  Edit licence and PrDP
                </Button>
              </div>
            )}
          </Card>
          <Card as="section" aria-labelledby="driver-changes">
            <CardHeader title="Licence change history" titleId="driver-changes" count={x.changeHistory?.length ?? 0} />
            {x.changeHistory?.length ? (
              <HistoryList
                label="Licence change history"
                items={[...x.changeHistory].reverse().map((h, i) => ({
                  key: `${h.at}-${i}`,
                  title: h.changes.map((c) => c.label).join(', '),
                  at: h.at,
                  by: `${h.by.name} (${h.by.role})`,
                  note: h.note,
                  changes: h.changes,
                }))}
              />
            ) : (
              <p className={styles.muted}>No changes recorded in this prototype yet.</p>
            )}
          </Card>
        </div>
      </div>
      <Dialog open={licenceOpen} onClose={() => setLicenceOpen(false)} title={`Licence and PrDP — ${driverName(x)}`}>
        {licenceOpen && <DriverLicenceForm driver={x} onDone={() => setLicenceOpen(false)} />}
      </Dialog>
      <Dialog open={open} onClose={() => setOpen(false)} title={`Edit ${driverName(x)}`}>
        <DriverForm data={data} driver={x} onDone={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

const STATUS_CHOICES: { value: ManagedDriverStatus; label: string }[] = [
  { value: 'available', label: 'Available' },
  { value: 'off_duty', label: 'Off duty' },
  { value: 'on_leave', label: 'On leave' },
];

function DriverForm({ data, driver, onDone }: { data: OpsData; driver: Driver; onDone: () => void }) {
  const user = useSessionUser();
  const mutation = useUpdateDriver(user);
  const onTrip = driver.status === 'on_trip';
  const [form, setForm] = useState<DriverUpdateInput>({
    phone: driver.phone,
    email: driver.email ?? '',
    status: onTrip ? 'available' : (driver.status as ManagedDriverStatus),
    assignedVehicleId: driver.assignedVehicleId ?? '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const vehicleOptions = data.vehicles
    .slice()
    .sort((a, b) => a.fleetNumber.localeCompare(b.fleetNumber))
    .map((v) => {
      const other = v.assignedDriverId && v.assignedDriverId !== driver.id ? data.driverById.get(v.assignedDriverId) : undefined;
      return { value: v.id, label: `${v.fleetNumber} · ${v.registration}${other ? ` (now ${driverName(other)})` : ''}` };
    });
  return (
    <form
      noValidate
      className={styles.form}
      onSubmit={async (e) => {
        e.preventDefault();
        const found = validateDriverUpdate(form);
        setErrors(found);
        if (Object.keys(found).length) return;
        try {
          await mutation.mutateAsync({ id: driver.id, input: form });
          flash.show(`${driverName(driver)} updated.`);
          onDone();
        } catch (err) {
          setErrors(fieldErrorsOf(err));
          setError(describeError(err));
        }
      }}
    >
      {error && (
        <Notice tone="critical" role="alert" title="Not saved">
          {error}
        </Notice>
      )}
      <TextField label="Phone *" type="tel" value={form.phone} error={errors.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
      <TextField label="Email" type="email" value={form.email} error={errors.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      {onTrip ? (
        <Notice tone="info">On a trip — availability is set automatically until the trip ends.</Notice>
      ) : (
        <ChoiceGroup legend="Availability" name="driver-status" options={STATUS_CHOICES} value={form.status} onChange={(status) => setForm({ ...form, status })} columns={3} />
      )}
      <Select
        label="Usual vehicle"
        hint="Suggested first when dispatching. Choosing a vehicle that already has a usual driver moves it to this driver."
        placeholder="None"
        options={vehicleOptions}
        value={form.assignedVehicleId}
        error={errors.assignedVehicleId}
        onChange={(e) => setForm({ ...form, assignedVehicleId: e.target.value })}
      />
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
