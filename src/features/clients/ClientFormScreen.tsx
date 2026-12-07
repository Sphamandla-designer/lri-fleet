import { Plus, SearchX, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { paths } from '@/app/paths';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, ButtonLink, Card, Checkbox, EmptyState, Notice, Select, SkeletonList, TextArea, TextField } from '@/components/ui';
import { validateClient, type ClientInput } from '@/domain/clients';
import { clientStatusMeta } from '@/domain/labels';
import type { Client, ClientStatus } from '@/domain/types';
import { describeError, fieldErrorsOf } from '@/services/api/errors';
import { useCreateClient, useUpdateClient } from '@/services/queries';
import { flash } from '@/state/flash';
import { useSessionUser } from '@/state/useAuth';
import { FormSection } from '../ops/components';
import { focusFirstError, newIdempotencyKey } from '../ops/formUtils';
import { PlaceFields } from '../ops/PlaceFields';
import { emptyPlace, toPlaceForm, type PlaceForm } from '../ops/placeForm';
import { useOpsData, type OpsData } from '../ops/useOpsData';
import styles from '../ops/Ops.module.css';

interface ContactForm {
  id?: string;
  name: string;
  role: string;
  phone: string;
  email: string;
  isPrimary: boolean;
}

interface ClientForm {
  name: string;
  legalName: string;
  registrationNumber: string;
  vatNumber: string;
  industry: string;
  status: ClientStatus;
  address: PlaceForm;
  contacts: ContactForm[];
  internalNotes: string;
}

const blankContact = (isPrimary: boolean): ContactForm => ({ name: '', role: '', phone: '', email: '', isPrimary });

function toForm(c?: Client): ClientForm {
  if (!c) {
    return { name: '', legalName: '', registrationNumber: '', vatNumber: '', industry: '', status: 'active', address: emptyPlace(), contacts: [blankContact(true)], internalNotes: '' };
  }
  return {
    name: c.name,
    legalName: c.legalName ?? '',
    registrationNumber: c.registrationNumber ?? '',
    vatNumber: c.vatNumber ?? '',
    industry: c.industry ?? '',
    status: c.status,
    address: toPlaceForm(c.address),
    contacts: c.contacts.map((x) => ({ id: x.id, name: x.name, role: x.role ?? '', phone: x.phone, email: x.email ?? '', isPrimary: x.isPrimary })),
    internalNotes: c.internalNotes ?? '',
  };
}

const toInput = (f: ClientForm): ClientInput => ({ ...f, address: { ...f.address } });

const STATUS_OPTIONS = (Object.keys(clientStatusMeta) as ClientStatus[]).map((s) => ({ value: s, label: clientStatusMeta[s].label }));

export function ClientFormScreen() {
  const { clientId } = useParams();
  const state = useOpsData();
  const editing = Boolean(clientId);
  const back = editing && clientId ? { to: paths.client(clientId), label: 'Client' } : { to: paths.clients, label: 'Clients' };
  return (
    <>
      <PageHeader title={editing ? 'Edit client' : 'New client'} back={back} description="Fields marked * are required." />
      <QueryBoundary
        state={state}
        compact={false}
        loading={
          <Card>
            <SkeletonList rows={4} rowHeight={56} label="Loading" />
          </Card>
        }
        isEmpty={(d) => editing && !d.clientById.has(clientId!)}
        empty={
          <Card>
            <EmptyState icon={<SearchX size={22} />} title="Client not found" action={<ButtonLink to={paths.clients}>Back to clients</ButtonLink>} />
          </Card>
        }
      >
        {(d) => <ClientFormBody key={clientId ?? 'new'} data={d} client={clientId ? d.clientById.get(clientId) : undefined} />}
      </QueryBoundary>
    </>
  );
}

function ClientFormBody({ data, client }: { data: OpsData; client?: Client }) {
  const user = useSessionUser();
  const navigate = useNavigate();
  const create = useCreateClient(user);
  const update = useUpdateClient(user);
  const [form, setForm] = useState(() => toForm(client));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [attempted, setAttempted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [key] = useState(newIdempotencyKey);
  const formRef = useRef<HTMLFormElement>(null);
  const pending = create.isPending || update.isPending;

  const change = (next: Partial<ClientForm>) => {
    const merged = { ...form, ...next };
    setForm(merged);
    if (attempted) setErrors(validateClient(data, toInput(merged), client?.id));
  };
  const setContact = (i: number, patch: Partial<ContactForm>) =>
    change({
      contacts: form.contacts.map((c, j) => {
        if (patch.isPrimary) return j === i ? { ...c, ...patch } : { ...c, isPrimary: false };
        return j === i ? { ...c, ...patch } : c;
      }),
    });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    setAttempted(true);
    setServerError(null);
    const input = toInput(form);
    const found = validateClient(data, input, client?.id);
    setErrors(found);
    if (Object.keys(found).length) return focusFirstError(formRef.current);
    try {
      const saved = client ? await update.mutateAsync({ id: client.id, input }) : await create.mutateAsync({ input, key });
      flash.show(client ? `${saved.name} updated.` : `${saved.name} added.`);
      navigate(paths.client(saved.id));
    } catch (err) {
      setErrors(fieldErrorsOf(err));
      setServerError(describeError(err));
      focusFirstError(formRef.current);
    }
  }

  return (
    <form ref={formRef} className={styles.form} noValidate onSubmit={submit} aria-label={client ? 'Edit client' : 'New client'}>
      {serverError && (
        <Notice tone="critical" role="alert" title="Not saved">
          {serverError}
        </Notice>
      )}
      <FormSection title="Organisation">
        <div className={styles.grid}>
          <TextField className={styles.span2} label="Trading name *" value={form.name} onChange={(e) => change({ name: e.target.value })} error={errors.name} />
          <TextField className={styles.span2} label="Registered name" value={form.legalName} onChange={(e) => change({ legalName: e.target.value })} error={errors.legalName} />
          <TextField label="Company registration no." hint="YYYY/NNNNNN/NN" value={form.registrationNumber} onChange={(e) => change({ registrationNumber: e.target.value })} error={errors.registrationNumber} />
          <TextField label="VAT number" hint="10 digits, starts with 4" inputMode="numeric" value={form.vatNumber} onChange={(e) => change({ vatNumber: e.target.value })} error={errors.vatNumber} />
          <TextField label="Industry" value={form.industry} onChange={(e) => change({ industry: e.target.value })} />
          <Select
            label="Account status *"
            hint={form.status === 'active' ? undefined : 'New orders are blocked unless the client is active.'}
            options={STATUS_OPTIONS}
            value={form.status}
            onChange={(e) => change({ status: e.target.value as ClientStatus })}
          />
        </div>
      </FormSection>

      <FormSection title="Address">
        <PlaceFields value={form.address} onChange={(address) => change({ address })} errors={errors} path="address" nameLabel="Site name (e.g. Head office)" />
      </FormSection>

      <FormSection title="Contacts" hint="One contact is the primary contact for this client.">
        {errors.contacts && (
          <Notice tone="critical" role="alert">
            {errors.contacts}
          </Notice>
        )}
        {form.contacts.map((c, i) => (
          <div key={c.id ?? `new-${i}`} className={styles.repeat}>
            <div className={styles.repeatHead}>
              <span>Contact {i + 1}</span>
              {form.contacts.length > 1 && (
                <Button variant="ghost" size="sm" icon={<Trash2 size={16} aria-hidden="true" />} onClick={() => change({ contacts: form.contacts.filter((_, j) => j !== i) })}>
                  Remove
                </Button>
              )}
            </div>
            <div className={styles.grid}>
              <TextField label="Name *" value={c.name} onChange={(e) => setContact(i, { name: e.target.value })} error={errors[`contacts.${i}.name`]} />
              <TextField label="Role" value={c.role} onChange={(e) => setContact(i, { role: e.target.value })} error={errors[`contacts.${i}.role`]} />
              <TextField label="Phone *" type="tel" autoComplete="tel" value={c.phone} onChange={(e) => setContact(i, { phone: e.target.value })} error={errors[`contacts.${i}.phone`]} />
              <TextField label="Email" type="email" autoComplete="email" value={c.email} onChange={(e) => setContact(i, { email: e.target.value })} error={errors[`contacts.${i}.email`]} />
            </div>
            <Checkbox label="Primary contact" checked={c.isPrimary} onChange={(e) => setContact(i, { isPrimary: e.target.checked })} />
          </div>
        ))}
        <div>
          <Button variant="secondary" icon={<Plus size={18} aria-hidden="true" />} onClick={() => change({ contacts: [...form.contacts, blankContact(form.contacts.length === 0)] })}>
            Add contact
          </Button>
        </div>
      </FormSection>

      <FormSection title="Internal notes" hint="Visible to LRI staff only — never shown to the client.">
        <TextArea label="Notes" maxLength={500} value={form.internalNotes} onChange={(e) => change({ internalNotes: e.target.value })} error={errors.internalNotes} />
      </FormSection>

      <div className={styles.formActions}>
        <ButtonLink variant="secondary" to={client ? paths.client(client.id) : paths.clients}>
          Cancel
        </ButtonLink>
        <Button type="submit" loading={pending}>
          {client ? 'Save changes' : 'Add client'}
        </Button>
      </div>
    </form>
  );
}
