import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { User } from '@supabase/supabase-js';
import { toast } from 'sonner';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import { createDemoData, DEMO_MONTH } from './demo';
import {
  defaultExpenseCategories,
  defaultPreferences,
  settleLocal,
  type Account,
  type Allocation,
  type AuditLog,
  type Budget,
  type FinanceData,
  type Kind,
  type Transaction,
  type UserPreferences,
} from './model';

const emptyData: FinanceData = {
  transactions: [],
  accounts: [],
  allocations: [],
  budgets: [],
  auditLogs: [],
};

export type EntryPayload = {
  action: 'add' | 'edit' | 'settle' | 'delete' | 'account';
  id?: string;
  kind?: Kind;
  title?: string;
  category?: string;
  amount?: number;
  date?: string;
  meal_time?: string;
  account_id?: string;
  to_account_id?: string;
  paid?: boolean;
  notes?: string;
  merchant?: string;
  payment_method?: string;
  recurring?: boolean;
  month?: string;
  name?: string;
  type?: string;
};

type FinanceContextValue = {
  data: FinanceData;
  user: User | null;
  ready: boolean;
  loading: boolean;
  error: Error | null;
  demo: boolean;
  setDemo: (v: boolean) => void;
  supabaseReady: boolean;
  reloadSupabase: () => void;
  month: string;
  setMonth: (m: string) => void;
  name: string;
  setName: (n: string) => void;
  prefs: UserPreferences;
  updatePrefs: (patch: Partial<UserPreferences>) => Promise<void>;
  allExpenseCategories: string[];
  authOpen: boolean;
  setAuthOpen: (v: boolean) => void;
  dark: boolean;
  setDark: (v: boolean) => void;
  mutate: (entry: EntryPayload) => Promise<void>;
  saveBudget: (category: string, amount: number, targetMonth?: string) => Promise<void>;
  deleteBudget: (id: string) => Promise<void>;
  saveProfileName: (displayName: string) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

const FinanceContext = createContext<FinanceContextValue | null>(null);

async function readAll<T>(
  table: 'transactions' | 'accounts' | 'settlement_allocations' | 'budgets' | 'audit_logs',
): Promise<T[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const all: T[] = [];
  const orderCol = table === 'audit_logs' ? 'created_at' : 'id';
  const ascending = table !== 'audit_logs';
  for (let start = 0; ; start += 1000) {
    const { data, error } = await sb
      .from(table)
      .select('*')
      .order(orderCol, { ascending })
      .range(start, start + 999);
    if (error) throw error;
    const rows = (data ?? []) as unknown as T[];
    all.push(...rows);
    if (rows.length < 1000 || (table === 'audit_logs' && all.length >= 250)) break;
  }
  return all;
}

export function FinanceProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [sbVersion, setSbVersion] = useState(0);
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [demo, setDemo] = useState(true);
  const [sample, setSample] = useState<FinanceData>(() => createDemoData());
  const [month, setMonth] = useState(DEMO_MONTH);
  const [name, setName] = useState('');
  const [prefs, setPrefs] = useState<UserPreferences>(defaultPreferences);
  const [authOpen, setAuthOpen] = useState(false);
  const [dark, setDarkState] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('hisab_theme') === 'dark';
  });

  const supabaseReady = isSupabaseConfigured();

  const setDark = useCallback((v: boolean) => {
    setDarkState(v);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('hisab_theme', v ? 'dark' : 'light');
    }
  }, []);

  const reloadSupabase = useCallback(() => {
    setSbVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) {
      setUser(null);
      setReady(true);
      setDemo(true);
      return;
    }

    let mounted = true;
    const syncSession = async (knownUser?: User | null) => {
      let currentUser = knownUser;
      if (currentUser === undefined) {
        const { data: sessionData } = await sb.auth.getSession();
        currentUser = sessionData.session?.user ?? null;
      }
      if (!mounted) return;
      setUser(currentUser);
      setReady(true);
      if (currentUser) {
        setDemo(false);
        setMonth(new Date().toISOString().slice(0, 7));
        const fallbackName =
          (currentUser.user_metadata?.full_name as string | undefined) ||
          (currentUser.user_metadata?.name as string | undefined) ||
          (currentUser.user_metadata?.display_name as string | undefined) ||
          currentUser.email?.split('@')[0] ||
          '';
        setName((prev) => prev || fallbackName);
        const { data: profile } = await sb
          .from('profiles')
          .select('display_name, preferences')
          .eq('id', currentUser.id)
          .maybeSingle();
        if (mounted && profile) {
          setName(profile.display_name || fallbackName);
          if (profile.preferences && typeof profile.preferences === 'object') {
            setPrefs({
              ...defaultPreferences,
              ...(profile.preferences as Partial<UserPreferences>),
            });
          }
        }
        setAuthOpen(false);
      }
    };

    void syncSession();

    const {
      data: { subscription },
    } = sb.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        setUser(null);
        setName('');
        setDemo(true);
        setMonth(DEMO_MONTH);
        qc.removeQueries({ queryKey: ['finance'] });
      } else if (
        event === 'INITIAL_SESSION' ||
        event === 'SIGNED_IN' ||
        event === 'TOKEN_REFRESHED' ||
        event === 'USER_UPDATED'
      ) {
        if (session?.user) {
          void syncSession(session.user);
          void qc.invalidateQueries({ queryKey: ['finance'] });
        }
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [qc, sbVersion]);

  const query = useQuery({
    queryKey: ['finance', user?.id, sbVersion],
    enabled: !!user && !demo && supabaseReady,
    queryFn: async (): Promise<FinanceData> => {
      const [transactions, accounts, allocations, budgets, auditLogs] =
        await Promise.all([
          readAll<Transaction>('transactions'),
          readAll<Account>('accounts'),
          readAll<Allocation>('settlement_allocations'),
          readAll<Budget>('budgets'),
          readAll<AuditLog>('audit_logs'),
        ]);
      return { transactions, accounts, allocations, budgets, auditLogs };
    },
    refetchOnWindowFocus: true,
    refetchInterval: 45000,
  });

  const refresh = useCallback(async () => {
    await qc.invalidateQueries({ queryKey: ['finance'] });
  }, [qc]);

  const updatePrefs = useCallback(
    async (patch: Partial<UserPreferences>) => {
      const next = { ...prefs, ...patch };
      setPrefs(next);
      const sb = getSupabase();
      if (sb && user && !demo) {
        const { error } = await sb
          .from('profiles')
          .update({ preferences: next })
          .eq('id', user.id);
        if (error) {
          toast.error(error.message);
          return;
        }
      }
    },
    [prefs, user, demo],
  );

  const saveProfileName = useCallback(
    async (displayName: string) => {
      const clean = displayName.trim().slice(0, 100);
      setName(clean);
      const sb = getSupabase();
      if (sb && user) {
        const { error } = await sb
          .from('profiles')
          .update({ display_name: clean })
          .eq('id', user.id);
        if (error) throw new Error(error.message);
      }
      toast.success('Profile updated');
    },
    [user],
  );

  const signOut = useCallback(async () => {
    const sb = getSupabase();
    if (sb) await sb.auth.signOut();
    toast.success('Signed out');
  }, []);

  const mutate = useCallback(
    async (entry: EntryPayload) => {
      if (demo) {
        if (entry.action === 'settle') {
          setSample((d) =>
            settleLocal(
              d,
              entry.amount ?? 0,
              entry.account_id ?? '',
              entry.month ?? month,
              entry.date ?? new Date().toISOString().slice(0, 10),
              entry.notes ?? '',
            ),
          );
        } else if (entry.action === 'account') {
          const newAcc: Account = {
            id: crypto.randomUUID(),
            name: (entry.name ?? '').trim(),
            type: entry.type ?? 'cash',
          };
          setSample((d) => ({
            ...d,
            accounts: [...d.accounts, newAcc],
            auditLogs: [
              {
                id: crypto.randomUUID(),
                action: 'account',
                record_id: newAcc.id,
                old_data: null,
                new_data: newAcc,
                created_at: new Date().toISOString(),
              },
              ...(d.auditLogs ?? []),
            ],
          }));
        } else if (entry.action === 'delete') {
          setSample((d) => {
            const target = d.transactions.find((t) => t.id === entry.id);
            const activeSettlements = new Set(
              d.transactions
                .filter((x) => !x.deleted_at && x.kind === 'settlement')
                .map((x) => x.id),
            );
            const linked = d.allocations.some(
              (a) => a.meal_id === entry.id && activeSettlements.has(a.settlement_id),
            );
            if (linked) {
              throw new Error(
                'This meal is already settled. Remove the settlement entry first.',
              );
            }
            return {
              ...d,
              transactions: d.transactions.map((t) =>
                t.id === entry.id ? { ...t, deleted_at: new Date().toISOString() } : t,
              ),
              auditLogs: [
                {
                  id: crypto.randomUUID(),
                  action: 'delete',
                  record_id: entry.id ?? null,
                  old_data: target ? (target as unknown as Record<string, unknown>) : null,
                  new_data: null,
                  created_at: new Date().toISOString(),
                },
                ...(d.auditLogs ?? []),
              ],
            };
          });
        } else {
          const tx: Transaction = {
            id: entry.id ?? crypto.randomUUID(),
            kind: entry.kind ?? 'expense',
            title: (entry.title ?? '').trim(),
            category: entry.category ?? 'Miscellaneous',
            amount: entry.amount ?? 0,
            date: entry.date ?? new Date().toISOString().slice(0, 10),
            meal_time: entry.meal_time ?? '',
            account_id: entry.account_id ?? null,
            to_account_id: entry.to_account_id || null,
            paid: entry.paid ?? true,
            notes: entry.notes ?? '',
            merchant: entry.merchant ?? '',
            payment_method: entry.payment_method ?? 'Cash',
            recurring: entry.recurring ?? false,
            created_at: new Date().toISOString(),
            deleted_at: null,
          };
          setSample((d) => ({
            ...d,
            transactions:
              entry.action === 'edit'
                ? d.transactions.map((x) => (x.id === tx.id ? tx : x))
                : [...d.transactions, tx],
            auditLogs: [
              {
                id: crypto.randomUUID(),
                action: entry.action,
                record_id: tx.id,
                old_data: null,
                new_data: tx as unknown as Record<string, unknown>,
                created_at: new Date().toISOString(),
              },
              ...(d.auditLogs ?? []),
            ],
          }));
        }
        toast.success('Updated in demo ledger');
        return;
      }

      const sb = getSupabase();
      if (!sb || !user) {
        setAuthOpen(true);
        throw new Error('Sign in to save to your personal ledger.');
      }

      const { error } = await sb.rpc('finance_action', {
        payload: JSON.parse(JSON.stringify(entry)),
      });
      if (error) throw new Error(error.message);
      await refresh();
      toast.success('Saved');
    },
    [demo, month, user, refresh],
  );

  const saveBudget = useCallback(
    async (category: string, amount: number, targetMonth = month) => {
      if (demo) {
        setSample((d) => ({
          ...d,
          budgets: [
            ...d.budgets.filter(
              (b) => !(b.month === targetMonth && b.category === category),
            ),
            { id: crypto.randomUUID(), month: targetMonth, category, amount },
          ],
        }));
        toast.success('Demo budget updated');
        return;
      }
      const sb = getSupabase();
      if (!sb || !user) {
        setAuthOpen(true);
        throw new Error('Sign in to save budgets.');
      }
      const { error } = await sb
        .from('budgets')
        .upsert(
          { user_id: user.id, month: targetMonth, category, amount },
          { onConflict: 'user_id,month,category' },
        );
      if (error) throw new Error(error.message);
      await refresh();
      toast.success('Budget saved');
    },
    [demo, month, user, refresh],
  );

  const deleteBudget = useCallback(
    async (id: string) => {
      if (demo) {
        setSample((d) => ({
          ...d,
          budgets: d.budgets.filter((b) => b.id !== id),
        }));
        toast.success('Budget removed');
        return;
      }
      const sb = getSupabase();
      if (!sb || !user) return;
      const { error } = await sb.from('budgets').delete().eq('id', id);
      if (error) throw new Error(error.message);
      await refresh();
      toast.success('Budget removed');
    },
    [demo, user, refresh],
  );

  const allExpenseCategories = Array.from(
    new Set([...defaultExpenseCategories, ...(prefs.customCategories ?? [])]),
  );

  return (
    <FinanceContext.Provider
      value={{
        data: demo ? sample : query.data ?? emptyData,
        user,
        ready,
        loading: !demo && query.isLoading,
        error: (query.error as Error | null) ?? null,
        demo,
        setDemo,
        supabaseReady,
        reloadSupabase,
        month,
        setMonth,
        name,
        setName,
        prefs,
        updatePrefs,
        allExpenseCategories,
        authOpen,
        setAuthOpen,
        dark,
        setDark,
        mutate,
        saveBudget,
        deleteBudget,
        saveProfileName,
        signOut,
        refresh,
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
}

export function useFinance() {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used within FinanceProvider');
  return ctx;
}
