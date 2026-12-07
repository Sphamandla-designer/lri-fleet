import { useState } from 'react';
import { Button, Checkbox, Notice, Select, TextArea, TextField } from '@/components/ui';
import { LICENCE_CODES } from '@/domain/compliance';
import { PRDP_CATEGORY_LABEL, validateDriverLicence, type DriverLicenceInput } from '@/domain/fleet';
import { licenceCodeLabel } from '@/domain/labels';
import type { Driver, PrdpCategory } from '@/domain/types';
import { describeError, fieldErrorsOf } from '@/services/api/errors';
import { useUpdateDriverLicence } from '@/services/queries';
import { flash } from '@/state/flash';
import { useSessionUser } from '@/state/useAuth';
import { focusFirstError, fromDateInput, toDateInput } from '../ops/formUtils';
import { driverName } from '../ops/useOpsData';
import styles from '../ops/Ops.module.css';

interface LicenceForm {
  licenceNumber: string;
  licenceCode: DriverLicenceInput['licenceCode'];
  licenceExpiry: string;
  hasPrdp: boolean;
  pdpNumber: string;
  pdpCategories: PrdpCategory[];
  pdpExpiry: string;
  note: string;
}

const CODE_OPTIONS = LICENCE_CODES.map((c) => ({ value: c, label: licenceCodeLabel[c] }));
const CATEGORIES = Object.keys(PRDP_CATEGORY_LABEL) as PrdpCategory[];

const toInput = (f: LicenceForm): DriverLicenceInput => ({
  licenceNumber: f.licenceNumber,
  licenceCode: f.licenceCode,
  licenceExpiry: fromDateInput(f.licenceExpiry),
  hasPrdp: f.hasPrdp,
  pdpNumber: f.pdpNumber,
  pdpCategories: f.pdpCategories,
  pdpExpiry: f.hasPrdp ? fromDateInput(f.pdpExpiry) : undefined,
  note: f.note,
});

/** Licence and PrDP details. Each save is kept in the driver's change history. */
export function DriverLicenceForm({ driver, onDone }: { driver: Driver; onDone: () => void }) {
  const user = useSessionUser();
  const mutation = useUpdateDriverLicence(user);
  const [form, setForm] = useState<LicenceForm>({
    licenceNumber: driver.licenceNumber ?? '',
    licenceCode: driver.licenceCode,
    licenceExpiry: toDateInput(driver.licenceExpiry),
    hasPrdp: Boolean(driver.pdpExpiry),
    pdpNumber: driver.pdpNumber ?? '',
    pdpCategories: driver.pdpCategories ?? (driver.pdpExpiry ? ['G'] : []),
    pdpExpiry: toDateInput(driver.pdpExpiry),
    note: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const change = (patch: Partial<LicenceForm>) => {
    const next = { ...form, ...patch };
    setForm(next);
    if (attempted) setErrors(validateDriverLicence(toInput(next)));
  };
  return (
    <form
      noValidate
      className={styles.form}
      aria-label="Licence and PrDP"
      onSubmit={async (e) => {
        e.preventDefault();
        if (mutation.isPending) return;
        setAttempted(true);
        setError(null);
        const found = validateDriverLicence(toInput(form));
        setErrors(found);
        if (Object.keys(found).length) return focusFirstError(e.currentTarget);
        try {
          await mutation.mutateAsync({ id: driver.id, input: toInput(form) });
          flash.show(`${driverName(driver)}’s licence and PrDP details updated. Previous values are kept in the change history.`);
          onDone();
        } catch (err) {
          setErrors(fieldErrorsOf(err));
          setError(describeError(err));
        }
      }}
    >
      {error && (
        <Notice tone="critical" role="alert" title="Not saved">
          {error}
        </Notice>
      )}
      <Notice tone="info">
        Changes are re-checked against trips already dispatched to this driver. Previous values are kept in the change history.
      </Notice>
      <div className={styles.grid}>
        <TextField label="Licence number *" autoComplete="off" value={form.licenceNumber} error={errors.licenceNumber} onChange={(e) => change({ licenceNumber: e.target.value })} />
        <Select label="Licence code *" placeholder="Choose a code" options={CODE_OPTIONS} value={form.licenceCode} error={errors.licenceCode} onChange={(e) => change({ licenceCode: e.target.value as LicenceForm['licenceCode'] })} />
        <TextField label="Licence expiry *" type="date" value={form.licenceExpiry} error={errors.licenceExpiry} onChange={(e) => change({ licenceExpiry: e.target.value })} />
      </div>
      <Checkbox label="Holds a professional driving permit (PrDP)" checked={form.hasPrdp} onChange={(e) => change({ hasPrdp: e.target.checked })} />
      {form.hasPrdp && (
        <>
          <div className={styles.grid}>
            <TextField label="PrDP number" autoComplete="off" value={form.pdpNumber} error={errors.pdpNumber} onChange={(e) => change({ pdpNumber: e.target.value })} />
            <TextField label="PrDP expiry *" type="date" value={form.pdpExpiry} error={errors.pdpExpiry} onChange={(e) => change({ pdpExpiry: e.target.value })} />
          </div>
          <fieldset className={styles.checks} style={{ border: 0, padding: 0, margin: 0 }} aria-describedby={errors.pdpCategories ? 'pdp-cat-error' : undefined}>
            <legend className={styles.subhead}>PrDP categories *</legend>
            {CATEGORIES.map((c) => (
              <Checkbox
                key={c}
                label={PRDP_CATEGORY_LABEL[c]}
                checked={form.pdpCategories.includes(c)}
                onChange={(e) => change({ pdpCategories: e.target.checked ? [...form.pdpCategories, c] : form.pdpCategories.filter((x) => x !== c) })}
              />
            ))}
            {errors.pdpCategories && (
              <p id="pdp-cat-error" className={styles.blockerText} role="alert">
                {errors.pdpCategories}
              </p>
            )}
          </fieldset>
        </>
      )}
      <TextArea
        label="Reason for change *"
        hint="e.g. “Renewed licence card seen 7 Dec”"
        maxLength={200}
        value={form.note}
        error={errors.note}
        onChange={(e) => change({ note: e.target.value })}
      />
      <div className={styles.actionBar} style={{ justifyContent: 'flex-end' }}>
        <Button variant="secondary" onClick={onDone} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button type="submit" loading={mutation.isPending}>
          Save licence details
        </Button>
      </div>
    </form>
  );
}
