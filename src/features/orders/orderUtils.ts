import { orderFulfilment, PLANNABLE_STATUSES } from '@/domain/orders';
import type { TransportOrder, Trip } from '@/domain/types';

/** Confirmed (or partly planned) orders with quantity not yet on a trip. */
export function needsPlanning(o: TransportOrder, trips: readonly Trip[]) {
  return PLANNABLE_STATUSES.includes(o.status) && orderFulfilment(o, trips).unplanned > 0;
}
