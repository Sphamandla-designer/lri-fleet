import { PlaceholderScreen } from '@/components/layout/PlaceholderScreen';
import { Notice } from '@/components/ui';
import { trackingSource } from '@/services/tracking/TrackingSource';
import { PLANNED_SECTIONS, type PlannedSection, type PlannedSectionId } from './plannedSections';

export function PlannedSectionScreen({ id }: { id: PlannedSectionId }) {
  const { item, plannedScope, back }: PlannedSection = PLANNED_SECTIONS[id];
  return (
    <PlaceholderScreen
      title={item.label}
      icon={item.icon}
      description={`${item.description}. This section is planned for a later development stage.`}
      plannedScope={plannedScope}
      back={back}
    >
      {id === 'tracking' && (
        <Notice tone="neutral" title={`GPS tracking: ${trackingSource.label}`}>
          No live or simulated vehicle positions are shown in this prototype.
        </Notice>
      )}
    </PlaceholderScreen>
  );
}
