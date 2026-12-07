import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';
import { resetMockData } from '@/services/api';
import { flash } from '@/state/flash';
import { prototypeSettings } from '@/state/prototypeSettings';

// jsdom does not implement modal dialogs yet.
const dialogProto = HTMLDialogElement.prototype as HTMLDialogElement & Record<string, unknown>;
if (typeof dialogProto.showModal !== 'function') {
  dialogProto.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  dialogProto.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  prototypeSettings.set({ scenario: 'normal', latencyMs: 0 });
  resetMockData();
});

afterEach(() => {
  cleanup();
  flash.clear();
});
