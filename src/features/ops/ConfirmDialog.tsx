import type { ReactNode } from 'react';
import { Button, Dialog, Notice } from '@/components/ui';

/** Simple yes/no confirmation for an operations action. */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  pending,
  error,
  onClose,
  onConfirm,
  children,
}: {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void;
  children?: ReactNode;
}) {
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
            Back
          </Button>
          <Button onClick={onConfirm} loading={pending}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {(error || children) && (
        <>
          {error && (
            <Notice tone="critical" role="alert" title="Not saved">
              {error}
            </Notice>
          )}
          {children}
        </>
      )}
    </Dialog>
  );
}
