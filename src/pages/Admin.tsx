import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import RequireAdmin from "@/components/RequireAdmin";
import { Card, CardContent } from "@/components/ui/card";
import PageTabs from "@/components/PageTabs";
import AdminUsers from "./admin/Users";
import AdminPlans from "./admin/Plans";
import AdminAnalytics from "./admin/Analytics";
import AdminAudit from "./admin/Audit";
import AdminSettings from "./admin/Settings";
import AdminSupportList from "./admin/SupportList";
import AdminLogs from "./admin/Logs";
import AdminBilling from "./admin/Billing";
import AdminCRM from "./admin/CRM";
import DashboardLayout from "@/components/layout/DashboardLayout";

export default function Admin() {
  const [user, setUser] = useState<any>(null);
  useEffect(()=>{ supabase.auth.getSession().then(({ data: { session } }) => setUser(session?.user||null)); },[]);

  return (
    <RequireAdmin>
      <DashboardLayout user={user}>
        <div className="space-y-6">
          <Card className="stat-card">
            <CardContent className="pt-6">
              <PageTabs defaultTab="users" tabs={[
                { value: 'users', label: 'Users', content: <AdminUsers /> },
                { value: 'crm', label: 'CRM', content: <AdminCRM /> },
                { value: 'plans', label: 'Plans', content: <AdminPlans /> },
                { value: 'analytics', label: 'Analytics', content: <AdminAnalytics /> },
                { value: 'audit', label: 'Audit Logs', content: <AdminAudit /> },
                { value: 'settings', label: 'Settings', content: <AdminSettings /> },
                { value: 'billing', label: 'Billing', content: <AdminBilling /> },
                { value: 'support', label: 'Support', content: <AdminSupportList /> },
                { value: 'logs', label: 'Logs', content: <AdminLogs /> },
              ]} />
            </CardContent>
          </Card>
        </div>
      </DashboardLayout>
    </RequireAdmin>
  );
}
