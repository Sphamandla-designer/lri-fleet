import { useRef, useState, type FormEvent } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { ROLE_HOME } from '@/app/roles';
import { Button, Card, Notice, TextField } from '@/components/ui';
import type { UserRole } from '@/domain/types';
import { validateSignIn, type FieldErrors } from '@/lib/validation';
import { DEMO_ACCOUNTS } from '@/services/auth/demoAuth';
import { describeError } from '@/services/api/errors';
import { useAuth } from '@/state/useAuth';
import { AuthLayout } from './AuthLayout';
import styles from './SignInScreen.module.css';

const ROLE_COPY: Record<UserRole, { title: string; other: UserRole; otherLabel: string }> = {
  manager: { title: 'Fleet Manager', other: 'driver', otherLabel: 'Driver' },
  driver: { title: 'Driver', other: 'manager', otherLabel: 'Fleet Manager' },
};

function isRole(value: string | undefined): value is UserRole {
  return value === 'manager' || value === 'driver';
}

export function SignInScreen() {
  const { role } = useParams();
  if (!isRole(role)) return <Navigate to="/welcome" replace />;
  // Keyed so switching role resets the form.
  return <SignInForm key={role} role={role} />;
}

function SignInForm({ role }: { role: UserRole }) {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors<'email' | 'password'>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const copy = ROLE_COPY[role];
  const demo = DEMO_ACCOUNTS[role];

  // After the first submit, re-validate as the user types so errors clear promptly.
  const revalidate = (next: { email: string; password: string }) => {
    if (attempted) setErrors(validateSignIn(next));
  };

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setAttempted(true);
    setSubmitError(null);
    const found = validateSignIn({ email, password });
    setErrors(found);
    if (found.email) return emailRef.current?.focus();
    if (found.password) return passwordRef.current?.focus();

    setSubmitting(true);
    try {
      const user = await signIn({ role, email, password });
      const home = ROLE_HOME[user.role];
      navigate(from?.startsWith(home) ? from : home, { replace: true });
    } catch (err) {
      setSubmitError(describeError(err));
      setSubmitting(false);
    }
  }

  function fillDemo() {
    setEmail(demo.email);
    setPassword(demo.password);
    setErrors({});
    setSubmitError(null);
  }

  return (
    <AuthLayout title={`Sign in as ${copy.title}`} subtitle="Use the demo account below to explore the prototype.">
      <Card className={styles.card}>
        <div>
          <Link to="/welcome" className={styles.backLink}>
            <ArrowLeft size={16} aria-hidden="true" />
            Choose a different role
          </Link>
          <h2 className={styles.title}>{copy.title} sign-in</h2>
          <p className={styles.subtitle}>Demo environment — no real accounts exist.</p>
        </div>

        {submitError && (
          <Notice tone="critical" role="alert" title="Sign-in failed">
            {submitError}
          </Notice>
        )}

        <form className={styles.form} onSubmit={handleSubmit} noValidate aria-label={`${copy.title} sign-in`}>
          <TextField
            ref={emailRef}
            label="Email"
            type="email"
            name="email"
            autoComplete="username"
            inputMode="email"
            value={email}
            error={errors.email}
            onChange={(e) => {
              setEmail(e.target.value);
              revalidate({ email: e.target.value, password });
            }}
          />
          <TextField
            ref={passwordRef}
            label="Password"
            type="password"
            name="password"
            autoComplete="current-password"
            value={password}
            error={errors.password}
            onChange={(e) => {
              setPassword(e.target.value);
              revalidate({ email, password: e.target.value });
            }}
          />
          <Button type="submit" size="lg" fullWidth loading={submitting}>
            {submitting ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>

        <section className={styles.demoBox} aria-labelledby="demo-account-heading">
          <h3 id="demo-account-heading" className={styles.demoTitle}>
            Demo account
          </h3>
          <div className={styles.demoRow}>
            <span className={styles.demoKey}>Email</span>
            <span className={styles.demoValue}>{demo.email}</span>
          </div>
          <div className={styles.demoRow}>
            <span className={styles.demoKey}>Password</span>
            <span className={styles.demoValue}>{demo.password}</span>
          </div>
          <Button variant="secondary" fullWidth onClick={fillDemo}>
            Fill in demo details
          </Button>
        </section>

        <p className={styles.switchRole}>
          Not a {copy.title.toLowerCase()}? <Link to={`/sign-in/${copy.other}`}>Sign in as {copy.otherLabel}</Link>
        </p>
      </Card>
    </AuthLayout>
  );
}
