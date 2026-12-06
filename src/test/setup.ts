import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';
import { resetMockData } from '@/services/api';
import { prototypeSettings } from '@/state/prototypeSettings';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  prototypeSettings.set({ scenario: 'normal', latencyMs: 0 });
  resetMockData();
});

afterEach(() => cleanup());
