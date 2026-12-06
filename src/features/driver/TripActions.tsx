import { useState } from 'react';
import { Gauge, TriangleAlert } from 'lucide-react';
import { Button, ChoiceGroup, Dialog, Notice, TextArea, TextField } from '@/components/ui';
import { delayReasonLabel } from '@/domain/labels';
import {
  canPerform,
  DELAY_MINUTE_OPTIONS,
  describeActionDone,
  NOTE_MAX_LENGTH,
  nextProgressOptions,
  primaryStep,
  type PrimaryStep,
  validateDelay,
  validateDelivery,
  type TripAction,
} from '@/domain/tripWorkflow';
import type { DelayReason, Trip } from '@/domain/types';
import { formatClock } from '@/lib/format';
import { ApiError, describeError } from '@/services/api/errors';
import { useTripAction } from '@/services/queries';
import { useSessionUser } from '@/state/useAuth';
import styles from './Driver.module.css';

type OpenDialog = 'step' | 'delay' | 'progress' | null;

const MINUTE_LABEL: Record<number, string> = { 15: '15 min', 30: '30 min', 60: '1 h', 90: '1 h 30', 120: '2 h', 180: '3 h or more' };
const DELAY_CHOICES = (Object.keys(delayReasonLabel) as DelayReason[]).map((value) => ({ value, label: delayReasonLabel[value] }));
const MINUTE_CHOICES = DELAY_MINUTE_OPTIONS.map((value) => ({ value: value as number, label: MINUTE_LABEL[value]! }));

/**
 * The driver's controls for one trip: a single primary next step, plus
 * delay and progress reporting. Every change is confirmed before it is sent.
 */
export function TripActions({ trip }: { trip: Trip }) {
  const user = useSessionUser();
  const mutation = useTripAction(user);
  const [open, setOpen] = useState<OpenDialog>(null);
  const [done, setDone] = useState<string | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const step = primaryStep(trip);
  const canDelay = canPerform(trip, 'report_delay');
  const canProgress = canPerform(trip, 'report_progress');
  if (!step && !canDelay && !canProgress) return null;

  const openDialog = (d: OpenDialog) => {
    setDone(null);
    setPanelError(null);
    setDialogError(null);
    setOpen(d);
  };
  const close = () => {
    if (!mutation.isPending) setOpen(null);
  };

  async function run(action: TripAction) {
    setDialogError(null);
    try {
      await mutation.mutateAsync({ tripId: trip.id, action });
      setOpen(null);
      setDone(describeActionDone(action.type));
    } catch (err) {
      // Connection problems: keep the form open so the driver can retry.
      if (err instanceof ApiError && err.retryable) {
        setDialogError(`${describeError(err)} Your details are kept — try again when you have signal.`);
      } else {
        setOpen(null);
        setPanelError(describeError(err));
      }
    }
  }

  const pending = mutation.isPending;

  return (
    <div className={styles.actions}>
      {done && (
        <Notice tone="success" role="status">
          {done}
        </Notice>
      )}
      {panelError && (
        <Notice tone="critical" role="alert" title="Update not saved">
          {panelError}
        </Notice>
      )}

      {step && (
        <Button size="lg" fullWidth onClick={() => openDialog('step')}>
          {step.label}
        </Button>
      )}
      {(canDelay || canProgress) && (
        <div className={styles.secondaryActions}>
          {canProgress && (
            <Button variant="secondary" icon={<Gauge size={18} aria-hidden="true" />} onClick={() => openDialog('progress')}>
              Update progress
            </Button>
          )}
          {canDelay && (
            <Button variant="danger" icon={<TriangleAlert size={18} aria-hidden="true" />} onClick={() => openDialog('delay')}>
              Report delay
            </Button>
          )}
        </div>
      )}

      {step && (
        <StepDialog
          open={open === 'step'}
          trip={trip}
          step={step}
          pending={pending}
          error={dialogError}
          onClose={close}
          onConfirm={run}
        />
      )}
      <DelayDialog open={open === 'delay'} trip={trip} pending={pending} error={dialogError} onClose={close} onConfirm={run} />
      <ProgressDialog open={open === 'progress'} trip={trip} pending={pending} error={dialogError} onClose={close} onConfirm={run} />
    </div>
  );
}

interface DialogBaseProps {
  open: boolean;
  trip: Trip;
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: (action: TripAction) => void;
}

type FormProps = Pick<DialogBaseProps, 'trip' | 'error' | 'onConfirm'> & { formId: string };

function DialogFooter({ pending, onClose, confirmLabel, formId }: { pending: boolean; onClose: () => void; confirmLabel: string; formId: string }) {
  return (
    <>
      <Button variant="secondary" onClick={onClose} disabled={pending}>
        Cancel
      </Button>
      <Button type="submit" form={formId} loading={pending}>
        {confirmLabel}
      </Button>
    </>
  );
}

function FormError({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <Notice tone="critical" role="alert" title="Not sent">
      {error}
    </Notice>
  );
}

/*
 * Each dialog body is its own component: <Dialog> mounts it only while open,
 * so every opening starts with a clean form.
 */

function StepDialog({ step, open, trip, pending, error, onClose, onConfirm }: DialogBaseProps & { step: PrimaryStep }) {
  const formId = `step-form-${trip.id}`;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={step.confirmTitle}
      description={step.confirmBody(trip)}
      dismissible={!pending}
      footer={
        <DialogFooter
          pending={pending}
          onClose={onClose}
          confirmLabel={step.type === 'complete' ? 'Complete delivery' : 'Confirm'}
          formId={formId}
        />
      }
    >
      {step.type === 'complete' ? (
        <DeliveryForm formId={formId} trip={trip} error={error} onConfirm={onConfirm} />
      ) : (
        <form
          id={formId}
          noValidate
          className={styles.stack}
          onSubmit={(e) => {
            e.preventDefault();
            onConfirm({ type: step.type } as TripAction);
          }}
        >
          <FormError error={error} />
          <p className={styles.muted}>
            {trip.reference} · {trip.origin.city} → {trip.destination.city}
          </p>
        </form>
      )}
    </Dialog>
  );
}

function DeliveryForm({ formId, error, onConfirm }: FormProps) {
  const [receivedBy, setReceivedBy] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<ReturnType<typeof validateDelivery>>({});
  const [attempted, setAttempted] = useState(false);
  return (
    <form
      id={formId}
      noValidate
      className={styles.stack}
      onSubmit={(e) => {
        e.preventDefault();
        setAttempted(true);
        const found = validateDelivery({ receivedBy, note });
        setErrors(found);
        if (Object.keys(found).length) return;
        onConfirm({ type: 'complete', receivedBy, note });
      }}
    >
      <FormError error={error} />
      <TextField
        label="Received by"
        hint="Full name of the person who signed for the cargo"
        autoComplete="off"
        value={receivedBy}
        error={errors.receivedBy}
        onChange={(e) => {
          setReceivedBy(e.target.value);
          if (attempted) setErrors(validateDelivery({ receivedBy: e.target.value, note }));
        }}
      />
      <TextArea
        label="Delivery note (optional)"
        hint="E.g. damaged packaging, short delivery"
        maxLength={NOTE_MAX_LENGTH}
        value={note}
        error={errors.note}
        onChange={(e) => {
          setNote(e.target.value);
          if (attempted) setErrors(validateDelivery({ receivedBy, note: e.target.value }));
        }}
      />
      <Notice tone="neutral">Photo and signature proof of delivery are planned for a later stage.</Notice>
    </form>
  );
}

function DelayDialog({ open, trip, pending, error, onClose, onConfirm }: DialogBaseProps) {
  const formId = `delay-form-${trip.id}`;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Report a delay"
      description="Your fleet manager is alerted straight away and the ETA is updated."
      dismissible={!pending}
      footer={<DialogFooter pending={pending} onClose={onClose} confirmLabel="Send delay report" formId={formId} />}
    >
      <DelayForm formId={formId} trip={trip} error={error} onConfirm={onConfirm} />
    </Dialog>
  );
}

function DelayForm({ formId, trip, error, onConfirm }: FormProps) {
  const [reason, setReason] = useState<DelayReason>();
  const [minutes, setMinutes] = useState<number>();
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<ReturnType<typeof validateDelay>>({});
  const [attempted, setAttempted] = useState(false);

  const update = (next: { reason?: DelayReason; minutes?: number; note?: string }) => {
    if (attempted) setErrors(validateDelay({ reason, minutes, note, ...next }));
  };
  const revisedEta = minutes ? new Date(Date.parse(trip.estimatedArrivalAt) + minutes * 60_000).toISOString() : null;

  return (
    <form
      id={formId}
      noValidate
      className={styles.stack}
      onSubmit={(e) => {
        e.preventDefault();
        setAttempted(true);
        const found = validateDelay({ reason, minutes, note });
        setErrors(found);
        if (Object.keys(found).length) return;
        onConfirm({ type: 'report_delay', reason: reason!, minutes: minutes!, note });
      }}
    >
      <FormError error={error} />
      <ChoiceGroup
        legend="Reason"
        name={`reason-${trip.id}`}
        options={DELAY_CHOICES}
        value={reason}
        columns={2}
        error={errors.reason}
        onChange={(v) => {
          setReason(v);
          update({ reason: v });
        }}
      />
      <ChoiceGroup
        legend="Expected delay"
        name={`minutes-${trip.id}`}
        options={MINUTE_CHOICES}
        value={minutes}
        columns={3}
        error={errors.minutes}
        onChange={(v) => {
          setMinutes(v);
          update({ minutes: v });
        }}
      />
      <TextArea
        label={reason === 'other' ? 'What is causing the delay?' : 'Note (optional)'}
        maxLength={NOTE_MAX_LENGTH}
        value={note}
        error={errors.note}
        onChange={(e) => {
          setNote(e.target.value);
          update({ note: e.target.value });
        }}
      />
      {revisedEta && (
        <p className={styles.etaPreview} aria-live="polite">
          Revised ETA: <strong>{formatClock(revisedEta)}</strong> (was {formatClock(trip.estimatedArrivalAt)})
        </p>
      )}
    </form>
  );
}

function ProgressDialog({ open, trip, pending, error, onClose, onConfirm }: DialogBaseProps) {
  const formId = `progress-form-${trip.id}`;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Update progress"
      description={`About how far along the route to ${trip.destination.city} are you?`}
      dismissible={!pending}
      footer={<DialogFooter pending={pending} onClose={onClose} confirmLabel="Send update" formId={formId} />}
    >
      <ProgressForm formId={formId} trip={trip} error={error} onConfirm={onConfirm} />
    </Dialog>
  );
}

function ProgressForm({ formId, trip, error, onConfirm }: FormProps) {
  const options = nextProgressOptions(trip).map((p) => ({
    value: p,
    label: p === 0.5 ? 'Halfway' : `${Math.round(p * 100)}%`,
  }));
  const [value, setValue] = useState<number>();
  const [missing, setMissing] = useState(false);
  return (
    <form
      id={formId}
      noValidate
      className={styles.stack}
      onSubmit={(e) => {
        e.preventDefault();
        if (value === undefined) return setMissing(true);
        onConfirm({ type: 'report_progress', progress: value });
      }}
    >
      <FormError error={error} />
      <ChoiceGroup
        legend="Distance covered"
        name={`progress-${trip.id}`}
        options={options}
        value={value}
        error={missing ? 'Choose how far along you are.' : undefined}
        onChange={(v) => {
          setValue(v);
          setMissing(false);
        }}
      />
      <p className={styles.muted}>This is your own estimate. GPS tracking is not connected yet.</p>
    </form>
  );
}
