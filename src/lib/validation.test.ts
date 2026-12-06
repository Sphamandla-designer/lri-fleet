import { validateSignIn } from './validation';

describe('validateSignIn', () => {
  it('requires both fields', () => {
    expect(validateSignIn({ email: '', password: '' })).toEqual({
      email: 'Enter your email address.',
      password: 'Enter your password.',
    });
  });

  it('rejects malformed email and short password', () => {
    const errors = validateSignIn({ email: 'manager@', password: 'abc' });
    expect(errors.email).toMatch(/valid email/);
    expect(errors.password).toMatch(/at least 8/);
  });

  it('accepts valid input', () => {
    expect(validateSignIn({ email: ' manager@demo.lri.test ', password: 'demo1234' })).toEqual({});
  });
});
