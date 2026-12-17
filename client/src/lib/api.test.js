import { describe, expect, it } from 'vitest';
import { apiErrorMessage } from './api.js';
import { statusVariant } from '../components/StatusBadge.jsx';

describe('API error presentation', () => {
  it('shows backend validation details clearly', () => {
    expect(apiErrorMessage({
      response: { data: { details: [{ path: 'healthUrl', message: 'Must be a public URL' }] } }
    })).toBe('healthUrl: Must be a public URL');
  });

  it('uses the backend error when present', () => {
    expect(apiErrorMessage({ response: { data: { error: 'Service not found' } } })).toBe('Service not found');
  });
});

describe('status presentation', () => {
  it('uses distinct visual variants for UP and DOWN checks', () => {
    expect(statusVariant('UP')).toContain('emerald');
    expect(statusVariant('DOWN')).toContain('rose');
  });

  it('falls back safely for unknown backend statuses', () => {
    expect(statusVariant('UNKNOWN')).toContain('slate');
  });
});
