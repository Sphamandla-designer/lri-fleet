import { SearchX } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { paths } from '@/app/paths';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, ButtonLink, Card, CardHeader, Checkbox, EmptyState, Notice, SkeletonList, StatusChip } from '@/components/ui';
import { checkAssignment, tripBlockers } from '@/domain/dispatch';
import { driverEligibility, vehicleEligibility, type Eligibility } from '@/domain/eligibility';
import { driverStatusMeta, licenceCodeLabel, vehicleStatusMeta, vehicleTypeLabel } from '@/domain/labels';
import type { Trip } from '@/domain/types';
import { cx } from '@/lib/cx';
import { formatDateTime, formatNumber } from '@/lib/format';
import { describeError } from '@/services/api/errors';
import { useDispatchTrip } from '@/services/queries';
import { flash } from '@/state/flash';
import { useSessionUser } from '@/state/useAuth';
import { Facts } from '../ops/components';
import { driverName, useOpsData, type OpsData } from '../ops/useOpsData';
import { TripStops } from '../trips/TripStops';
import styles from '../ops/Ops.module.css';

const STEPS = ['Vehicle', 'Driver', 'Review'] as const;

/** Eligible first, then those with warnings, then blocked. */
const rank = (e: Eligibility) => (e.eligible ? (e.warnings.length ? 1 : 0) : 2);

export function DispatchScreen() {
  const { tripId } = useParams();
  const state = useOpsData();
  const back = { to: tripId ? paths.trip(tripId) : paths.trips, label: 'Trip' };
  return (
    <>
      <QueryBoundary
        state={state}
        compact={false}
        loading={
          <>
            <PageHeader title="Dispatch trip" back={back} />
            <Card>
              <SkeletonList rows={5} rowHeight={64} label="Loading" />
            </Card>
          </>
        }
        isEmpty={(d) => d.tripById.get(tripId ?? '')?.status !== 'planned'}
        empty={
          <>
            <PageHeader title="Dispatch trip" back={back} />
            <Card>
              <EmptyState
                icon={<SearchX size={22} />}
                title="This trip can’t be dispatched"
                description="It doesn’t exist, or it has already been dispatched or cancelled."
                action={<ButtonLink to={back.to}>Back</ButtonLink>}
              />
            </Card>
          </>
        }
      >
        {(d) => <DispatchFlow data={d} trip={d.tripById.get(tripId!)!} />}
      </QueryBoundary>
    </>
  );
}

function Reasons({ e }: { e: Eligibility }) {
  if (!e.blockers.length && !e.warnings.length) return <p className={styles.rowMeta}>No conflicts found.</p>;
  return (
    <ul className={styles.reasons}>
      {e.blockers.map((b) => (
        <li key={b} className={styles.blockerText}>
          {b}
        </li>
      ))}
      {e.warnings.map((w) => (
        <li key={w} className={styles.warningText}>
          {w}
        </li>
      ))}
    </ul>
  );
}

function DispatchFlow({ data, trip }: { data: OpsData; trip: Trip }) {
  const user = useSessionUser();
  const navigate = useNavigate();
  const dispatch = useDispatchTrip(user);
  const [step, setStep] = useState(0);
  const [vehicleId, setVehicleId] = useState('');
  const [driverId, setDriverId] = useState('');
  const [ack, setAck] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const now = new Date();

  const vehicles = data.vehicles
    .map((v) => ({ v, e: vehicleEligibility(data, trip, v.id, now) }))
    .sort((a, b) => rank(a.e) - rank(b.e) || a.v.fleetNumber.localeCompare(b.v.fleetNumber));
  const vehicle = data.vehicleById.get(vehicleId);
  const drivers = data.drivers
    .map((d) => ({ d, e: driverEligibility(data, trip, d.id, vehicleId || undefined, now) }))
    .sort(
      (a, b) =>
        Number(b.d.id === vehicle?.assignedDriverId) - Number(a.d.id === vehicle?.assignedDriverId) ||
        rank(a.e) - rank(b.e) ||
        a.d.lastName.localeCompare(b.d.lastName),
    );
  const check = vehicleId && driverId ? checkAssignment(data, trip, vehicleId, driverId, now) : undefined;
  const tripCheck = tripBlockers(data, trip);
  const eligibleVehicles = vehicles.filter((x) => x.e.eligible).length;
  const eligibleDrivers = drivers.filter((x) => x.e.eligible).length;

  const go = (next: number) => {
    setMissing(null);
    setError(null);
    setStep(next);
    requestAnimationFrame(() => headingRef.current?.focus());
  };

  function nextFromVehicle() {
    const chosen = vehicles.find((x) => x.v.id === vehicleId);
    if (!chosen || !chosen.e.eligible) return setMissing('Choose an available vehicle.');
    // Changing the vehicle can change which drivers are licensed for it.
    if (driverId && !driverEligibility(data, trip, driverId, vehicleId, now).eligible) setDriverId('');
    if (!driverId && chosen.v.assignedDriverId && driverEligibility(data, trip, chosen.v.assignedDriverId, vehicleId, now).eligible) {
      setDriverId(chosen.v.assignedDriverId);
    }
    go(1);
  }
  function nextFromDriver() {
    if (!drivers.find((x) => x.d.id === driverId)?.e.eligible) return setMissing('Choose an eligible driver.');
    setAck(false);
    go(2);
  }
  async function confirm() {
    if (!check) return;
    if (check.warnings.length && !ack) return setMissing('Confirm you have reviewed the warnings.');
    setError(null);
    try {
      const saved = await dispatch.mutateAsync({ id: trip.id, input: { vehicleId, driverId, acknowledgedWarnings: ack } });
      const d = data.driverById.get(driverId);
      flash.show(`${saved.reference} dispatched to ${driverName(d)}. It now shows in their driver app, waiting for acceptance.`);
      navigate(paths.trip(saved.id));
    } catch (err) {
      setError(describeError(err));
    }
  }

  const title = `Dispatch ${trip.reference}`;
  return (
    <>
      <PageHeader
        title={title}
        back={{ to: paths.trip(trip.id), label: trip.reference }}
        description={`${trip.origin.city} → ${trip.stops.at(-1)?.place.city} · departs ${formatDateTime(trip.plannedDepartureAt)} · arrives ${formatDateTime(trip.estimatedArrivalAt)}`}
      />
      <ol className={styles.steps} aria-label="Dispatch steps">
        {STEPS.map((s, i) => (
          <li key={s} className={cx(styles.step, i < step && styles.stepDone, i === step && styles.stepCurrent)} aria-current={i === step ? 'step' : undefined}>
            {i + 1}. {s}
          </li>
        ))}
      </ol>

      {tripCheck.blockers.length > 0 && (
        <Notice tone="critical" role="alert" title="This trip can’t be dispatched yet">
          <ul className={styles.reasons}>
            {tripCheck.blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
          <p style={{ marginTop: 8 }}>
            <Link className={styles.tapLink} to={paths.tripEdit(trip.id)}>
              Edit the plan
            </Link>
          </p>
        </Notice>
      )}

      <div className={styles.twoCol}>
        <Card as="section" aria-labelledby="dispatch-step">
          <h2 id="dispatch-step" ref={headingRef} tabIndex={-1} className={styles.sectionTitle} style={{ marginBottom: 12 }}>
            {step === 0 ? 'Choose a vehicle' : step === 1 ? 'Choose a driver' : 'Review and confirm'}
          </h2>

          {missing && (
            <div style={{ marginBottom: 12 }}>
              <Notice tone="critical" role="alert">
                {missing}
              </Notice>
            </div>
          )}

          {step === 0 && (
            <>
              <p className={styles.muted} style={{ marginBottom: 12 }}>
                {eligibleVehicles} of {vehicles.length} vehicles can take this trip. Unavailable ones are shown with the reason.
              </p>
              <div className={styles.options} role="radiogroup" aria-label="Vehicles">
                {vehicles.map(({ v, e }) => (
                  <label key={v.id} className={styles.option}>
                    <input type="radio" name="vehicle" value={v.id} checked={vehicleId === v.id} disabled={!e.eligible} onChange={() => { setVehicleId(v.id); setMissing(null); }} />
                    <span>
                      <span className={styles.rowTop}>
                        <span className={styles.rowTitle}>{v.fleetNumber}</span>
                        <span className={styles.rowMeta}>{v.registration}</span>
                        <StatusChip tone={e.eligible ? vehicleStatusMeta[v.status].tone : 'critical'}>{e.eligible ? vehicleStatusMeta[v.status].label : 'Unavailable'}</StatusChip>
                      </span>
                      <span className={styles.rowMeta} style={{ display: 'block' }}>
                        {vehicleTypeLabel[v.type]} · {v.make} {v.model} · payload {v.payloadCapacityKg !== undefined ? `${formatNumber(v.payloadCapacityKg)} kg` : 'not recorded'}
                        {v.assignedDriverId ? ` · usual driver ${driverName(data.driverById.get(v.assignedDriverId))}` : ''}
                      </span>
                      <Reasons e={e} />
                    </span>
                  </label>
                ))}
              </div>
            </>
          )}

          {step === 1 && vehicle && (
            <>
              <p className={styles.muted} style={{ marginBottom: 12 }}>
                Licence requirements are checked for {vehicle.fleetNumber} ({vehicleTypeLabel[vehicle.type].toLowerCase()}). {eligibleDrivers} of {drivers.length} drivers are eligible.
              </p>
              {!data.compliance.confirmedByLri && (
                <p className={styles.muted} style={{ marginBottom: 12 }}>
                  Licence rules are unconfirmed defaults pending LRI confirmation.{' '}
                  <Link className={styles.tapLink} to={paths.compliance}>
                    View compliance rules
                  </Link>
                </p>
              )}
              <div className={styles.options} role="radiogroup" aria-label="Drivers">
                {drivers.map(({ d, e }) => (
                  <label key={d.id} className={styles.option}>
                    <input type="radio" name="driver" value={d.id} checked={driverId === d.id} disabled={!e.eligible} onChange={() => { setDriverId(d.id); setMissing(null); }} />
                    <span>
                      <span className={styles.rowTop}>
                        <span className={styles.rowTitle}>{driverName(d)}</span>
                        <StatusChip tone={e.eligible ? driverStatusMeta[d.status].tone : 'critical'}>{e.eligible ? driverStatusMeta[d.status].label : 'Not eligible'}</StatusChip>
                        {d.id === vehicle.assignedDriverId && <StatusChip tone="info">Usual driver</StatusChip>}
                      </span>
                      <span className={styles.rowMeta} style={{ display: 'block' }}>
                        {licenceCodeLabel[d.licenceCode]} · PrDP {d.pdpExpiry ? `to ${formatDateTime(d.pdpExpiry).split(',')[0]}` : 'not on record'}
                      </span>
                      <Reasons e={e} />
                    </span>
                  </label>
                ))}
              </div>
            </>
          )}

          {step === 2 && check && vehicle && (
            <div className={styles.stack}>
              <Facts
                items={[
                  ['Vehicle', `${vehicle.fleetNumber} · ${vehicle.registration} (${vehicleTypeLabel[vehicle.type]})`],
                  ['Driver', driverName(data.driverById.get(driverId))],
                  ['Departs', formatDateTime(trip.plannedDepartureAt)],
                  ['Arrives', formatDateTime(trip.estimatedArrivalAt)],
                ]}
              />
              {!check.canDispatch && (
                <Notice tone="critical" role="alert" title="Conflict found">
                  {check.trip.blockers.length ? check.trip.blockers.join(' ') : `Something changed since you chose. ${[...check.vehicle.blockers, ...check.driver.blockers].join(' ')} Go back and choose again.`}
                </Notice>
              )}
              {check.canDispatch && check.warnings.length === 0 && <Notice tone="success">No conflicts or missing information found.</Notice>}
              {check.warnings.length > 0 && (
                <Notice tone="warning" title="Check before dispatching">
                  <ul className={styles.reasons}>
                    {check.warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </Notice>
              )}
              {check.warnings.length > 0 && check.canDispatch && (
                <Checkbox
                  label="I have reviewed these warnings and confirm this assignment"
                  checked={ack}
                  onChange={(e) => {
                    setAck(e.target.checked);
                    setMissing(null);
                  }}
                />
              )}
              {error && (
                <Notice tone="critical" role="alert" title="Not dispatched">
                  {error}
                </Notice>
              )}
              <p className={styles.muted}>Dispatching sends this trip to the driver’s app. They accept it there before starting.</p>
            </div>
          )}

          <div className={styles.formActions} style={{ marginTop: 16 }}>
            {step === 0 ? (
              <ButtonLink variant="secondary" to={paths.trip(trip.id)}>
                Cancel
              </ButtonLink>
            ) : (
              <Button variant="secondary" onClick={() => go(step - 1)} disabled={dispatch.isPending}>
                Back
              </Button>
            )}
            {step === 0 && <Button onClick={nextFromVehicle}>Next: driver</Button>}
            {step === 1 && <Button onClick={nextFromDriver}>Next: review</Button>}
            {step === 2 && (
              <Button onClick={confirm} loading={dispatch.isPending} disabled={!check?.canDispatch}>
                Confirm dispatch
              </Button>
            )}
          </div>
        </Card>

        <Card as="section" aria-labelledby="dispatch-trip">
          <CardHeader title="Trip" titleId="dispatch-trip" />
          <TripStops trip={trip} orderById={data.orderById} compact />
        </Card>
      </div>
    </>
  );
}
