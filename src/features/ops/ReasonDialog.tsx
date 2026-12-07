import { useState, type ReactNode } from 'react';
import { Button, Dialog, Notice, TextArea } from '@/components/ui';
import styles from './Ops.module.css';

interface ReasonDialogProps {
  open: boolean;
  title: string;
  description?: ReactNode;
  label: string;
  confirmLabel: string;
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: (reason: string) => void;
  children?: ReactNode;
}

/** Confirmation that needs a written reason (cancel, reject). */
export function ReasonDialog(props: ReasonDialogProps) {
  const { open, title, description, pending, onClose, confirmLabel } = props;
  const formId = `reason-${title.replace(/\W+/g, '-').toLowerCase()}`;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      dismissible={!pending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Keep it
          </Button>
          <Button type="submit" form={formId} variant="danger" loading={pending}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <ReasonForm formId={formId} {...props} />
    </Dialog>
  );
}

function ReasonForm({ formId, label, error, onConfirm, children }: ReasonDialogProps & { formId: string }) {
  const [reason, setReason] = useState('');
  const [missing, setMissing] = useState<string | null>(null);
  return (
    <form
      id={formId}
      noValidate
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        const t = reason.trim();
        if (t.length < 3) return setMissing('Give a short reason (at least 3 characters).');
        onConfirm(t);
      }}
    >
      {error && (
        <Notice tone="critical" role="alert" title="Not saved">
          {error}
        </Notice>
      )}
      {children}
      <TextArea
        label={label}
        maxLength={280}
        value={reason}
        error={missing ?? undefined}
        onChange={(e) => {
          setReason(e.target.value);
          setMissing(null);
        }}
      />
    </form>
  );
}
