import { MANAGER_BASE } from './navigation';

/** Manager record URLs, in one place. */
export const paths = {
  clients: `${MANAGER_BASE}/more/clients`,
  client: (id: string) => `${MANAGER_BASE}/more/clients/${id}`,
  clientNew: `${MANAGER_BASE}/more/clients/new`,
  clientEdit: (id: string) => `${MANAGER_BASE}/more/clients/${id}/edit`,
  orders: `${MANAGER_BASE}/orders`,
  order: (id: string) => `${MANAGER_BASE}/orders/${id}`,
  orderNew: (clientId?: string) => `${MANAGER_BASE}/orders/new${clientId ? `?clientId=${clientId}` : ''}`,
  orderEdit: (id: string) => `${MANAGER_BASE}/orders/${id}/edit`,
  trips: `${MANAGER_BASE}/trips`,
  trip: (id: string) => `${MANAGER_BASE}/trips/${id}`,
  tripNew: (orderId?: string) => `${MANAGER_BASE}/trips/new${orderId ? `?orderId=${orderId}` : ''}`,
  tripEdit: (id: string) => `${MANAGER_BASE}/trips/${id}/edit`,
  dispatch: (id: string) => `${MANAGER_BASE}/trips/${id}/dispatch`,
  fleet: `${MANAGER_BASE}/fleet`,
  vehicle: (id: string) => `${MANAGER_BASE}/fleet/${id}`,
  drivers: `${MANAGER_BASE}/more/drivers`,
  driver: (id: string) => `${MANAGER_BASE}/more/drivers/${id}`,
  compliance: `${MANAGER_BASE}/more/compliance`,
  audit: `${MANAGER_BASE}/more/audit`,
};
