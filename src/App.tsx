// src/App.tsx
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Routes, Route } from "react-router-dom";

import Index from "./pages/Index";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import Upload from "./pages/Upload";
import Ledger from "./pages/Ledger";
import Insights from "./pages/Insights";
import Chat from "./pages/Chat";
import Settings from "./pages/Settings";
import OwnerTools from "./pages/OwnerTools";
import ReportsTabs from "./pages/ReportsTabs";
import Invoices from "./pages/Invoices";
import Bills from "./pages/Bills";
import Reconciliation from "./pages/Reconciliation";
import Forecast from "./pages/Forecast";
import Payments from "./pages/Payments";
import BankTransactions from "./pages/BankTransactions";
import Inbox from "./pages/Inbox";
import Admin from "./pages/Admin";
import AdminSupportDetail from "./pages/admin/SupportDetail";
import Support from "./pages/Support";
import Terms from "./pages/Terms";
import Privacy from "./pages/Privacy";
import Consent from "./pages/Consent";
import SupportTickets from "./pages/SupportTickets";
import NotFound from "./pages/NotFound";
import ModuleTracker from "./pages/admin/debug/modules";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <Routes>
        <Route path="/" element={<Index />} />
        <Route path="/auth" element={<Auth />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/upload" element={<Upload />} />
        <Route path="/ledger" element={<Ledger />} />
        <Route path="/insights" element={<Insights />} />
        <Route path="/owner-tools" element={<OwnerTools />} />
        <Route path="/reports" element={<ReportsTabs />} />
        <Route path="/invoices" element={<Invoices />} />
        <Route path="/bills" element={<Bills />} />
        <Route path="/reconciliation" element={<Reconciliation />} />
        <Route path="/forecast" element={<Forecast />} />
        <Route path="/payments" element={<Payments />} />
        <Route path="/bank-transactions" element={<BankTransactions />} />
        <Route path="/inbox" element={<Inbox />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/admin/support/:id" element={<AdminSupportDetail />} />
        <Route path="/support" element={<Support />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/consent" element={<Consent />} />
        <Route path="/support/tickets" element={<SupportTickets />} />
        <Route path="/chat" element={<Chat />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/admin/debug/modules" element={<ModuleTracker />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
