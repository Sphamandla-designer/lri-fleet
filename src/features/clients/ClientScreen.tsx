import { ClipboardPlus, Pencil, SearchX } from 'lucide-react';
import { useParams } from 'react-router';
import { paths } from '@/app/paths';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { PageHeader } from '@/components/layout/PageHeader';
import { ButtonLink, Card, CardHeader, EmptyState, Notice, SkeletonList, StatusChip } from '@/components/ui';
import { clientStatusMeta, clientUserRoleLabel, formatQuantity, orderStatusMeta, tripStatusMeta } from '@/domain/labels';
import { tripsCarryingOrder } from '@/domain/orders';
import { formatDate, formatDateTime } from '@/lib/format';
import { Facts, RecordRow } from '../ops/components';
import { useOpsData } from '../ops/useOpsData';
import styles from '../ops/Ops.module.css';

export function ClientScreen() {
  const { clientId } = useParams();
  const state = useOpsData();
  const back = { to: paths.clients, label: 'Clients' };
  return (
    <QueryBoundary
      state={state}
      compact={false}
      loading={
        <>
          <PageHeader title="Client" back={back} />
          <Card>
            <SkeletonList rows={4} rowHeight={56} label="Loading client" />
          </Card>
        </>
      }
      isEmpty={(d) => !d.clientById.has(clientId ?? '')}
      empty={
        <>
          <PageHeader title="Client not found" back={back} />
          <Card>
            <EmptyState icon={<SearchX size={22} />} title="This client doesn’t exist" action={<ButtonLink to={paths.clients}>Back to clients</ButtonLink>} />
          </Card>
        </>
      }
    >
      {(d) => {
        const c = d.clientById.get(clientId!)!;
        const meta = clientStatusMeta[c.status];
        const orders = d.orders.filter((o) => o.clientId === c.id).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
        const trips = [...new Map(orders.flatMap((o) => tripsCarryingOrder(d.trips, o.id)).map((t) => [t.id, t])).values()].sort(
          (a, b) => Date.parse(b.plannedDepartureAt) - Date.parse(a.plannedDepartureAt),
        );
        const users = d.clientUsers.filter((u) => u.organisationId === c.id);
        return (
          <>
            <PageHeader
              title={c.name}
              back={back}
              description={
                <span className={styles.inline}>
                  <StatusChip tone={meta.tone}>{meta.label}</StatusChip>
                  {c.industry}
                </span>
              }
              actions={
                <div className={styles.actionBar}>
                  <ButtonLink variant="secondary" to={paths.clientEdit(c.id)} icon={<Pencil size={18} aria-hidden="true" />}>
                    Edit
                  </ButtonLink>
                  {c.status === 'active' && (
                    <ButtonLink to={paths.orderNew(c.id)} icon={<ClipboardPlus size={18} aria-hidden="true" />}>
                      New order
                    </ButtonLink>
                  )}
                </div>
              }
            />
            <div className={styles.twoCol}>
              <div className={styles.stack}>
                {c.status !== 'active' && (
                  <Notice tone="warning" title={`Client ${meta.label.toLowerCase()}`}>
                    New transport orders can’t be created for this client until it is active again.
                  </Notice>
                )}
                <Card as="section" aria-labelledby="client-orders">
                  <CardHeader title="Transport orders" titleId="client-orders" count={orders.length} />
                  {orders.length === 0 ? (
                    <EmptyState compact title="No orders yet" />
                  ) : (
                    <ul className={styles.list} aria-label="Client orders">
                      {orders.map((o) => (
                        <li key={o.id}>
                          <RecordRow
                            to={paths.order(o.id)}
                            top={
                              <>
                                <span className={styles.rowTitle}>{o.reference}</span>
                                <StatusChip tone={orderStatusMeta[o.status].tone}>{orderStatusMeta[o.status].label}</StatusChip>
                              </>
                            }
                            main={`${o.collection.place.city} → ${o.delivery.place.city}`}
                            meta={`${formatQuantity(o.cargo.quantity, o.cargo.unit)} ${o.cargo.description.toLowerCase()} · collect ${formatDate(o.collectionDate)}`}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
                <Card as="section" aria-labelledby="client-trips">
                  <CardHeader title="Transport history" titleId="client-trips" count={trips.length} subtitle="Trips that carried this client’s cargo" />
                  {trips.length === 0 ? (
                    <EmptyState compact title="No trips yet" />
                  ) : (
                    <ul className={styles.list} aria-label="Client trips">
                      {trips.map((t) => (
                        <li key={t.id}>
                          <RecordRow
                            to={paths.trip(t.id)}
                            top={
                              <>
                                <span className={styles.rowTitle}>{t.reference}</span>
                                <StatusChip tone={tripStatusMeta[t.status].tone}>{tripStatusMeta[t.status].label}</StatusChip>
                              </>
                            }
                            main={`${t.origin.city} → ${t.stops.at(-1)?.place.city}`}
                            meta={`Departs ${formatDateTime(t.plannedDepartureAt)}`}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>
              <div className={styles.stack}>
                <Card as="section" aria-labelledby="client-details">
                  <CardHeader title="Details" titleId="client-details" />
                  <Facts
                    items={[
                      ['Registered name', c.legalName],
                      ['Registration no.', c.registrationNumber],
                      ['VAT number', c.vatNumber],
                      ['Address', [c.address.street, c.address.suburb, c.address.city, c.address.province, c.address.postalCode].filter(Boolean).join(', ')],
                      ['Client since', formatDate(c.createdAt)],
                    ]}
                  />
                </Card>
                <Card as="section" aria-labelledby="client-contacts">
                  <CardHeader title="Contacts" titleId="client-contacts" count={c.contacts.length} />
                  {c.contacts.map((x) => (
                    <div key={x.id} className={styles.block}>
                      <p className={styles.blockTitle}>
                        {x.name}
                        {x.isPrimary && <StatusChip tone="info">Primary</StatusChip>}
                      </p>
                      <Facts
                        items={[
                          ['Role', x.role],
                          ['Phone', <a href={`tel:${x.phone.replace(/\s/g, '')}`}>{x.phone}</a>],
                          ['Email', x.email ? <a href={`mailto:${x.email}`}>{x.email}</a> : undefined],
                        ]}
                      />
                    </div>
                  ))}
                </Card>
                {c.internalNotes && (
                  <Card as="section" aria-labelledby="client-notes">
                    <CardHeader title="Internal notes" titleId="client-notes" subtitle="LRI staff only" />
                    <p>{c.internalNotes}</p>
                  </Card>
                )}
                <Card as="section" aria-labelledby="client-portal">
                  <CardHeader title="Client portal users" titleId="client-portal" subtitle="Planned — the client portal is not built yet" />
                  {users.length === 0 ? (
                    <p className={styles.muted}>No portal users recorded.</p>
                  ) : (
                    <ul className={styles.list} aria-label="Portal users">
                      {users.map((u) => (
                        <li key={u.id} style={{ padding: '8px 0' }}>
                          <p className={styles.rowMain}>{u.name}</p>
                          <p className={styles.rowMeta}>
                            {clientUserRoleLabel[u.role]} · {u.status === 'active' ? 'Active' : u.status === 'invited' ? 'Invited' : 'Disabled'}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className={styles.muted} style={{ marginTop: 8 }}>
                    When the portal is built, these users will only see this client’s shipments, and requests they submit will wait for
                    manager review.
                  </p>
                </Card>
              </div>
            </div>
          </>
        );
      }}
    </QueryBoundary>
  );
}
