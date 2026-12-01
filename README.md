# Hisab — Student Personal Finance & Meal Ledger

A personal ledger built for students in Nepal to track allowance from parents, daily expenses, unpaid canteen meals, month-end settlements, budgets, and savings in NPR (stored as integer paisa).

## Stack

- React 19 + TypeScript + Vite 6 + Tailwind CSS v4
- Supabase (PostgreSQL + Row Level Security + Auth + Atomic PL/pgSQL RPC)
- TanStack Query, Recharts, jsPDF, Lucide Icons, Vitest

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create a free Supabase project at https://supabase.com.

3. Open the **SQL Editor** in Supabase and run the entire script in `supabase/schema.sql`.
   - This creates all tables (`profiles`, `accounts`, `transactions`, `settlement_allocations`, `budgets`, `audit_logs`), RLS policies, default accounts on signup (`Cash Wallet`, `Bank Account`, `Digital Wallet`), and the atomic `finance_action` RPC.

4. Copy `.env.example` to `.env` and add your Supabase credentials:
   ```env
   VITE_SUPABASE_URL="https://your-project.supabase.co"
   VITE_SUPABASE_ANON_KEY="your-anon-key"
   ```

5. Start the dev server:
   ```bash
   npm run dev
   ```

6. Run the 7 financial acceptance tests:
   ```bash
   npm test
   ```

## Deploy on Vercel (for you and your friends)

1. Push this folder to a GitHub repository.
2. Import the repo in Vercel (Framework Preset: **Vite**).
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under **Project Settings -> Environment Variables**.
4. In Supabase Dashboard -> **Authentication -> URL Configuration**, set your Site URL to your Vercel domain (e.g. `https://hisab.vercel.app`) and add `https://hisab.vercel.app/reset-password` to Redirect URLs.
5. Deploy. Each person who signs up gets an isolated private ledger protected by PostgreSQL Row Level Security.
