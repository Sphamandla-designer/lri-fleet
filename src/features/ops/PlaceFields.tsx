import { Select, TextField } from '@/components/ui';
import { SA_PROVINCES } from '@/domain/labels';
import type { PlaceForm } from './placeForm';
import styles from './Ops.module.css';

const PROVINCE_OPTIONS = SA_PROVINCES.map((p) => ({ value: p, label: p }));

/** Address fields. `path` is the error-key prefix, e.g. "collection.place". */
export function PlaceFields({
  value,
  onChange,
  errors,
  path,
  nameLabel = 'Site or business name',
  disabled,
}: {
  value: PlaceForm;
  onChange: (next: PlaceForm) => void;
  errors: Record<string, string>;
  path: string;
  nameLabel?: string;
  disabled?: boolean;
}) {
  const set = (key: keyof PlaceForm) => (e: { target: { value: string } }) => onChange({ ...value, [key]: e.target.value });
  return (
    <div className={styles.grid}>
      <TextField className={styles.span2} label={`${nameLabel} *`} value={value.name} onChange={set('name')} error={errors[`${path}.name`]} disabled={disabled} autoComplete="organization" />
      <TextField className={styles.span2} label="Street address *" value={value.street} onChange={set('street')} error={errors[`${path}.street`]} disabled={disabled} autoComplete="address-line1" />
      <TextField label="Suburb" value={value.suburb} onChange={set('suburb')} disabled={disabled} autoComplete="address-level3" />
      <TextField label="Town or city *" value={value.city} onChange={set('city')} error={errors[`${path}.city`]} disabled={disabled} autoComplete="address-level2" />
      <Select label="Province *" placeholder="Choose a province" options={PROVINCE_OPTIONS} value={value.province} onChange={set('province')} error={errors[`${path}.province`]} disabled={disabled} />
      <TextField label="Postal code" inputMode="numeric" maxLength={4} value={value.postalCode} onChange={set('postalCode')} error={errors[`${path}.postalCode`]} disabled={disabled} autoComplete="postal-code" />
    </div>
  );
}
