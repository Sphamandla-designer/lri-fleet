import { useState } from 'react';
import { Button, Dialog, Notice, Select, TextArea } from '@/components/ui';
import { formatQuantity } from '@/domain/labels';
import { SHORT_CLOSURE_NOTES_MAX, SHORT_CLOSURE_REASON_LABEL, type OrderFulfilment } from '@/domain/orders';
import type { ShortClosureReason, TransportOrder } from '@/domain/types';
import { describeError, fieldErrorsOf } from '@/services/api/errors';
import { useCloseOrderShort } from '@/services/queries';
import { flash } from '@/state/flash';
import { useSessionUser } from '@/state/useAuth';
import styles from '../ops/Ops.module.css';

const REASONS = (Object.keys(SHORT_CLOSURE_REASON_LABEL) as ShortClosureReason[]).map((r) => ({ value: r, label: SHORT_CLOSURE_REASON_LABEL[r] }));

/** Manager authorises closing an order without delivering the outstanding quantity. */
export function ShortClosureDialog({ open, order, fulfilment: f, onClose }: { open: boolean; order: TransportOrder; fulfilment: OrderFulfilment; onClose: () => void }) {
  const user = useSessionUser();
  const mutation = useCloseOrderShort(user);
  const [reason, setReason] = useState<ShortClosureReason | ''>('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const formId = 'close-short';
  const unit = order.cargo.unit;
  const close = () => {
    if (mutation.isPending) return;
    setErrors({});
    setError(null);
    onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      title={`Close ${order.reference} short?`}
      description="The order is closed without delivering the outstanding quantity. This can’t be undone, and your name is recorded as the person who authorised it."
      dismissible={!mutation.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={mutation.isPending}>
            Keep open
          </Button>
          <Button type="submit" form={formId} variant="danger" loading={mutation.isPending}>
            Authorise closure
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className={styles.form}
        onSubmit={async (e) => {
          e.preventDefault();
          const found: Record<string, string> = {};
          if (!reason) found.reason = 'Choose why the order is being closed short.';
          if (reason === 'other' && !notes.trim()) found.notes = 'Explain the reason.';
          setErrors(found);
          if (Object.keys(found).length) return;
          try {
            await mutation.mutateAsync({ id: order.id, reason: reason as ShortClosureReason, notes });
            flash.show(`${order.reference} closed short. ${formatQuantity(f.outstanding, unit)} will not be delivered.`, 'info');
            onClose();
          } catch (err) {
            setErrors(fieldErrorsOf(err));
            setError(describeError(err));
          }
        }}
      >
        {error && (
          <Notice tone="critical" role="alert" title="Not closed">
            {error}
          </Notice>
        )}
        <Notice tone="warning">
          Delivered {formatQuantity(f.delivered, unit)} of {formatQuantity(f.ordered, unit)}. {formatQuantity(f.outstanding, unit)} will not be delivered.
        </Notice>
        <Select label="Reason *" placeholder="Choose a reason" options={REASONS} value={reason} error={errors.reason} onChange={(e) => setReason(e.target.value as ShortClosureReason)} />
        <TextArea
          label={reason === 'other' ? 'Notes *' : 'Notes'}
          hint="e.g. who at the client agreed, and when"
          maxLength={SHORT_CLOSURE_NOTES_MAX}
          value={notes}
          error={errors.notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </form>
    </Dialog>
  );
}
