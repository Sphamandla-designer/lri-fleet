/** Client (organisation) directory rules. */
import { DomainError } from './errors';
import { validatePlace } from './orders';
import { logActivity, type FleetRecords, type OpContext } from './records';
import type { Client, ClientContact, ClientStatus, Place } from './types';
import { checkEmail, checkMaxLength, checkPhone, checkRequired, trimOrUndefined, type FieldErrors } from './validation';

export interface ClientContactInput {
  id?: string;
  name: string;
  role?: string;
  phone: string;
  email?: string;
  isPrimary: boolean;
}

export interface ClientInput {
  name: string;
  legalName?: string;
  registrationNumber?: string;
  vatNumber?: string;
  industry?: string;
  status: ClientStatus;
  address: Place;
  contacts: ClientContactInput[];
  internalNotes?: string;
}

/** CIPC company registration, e.g. 2011/104882/07. */
const REG_NUMBER = /^\d{4}\/\d{6}\/\d{2}$/;
/** SA VAT numbers are 10 digits starting with 4. */
const VAT_NUMBER = /^4\d{9}$/;

export function validateClient(records: Pick<FleetRecords, 'clients'>, input: ClientInput, editingId?: string): FieldErrors {
  const errors: FieldErrors = {};
  checkRequired(errors, 'name', input.name, 'Enter the client’s trading name.');
  checkMaxLength(errors, 'name', input.name, 80);
  const name = input.name?.trim().toLowerCase();
  if (name && records.clients.some((c) => c.id !== editingId && c.name.trim().toLowerCase() === name)) {
    errors.name = 'A client with this name already exists.';
  }
  checkMaxLength(errors, 'legalName', input.legalName, 120);
  const reg = input.registrationNumber?.trim();
  if (reg && !REG_NUMBER.test(reg)) errors.registrationNumber = 'Use the format YYYY/NNNNNN/NN.';
  const vat = input.vatNumber?.replace(/\s/g, '');
  if (vat && !VAT_NUMBER.test(vat)) errors.vatNumber = 'VAT numbers have 10 digits and start with 4.';
  validatePlace(errors, 'address', input.address);

  if (!input.contacts.length) errors.contacts = 'Add at least one contact person.';
  else if (input.contacts.filter((c) => c.isPrimary).length !== 1) errors.contacts = 'Mark exactly one contact as primary.';
  input.contacts.forEach((c, i) => {
    checkRequired(errors, `contacts.${i}.name`, c.name, 'Enter the contact’s name.');
    checkPhone(errors, `contacts.${i}.phone`, c.phone);
    checkEmail(errors, `contacts.${i}.email`, c.email);
    checkMaxLength(errors, `contacts.${i}.role`, c.role, 60);
  });
  checkMaxLength(errors, 'internalNotes', input.internalNotes, 500);
  return errors;
}

function requireManager(ctx: OpContext) {
  if (ctx.actor.role !== 'manager') throw new DomainError('forbidden', 'Only fleet managers can manage clients.');
}

function toContacts(ctx: OpContext, contacts: ClientContactInput[]): ClientContact[] {
  return contacts.map((c) => ({
    id: c.id ?? ctx.newId('cc'),
    name: c.name.trim(),
    role: trimOrUndefined(c.role),
    phone: c.phone.trim(),
    email: trimOrUndefined(c.email),
    isPrimary: c.isPrimary,
  }));
}

const cleanPlace = (p: Place): Place => ({
  name: p.name.trim(),
  street: trimOrUndefined(p.street),
  suburb: trimOrUndefined(p.suburb),
  city: p.city.trim(),
  province: p.province,
  postalCode: trimOrUndefined(p.postalCode),
});

export function createClient(ctx: OpContext, input: ClientInput): Client {
  requireManager(ctx);
  const errors = validateClient(ctx.records, input);
  if (Object.keys(errors).length) throw new DomainError('invalid', 'Some client details need attention.', errors);
  const at = ctx.now.toISOString();
  const client: Client = {
    id: ctx.newId('cl'),
    name: input.name.trim(),
    legalName: trimOrUndefined(input.legalName),
    registrationNumber: trimOrUndefined(input.registrationNumber),
    vatNumber: input.vatNumber?.replace(/\s/g, '') || undefined,
    industry: trimOrUndefined(input.industry),
    status: input.status,
    address: cleanPlace(input.address),
    contacts: toContacts(ctx, input.contacts),
    internalNotes: trimOrUndefined(input.internalNotes),
    createdAt: at,
    updatedAt: at,
  };
  ctx.records.clients.push(client);
  logActivity(ctx, 'client_created', `Client ${client.name} added`, { kind: 'client', id: client.id });
  return client;
}

export function updateClient(ctx: OpContext, id: string, input: ClientInput): Client {
  requireManager(ctx);
  const client = ctx.records.clients.find((c) => c.id === id);
  if (!client) throw new DomainError('not_found', 'This client no longer exists.');
  const errors = validateClient(ctx.records, input, id);
  if (Object.keys(errors).length) throw new DomainError('invalid', 'Some client details need attention.', errors);
  const statusChanged = client.status !== input.status;
  Object.assign(client, {
    name: input.name.trim(),
    legalName: trimOrUndefined(input.legalName),
    registrationNumber: trimOrUndefined(input.registrationNumber),
    vatNumber: input.vatNumber?.replace(/\s/g, '') || undefined,
    industry: trimOrUndefined(input.industry),
    status: input.status,
    address: cleanPlace(input.address),
    contacts: toContacts(ctx, input.contacts),
    internalNotes: trimOrUndefined(input.internalNotes),
    updatedAt: ctx.now.toISOString(),
  });
  logActivity(
    ctx,
    'client_updated',
    statusChanged ? `Client ${client.name} set to ${input.status.replace('_', ' ')}` : `Client ${client.name} details updated`,
    { kind: 'client', id: client.id },
  );
  return client;
}

export const primaryContact = (client: Client) => client.contacts.find((c) => c.isPrimary) ?? client.contacts[0];
