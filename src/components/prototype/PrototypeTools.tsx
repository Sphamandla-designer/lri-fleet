import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Card, CardHeader, ChoiceGroup } from '@/components/ui';
import { resetMockData } from '@/services/api';
import { queryKeys } from '@/services/queries';
import { prototypeSettings, usePrototypeSettings, type DataScenario } from '@/state/prototypeSettings';
import styles from './PrototypeTools.module.css';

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

/** Review controls for the prototype. Not part of the product. */
export function PrototypeTools() {
  const settings = usePrototypeSettings();
  const qc = useQueryClient();
  const [resetDone, setResetDone] = useState(false);

  const apply = (patch: Parameters<typeof prototypeSettings.set>[0]) => {
    prototypeSettings.set(patch);
    setResetDone(false);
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
        <ChoiceGroup
          variant="segmented"
          name="scenario"
          legend="Data scenario"
          options={SCENARIOS}
          value={settings.scenario}
          onChange={(scenario) => apply({ scenario })}
        />
        <ChoiceGroup
          variant="segmented"
          name="latency"
          legend="Simulated network delay"
          options={LATENCIES}
          value={settings.latencyMs}
          onChange={(latencyMs) => apply({ latencyMs })}
        />
        <div className={styles.reset}>
          <Button
            variant="secondary"
            icon={<RotateCcw size={16} aria-hidden="true" />}
            onClick={() => {
              resetMockData();
              void qc.resetQueries({ queryKey: queryKeys.all });
              setResetDone(true);
            }}
          >
            Reset demo data
          </Button>
          <p className={styles.help} role="status">
            {resetDone
              ? 'Demo data restored for all roles.'
              : 'Undo every change made by managers and drivers in this browser.'}
          </p>
        </div>
        <p className={styles.help}>
          Demo data is saved in this browser and shared between its tabs, standing in for a real server. Sign in as a
          manager in one tab and a driver in another to see updates arrive.
        </p>
      </div>
    </Card>
  );
}
