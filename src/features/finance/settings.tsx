import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Bell,
  CheckCircle2,
  Database,
  Download,
  FlaskConical,
  Upload,
  UserRound,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, Field, Toggle } from '@/components/ui';
import { getSupabase, getSupabaseConfig } from '@/lib/supabase';
import { useFinance } from './data';
import {
  activeTransactions,
  runAcceptanceTests,
  toPaisa,
  type AcceptanceTestResult,
  type FinanceData,
} from './model';
import { downloadFile } from './reports';

const reminderToggles = [
  ['daily', 'Daily recording reminder', 'Remind you to jot down daily expenses.'],
  ['meals', 'Unpaid meal tab alerts', 'Show badge and notice when meals are unpaid.'],
  ['monthEnd', 'Month-end settlement reminder', 'Prompt during the final days of the month.'],
  ['budgets', 'Budget threshold warnings', 'Alert at 70%, 90%, and over budget.'],
  ['lowBalance', 'Low balance warning', 'Warn when total available balance dips below Rs. 1,000.'],
] as const;

export function Settings() {
  const { user, name, demo, setDemo, setAuthOpen, data, prefs, updatePrefs, saveProfileName, refresh, dark, setDark } = useFinance();

  const [displayName, setDisplayName] = useState(name);
  const [receivablesInput, setReceivablesInput] = useState(String((prefs.receivables ?? 0) / 100));
  const [importing, setImporting] = useState(false);
  const [testResults, setTestResults] = useState<AcceptanceTestResult[] | null>(null);

  const sbCfg = getSupabaseConfig();

  async function handleProfileSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!user && !demo) {
      setAuthOpen(true);
      return;
    }
    try {
      await saveProfileName(displayName);
      const rec = receivablesInput.trim() === '' || Number(receivablesInput) === 0 ? 0 : toPaisa(receivablesInput);
      await updatePrefs({ receivables: rec });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save profile.');
    }
  }

  function handleExportJSON() {
    downloadFile(
      JSON.stringify({ app: 'hisab-heritage', version: 2, exported_at: new Date().toISOString(), demo, data }, null, 2),
      `hisab-backup-${new Date().toISOString().slice(0, 10)}.json`,
      'application/json',
    );
    toast.success('Backup downloaded');
  }

  async function handleImportJSON(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const sb = getSupabase();
    if (demo || !user || !sb) {
      toast.error('Sign in to your personal account (and exit demo mode) to import a backup.');
      return;
    }
    if (!window.confirm('Import records from this backup into your Supabase account? Existing records will remain intact.')) {
      return;
    }

    setImporting(true);
    try {
      const parsed = JSON.parse(await file.text()) as { app?: string; data?: FinanceData };
      if (!parsed.data || !['hisab', 'hisab-heritage'].includes(parsed.app ?? '')) {
        throw new Error('Unrecognized backup file.');
      }

      const accMap = new Map<string, string>();
      for (const acc of parsed.data.accounts ?? []) {
        const existing = data.accounts.find((a) => a.name.toLowerCase() === acc.name.toLowerCase());
        if (existing) {
          accMap.set(acc.id, existing.id);
        } else {
          const { data: newId, error } = await sb.rpc('finance_action', {
            payload: { action: 'account', name: acc.name, type: acc.type },
          });
          if (error) throw error;
          accMap.set(acc.id, String(newId));
        }
      }

      const sorted = activeTransactions(parsed.data).sort(
        (a, b) => a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at),
      );
      for (const t of sorted) {
        const payload = {
          action: t.kind === 'settlement' ? 'settle' : 'add',
          kind: t.kind,
          title: t.title,
          category: t.category,
          amount: t.amount,
          date: t.date,
          meal_time: t.meal_time ?? '',
          account_id: accMap.get(t.account_id ?? '') ?? data.accounts[0]?.id ?? '',
          to_account_id: accMap.get(t.to_account_id ?? '') ?? '',
          paid: t.paid,
          notes: t.notes,
          merchant: t.merchant,
          payment_method: t.payment_method,
          recurring: t.recurring,
          month: t.date.slice(0, 7),
        };
        const { error } = await sb.rpc('finance_action', { payload });
        if (error) throw error;
      }

      await refresh();
      toast.success('Backup restored');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="stack-lg">
      <div className="page-head">
        <div>
          <span className="eyebrow">Workspace & Verification</span>
          <h1 className="page-title">Settings</h1>
          <p className="page-sub">Profile, Supabase cloud connection, alerts, backups, and live accounting checks.</p>
        </div>
      </div>

      <section className="panel stack-md">
        <div className="row-gap">
          <UserRound size={18} className="tone-gold" />
          <h2>Profile & Net Worth Inputs</h2>
        </div>
        <form onSubmit={handleProfileSave} className="grid-2">
          <Field label="Display name">
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={100} placeholder="Your name" />
          </Field>
          <Field label="Receivables (NPR)" hint="Money others owe you (included in Net Financial Position)">
            <input inputMode="decimal" value={receivablesInput} onChange={(e) => setReceivablesInput(e.target.value)} placeholder="0" />
          </Field>
          <div><Button type="submit">Save Profile</Button></div>
        </form>
      </section>

      <section className="panel stack-md">
        <div className="row-gap">
          <Database size={18} className="tone-gold" />
          <h2>Appearance, Demo Mode & Supabase</h2>
        </div>

        <div className="setting-row">
          <div>
            <strong>Mahogany Dark Theme</strong>
            <small>Switch between Warm Parchment and Mahogany Study.</small>
          </div>
          <Toggle checked={dark} onChange={setDark} label="Toggle dark mode" />
        </div>

        <div className="setting-row">
          <div>
            <strong>Sample Demo Workspace</strong>
            <small>{demo ? 'Showing sample Oct–Dec 2026 student data.' : 'Showing your live Supabase personal ledger.'}</small>
          </div>
          <Toggle checked={demo} onChange={(v) => { if (!v && !user) setAuthOpen(true); else setDemo(v); }} label="Toggle demo mode" />
        </div>

        <div className="setting-row">
          <div>
            <strong>Supabase Cloud Database</strong>
            <small>
              {sbCfg
                ? `Connected (${sbCfg.source === 'env' ? 'Environment variable' : 'Browser config'}) — ${sbCfg.url}`
                : 'Not configured yet. Add VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY or connect now.'}
            </small>
          </div>
          <Button variant="outline" size="sm" onClick={() => setAuthOpen(true)}>
            {user ? 'Manage Connection' : 'Connect / Sign In'}
          </Button>
        </div>
      </section>

      <section className="panel stack-md">
        <div className="row-gap">
          <Bell size={18} className="tone-gold" />
          <h2>Notification Preferences</h2>
        </div>
        {reminderToggles.map(([key, label, desc]) => (
          <div key={key} className="setting-row">
            <div><strong>{label}</strong><small>{desc}</small></div>
            <Toggle checked={prefs[key]} onChange={(v) => void updatePrefs({ [key]: v })} label={label} />
          </div>
        ))}
      </section>

      <section className="panel stack-md">
        <div className="row-gap">
          <Database size={18} className="tone-gold" />
          <h2>Backup & Restore</h2>
        </div>
        <p className="text-sm text-muted">
          Export your complete accounts, transactions, settlements, and budgets as JSON, or restore a previous backup into your signed-in ledger.
        </p>
        <div className="head-actions">
          <Button variant="outline" onClick={handleExportJSON}>
            <Download size={15} /> Export JSON Backup
          </Button>
          <label className="btn-base btn-outline btn-md cursor-pointer">
            <Upload size={15} />
            <span>{importing ? 'Importing…' : 'Import Backup'}</span>
            <input type="file" accept="application/json" hidden disabled={importing} onChange={(e) => void handleImportJSON(e)} />
          </label>
        </div>
      </section>

      <section className="panel stack-md">
        <div className="panel-head">
          <div className="row-gap">
            <FlaskConical size={18} className="tone-gold" />
            <div>
              <h2>Accounting Verification Suite</h2>
              <p>Runs all 7 mandatory accounting scenarios directly against the integer-paisa engine.</p>
            </div>
          </div>
          <Button onClick={() => setTestResults(runAcceptanceTests())}>Run All 7 Tests</Button>
        </div>

        {testResults && (
          <div className="stack-sm">
            {testResults.map((r) => (
              <div key={r.id} className="test-row">
                <div className="row-gap">
                  {r.passed ? <CheckCircle2 size={17} className="tone-green" /> : <XCircle size={17} className="tone-red" />}
                  <div>
                    <strong>Test {r.id}: {r.name}</strong>
                    <small className="block text-muted mono">{r.detail}</small>
                  </div>
                </div>
                <span className={`status-badge ${r.passed ? 'status-paid' : 'status-danger'}`}>
                  {r.passed ? 'PASS' : 'FAIL'}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
