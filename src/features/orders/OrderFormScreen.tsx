import { SearchX } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { paths } from '@/app/paths';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, ButtonLink, Card, Checkbox, ChoiceGroup, EmptyState, Notice, Select, SkeletonList, TextArea, TextField } from '@/components/ui';
import { primaryContact } from '@/domain/clients';
import { cargoUnitLabel, handlingLabel } from '@/domain/labels';
import { AMENDMENT_REASON_MAX, pendingAmendment } from '@/domain/amendments';
import {
  activeTripsForOrder,
  CRITICAL_FIELDS,
  diffOrder,
  orderFieldLabel,
  SPECIAL_INSTRUCTIONS_MAX,
  validateDraftInput,
  validateOrderInput,
  type OrderInput,
} from '@/domain/orders';
import type { CargoUnit, HandlingRequirement, OrderPriority, TransportOrder } from '@/domain/types';
import { describeError, fieldErrorsOf } from '@/services/api/errors';
import { useCreateOrder, useRequestAmendment, useUpdateOrder } from '@/services/queries';
import { flash } from '@/state/flash';
import { useSessionUser } from '@/state/useAuth';
import { FormSection } from '../ops/components';
import { focusFirstError, fromLocalInput, newIdempotencyKey, parseOptionalNumber, toLocalInput } from '../ops/formUtils';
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
    quantity: o.cargo.quantity > 0 ? String(o.cargo.quantity) : '',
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
      quantity: f.quantity.trim() === '' ? undefined : Number(f.quantity.trim()),
      unit: f.unit,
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
  const amend = useRequestAmendment(user);
  const [reason, setReason] = useState('');
  const [form, setForm] = useState(() => toForm(order, data.clientById.has(initialClientId) ? initialClientId : ''));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [attempted, setAttempted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [key] = useState(newIdempotencyKey);
  const [mode, setMode] = useState<'draft' | 'confirm'>('confirm');
  const formRef = useRef<HTMLFormElement>(null);
  const pending = create.isPending || update.isPending || amend.isPending;

  /** Trips exist: critical changes become an amendment request; client and unit are fixed. */
  const locked = useMemo(() => Boolean(order && activeTripsForOrder(data.trips, order.id).length), [order, data.trips]);
  const isDraft = !order || order.status === 'draft';
  const awaiting = order ? pendingAmendment(data, order.id) : undefined;
  const clientOptions = data.clients
    .filter((c) => c.status === 'active' || c.id === form.clientId)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((c) => ({ value: c.id, label: c.status === 'active' ? c.name : `${c.name} (${c.status.replace('_', ' ')})` }));
  const client = data.clientById.get(form.clientId);

  /** Which rules apply depends on what the submit will do. */
  const validate = (f: OrderForm, as: 'draft' | 'confirm' = mode) => {
    if (isDraft && as === 'draft') return validateDraftInput(toInput(f), data);
    const found = validateOrderInput(toInput(f), { records: data, now: new Date(), checkCollectionInPast: isDraft });
    if (locked && order && isAmendment(f) && !reason.trim()) found.reason = 'Say why the order needs to change.';
    return found;
  };
  /** Does the form change critical fields of an order that already has trips? */
  const isAmendment = (f: OrderForm) =>
    Boolean(order && locked && diffOrder(order, toInput(f), data).some((c) => (CRITICAL_FIELDS as readonly string[]).includes(c.field)));
  /** For drafts: what is still needed before confirming. */
  const stillNeeded = order?.status === 'draft'
    ? [...new Set(Object.keys(validateOrderInput(toInput(form), { records: data, now: new Date(), checkCollectionInPast: true })).map(orderFieldLabel))]
    : [];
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
    const found = validate(form, chosen);
    setErrors(found);
    if (Object.keys(found).length) return focusFirstError(formRef.current);
    try {
      const input = toInput(form);
      if (order && isAmendment(form)) {
        const a = await amend.mutateAsync({ orderId: order.id, input, reason });
        flash.show(`Amendment ${a.reference} submitted for review. ${order.reference} is unchanged until it is approved.`);
        navigate(paths.order(order.id));
        return;
      }
      const confirming = isDraft && chosen === 'confirm';
      const saved = order
        ? await update.mutateAsync({ id: order.id, input, confirm: order.status === 'draft' && confirming })
        : await create.mutateAsync({ input, mode: chosen, key });
      flash.show(
        confirming
          ? `Order ${saved.reference} confirmed. You can now plan trips for it.`
          : chosen === 'draft' && isDraft
            ? `Draft ${saved.reference} saved.${Object.keys(validateOrderInput(input, { records: data, now: new Date(), checkCollectionInPast: true })).length ? ' Some information is still missing.' : ''}`
            : `Order ${saved.reference} updated.`,
      );
      navigate(paths.order(saved.id));
    } catch (err) {
      setErrors(fieldErrorsOf(err));
      setServerError(describeError(err));
      focusFirstError(formRef.current);
    }
  }

  const errorCount = Object.values(errors).filter(Boolean).length;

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
          Changes to addresses, contacts, cargo, dates or instructions are sent as an amendment for review. Nothing changes on the order or its trips
          until it is approved, and affected planned trips must then be re-planned. The client and unit can’t change.
        </Notice>
      )}
      {awaiting && (
        <Notice tone="warning" title={`Amendment ${awaiting.reference} is awaiting review`}>
          Approve or reject it on the order page before requesting another change.
        </Notice>
      )}
      {stillNeeded.length > 0 && (
        <Notice tone="warning" title="Draft — information still needed before confirming">
          {stillNeeded.join(', ')}.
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
          {client && (
            <div>
              <Button variant="ghost" size="sm" onClick={() => applyClientAddress(which)}>
                Use {client.name}’s address
              </Button>
            </div>
          )}
          <PlaceFields value={form[which].place} onChange={(place) => setStop(which, { place })} errors={errors} path={`${which}.place`} />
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

      {locked && (
        <FormSection title="Reason for change" hint="Required when the change goes for review. Recorded with the amendment.">
          <TextArea
            label="Why does the order need to change?"
            maxLength={AMENDMENT_REASON_MAX}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (attempted) setErrors((x) => ({ ...x, reason: e.target.value.trim() ? '' : x.reason ?? '' }));
            }}
            error={errors.reason || undefined}
          />
        </FormSection>
      )}

      <div className={styles.formActions}>
        <ButtonLink variant="secondary" to={order ? paths.order(order.id) : paths.orders}>
          Cancel
        </ButtonLink>
        {order && !isDraft ? (
          <Button type="submit" loading={pending}>
            {locked && isAmendment(form) ? 'Submit amendment for review' : 'Save changes'}
          </Button>
        ) : (
          <>
            <Button type="submit" name="mode" value="draft" variant="secondary" loading={pending && mode === 'draft'} disabled={pending}>
              {order ? 'Save draft' : 'Save as draft'}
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
