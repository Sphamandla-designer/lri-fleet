import { ArrowDown, ArrowUp, Plus, SearchX, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { paths } from '@/app/paths';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, ButtonLink, Card, EmptyState, IconButton, Notice, Select, SkeletonList, TextArea, TextField } from '@/components/ui';
import { formatQuantity, handlingLabel } from '@/domain/labels';
import { allocationWeight, PLANNABLE_STATUSES } from '@/domain/orders';
import { plannableQuantity, validateTripPlan, type TripPlanInput } from '@/domain/planning';
import type { TransportOrder, Trip } from '@/domain/types';
import { formatDateTime, formatNumber } from '@/lib/format';
import { describeError, fieldErrorsOf } from '@/services/api/errors';
import { useCreateTrip, useUpdateTripPlan } from '@/services/queries';
import { flash } from '@/state/flash';
import { useSessionUser } from '@/state/useAuth';
import { FormSection } from '../ops/components';
import { focusFirstError, fromLocalInput, newIdempotencyKey, parseInteger, parseOptionalNumber, toLocalInput } from '../ops/formUtils';
import { useOpsData, type OpsData } from '../ops/useOpsData';
import styles from '../ops/Ops.module.css';

interface StopForm {
  orderId: string;
  quantity: string;
  plannedArrivalAt: string;
}

interface PlanForm {
  stops: StopForm[];
  plannedDepartureAt: string;
  estimatedArrivalAt: string;
  distanceKm: string;
  notes: string;
}

const siteKey = (o: TransportOrder) => `${o.collection.place.name.trim().toLowerCase()}|${o.collection.place.city.trim().toLowerCase()}`;

function toForm(trip: Trip | undefined, data: OpsData, orderId: string | null): PlanForm {
  if (trip) {
    return {
      stops: [...trip.stops]
        .sort((a, b) => a.sequence - b.sequence)
        .map((s) => ({ orderId: s.orderId, quantity: String(s.quantity), plannedArrivalAt: s === trip.stops.at(-1) ? '' : toLocalInput(s.plannedArrivalAt) })),
      plannedDepartureAt: toLocalInput(trip.plannedDepartureAt),
      estimatedArrivalAt: toLocalInput(trip.estimatedArrivalAt),
      distanceKm: trip.distanceKm !== undefined ? String(trip.distanceKm) : '',
      notes: trip.notes ?? '',
    };
  }
  const order = orderId ? data.orderById.get(orderId) : undefined;
  const free = order ? plannableQuantity(order, data.trips) : 0;
  return {
    stops: [{ orderId: order && free > 0 ? order.id : '', quantity: order && free > 0 ? String(free) : '', plannedArrivalAt: '' }],
    plannedDepartureAt: order ? toLocalInput(order.collectionDate) : '',
    estimatedArrivalAt: '',
    distanceKm: '',
    notes: '',
  };
}

const toInput = (f: PlanForm): TripPlanInput => ({
  stops: f.stops.map((s) => ({ orderId: s.orderId, quantity: parseInteger(s.quantity), plannedArrivalAt: fromLocalInput(s.plannedArrivalAt) || undefined })),
  plannedDepartureAt: fromLocalInput(f.plannedDepartureAt),
  estimatedArrivalAt: fromLocalInput(f.estimatedArrivalAt),
  distanceKm: parseOptionalNumber(f.distanceKm),
  notes: f.notes,
});

export function TripPlanScreen() {
  const { tripId } = useParams();
  const [params] = useSearchParams();
  const state = useOpsData();
  const back = tripId ? { to: paths.trip(tripId), label: 'Trip' } : { to: paths.trips, label: 'Trips' };
  return (
    <>
      <PageHeader
        title={tripId ? 'Edit trip plan' : 'Plan a trip'}
        back={back}
        description="One collection site, one or more delivery stops. Fields marked * are required."
      />
      <QueryBoundary
        state={state}
        compact={false}
        loading={
          <Card>
            <SkeletonList rows={4} rowHeight={56} label="Loading" />
          </Card>
        }
        isEmpty={(d) => Boolean(tripId) && d.tripById.get(tripId!)?.status !== 'planned'}
        empty={
          <Card>
            <EmptyState
              icon={<SearchX size={22} />}
              title="This trip can’t be edited"
              description="Only planned trips (not yet dispatched) can be changed."
              action={<ButtonLink to={tripId ? paths.trip(tripId) : paths.trips}>Back</ButtonLink>}
            />
          </Card>
        }
      >
        {(d) => <PlanBody key={tripId ?? 'new'} data={d} trip={tripId ? d.tripById.get(tripId) : undefined} orderId={params.get('orderId')} />}
      </QueryBoundary>
    </>
  );
}

function PlanBody({ data, trip, orderId }: { data: OpsData; trip?: Trip; orderId: string | null }) {
  const user = useSessionUser();
  const navigate = useNavigate();
  const create = useCreateTrip(user);
  const update = useUpdateTripPlan(user);
  const [form, setForm] = useState(() => toForm(trip, data, orderId));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [attempted, setAttempted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [key] = useState(newIdempotencyKey);
  const formRef = useRef<HTMLFormElement>(null);
  const pending = create.isPending || update.isPending;

  const validate = (f: PlanForm) => validateTripPlan(data, toInput(f), trip?.id);
  const change = (next: Partial<PlanForm>) => {
    const merged = { ...form, ...next };
    setForm(merged);
    if (attempted) setErrors(validate(merged));
  };
  const setStop = (i: number, patch: Partial<StopForm>) => change({ stops: form.stops.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const move = (i: number, by: -1 | 1) => {
    const stops = [...form.stops];
    [stops[i], stops[i + by]] = [stops[i + by]!, stops[i]!];
    change({ stops });
  };

  const free = (o: TransportOrder) => plannableQuantity(o, data.trips, trip?.id);
  const candidates = data.orders
    .filter((o) => PLANNABLE_STATUSES.includes(o.status) && (free(o) > 0 || form.stops.some((s) => s.orderId === o.id)))
    .sort((a, b) => Date.parse(a.collectionDate) - Date.parse(b.collectionDate));
  const firstOrder = data.orderById.get(form.stops[0]?.orderId ?? '');
  const site = firstOrder ? siteKey(firstOrder) : undefined;

  const chosen = form.stops.map((s) => data.orderById.get(s.orderId));
  const weights = form.stops.map((s, i) => {
    const o = chosen[i];
    const q = parseInteger(s.quantity);
    return o && Number.isFinite(q) ? allocationWeight(o, q) : undefined;
  });
  const missingWeight = chosen.filter((o, i) => o && weights[i] === undefined).map((o) => o!.reference);
  const knownWeight = weights.reduce<number>((a, w) => a + (w ?? 0), 0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    setAttempted(true);
    setServerError(null);
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length) return focusFirstError(formRef.current);
    try {
      const input = toInput(form);
      const saved = trip ? await update.mutateAsync({ id: trip.id, input }) : await create.mutateAsync({ input, key });
      flash.show(trip ? `${saved.reference} updated.` : `${saved.reference} planned. Dispatch it to a driver when ready.`);
      navigate(paths.trip(saved.id));
    } catch (err) {
      setErrors(fieldErrorsOf(err));
      setServerError(describeError(err));
      focusFirstError(formRef.current);
    }
  }

  if (!trip && candidates.length === 0) {
    return (
      <Card>
        <EmptyState
          title="Nothing to plan"
          description="There are no confirmed orders with quantity left to plan. Confirm an order first."
          action={<ButtonLink to={paths.orders}>Go to orders</ButtonLink>}
        />
      </Card>
    );
  }

  return (
    <form ref={formRef} className={styles.form} noValidate onSubmit={submit} aria-label={trip ? 'Edit trip plan' : 'Plan a trip'}>
      {serverError && (
        <Notice tone="critical" role="alert" title="Not saved">
          {serverError}
        </Notice>
      )}

      <FormSection title="Delivery stops" hint="Stops are driven in this order. Each stop delivers part or all of one order.">
        {errors.stops && (
          <Notice tone="critical" role="alert">
            {errors.stops}
          </Notice>
        )}
        {firstOrder && (
          <p className={styles.muted}>
            Collect from <strong>{firstOrder.collection.place.name}, {firstOrder.collection.place.city}</strong> · contact {firstOrder.collection.contact.name}
          </p>
        )}
        {form.stops.map((s, i) => {
          const o = chosen[i];
          const options = candidates.map((c) => {
            const otherSite = i > 0 && site !== undefined && siteKey(c) !== site;
            const left = free(c);
            return {
              value: c.id,
              label: `${c.reference} · ${data.clientById.get(c.clientId)?.name ?? ''} → ${c.delivery.place.city} (${formatQuantity(left, c.cargo.unit)} free)${otherSite ? ' — different collection site' : ''}`,
              disabled: otherSite,
            };
          });
          const last = i === form.stops.length - 1;
          return (
            <div key={i} className={styles.repeat}>
              <div className={styles.repeatHead}>
                <span>Stop {i + 1}</span>
                <span className={styles.inline}>
                  <IconButton label={`Move stop ${i + 1} up`} icon={<ArrowUp size={18} aria-hidden="true" />} disabled={i === 0} onClick={() => move(i, -1)} />
                  <IconButton label={`Move stop ${i + 1} down`} icon={<ArrowDown size={18} aria-hidden="true" />} disabled={last} onClick={() => move(i, 1)} />
                  {form.stops.length > 1 && (
                    <IconButton label={`Remove stop ${i + 1}`} icon={<Trash2 size={18} aria-hidden="true" />} onClick={() => change({ stops: form.stops.filter((_, j) => j !== i) })} />
                  )}
                </span>
              </div>
              <Select
                label="Order *"
                placeholder="Choose a confirmed order"
                options={options}
                value={s.orderId}
                error={errors[`stops.${i}.orderId`]}
                onChange={(e) => {
                  const next = data.orderById.get(e.target.value);
                  const patch: Partial<StopForm> = { orderId: e.target.value };
                  if (next) patch.quantity = String(free(next));
                  const stops = form.stops.map((x, j) => (j === i ? { ...x, ...patch } : x));
                  change({
                    stops,
                    plannedDepartureAt: form.plannedDepartureAt || (i === 0 && next ? toLocalInput(next.collectionDate) : form.plannedDepartureAt),
                  });
                }}
              />
              {o && (
                <p className={styles.muted}>
                  {o.delivery.place.name}, {o.delivery.place.city} · deliver by {formatDateTime(o.requiredDeliveryBy)} · {o.cargo.description}
                  {o.cargo.weightKg === undefined ? ' · weight not provided' : ` · ${formatNumber(o.cargo.weightKg)} kg for ${formatQuantity(o.cargo.quantity, o.cargo.unit)}`}
                  {o.cargo.handling.length ? ` · ${o.cargo.handling.map((h) => handlingLabel[h]).join(', ')}` : ''}
                </p>
              )}
              <div className={styles.grid}>
                <TextField
                  label={`Quantity${o ? ` (${o.cargo.unit})` : ''} *`}
                  hint={o ? `${formatQuantity(free(o), o.cargo.unit)} left to plan` : undefined}
                  inputMode="numeric"
                  value={s.quantity}
                  error={errors[`stops.${i}.quantity`]}
                  onChange={(e) => setStop(i, { quantity: e.target.value })}
                />
                {!last ? (
                  <TextField
                    label="Planned arrival"
                    type="datetime-local"
                    value={s.plannedArrivalAt}
                    error={errors[`stops.${i}.plannedArrivalAt`]}
                    onChange={(e) => setStop(i, { plannedArrivalAt: e.target.value })}
                  />
                ) : (
                  <p className={styles.muted} style={{ alignSelf: 'end' }}>
                    Final stop — arrival is the trip’s expected arrival.
                  </p>
                )}
              </div>
            </div>
          );
        })}
        <div>
          <Button
            variant="secondary"
            icon={<Plus size={18} aria-hidden="true" />}
            disabled={!firstOrder}
            onClick={() => change({ stops: [...form.stops, { orderId: '', quantity: '', plannedArrivalAt: '' }] })}
          >
            Add delivery stop
          </Button>
          {!firstOrder && <p className={styles.muted}>Choose the first order to add more stops from the same collection site.</p>}
        </div>
      </FormSection>

      <FormSection title="Schedule">
        <div className={styles.grid}>
          <TextField
            label="Planned departure *"
            type="datetime-local"
            value={form.plannedDepartureAt}
            error={errors.plannedDepartureAt}
            onChange={(e) => change({ plannedDepartureAt: e.target.value })}
          />
          <TextField
            label="Expected arrival at final stop *"
            type="datetime-local"
            value={form.estimatedArrivalAt}
            error={errors.estimatedArrivalAt}
            onChange={(e) => change({ estimatedArrivalAt: e.target.value })}
          />
          <TextField label="Distance (km)" inputMode="decimal" hint="Optional" value={form.distanceKm} error={errors.distanceKm} onChange={(e) => change({ distanceKm: e.target.value })} />
        </div>
      </FormSection>

      <FormSection title="Load summary">
        <p>
          Known weight: <strong>{formatNumber(knownWeight)} kg</strong>
        </p>
        {missingWeight.length > 0 && (
          <Notice tone="warning">
            Weight not provided for {missingWeight.join(', ')}. Vehicle capacity can’t be fully checked and will be flagged at dispatch.
          </Notice>
        )}
        <TextArea label="Notes for this trip" hint="Visible to the assigned driver" maxLength={500} value={form.notes} error={errors.notes} onChange={(e) => change({ notes: e.target.value })} />
      </FormSection>

      <div className={styles.formActions}>
        <ButtonLink variant="secondary" to={trip ? paths.trip(trip.id) : orderId ? paths.order(orderId) : paths.trips}>
          Cancel
        </ButtonLink>
        <Button type="submit" loading={pending}>
          {trip ? 'Save plan' : 'Save planned trip'}
        </Button>
      </div>
    </form>
  );
}
