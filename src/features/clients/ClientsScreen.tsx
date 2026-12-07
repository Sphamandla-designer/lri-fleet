import { Building2, Plus, SearchX } from 'lucide-react';
import { useState } from 'react';
import { paths } from '@/app/paths';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { PageHeader } from '@/components/layout/PageHeader';
import { ButtonLink, Card, EmptyState, SkeletonList, StatusChip, TextField } from '@/components/ui';
import { clientStatusMeta } from '@/domain/labels';
import { primaryContact } from '@/domain/clients';
import type { ClientStatus } from '@/domain/types';
import { MANAGER_BASE } from '@/app/navigation';
import { FilterTabs, RecordRow } from '../ops/components';
import { matches } from '../ops/formUtils';
import { useOpsData } from '../ops/useOpsData';
import styles from '../ops/Ops.module.css';

type Filter = 'all' | ClientStatus;
const OPEN = ['draft', 'submitted', 'confirmed', 'scheduled', 'in_progress', 'partially_fulfilled'];

export function ClientsScreen() {
  const state = useOpsData();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  return (
    <>
      <PageHeader
        title="Clients"
        back={{ to: `${MANAGER_BASE}/more`, label: 'More' }}
        description="Client organisations, contacts and their transport orders."
        actions={
          <ButtonLink to={paths.clientNew} icon={<Plus size={18} aria-hidden="true" />}>
            New client
          </ButtonLink>
        }
      />
      <QueryBoundary
        state={state}
        compact={false}
        errorTitle="Couldn’t load clients"
        loading={
          <Card>
            <SkeletonList rows={5} rowHeight={56} label="Loading clients" />
          </Card>
        }
        isEmpty={(d) => d.clients.length === 0}
        empty={
          <Card>
            <EmptyState
              icon={<Building2 size={22} />}
              title="No clients yet"
              description="Add a client before creating transport orders for them."
              action={<ButtonLink to={paths.clientNew}>New client</ButtonLink>}
            />
          </Card>
        }
      >
        {(d) => {
          const count = (s: Filter) => d.clients.filter((c) => s === 'all' || c.status === s).length;
          const shown = d.clients
            .filter((c) => filter === 'all' || c.status === filter)
            .filter((c) => matches(query, c.name, c.legalName, c.address.city, c.industry, ...c.contacts.map((x) => x.name)))
            .sort((a, b) => a.name.localeCompare(b.name));
          return (
            <>
              <div className={styles.toolbar}>
                <TextField
                  label="Search clients"
                  type="search"
                  placeholder="Name, city, contact…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <FilterTabs
                label="Filter by status"
                value={filter}
                onChange={setFilter}
                tabs={[
                  { value: 'all', label: 'All', count: count('all') },
                  { value: 'active', label: 'Active', count: count('active') },
                  { value: 'on_hold', label: 'On hold', count: count('on_hold') },
                  { value: 'inactive', label: 'Inactive', count: count('inactive') },
                ]}
              />
              <Card padded={false}>
                {shown.length === 0 ? (
                  <EmptyState icon={<SearchX size={22} />} title="No matching clients" description="Try another name or filter." />
                ) : (
                  <ul className={styles.list} aria-label="Clients">
                    {shown.map((c) => {
                      const open = d.orders.filter((o) => o.clientId === c.id && OPEN.includes(o.status)).length;
                      const contact = primaryContact(c);
                      const meta = clientStatusMeta[c.status];
                      return (
                        <li key={c.id}>
                          <RecordRow
                            to={paths.client(c.id)}
                            top={
                              <>
                                <span className={styles.rowTitle}>{c.name}</span>
                                {c.status !== 'active' && <StatusChip tone={meta.tone}>{meta.label}</StatusChip>}
                              </>
                            }
                            main={`${c.address.city}${c.industry ? ` · ${c.industry}` : ''}`}
                            meta={`${contact ? `${contact.name} · ` : ''}${open} open order${open === 1 ? '' : 's'}`}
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
