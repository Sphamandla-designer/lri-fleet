import { SearchX } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { paths } from '@/app/paths';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, ButtonLink, Card, Checkbox, ChoiceGroup, EmptyState, Notice, Select, SkeletonList, TextArea, TextField } from '@/components/ui';
import { primaryContact } from '@/domain/clients';
import { cargoUnitLabel, handlingLabel } from '@/domain/labels';
import { SPECIAL_INSTRUCTIONS_MAX, tripsCarryingOrder, validateOrderInput, type OrderInput } from '@/domain/orders';
import type { CargoUnit, HandlingRequirement, OrderPriority, TransportOrder } from '@/domain/types';
import { describeError, fieldErrorsOf } from '@/services/api/errors';
import { useCreateOrder, useUpdateOrder } from '@/services/queries';
import { flash } from '@/state/flash';
import { useSessionUser } from '@/state/useAuth';
import { FormSection } from '../ops/components';
import { focusFirstError, fromLocalInput, newIdempotencyKey, parseInteger, parseOptionalNumber, toLocalInput } from '../ops/formUtils';
import { PlaceFields } from '../ops/PlaceFields';
import { emptyPlace, toPlaceForm, type PlaceForm } from '../ops/placeForm';
import { useOpsData, type OpsData } from '../ops/useOpsData';
import styles from '../ops/Ops.module.css';

interface Stop {
  place: PlaceForm;
  contactName: string;
  contactPhone: string;
}

interface OrderForm {
  clientId: string;
  clientReference: string;
  priority: OrderPriority;
  collection: Stop;
  delivery: Stop;
  description: string;
  quantity: string;
  unit: CargoUnit | '';
  weightKg: string;
  lengthM: string;
  widthM: string;
  heightM: string;
  handling: HandlingRequirement[];
  collectionDate: string;
  requiredDeliveryBy: string;
  specialInstructions: string;
  internalNotes: string;
}

const emptyStop = (): Stop => ({ place: emptyPlace(), contactName: '', contactPhone: '' });

function toForm(o: TransportOrder | undefined, clientId: string): OrderForm {
  if (!o) {
    return {
      clientId,
      clientReference: '',
      priority: 'standard',
      collection: emptyStop(),
      delivery: emptyStop(),
      description: '',
      quantity: '',
      unit: '',
      weightKg: '',
      lengthM: '',
      widthM: '',
      heightM: '',
      handling: [],
      collectionDate: '',
      requiredDeliveryBy: '',
      specialInstructions: '',
      internalNotes: '',
    };
  }
  const stop = (s: TransportOrder['collection']): Stop => ({ place: toPlaceForm(s.place), contactName: s.contact.name, contactPhone: s.contact.phone });
  return {
    clientId: o.clientId,
    clientReference: o.clientReference ?? '',
    priority: o.priority,
    collection: stop(o.collection),
    delivery: stop(o.delivery),
    description: o.cargo.description,
    quantity: String(o.cargo.quantity),
    unit: o.cargo.unit,
    weightKg: o.cargo.weightKg !== undefined ? String(o.cargo.weightKg) : '',
    lengthM: o.cargo.dimensions ? String(o.cargo.dimensions.lengthM) : '',
    widthM: o.cargo.dimensions ? String(o.cargo.dimensions.widthM) : '',
    heightM: o.cargo.dimensions ? String(o.cargo.dimensions.heightM) : '',
    handling: o.cargo.handling,
    collectionDate: toLocalInput(o.collectionDate),
    requiredDeliveryBy: toLocalInput(o.requiredDeliveryBy),
    specialInstructions: o.specialInstructions ?? '',
    internalNotes: o.internalNotes ?? '',
  };
}

function toInput(f: OrderForm): OrderInput {
  const dims = [f.lengthM, f.widthM, f.heightM];
  const anyDim = dims.some((v) => v.trim() !== '');
  const stop = (s: Stop) => ({ place: { ...s.place }, contact: { name: s.contactName, phone: s.contactPhone } });
  return {
    clientId: f.clientId,
    clientReference: f.clientReference,
    priority: f.priority,
    collection: stop(f.collection),
    delivery: stop(f.delivery),
    cargo: {
      description: f.description,
      quantity: parseInteger(f.quantity),
      unit: f.unit as CargoUnit,
      weightKg: parseOptionalNumber(f.weightKg),
      dimensions: anyDim
        ? { lengthM: parseOptionalNumber(f.lengthM) ?? NaN, widthM: parseOptionalNumber(f.widthM) ?? NaN, heightM: parseOptionalNumber(f.heightM) ?? NaN }
        : undefined,
      handling: f.handling,
    },
    collectionDate: fromLocalInput(f.collectionDate),
    requiredDeliveryBy: fromLocalInput(f.requiredDeliveryBy),
    specialInstructions: f.specialInstructions,
    internalNotes: f.internalNotes,
  };
}

const UNIT_OPTIONS = (Object.keys(cargoUnitLabel) as CargoUnit[]).map((u) => ({ value: u, label: cargoUnitLabel[u] }));
const HANDLING = Object.keys(handlingLabel) as HandlingRequirement[];

export function OrderFormScreen() {
  const { orderId } = useParams();
  const [params] = useSearchParams();
  const state = useOpsData();
  const editing = Boolean(orderId);
  const back = orderId ? { to: paths.order(orderId), label: 'Order' } : { to: paths.orders, label: 'Orders' };
  return (
    <>
      <PageHeader title={editing ? 'Edit order' : 'New transport order'} back={back} description="Fields marked * are required." />
      <QueryBoundary
        state={state}
        compact={false}
        loading={
          <Card>
            <SkeletonList rows={4} rowHeight={56} label="Loading" />
          </Card>
        }
        isEmpty={(d) => editing && !d.orderById.has(orderId!)}
        empty={
          <Card>
            <EmptyState icon={<SearchX size={22} />} title="Order not found" action={<ButtonLink to={paths.orders}>Back to orders</ButtonLink>} />
          </Card>
        }
      >
        {(d) => (
          <OrderFormBody
            key={orderId ?? 'new'}
            data={d}
            order={orderId ? d.orderById.get(orderId) : undefined}
            initialClientId={params.get('clientId') ?? ''}
          />
        )}
      </QueryBoundary>
    </>
  );
}

function OrderFormBody({ data, order, initialClientId }: { data: OpsData; order?: TransportOrder; initialClientId: string }) {
  const user = useSessionUser();
  const navigate = useNavigate();
  const create = useCreateOrder(user);
  const update = useUpdateOrder(user);
  const [form, setForm] = useState(() => toForm(order, data.clientById.has(initialClientId) ? initialClientId : ''));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [attempted, setAttempted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [key] = useState(newIdempotencyKey);
  const [mode, setMode] = useState<'draft' | 'confirm'>('confirm');
  const formRef = useRef<HTMLFormElement>(null);
  const pending = create.isPending || update.isPending;

  const locked = useMemo(
    () => Boolean(order && tripsCarryingOrder(data.trips, order.id).some((t) => t.status !== 'cancelled')),
    [order, data.trips],
  );
  const clientOptions = data.clients
    .filter((c) => c.status === 'active' || c.id === form.clientId)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((c) => ({ value: c.id, label: c.status === 'active' ? c.name : `${c.name} (${c.status.replace('_', ' ')})` }));
  const client = data.clientById.get(form.clientId);

  const validate = (f: OrderForm) =>
    validateOrderInput(toInput(f), { records: data, now: new Date(), checkCollectionInPast: !order });
  const change = (next: Partial<OrderForm>) => {
    const merged = { ...form, ...next };
    setForm(merged);
    if (attempted) setErrors(validate(merged));
  };
  const setStop = (which: 'collection' | 'delivery', patch: Partial<Stop>) => change({ [which]: { ...form[which], ...patch } });

  function applyClientAddress(which: 'collection' | 'delivery') {
    if (!client) return;
    const contact = primaryContact(client);
    setStop(which, { place: toPlaceForm({ ...client.address, name: `${client.name} – ${client.address.name}` }), contactName: contact?.name ?? '', contactPhone: contact?.phone ?? '' });
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const chosen = submitter?.value === 'draft' ? 'draft' : 'confirm';
    setMode(chosen);
    setAttempted(true);
    setServerError(null);
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length) return focusFirstError(formRef.current);
    try {
      const input = toInput(form);
      const saved = order ? await update.mutateAsync({ id: order.id, input }) : await create.mutateAsync({ input, mode: chosen, key });
      flash.show(
        order ? `Order ${saved.reference} updated.` : chosen === 'draft' ? `Order ${saved.reference} saved as a draft.` : `Order ${saved.reference} confirmed. You can now plan trips for it.`,
      );
      navigate(paths.order(saved.id));
    } catch (err) {
      setErrors(fieldErrorsOf(err));
      setServerError(describeError(err));
      focusFirstError(formRef.current);
    }
  }

  const errorCount = Object.keys(errors).length;

  return (
    <form ref={formRef} className={styles.form} noValidate onSubmit={submit} aria-label={order ? 'Edit order' : 'New transport order'}>
      {serverError && (
        <Notice tone="critical" role="alert" title="Not saved">
          {serverError}
        </Notice>
      )}
      {!serverError && errorCount > 0 && (
        <Notice tone="critical" role="alert">
          {errorCount === 1 ? '1 field needs attention.' : `${errorCount} fields need attention.`}
        </Notice>
      )}
      {locked && (
        <Notice tone="info" title="Trips are planned for this order">
          The client, addresses and unit are locked. Cancel the planned trips first if these need to change.
        </Notice>
      )}

      <FormSection title="Client">
        <div className={styles.grid}>
          <Select
            className={styles.span2}
            label="Client *"
            placeholder="Choose a client"
            options={clientOptions}
            value={form.clientId}
            disabled={locked}
            onChange={(e) => change({ clientId: e.target.value })}
            error={errors.clientId}
          />
          <TextField label="Client reference" hint="e.g. their purchase order number" value={form.clientReference} onChange={(e) => change({ clientReference: e.target.value })} error={errors.clientReference} />
          <ChoiceGroup
            legend="Priority"
            name="priority"
            variant="segmented"
            options={[
              { value: 'standard', label: 'Standard' },
              { value: 'urgent', label: 'Urgent' },
            ]}
            value={form.priority}
            onChange={(priority) => change({ priority })}
          />
        </div>
      </FormSection>

      {(['collection', 'delivery'] as const).map((which) => (
        <FormSection key={which} title={which === 'collection' ? 'Collection' : 'Destination'}>
          {client && !locked && (
            <div>
              <Button variant="ghost" size="sm" onClick={() => applyClientAddress(which)}>
                Use {client.name}’s address
              </Button>
            </div>
          )}
          <PlaceFields value={form[which].place} onChange={(place) => setStop(which, { place })} errors={errors} path={`${which}.place`} disabled={locked} />
          <p className={styles.subhead}>{which === 'collection' ? 'Collection contact' : 'Delivery contact'}</p>
          <div className={styles.grid}>
            <TextField label="Contact name *" value={form[which].contactName} onChange={(e) => setStop(which, { contactName: e.target.value })} error={errors[`${which}.contact.name`]} />
            <TextField label="Contact phone *" type="tel" autoComplete="tel" value={form[which].contactPhone} onChange={(e) => setStop(which, { contactPhone: e.target.value })} error={errors[`${which}.contact.phone`]} />
          </div>
        </FormSection>
      ))}

      <FormSection title="Cargo" hint="Weight and dimensions are optional, but without them vehicle capacity can’t be checked at dispatch.">
        <div className={styles.grid}>
          <TextField className={styles.span2} label="Cargo description *" value={form.description} onChange={(e) => change({ description: e.target.value })} error={errors['cargo.description']} />
          <TextField label="Quantity *" inputMode="numeric" value={form.quantity} onChange={(e) => change({ quantity: e.target.value })} error={errors['cargo.quantity']} />
          <Select label="Unit *" placeholder="Choose a unit" options={UNIT_OPTIONS} value={form.unit} disabled={locked} onChange={(e) => change({ unit: e.target.value as CargoUnit })} error={errors['cargo.unit']} />
          <TextField label="Total weight (kg)" inputMode="decimal" value={form.weightKg} onChange={(e) => change({ weightKg: e.target.value })} error={errors['cargo.weightKg']} />
        </div>
        <div>
          <p className={styles.subhead}>Dimensions per unit (m) — optional</p>
          <div className={styles.grid3}>
            <TextField label="Length" inputMode="decimal" value={form.lengthM} onChange={(e) => change({ lengthM: e.target.value })} aria-invalid={errors['cargo.dimensions'] ? true : undefined} />
            <TextField label="Width" inputMode="decimal" value={form.widthM} onChange={(e) => change({ widthM: e.target.value })} aria-invalid={errors['cargo.dimensions'] ? true : undefined} />
            <TextField label="Height" inputMode="decimal" value={form.heightM} onChange={(e) => change({ heightM: e.target.value })} aria-invalid={errors['cargo.dimensions'] ? true : undefined} />
          </div>
          {errors['cargo.dimensions'] && (
            <p className={styles.blockerText} role="alert" style={{ marginTop: 6, fontSize: 14 }}>
              {errors['cargo.dimensions']}
            </p>
          )}
        </div>
        <fieldset className={styles.checks} style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className={styles.subhead} style={{ marginBottom: 4 }}>
            Handling requirements
          </legend>
          {HANDLING.map((h) => (
            <Checkbox
              key={h}
              label={handlingLabel[h]}
              checked={form.handling.includes(h)}
              onChange={(e) => change({ handling: e.target.checked ? [...form.handling, h] : form.handling.filter((x) => x !== h) })}
            />
          ))}
        </fieldset>
      </FormSection>

      <FormSection title="Dates">
        <div className={styles.grid}>
          <TextField label="Collection date and time *" type="datetime-local" value={form.collectionDate} onChange={(e) => change({ collectionDate: e.target.value })} error={errors.collectionDate} />
          <TextField label="Required delivery by *" type="datetime-local" value={form.requiredDeliveryBy} onChange={(e) => change({ requiredDeliveryBy: e.target.value })} error={errors.requiredDeliveryBy} />
        </div>
      </FormSection>

      <FormSection title="Instructions">
        <TextArea
          label="Special instructions"
          hint="Shown to the driver"
          maxLength={SPECIAL_INSTRUCTIONS_MAX}
          value={form.specialInstructions}
          onChange={(e) => change({ specialInstructions: e.target.value })}
          error={errors.specialInstructions}
        />
        <TextArea
          label="Internal notes"
          hint="LRI staff only — never shown to drivers or clients"
          maxLength={SPECIAL_INSTRUCTIONS_MAX}
          value={form.internalNotes}
          onChange={(e) => change({ internalNotes: e.target.value })}
          error={errors.internalNotes}
        />
      </FormSection>

      <div className={styles.formActions}>
        <ButtonLink variant="secondary" to={order ? paths.order(order.id) : paths.orders}>
          Cancel
        </ButtonLink>
        {order ? (
          <Button type="submit" loading={pending}>
            Save changes
          </Button>
        ) : (
          <>
            <Button type="submit" name="mode" value="draft" variant="secondary" loading={pending && mode === 'draft'} disabled={pending}>
              Save as draft
            </Button>
            <Button type="submit" name="mode" value="confirm" loading={pending && mode === 'confirm'} disabled={pending}>
              Confirm order
            </Button>
          </>
        )}
      </div>
    </form>
  );
}
