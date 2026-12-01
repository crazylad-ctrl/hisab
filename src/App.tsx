import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { FinanceProvider } from '@/features/finance/data';
import { FinanceShell } from '@/features/finance/shell';
import { Overview } from '@/features/finance/overview';
import { Meals } from '@/features/finance/meals';
import { Ledger } from '@/features/finance/ledger';
import { Accounts, Budgets } from '@/features/finance/planning';
import { Analytics } from '@/features/finance/analytics';
import { Settings } from '@/features/finance/settings';
import { ResetPassword } from '@/pages/ResetPassword';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 20_000, retry: 1 },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <FinanceProvider>
          <FinanceShell>
            <Routes>
              <Route path="/" element={<Overview />} />
              <Route path="/meals" element={<Meals />} />
              <Route path="/transactions" element={<Ledger />} />
              <Route path="/income" element={<Ledger mode="income" />} />
              <Route path="/expenses" element={<Ledger mode="expense" />} />
              <Route path="/accounts" element={<Accounts />} />
              <Route path="/budgets" element={<Budgets />} />
              <Route path="/analytics" element={<Analytics />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </FinanceShell>
          <Toaster position="bottom-right" richColors />
        </FinanceProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
