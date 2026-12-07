import { useState } from 'react';
import { Link } from 'react-router';
import { paths } from '@/app/paths';
import { Button, Card, CardHeader, Notice, StatusChip } from '@/components/ui';
import { approvalBlocker } from '@/domain/amendments';
import type { AmendmentTripImpact, OrderAmendment } from '@/domain/types';
import { formatDateTime } from '@/lib/format';
import { describeError } from '@/services/api/errors';
import { useApproveAmendment, useRejectAmendment } from '@/services/queries';
import { flash } from '@/state/flash';
import { useSessionUser } from '@/state/useAuth';
import { ConfirmDialog } from '../ops/ConfirmDialog';
import { ChangeList } from '../ops/HistoryList';
import { ReasonDialog } from '../ops/ReasonDialog';
import type { OpsData } from '../ops/useOpsData';
import styles from '../ops/Ops.module.css';

const IMPACT: Record<AmendmentTripImpact['impact'], { label: string; tone: 'warning' | 'critical' | 'neutral' }> = {
  replan: { label: 'Must be re-planned', tone: 'warning' },
  blocked: { label: 'Blocks approval', tone: 'critical' },
  none: { label: 'Not affected', tone: 'neutral' },
};

const STATUS = {
  pending: { label: 'Awaiting review', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'neutral' },
} as const;

/** One amendment: what changes, why, which trips it affects, and the review decision. */
export function AmendmentCard({ data, amendment: a }: { data: OpsData; amendment: OrderAmendment }) {
  const user = useSessionUser();
  const approve = useApproveAmendment(user);
  const reject = useRejectAmendment(user);
  const [dialog, setDialog] = useState<'approve' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pending = a.status === 'pending';
  const blocker = pending ? approvalBlocker(data, a) : null;
  const order = data.orderById.get(a.orderId);
  // Pending: show live impact. Decided: show impact at decision time.
  const impacts = a.impacts;
  const titleId = `amendment-${a.id}`;
  const close = () => {
    if (!approve.isPending && !reject.isPending) setDialog(null);
  };

  return (
    <Card as="section" aria-labelledby={titleId}>
      <CardHeader title={`Amendment ${a.reference}`} titleId={titleId} action={<StatusChip tone={STATUS[a.status].tone}>{STATUS[a.status].label}</StatusChip>} />
      <p className={styles.muted}>
        Requested {formatDateTime(a.requestedAt)} by {a.requestedBy.name} ({a.requestedBy.role})
      </p>
      <p style={{ marginTop: 8 }}>
        <strong>Reason:</strong> {a.reason}
      </p>
      <ChangeList changes={a.changes} />
      {impacts.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <p className={styles.subhead}>Trips carrying this order</p>
          <ul className={styles.reasons} aria-label={`Trips affected by ${a.reference}`}>
            {impacts.map((i) => (
              <li key={i.tripId} className={styles.inline}>
                <Link className={styles.tapLink} to={paths.trip(i.tripId)}>
                  {i.tripReference}
                </Link>
                <StatusChip tone={pending ? IMPACT[i.impact].tone : 'neutral'}>
                  {pending ? IMPACT[i.impact].label : i.impact === 'replan' ? 'Re-plan required on approval' : i.impact === 'blocked' ? 'Was blocking' : 'Not affected'}
                </StatusChip>
              </li>
            ))}
          </ul>
        </div>
      )}
      {a.status !== 'pending' && a.reviewedBy && (
        <p className={styles.muted} style={{ marginTop: 8 }}>
          {a.status === 'approved' ? 'Approved' : 'Rejected'} {formatDateTime(a.reviewedAt!)} by {a.reviewedBy.name}
          {a.reviewNote ? ` — ${a.reviewNote}` : ''}
        </p>
      )}
      {pending && (
        <>
          {blocker && (
            <div style={{ marginTop: 12 }}>
              <Notice tone="critical" title="Can’t be approved yet">
                {blocker}
              </Notice>
            </div>
          )}
          <div className={styles.actionBar} style={{ marginTop: 12 }}>
            <Button
              onClick={() => {
                setError(null);
                setDialog('approve');
              }}
              disabled={Boolean(blocker)}
            >
              Approve amendment
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setError(null);
                setDialog('reject');
              }}
            >
              Reject
            </Button>
          </div>
        </>
      )}
      <ConfirmDialog
        open={dialog === 'approve'}
        title={`Approve ${a.reference}?`}
        description={`The changes are applied to ${order?.reference ?? 'the order'}. Previous values stay in the order history.`}
        confirmLabel="Approve amendment"
        pending={approve.isPending}
        error={error}
        onClose={close}
        onConfirm={async () => {
          try {
            const done = await approve.mutateAsync({ id: a.id });
            setDialog(null);
            const replan = done.impacts.filter((i) => i.impact === 'replan').map((i) => i.tripReference);
            flash.show(`Amendment ${a.reference} approved.${replan.length ? ` Re-plan ${replan.join(', ')} before dispatch.` : ''}`);
          } catch (err) {
            setError(describeError(err));
          }
        }}
      >
        {impacts.some((i) => i.impact === 'replan') && (
          <Notice tone="warning">
            {impacts
              .filter((i) => i.impact === 'replan')
              .map((i) => i.tripReference)
              .join(', ')}{' '}
            will need to be re-planned before dispatch.
          </Notice>
        )}
      </ConfirmDialog>
      <ReasonDialog
        open={dialog === 'reject'}
        title={`Reject ${a.reference}?`}
        description="The order stays as it is."
        label="Reason for rejecting *"
        confirmLabel="Reject amendment"
        pending={reject.isPending}
        error={error}
        onClose={close}
        onConfirm={async (reason) => {
          try {
            await reject.mutateAsync({ id: a.id, reason });
            setDialog(null);
            flash.show(`Amendment ${a.reference} rejected. The order is unchanged.`, 'info');
          } catch (err) {
            setError(describeError(err));
          }
        }}
      />
    </Card>
  );
}
