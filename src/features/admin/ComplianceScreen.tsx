import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { MANAGER_BASE } from '@/app/navigation';
import { QueryBoundary } from '@/components/data/QueryBoundary';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button, Card, Checkbox, EmptyState, Notice, Select, SkeletonList, TextField } from '@/components/ui';
import { LICENCE_CODES, validateCompliance, VEHICLE_TYPES, type ComplianceSettings, type LicenceRule } from '@/domain/compliance';
import { licenceCodeLabel, vehicleTypeLabel } from '@/domain/labels';
import { fromQuery } from '@/lib/combineQueries';
import { formatDateTime } from '@/lib/format';
import { describeError, fieldErrorsOf } from '@/services/api/errors';
import { useCompliance, useUpdateCompliance } from '@/services/queries';
import { flash } from '@/state/flash';
import { useSessionUser } from '@/state/useAuth';
import { FormSection } from '../ops/components';
import { focusFirstError } from '../ops/formUtils';
import styles from '../ops/Ops.module.css';

const RULE_OPTIONS = [
  { value: 'ok', label: 'Allowed' },
  { value: 'check', label: 'Allowed — manager confirms' },
  { value: 'none', label: 'Not allowed' },
];

/** Configurable licence / vehicle compatibility and expiry thresholds. */
export function ComplianceScreen() {
  const query = useCompliance();
  return (
    <>
      <PageHeader
        title="Compliance rules"
        back={{ to: `${MANAGER_BASE}/more`, label: 'More' }}
        description="Which licence codes may drive which vehicle types, when a PrDP is required, and when expiry warnings start. Dispatch checks use these rules."
      />
      <QueryBoundary
        state={fromQuery(query)}
        compact={false}
        errorTitle="Couldn’t load compliance rules"
        loading={
          <Card>
            <SkeletonList rows={5} rowHeight={56} label="Loading compliance rules" />
          </Card>
        }
        isEmpty={() => false}
        empty={<EmptyState icon={<ShieldCheck size={22} />} title="No rules" />}
      >
        {(settings) => <ComplianceForm key={settings.updatedAt ?? 'default'} settings={settings} />}
      </QueryBoundary>
    </>
  );
}

interface Form {
  licenceRules: Record<string, string>;
  prdpRequired: ComplianceSettings['prdpRequired'];
  discWarningDays: string;
  documentWarningDays: string;
  confirmedByLri: boolean;
}

const cell = (t: string, c: string) => `${t}.${c}`;

function toForm(s: ComplianceSettings): Form {
  const licenceRules: Record<string, string> = {};
  for (const t of VEHICLE_TYPES) for (const c of LICENCE_CODES) licenceRules[cell(t, c)] = s.licenceRules[t]?.[c] ?? 'none';
  return {
    licenceRules,
    prdpRequired: { ...s.prdpRequired },
    discWarningDays: String(s.discWarningDays),
    documentWarningDays: String(s.documentWarningDays),
    confirmedByLri: s.confirmedByLri,
  };
}

function toSettings(f: Form): ComplianceSettings {
  const licenceRules = Object.fromEntries(
    VEHICLE_TYPES.map((t) => [
      t,
      Object.fromEntries(LICENCE_CODES.filter((c) => f.licenceRules[cell(t, c)] !== 'none').map((c) => [c, f.licenceRules[cell(t, c)] as LicenceRule])),
    ]),
  ) as ComplianceSettings['licenceRules'];
  const num = (v: string) => (v.trim() === '' ? NaN : Number(v));
  return {
    licenceRules,
    prdpRequired: f.prdpRequired,
    discWarningDays: num(f.discWarningDays),
    documentWarningDays: num(f.documentWarningDays),
    confirmedByLri: f.confirmedByLri,
  };
}

function ComplianceForm({ settings }: { settings: ComplianceSettings }) {
  const user = useSessionUser();
  const mutation = useUpdateCompliance(user);
  const [form, setForm] = useState(() => toForm(settings));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      noValidate
      className={styles.form}
      aria-label="Compliance rules"
      onSubmit={async (e) => {
        e.preventDefault();
        if (mutation.isPending) return;
        setError(null);
        const input = toSettings(form);
        const found = validateCompliance(input);
        setErrors(found);
        if (Object.keys(found).length) return focusFirstError(e.currentTarget);
        try {
          await mutation.mutateAsync(input);
          flash.show('Compliance rules saved. The change is recorded in the audit log.');
        } catch (err) {
          setErrors(fieldErrorsOf(err));
          setError(describeError(err));
        }
      }}
    >
      {settings.confirmedByLri ? (
        <Notice tone="success" title="Confirmed by LRI">
          These rules are marked as confirmed against LRI’s fleet and regulatory requirements.
        </Notice>
      ) : (
        <Notice tone="warning" title="Unconfirmed defaults — pending LRI confirmation">
          These rules follow general South African licence categories. They have not been confirmed against LRI’s fleet or regulatory requirements and must not be relied on for compliance decisions.
        </Notice>
      )}
      {error && (
        <Notice tone="critical" role="alert" title="Not saved">
          {error}
        </Notice>
      )}
      {settings.updatedAt && (
        <p className={styles.muted}>
          Last changed {formatDateTime(settings.updatedAt)} by {settings.updatedBy?.name}.
        </p>
      )}

      {VEHICLE_TYPES.map((t) => (
        <FormSection key={t} title={vehicleTypeLabel[t]}>
          {errors[`licenceRules.${t}`] && (
            <p className={styles.blockerText} role="alert">
              {errors[`licenceRules.${t}`]}
            </p>
          )}
          <div className={styles.grid}>
            {LICENCE_CODES.map((c) => (
              <Select
                key={c}
                label={licenceCodeLabel[c]}
                options={RULE_OPTIONS}
                value={form.licenceRules[cell(t, c)]}
                onChange={(e) => setForm({ ...form, licenceRules: { ...form.licenceRules, [cell(t, c)]: e.target.value } })}
              />
            ))}
          </div>
          <Checkbox
            label="Professional driving permit (PrDP) required"
            checked={form.prdpRequired[t]}
            onChange={(e) => setForm({ ...form, prdpRequired: { ...form.prdpRequired, [t]: e.target.checked } })}
          />
        </FormSection>
      ))}

      <FormSection title="Expiry warnings" hint="A licence disc, licence or PrDP that expires before a trip ends always blocks dispatch. These thresholds only control the earlier warning.">
        <div className={styles.grid}>
          <TextField
            label="Licence disc warning (days) *"
            inputMode="numeric"
            value={form.discWarningDays}
            error={errors.discWarningDays}
            onChange={(e) => setForm({ ...form, discWarningDays: e.target.value })}
          />
          <TextField
            label="Licence and PrDP warning (days) *"
            inputMode="numeric"
            value={form.documentWarningDays}
            error={errors.documentWarningDays}
            onChange={(e) => setForm({ ...form, documentWarningDays: e.target.value })}
          />
        </div>
      </FormSection>

      <FormSection title="Confirmation">
        <Checkbox
          label="These rules have been confirmed against LRI’s fleet and regulatory requirements"
          checked={form.confirmedByLri}
          onChange={(e) => setForm({ ...form, confirmedByLri: e.target.checked })}
        />
      </FormSection>

      <div className={styles.formActions}>
        <Button variant="secondary" onClick={() => setForm(toForm(settings))} disabled={mutation.isPending}>
          Undo changes
        </Button>
        <Button type="submit" loading={mutation.isPending}>
          Save rules
        </Button>
      </div>
    </form>
  );
}
