import { ScrollText, SearchX } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { MANAGER_BASE } from '@/app/navigation';
import { paths } from '@/app/paths';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, EmptyState, Notice, SkeletonList, TextField } from '@/components/ui';
import type { ActivityEvent, EntityRef } from '@/domain/types';
import { fromQuery } from '@/lib/combineQueries';
import { useActivity } from '@/services/queries';
import { FilterTabs } from '../ops/components';
import { matches } from '../ops/formUtils';
import { AUDIT_FILTER_LABEL, inAuditFilter, type AuditFilter } from './auditCategories';
import styles from '../ops/Ops.module.css';

const FILTERS: AuditFilter[] = ['key', 'orders', 'dispatch', 'deliveries', 'fleet', 'all'];
const ROLE = { manager: 'Manager', driver: 'Driver', client: 'Client', system: 'System' } as const;

const stamp = new Intl.DateTimeFormat('en-ZA', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });

function recordPath(ref: EntityRef | undefined): string | undefined {
  if (!ref) return undefined;
  switch (ref.kind) {
    case 'order':
      return paths.order(ref.id);
    case 'trip':
      return paths.trip(ref.id);
    case 'vehicle':
      return paths.vehicle(ref.id);
    case 'driver':
      return paths.driver(ref.id);
    case 'client':
      return paths.client(ref.id);
  }
}

/** Read-only audit trail: actor, timestamp, action and record for every operational change. */
export function AuditLogScreen() {
  const activity = useActivity();
  const [filter, setFilter] = useState<AuditFilter>('key');
  const [query, setQuery] = useState('');
  return (
    <>
      <PageHeader title="Audit log" back={{ to: `${MANAGER_BASE}/more`, label: 'More' }} description="Who changed what, and when. Entries can’t be edited or deleted." />
      <Notice tone="info">Prototype: the log is kept in this browser’s demo data only. A production audit trail must be stored and protected on the server.</Notice>
      <QueryBoundary
        state={fromQuery(activity)}
        compact={false}
        errorTitle="Couldn’t load the audit log"
        loading={
          <Card>
            <SkeletonList rows={6} rowHeight={64} label="Loading audit log" />
          </Card>
        }
        isEmpty={(list) => list.length === 0}
        empty={
          <Card>
            <EmptyState icon={<ScrollText size={22} />} title="No activity recorded yet" />
          </Card>
        }
      >
        {(list) => {
          const shown = list
            .filter((a) => inAuditFilter(a.type, filter))
            .filter((a) => matches(query, a.message, a.actorName, a.reference, ...(a.details ?? [])));
          return (
            <>
              <div className={styles.toolbar}>
                <TextField label="Search the log" type="search" placeholder="Reference, person, detail…" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
              <FilterTabs
                label="Filter audit entries"
                value={filter}
                onChange={setFilter}
                tabs={FILTERS.map((f) => ({ value: f, label: AUDIT_FILTER_LABEL[f], count: list.filter((a) => inAuditFilter(a.type, f)).length }))}
              />
              <Card padded={false}>
                {shown.length === 0 ? (
                  <EmptyState icon={<SearchX size={22} />} title="No matching entries" />
                ) : (
                  <ol className={styles.list} aria-label="Audit entries">
                    {shown.map((a) => (
                      <AuditEntry key={a.id} event={a} />
                    ))}
                  </ol>
                )}
              </Card>
            </>
          );
        }}
      </QueryBoundary>
    </>
  );
}

function AuditEntry({ event: a }: { event: ActivityEvent }) {
  const to = recordPath(a.related);
  return (
    <li className={styles.auditRow}>
      <p className={styles.rowMain} style={{ margin: 0 }}>
        {a.message}
      </p>
      <p className={styles.rowMeta}>
        <time dateTime={a.occurredAt}>{stamp.format(new Date(a.occurredAt))}</time> · {a.actorName} ({ROLE[a.actorRole]})
        {a.reference && (
          <>
            {' · '}
            {to ? (
              <Link className={styles.tapLink} to={to}>
                {a.reference}
              </Link>
            ) : (
              a.reference
            )}
          </>
        )}
      </p>
      {a.details && (
        <ul className={styles.auditDetails}>
          {a.details.map((d, i) => (
            <li key={i}>{d}</li>
          ))}
        </ul>
      )}
    </li>
  );
}
