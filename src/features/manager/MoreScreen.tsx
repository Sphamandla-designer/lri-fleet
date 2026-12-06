import { ChevronRight, LogOut } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { managerMoreNav } from '@/app/navigation';
import { PageHeader } from '@/components/layout/PageHeader';
import { Avatar, Button, Card, CardHeader, StatusChip } from '@/components/ui';
import { queryKeys } from '@/services/queries';
import { prototypeSettings, usePrototypeSettings, type DataScenario } from '@/state/prototypeSettings';
import { useSignOut } from '@/features/auth/useSignOut';
import { useSessionUser } from '@/state/useAuth';
import styles from './MoreScreen.module.css';

const SCENARIOS: { value: DataScenario; label: string }[] = [
  { value: 'normal', label: 'Sample data' },
  { value: 'empty', label: 'Empty' },
  { value: 'error', label: 'Error' },
];

const LATENCIES = [
  { value: 0, label: 'None' },
  { value: 450, label: 'Typical' },
  { value: 2500, label: 'Slow' },
];

function SegmentedRadio<T extends string | number>({
  name,
  legend,
  options,
  value,
  onChange,
}: {
  name: string;
  legend: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className={styles.fieldset}>
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles.segmented}>
        {options.map((o) => (
          <label key={String(o.value)} className={styles.option}>
            <input
              type="radio"
              name={name}
              value={String(o.value)}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function PrototypeTools() {
  const settings = usePrototypeSettings();
  const qc = useQueryClient();
  const apply = (patch: Parameters<typeof prototypeSettings.set>[0]) => {
    prototypeSettings.set(patch);
    // Reset so screens show the loading state, then the new scenario.
    void qc.resetQueries({ queryKey: queryKeys.all });
  };

  return (
    <Card as="section" aria-labelledby="proto-heading">
      <CardHeader
        title="Prototype tools"
        titleId="proto-heading"
        subtitle="For reviewing loading, empty and error states. Not part of the product."
      />
      <div className={styles.tools}>
        <SegmentedRadio
          name="scenario"
          legend="Data scenario"
          options={SCENARIOS}
          value={settings.scenario}
          onChange={(scenario) => apply({ scenario })}
        />
        <SegmentedRadio
          name="latency"
          legend="Simulated network delay"
          options={LATENCIES}
          value={settings.latencyMs}
          onChange={(latencyMs) => apply({ latencyMs })}
        />
        <p className={styles.help}>
          Settings are saved in this browser. Choose “Sample data” and “Typical” to restore the default demo.
        </p>
      </div>
    </Card>
  );
}

export function MoreScreen() {
  const user = useSessionUser();
  const signOut = useSignOut();

  return (
    <>
      <PageHeader title="More" />
      <div className={styles.stack}>
        <Card as="nav" padded={false} aria-label="More sections">
          <ul className={styles.list}>
            {managerMoreNav.map((item) => (
              <li key={item.id}>
                <Link to={item.path} className={styles.row}>
                  <span className={styles.rowIcon} aria-hidden="true">
                    <item.icon size={20} />
                  </span>
                  <span className={styles.rowText}>
                    <span className={styles.rowLabel}>{item.label}</span>
                    <span className={styles.rowDesc}>{item.description}</span>
                  </span>
                  {item.planned && <StatusChip tone="neutral">Planned</StatusChip>}
                  <ChevronRight className={styles.chevron} size={20} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card as="section" aria-labelledby="account-heading">
          <CardHeader title="Account" titleId="account-heading" />
          <div className={styles.account}>
            <Avatar name={user.displayName} size={44} />
            <div className={styles.accountText}>
              <p className={styles.accountName}>{user.displayName}</p>
              <p className={styles.accountMeta}>Fleet Manager · Demo session (not secured)</p>
            </div>
            <Button
              variant="danger"
              icon={<LogOut size={18} aria-hidden="true" />}
              onClick={signOut}
            >
              Sign out
            </Button>
          </div>
        </Card>

        <PrototypeTools />
      </div>
    </>
  );
}
