import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, Database, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Field, Modal } from '@/components/ui';
import {
  clearSupabaseConfig,
  getSupabase,
  getSupabaseConfig,
  saveSupabaseConfig,
} from '@/lib/supabase';
import { useFinance } from './data';
import {
  accountBalance,
  activeTransactions,
  formatMonthLabel,
  incomeSources,
  mealCategories,
  money,
  outstanding,
  paymentMethods,
  toPaisa,
  type Kind,
  type Transaction,
} from './model';

export function AuthModal() {
  const { authOpen, setAuthOpen, setDemo, supabaseReady, reloadSupabase } =
    useFinance();
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot' | 'connect'>(
    supabaseReady ? 'login' : 'connect',
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (authOpen) {
      setMode(supabaseReady ? 'login' : 'connect');
      setNotice('');
      setError('');
    }
  }, [authOpen, supabaseReady]);

  async function submitAuth(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) {
      setMode('connect');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    const f = new FormData(e.currentTarget);
    const email = String(f.get('email') ?? '').trim();
    const password = String(f.get('password') ?? '');
    const displayName = String(f.get('name') ?? '').trim();

    try {
      if (mode === 'forgot') {
        const { error: err } = await sb.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (err) throw err;
        setNotice('Reset link sent. Check your inbox.');
      } else if (mode === 'signup') {
        const { data, error: err } = await sb.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { display_name: displayName },
          },
        });
        if (err) throw err;
        if (data.session) {
          setDemo(false);
          setAuthOpen(false);
          toast.success('Account created');
        } else {
          setNotice('Check your email to confirm your account, then sign in.');
        }
      } else {
        const { error: err } = await sb.auth.signInWithPassword({
          email,
          password,
        });
        if (err) throw err;
        setDemo(false);
        setAuthOpen(false);
        toast.success('Welcome back');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete sign in.');
    } finally {
      setBusy(false);
    }
  }

  async function signInWithGoogle() {
    const sb = getSupabase();
    if (!sb) {
      setMode('connect');
      return;
    }
    setError('');
    const { error: err } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (err) setError(err.message);
  }

  function saveConnection(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const url = String(f.get('url') ?? '').trim();
    const key = String(f.get('anonKey') ?? '').trim();
    if (!url.startsWith('https://') || !key) {
      setError('Enter a valid Supabase project URL and anon key.');
      return;
    }
    saveSupabaseConfig(url, key);
    reloadSupabase();
    setError('');
    setNotice('Supabase connected. You can now sign in or create an account.');
    setMode('login');
  }

  const cfg = getSupabaseConfig();

  return (
    <Modal
      open={authOpen}
      onClose={() => setAuthOpen(false)}
      title={
        mode === 'signup'
          ? 'Create your ledger'
          : mode === 'forgot'
            ? 'Reset password'
            : mode === 'connect'
              ? 'Connect Supabase'
              : 'Sign in to Hisab'
      }
      description={
        mode === 'connect'
          ? 'Paste your Supabase URL & anon key, or set VITE_SUPABASE_URL in Vercel.'
          : 'Private student ledger backed by PostgreSQL Row Level Security.'
      }
    >
      {mode === 'connect' ? (
        <form onSubmit={saveConnection} className="stack-md">
          <Field label="Supabase Project URL">
            <input name="url" type="url" required defaultValue={cfg?.url ?? ''} placeholder="https://xxxxx.supabase.co" />
          </Field>
          <Field label="Supabase Anon / Publishable Key" hint="Found under Supabase Dashboard -> Project Settings -> API.">
            <input name="anonKey" required defaultValue={cfg?.anonKey ?? ''} placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..." />
          </Field>
          {error && <p className="form-error">{error}</p>}
          <div className="row-between">
            {cfg?.source === 'local' && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  clearSupabaseConfig();
                  reloadSupabase();
                  toast.success('Cleared saved credentials');
                }}
              >
                Disconnect
              </Button>
            )}
            <Button type="submit" className="ml-auto">
              <Database size={15} /> Save connection
            </Button>
          </div>
        </form>
      ) : (
        <div className="stack-md">
          <form onSubmit={submitAuth} className="stack-md">
            {mode === 'signup' && (
              <Field label="Your name">
                <input name="name" required maxLength={100} autoComplete="name" placeholder="Your name" />
              </Field>
            )}
            <Field label="Email">
              <input type="email" name="email" required autoComplete="email" placeholder="you@example.com" />
            </Field>
            {mode !== 'forgot' && (
              <Field label="Password">
                <input
                  type="password"
                  name="password"
                  required
                  minLength={8}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  placeholder="At least 8 characters"
                />
              </Field>
            )}
            {error && <p className="form-error">{error}</p>}
            {notice && <p className="form-notice">{notice}</p>}
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : mode === 'forgot' ? 'Send reset link' : 'Sign in'}
              <ArrowRight size={15} />
            </Button>
          </form>

          {mode !== 'forgot' && (
            <>
              <div className="auth-divider"><span>or</span></div>
              <Button type="button" variant="outline" className="w-full" onClick={() => void signInWithGoogle()}>
                Continue with Google
              </Button>
            </>
          )}

          <div className="auth-links">
            <button
              type="button"
              className="text-link"
              onClick={() => {
                setError('');
                setNotice('');
                setMode(mode === 'signup' ? 'login' : 'signup');
              }}
            >
              {mode === 'signup' ? 'Already have an account? Sign in' : 'Create an account'}
            </button>
            {mode === 'login' && (
              <button
                type="button"
                className="text-link"
                onClick={() => {
                  setError('');
                  setNotice('');
                  setMode('forgot');
                }}
              >
                Forgot password?
              </button>
            )}
            {cfg?.source !== 'env' && (
              <button type="button" className="text-link" onClick={() => setMode('connect')}>
                Supabase settings
              </button>
            )}
          </div>
          <p className="auth-foot">
            <ShieldCheck size={14} /> Only you can read or edit your ledger.
          </p>
        </div>
      )}
    </Modal>
  );
}

export function EntryModal({
  open,
  onClose,
  initialKind = 'expense',
  initialCategory = '',
  edit,
}: {
  open: boolean;
  onClose: () => void;
  initialKind?: Kind;
  initialCategory?: string;
  edit?: Transaction;
}) {
  const { data, mutate, demo, month, allExpenseCategories } = useFinance();
  const [kind, setKind] = useState<Kind>(initialKind);
  const [category, setCategory] = useState(initialCategory);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setKind(edit?.kind ?? initialKind);
      setCategory(edit?.category ?? initialCategory);
      setError('');
    }
  }, [open, edit, initialKind, initialCategory]);

  const categories =
    kind === 'meal'
      ? [...mealCategories]
      : kind === 'income'
        ? incomeSources
        : allExpenseCategories;

  const heading = edit
    ? 'Edit entry'
    : kind === 'meal'
      ? `Log ${category || 'meal'}`
      : kind === 'income'
        ? 'Record money received'
        : kind === 'transfer'
          ? 'Transfer between accounts'
          : kind === 'refund'
            ? 'Record refund'
            : 'Add expense';

  const defaultDate =
    edit?.date ?? (demo ? `${month}-14` : new Date().toISOString().slice(0, 10));
  const defaultTime = edit?.meal_time || new Date().toTimeString().slice(0, 5);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const f = new FormData(e.currentTarget);

    try {
      const amount = toPaisa(String(f.get('amount') ?? ''));
      const accountId = String(f.get('account') ?? '');
      const destId = String(f.get('destination') ?? '');
      const title = String(f.get('title') ?? '').trim();

      if (!accountId) throw new Error('Select an account.');
      if (kind === 'transfer' && (!destId || destId === accountId)) {
        throw new Error('Choose a different destination account.');
      }

      await mutate({
        action: edit ? 'edit' : 'add',
        ...(edit ? { id: edit.id } : {}),
        kind,
        title: title || (kind === 'transfer' ? 'Account transfer' : category || kind),
        category: kind === 'transfer' ? 'Transfer' : category || categories[0] || 'Miscellaneous',
        amount,
        date: String(f.get('date') ?? defaultDate),
        meal_time: kind === 'meal' ? String(f.get('meal_time') ?? defaultTime) : '',
        account_id: accountId,
        to_account_id: kind === 'transfer' ? destId : '',
        paid: kind === 'meal' ? f.get('status') === 'Paid' : true,
        merchant: String(f.get('merchant') ?? '').trim(),
        payment_method: String(f.get('method') ?? 'Cash'),
        notes: String(f.get('notes') ?? '').trim(),
        recurring: f.get('recurring') === 'on',
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save entry.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={heading}
      description={demo ? 'Demo mode — sign in to store entries in your own Supabase database.' : undefined}
    >
      <form onSubmit={handleSubmit} className="stack-md">
        {!edit && (
          <Field label="Entry type">
            <select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as Kind);
                setCategory('');
              }}
            >
              <option value="meal">Meal</option>
              <option value="expense">General expense</option>
              <option value="income">Income (Parents / Other)</option>
              <option value="transfer">Account transfer</option>
              <option value="refund">Refund</option>
            </select>
          </Field>
        )}

        <Field label={kind === 'meal' ? 'What did you eat?' : 'Description'}>
          <input
            name="title"
            required
            maxLength={200}
            defaultValue={edit?.title ?? (kind === 'meal' ? category : '')}
            placeholder={kind === 'meal' ? 'e.g. Dal Bhat, Momo, Chiya' : kind === 'income' ? 'e.g. Monthly allowance from Dad' : 'e.g. Bus fare, Lab manual'}
          />
        </Field>

        <div className="grid-2">
          <Field label="Amount (NPR)">
            <input name="amount" inputMode="decimal" required placeholder="150" defaultValue={edit ? String(edit.amount / 100) : ''} />
          </Field>
          <Field label="Date">
            <input type="date" name="date" required defaultValue={defaultDate} />
          </Field>
        </div>

        <div className="grid-2">
          {kind !== 'transfer' ? (
            <Field label={kind === 'income' ? 'Source' : 'Category'}>
              <input list="hisab-cat-options" value={category} onChange={(e) => setCategory(e.target.value)} required placeholder="Pick or type a category" />
              <datalist id="hisab-cat-options">
                {categories.map((c) => <option key={c} value={c} />)}
              </datalist>
            </Field>
          ) : (
            <Field label="To account">
              <select name="destination" required defaultValue={edit?.to_account_id ?? data.accounts[1]?.id ?? ''}>
                <option value="" disabled>Select destination</option>
                {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </Field>
          )}

          <Field label={kind === 'transfer' ? 'From account' : 'Account'}>
            <select name="account" required defaultValue={edit?.account_id ?? data.accounts[0]?.id ?? ''}>
              <option value="" disabled>Select account</option>
              {data.accounts.map((a) => (
                <option key={a.id} value={a.id}>{a.name} ({money(accountBalance(a.id, data))})</option>
              ))}
            </select>
          </Field>
        </div>

        {kind === 'meal' && (
          <div className="grid-2">
            <Field label="Payment status">
              <select name="status" defaultValue={edit ? (edit.paid ? 'Paid' : 'Unpaid') : 'Unpaid'}>
                <option value="Unpaid">Unpaid (add to monthly bill)</option>
                <option value="Paid">Paid immediately</option>
              </select>
            </Field>
            <Field label="Time">
              <input type="time" name="meal_time" defaultValue={defaultTime} />
            </Field>
          </div>
        )}

        <div className="grid-2">
          <Field label={kind === 'meal' ? 'Canteen / Shop (optional)' : 'Merchant (optional)'}>
            <input name="merchant" maxLength={120} defaultValue={edit?.merchant ?? ''} placeholder={kind === 'meal' ? 'Campus Mess, Gate Canteen' : 'Optional'} />
          </Field>
          <Field label="Payment method">
            <select name="method" defaultValue={edit?.payment_method ?? 'Cash'}>
              {paymentMethods.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </Field>
        </div>

        <Field label="Notes (optional)">
          <input name="notes" maxLength={300} defaultValue={edit?.notes ?? ''} placeholder="Any extra detail" />
        </Field>

        {kind === 'expense' && (
          <label className="checkbox-row">
            <input type="checkbox" name="recurring" defaultChecked={edit?.recurring ?? false} />
            <span>Mark as recurring monthly expense</span>
          </label>
        )}

        {error && <p className="form-error">{error}</p>}

        <div className="row-end">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Saving…' : edit ? 'Save changes' : 'Save entry'}</Button>
        </div>
      </form>
    </Modal>
  );
}

export function SettlementModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, month, mutate } = useFinance();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const unpaidMeals = activeTransactions(data).filter(
    (t) => t.kind === 'meal' && t.date.slice(0, 7) <= month && outstanding(t, data) > 0,
  );
  const totalOwed = unpaidMeals.reduce((s, t) => s + outstanding(t, data), 0);

  const byCat = mealCategories.map((c) => ({
    category: c,
    amount: unpaidMeals.filter((m) => m.category === c).reduce((s, m) => s + outstanding(m, data), 0),
  }));

  const [amountInput, setAmountInput] = useState('');
  const [accountId, setAccountId] = useState('');

  useEffect(() => {
    if (open) {
      setAmountInput((totalOwed / 100).toFixed(totalOwed % 100 === 0 ? 0 : 2));
      setAccountId(data.accounts[0]?.id ?? '');
      setError('');
    }
  }, [open, totalOwed, data.accounts]);

  async function submitSettlement(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const f = new FormData(e.currentTarget);
    try {
      const amount = toPaisa(amountInput);
      await mutate({
        action: 'settle',
        amount,
        account_id: accountId,
        month,
        date: String(f.get('date') ?? new Date().toISOString().slice(0, 10)),
        title: `Meal bill settlement (${formatMonthLabel(month)})`,
        category: 'Food',
        notes: String(f.get('notes') ?? '').trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Settlement failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Settle Monthly Meal Bill"
      description={`Covers ${unpaidMeals.length} unpaid meals through ${formatMonthLabel(month)}.`}
    >
      <div className="stack-md">
        <div className="settlement-breakdown">
          {byCat.filter((r) => r.amount > 0).map((r) => (
            <div key={r.category} className="row-between text-sm">
              <span>{r.category}</span>
              <strong className="mono">{money(r.amount)}</strong>
            </div>
          ))}
          <div className="settlement-total">
            <span>Total outstanding bill</span>
            <strong className="mono">{money(totalOwed)}</strong>
          </div>
        </div>

        <p className="inline-hint">
          <CheckCircle2 size={15} /> Meals were already counted as food expenses when you ate them.
          Settling only deducts cash and reduces your unpaid tab — never double-counted.
        </p>

        <form onSubmit={submitSettlement} className="stack-md">
          <div className="grid-2">
            <Field label="Amount to pay (NPR)" hint="You can pay full or partial">
              <input inputMode="decimal" required value={amountInput} onChange={(e) => setAmountInput(e.target.value)} />
            </Field>
            <Field label="Payment date">
              <input type="date" name="date" required defaultValue={new Date().toISOString().slice(0, 10)} />
            </Field>
          </div>

          <Field label="Pay from account">
            <select value={accountId} onChange={(e) => setAccountId(e.target.value)} required>
              {data.accounts.map((a) => (
                <option key={a.id} value={a.id}>{a.name} — {money(accountBalance(a.id, data))}</option>
              ))}
            </select>
          </Field>

          <Field label="Note (optional)">
            <input name="notes" placeholder="e.g. Paid to mess dai via eSewa" />
          </Field>

          {error && <p className="form-error">{error}</p>}

          <div className="row-end">
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy || totalOwed === 0}>{busy ? 'Settling…' : 'Confirm Settlement'}</Button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
