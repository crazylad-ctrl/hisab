import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button, Field } from '@/components/ui';
import { getSupabase } from '@/lib/supabase';

export function ResetPassword() {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) {
      setError('Supabase is not configured.');
      return;
    }
    const f = new FormData(e.currentTarget);
    const password = String(f.get('password') ?? '');
    const confirm = String(f.get('confirm') ?? '');
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { error: err } = await sb.auth.updateUser({ password });
      if (err) throw err;
      toast.success('Password updated');
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update password.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel max-w-md mx-auto stack-md">
      <div>
        <span className="eyebrow">Account Recovery</span>
        <h1 className="page-title">Choose a New Password</h1>
        <p className="page-sub">Use at least 8 characters.</p>
      </div>
      <form onSubmit={handleSubmit} className="stack-md">
        <Field label="New password">
          <input type="password" name="password" required minLength={8} autoComplete="new-password" />
        </Field>
        <Field label="Confirm password">
          <input type="password" name="confirm" required minLength={8} autoComplete="new-password" />
        </Field>
        {error && <p className="form-error">{error}</p>}
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? 'Updating…' : 'Update Password'}
        </Button>
      </form>
    </section>
  );
}
