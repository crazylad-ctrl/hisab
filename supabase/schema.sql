-- ============================================================================
-- HISAB HERITAGE — SUPABASE POSTGRESQL SCHEMA
-- Integer-paisa accounting (1 NPR = 100 paisa) with atomic month-end settlement
-- Run this once in your Supabase SQL Editor.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. User Profiles & Preferences
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  preferences jsonb NOT NULL DEFAULT '{
    "daily": true,
    "meals": true,
    "monthEnd": true,
    "budgets": true,
    "lowBalance": true,
    "customCategories": [],
    "receivables": 0
  }'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS own_profile ON public.profiles;
CREATE POLICY own_profile ON public.profiles
  FOR ALL TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- 2. Accounts (Cash, Bank, Digital Wallet, Custom)
CREATE TABLE IF NOT EXISTS public.accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  type text NOT NULL DEFAULT 'cash' CHECK (type IN ('cash', 'bank', 'digital', 'other')),
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.accounts TO authenticated;
GRANT ALL ON public.accounts TO service_role;
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS own_accounts ON public.accounts;
CREATE POLICY own_accounts ON public.accounts
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Auto-create profile AND default accounts when a new student signs up
CREATE OR REPLACE FUNCTION public.create_finance_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, coalesce(NEW.raw_user_meta_data->>'display_name', ''))
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.accounts (user_id, name, type) VALUES
    (NEW.id, 'Cash Wallet', 'cash'),
    (NEW.id, 'Bank Account', 'bank'),
    (NEW.id, 'Digital Wallet (eSewa / Khalti)', 'digital');

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS finance_profile_signup ON auth.users;
CREATE TRIGGER finance_profile_signup
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.create_finance_profile();

-- 3. Unified Transactions Ledger (all amounts in integer paisa)
CREATE TABLE IF NOT EXISTS public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  kind text NOT NULL CHECK (kind IN ('income', 'expense', 'meal', 'settlement', 'transfer', 'refund', 'adjustment')),
  title text NOT NULL,
  category text NOT NULL,
  amount bigint NOT NULL CHECK (amount > 0 AND amount <= 100000000000),
  date date NOT NULL,
  meal_time text NOT NULL DEFAULT '',
  account_id uuid REFERENCES public.accounts(id),
  to_account_id uuid REFERENCES public.accounts(id),
  paid boolean NOT NULL DEFAULT true,
  notes text NOT NULL DEFAULT '',
  merchant text NOT NULL DEFAULT '',
  payment_method text NOT NULL DEFAULT 'Cash',
  recurring boolean NOT NULL DEFAULT false,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.transactions TO authenticated;
GRANT ALL ON public.transactions TO service_role;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS own_transactions ON public.transactions;
CREATE POLICY own_transactions ON public.transactions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS transaction_owner_date ON public.transactions (user_id, date);
CREATE INDEX IF NOT EXISTS transaction_owner_kind ON public.transactions (user_id, kind) WHERE deleted_at IS NULL;

-- 4. FIFO Settlement Allocations (links settlements to unpaid meals without double counting)
CREATE TABLE IF NOT EXISTS public.settlement_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  settlement_id uuid NOT NULL REFERENCES public.transactions(id),
  meal_id uuid NOT NULL REFERENCES public.transactions(id),
  amount bigint NOT NULL CHECK (amount > 0)
);

GRANT SELECT ON public.settlement_allocations TO authenticated;
GRANT ALL ON public.settlement_allocations TO service_role;
ALTER TABLE public.settlement_allocations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS own_allocations ON public.settlement_allocations;
CREATE POLICY own_allocations ON public.settlement_allocations
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS alloc_meal_idx ON public.settlement_allocations (meal_id);
CREATE INDEX IF NOT EXISTS alloc_settlement_idx ON public.settlement_allocations (settlement_id);

-- 5. Monthly Budgets
CREATE TABLE IF NOT EXISTS public.budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  month text NOT NULL,
  category text NOT NULL,
  amount bigint NOT NULL CHECK (amount > 0),
  UNIQUE (user_id, month, category)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.budgets TO authenticated;
GRANT ALL ON public.budgets TO service_role;
ALTER TABLE public.budgets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS own_budgets ON public.budgets;
CREATE POLICY own_budgets ON public.budgets
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- 6. Immutable Audit Log
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  action text NOT NULL,
  record_id uuid,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.audit_logs TO authenticated;
GRANT ALL ON public.audit_logs TO service_role;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS own_audit ON public.audit_logs;
CREATE POLICY own_audit ON public.audit_logs
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS audit_owner_created ON public.audit_logs (user_id, created_at DESC);

-- 7. Atomic Financial Operation RPC
CREATE OR REPLACE FUNCTION public.finance_action(payload jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  uid uuid := auth.uid();
  action text := payload->>'action';
  rid uuid;
  aid uuid;
  dest uuid;
  amt bigint;
  remaining bigint;
  available bigint;
  meal record;
  allocation bigint;
  oldrow jsonb;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Please sign in first.';
  END IF;

  -- Serialize concurrent writes per user
  PERFORM pg_advisory_xact_lock(hashtextextended(uid::text, 0));

  IF action = 'account' THEN
    INSERT INTO public.accounts (user_id, name, type)
    VALUES (uid, left(trim(payload->>'name'), 100), coalesce(nullif(payload->>'type', ''), 'cash'))
    RETURNING id INTO rid;

  ELSIF action = 'delete' THEN
    rid := (payload->>'id')::uuid;
    SELECT to_jsonb(t) INTO oldrow
    FROM public.transactions t
    WHERE id = rid AND user_id = uid AND deleted_at IS NULL;

    IF oldrow IS NULL THEN
      RAISE EXCEPTION 'Entry not found.';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM public.settlement_allocations a
      JOIN public.transactions s ON s.id = a.settlement_id
      WHERE a.meal_id = rid AND s.deleted_at IS NULL
    ) THEN
      RAISE EXCEPTION 'This meal is part of a settlement. Delete the settlement entry first.';
    END IF;

    UPDATE public.transactions
    SET deleted_at = now()
    WHERE id = rid AND user_id = uid;

  ELSIF action IN ('add', 'settle', 'edit') THEN
    amt := (payload->>'amount')::bigint;
    IF amt IS NULL OR amt <= 0 OR amt > 100000000000 THEN
      RAISE EXCEPTION 'Enter a valid positive amount.';
    END IF;

    aid := nullif(payload->>'account_id', '')::uuid;
    dest := nullif(payload->>'to_account_id', '')::uuid;

    IF aid IS NULL OR NOT EXISTS (SELECT 1 FROM public.accounts WHERE id = aid AND user_id = uid) THEN
      RAISE EXCEPTION 'Pick a valid account.';
    END IF;

    IF payload->>'kind' = 'transfer' AND (
      dest IS NULL OR dest = aid OR NOT EXISTS (SELECT 1 FROM public.accounts WHERE id = dest AND user_id = uid)
    ) THEN
      RAISE EXCEPTION 'Pick a different destination account.';
    END IF;

    IF action = 'edit' THEN
      rid := (payload->>'id')::uuid;
      SELECT to_jsonb(t) INTO oldrow
      FROM public.transactions t
      WHERE id = rid AND user_id = uid AND deleted_at IS NULL;

      IF oldrow IS NULL OR oldrow->>'kind' = 'settlement' OR EXISTS (
        SELECT 1
        FROM public.settlement_allocations a
        JOIN public.transactions s ON s.id = a.settlement_id
        WHERE a.meal_id = rid AND s.deleted_at IS NULL
      ) THEN
        RAISE EXCEPTION 'Settled records cannot be edited. Reverse the settlement first.';
      END IF;

      UPDATE public.transactions
      SET
        title = left(trim(payload->>'title'), 200),
        category = payload->>'category',
        amount = amt,
        date = (payload->>'date')::date,
        meal_time = coalesce(payload->>'meal_time', ''),
        account_id = aid,
        to_account_id = dest,
        notes = coalesce(payload->>'notes', ''),
        merchant = coalesce(payload->>'merchant', ''),
        payment_method = coalesce(payload->>'payment_method', 'Cash'),
        recurring = coalesce((payload->>'recurring')::boolean, false),
        paid = coalesce((payload->>'paid')::boolean, true)
      WHERE id = rid AND user_id = uid;

    ELSE
      IF action = 'settle' THEN
        SELECT coalesce(sum(
          t.amount - coalesce((
            SELECT sum(a.amount)
            FROM public.settlement_allocations a
            JOIN public.transactions s ON s.id = a.settlement_id AND s.deleted_at IS NULL
            WHERE a.meal_id = t.id
          ), 0)
        ), 0)
        INTO remaining
        FROM public.transactions t
        WHERE t.user_id = uid
          AND t.kind = 'meal'
          AND NOT t.paid
          AND t.deleted_at IS NULL
          AND t.date <= (((payload->>'month') || '-01')::date + interval '1 month' - interval '1 day');

        IF amt > remaining THEN
          RAISE EXCEPTION 'Payment exceeds outstanding meal debt.';
        END IF;

        SELECT coalesce(sum(
          CASE
            WHEN t.to_account_id = aid AND t.kind = 'transfer' THEN t.amount
            WHEN t.account_id = aid AND t.kind IN ('income', 'refund', 'adjustment') THEN t.amount
            WHEN t.account_id = aid AND t.paid AND t.kind IN ('expense', 'meal', 'settlement', 'transfer') THEN -t.amount
            ELSE 0
          END
        ), 0)
        INTO available
        FROM public.transactions t
        WHERE t.user_id = uid AND t.deleted_at IS NULL;

        IF amt > available THEN
          RAISE EXCEPTION 'Not enough balance in the selected account.';
        END IF;
      END IF;

      INSERT INTO public.transactions (
        user_id, kind, title, category, amount, date, meal_time,
        account_id, to_account_id, paid, notes, merchant, payment_method, recurring
      )
      VALUES (
        uid,
        CASE WHEN action = 'settle' THEN 'settlement' ELSE payload->>'kind' END,
        left(trim(payload->>'title'), 200),
        coalesce(nullif(payload->>'category', ''), 'Food'),
        amt,
        (payload->>'date')::date,
        coalesce(payload->>'meal_time', ''),
        aid,
        dest,
        CASE WHEN action = 'settle' THEN true ELSE coalesce((payload->>'paid')::boolean, true) END,
        coalesce(payload->>'notes', ''),
        coalesce(payload->>'merchant', ''),
        coalesce(payload->>'payment_method', 'Cash'),
        coalesce((payload->>'recurring')::boolean, false)
      )
      RETURNING id INTO rid;

      IF action = 'settle' THEN
        remaining := amt;
        FOR meal IN
          SELECT
            t.id,
            t.amount - coalesce((
              SELECT sum(a.amount)
              FROM public.settlement_allocations a
              JOIN public.transactions s ON s.id = a.settlement_id AND s.deleted_at IS NULL
              WHERE a.meal_id = t.id
            ), 0) AS owed
          FROM public.transactions t
          WHERE t.user_id = uid
            AND t.kind = 'meal'
            AND NOT t.paid
            AND t.deleted_at IS NULL
            AND t.date <= (((payload->>'month') || '-01')::date + interval '1 month' - interval '1 day')
          ORDER BY t.date ASC, t.created_at ASC
          FOR UPDATE
        LOOP
          allocation := least(remaining, meal.owed);
          IF allocation > 0 THEN
            INSERT INTO public.settlement_allocations (user_id, settlement_id, meal_id, amount)
            VALUES (uid, rid, meal.id, allocation);
            remaining := remaining - allocation;
          END IF;
          EXIT WHEN remaining = 0;
        END LOOP;
      END IF;
    END IF;
  ELSE
    RAISE EXCEPTION 'Unsupported action: %', action;
  END IF;

  INSERT INTO public.audit_logs (user_id, action, record_id, old_data, new_data)
  VALUES (uid, action, rid, oldrow, payload);

  RETURN rid;
END $$;

REVOKE ALL ON FUNCTION public.finance_action(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.finance_action(jsonb) TO authenticated;
