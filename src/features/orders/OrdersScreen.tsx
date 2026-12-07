import { ClipboardList, Plus, SearchX } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { paths } from '@/app/paths';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { PageHeader } from '@/components/layout/PageHeader';
import { ButtonLink, Card, EmptyState, SkeletonList, StatusChip, TextField } from '@/components/ui';
import { formatQuantity, orderStatusMeta } from '@/domain/labels';
import { CLOSED_STATUSES, orderFulfilment, orderIssues } from '@/domain/orders';
import { needsPlanning } from './orderUtils';
import type { OrderAmendment, TransportOrder, Trip } from '@/domain/types';
import { formatDateTime } from '@/lib/format';
import { FilterTabs, RecordRow } from '../ops/components';
import { matches } from '../ops/formUtils';
import { useOpsData } from '../ops/useOpsData';
import styles from '../ops/Ops.module.css';

type Filter = 'open' | 'review' | 'to_plan' | 'active' | 'drafts' | 'delivered' | 'cancelled' | 'all';
const FILTERS: Filter[] = ['open', 'review', 'to_plan', 'active', 'drafts', 'delivered', 'cancelled', 'all'];
const LABEL: Record<Filter, string> = {
  open: 'Open',
  review: 'Awaiting review',
  to_plan: 'Needs planning',
  active: 'Scheduled & under way',
  drafts: 'Drafts',
  delivered: 'Delivered & closed',
  cancelled: 'Cancelled',
  all: 'All',
};

function inFilter(f: Filter, o: TransportOrder, trips: readonly Trip[], amendments: readonly OrderAmendment[]) {
  switch (f) {
    case 'open':
      return !CLOSED_STATUSES.includes(o.status);
    case 'review':
      // Client requests and requested amendments both wait for a manager.
      return o.status === 'submitted' || amendments.some((a) => a.orderId === o.id && a.status === 'pending');
    case 'to_plan':
      return needsPlanning(o, trips);
    case 'active':
      return ['scheduled', 'in_progress', 'partially_fulfilled'].includes(o.status);
    case 'drafts':
      return o.status === 'draft';
    case 'delivered':
      return o.status === 'delivered' || o.status === 'closed_short';
    case 'cancelled':
      return o.status === 'cancelled';
    case 'all':
      return true;
  }
}

export function OrdersScreen() {
  const state = useOpsData();
  const [params, setParams] = useSearchParams();
  const filter = (FILTERS as string[]).includes(params.get('status') ?? '') ? (params.get('status') as Filter) : 'open';
  const [query, setQuery] = useState('');

  return (
    <>
      <PageHeader
        title="Orders"
        description="Transport orders from clients. An order can be split over several trips."
        actions={
          <ButtonLink to={paths.orderNew()} icon={<Plus size={18} aria-hidden="true" />}>
            New order
          </ButtonLink>
        }
      />
      <QueryBoundary
        state={state}
        compact={false}
        errorTitle="Couldn’t load orders"
        loading={
          <Card>
            <SkeletonList rows={5} rowHeight={64} label="Loading orders" />
          </Card>
        }
        isEmpty={(d) => d.orders.length === 0}
        empty={
          <Card>
            <EmptyState
              icon={<ClipboardList size={22} />}
              title="No orders yet"
              description="Create a transport order to start planning trips."
              action={<ButtonLink to={paths.orderNew()}>New order</ButtonLink>}
            />
          </Card>
        }
      >
        {(d) => {
          const shown = d.orders
            .filter((o) => inFilter(filter, o, d.trips, d.amendments))
            .filter((o) =>
              matches(query, o.reference, o.clientReference, d.clientById.get(o.clientId)?.name, o.cargo.description, o.collection.place.city, o.delivery.place.city),
            )
            .sort(
              (a, b) =>
                Number(b.priority === 'urgent') - Number(a.priority === 'urgent') || Date.parse(a.collectionDate) - Date.parse(b.collectionDate),
            );
          return (
            <>
              <div className={styles.toolbar}>
                <TextField
                  label="Search orders"
                  type="search"
                  placeholder="Reference, client, cargo, city…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <FilterTabs
                label="Filter orders"
                value={filter}
                onChange={(f) => setParams(f === 'open' ? {} : { status: f }, { replace: true })}
                tabs={FILTERS.map((f) => ({ value: f, label: LABEL[f], count: d.orders.filter((o) => inFilter(f, o, d.trips, d.amendments)).length }))}
              />
              <Card padded={false}>
                {shown.length === 0 ? (
                  <EmptyState icon={<SearchX size={22} />} title="No orders here" description="Try another filter or search." />
                ) : (
                  <ul className={styles.list} aria-label="Orders">
                    {shown.map((o) => {
                      const meta = orderStatusMeta[o.status];
                      const f = orderFulfilment(o, d.trips);
                      const plan = needsPlanning(o, d.trips);
                      const missing = o.status === 'draft' ? Object.keys(orderIssues(o, d, new Date())).length : 0;
                      return (
                        <li key={o.id}>
                          <RecordRow
                            to={paths.order(o.id)}
                            top={
                              <>
                                <span className={styles.rowTitle}>{o.reference}</span>
                                <StatusChip tone={meta.tone}>{meta.label}</StatusChip>
                                {o.priority === 'urgent' && <StatusChip tone="critical">Urgent</StatusChip>}
                                {plan && o.status !== 'confirmed' && <StatusChip tone="warning">{formatQuantity(f.unplanned, o.cargo.unit)} to plan</StatusChip>}
                                {o.status === 'draft' && missing > 0 && <StatusChip tone="warning">{missing} to complete</StatusChip>}
                                {d.amendments.some((a) => a.orderId === o.id && a.status === 'pending') && <StatusChip tone="warning">Amendment to review</StatusChip>}
                              </>
                            }
                            main={`${d.clientById.get(o.clientId)?.name ?? 'Unknown client'} · ${o.collection.place.city || '—'} → ${o.delivery.place.city || '—'}`}
                            meta={`${o.cargo.quantity > 0 ? formatQuantity(o.cargo.quantity, o.cargo.unit) : 'Quantity not set'} ${o.cargo.description.toLowerCase()} · collect ${formatDateTime(o.collectionDate)}${f.delivered ? ` · ${f.delivered} delivered` : ''}`}
                          />
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            </>
          );
        }}
      </QueryBoundary>
    </>
  );
}
