import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, BarChart, Bar, PieChart as RePie, Pie, Cell } from "recharts";

export default function AdminAnalytics() {
  const [uploadsPerMonth, setUploadsPerMonth] = useState<any[]>([]);
  const [activeUsers, setActiveUsers] = useState<any[]>([]);
  const [planUsage, setPlanUsage] = useState<any[]>([]);

  useEffect(()=>{ (async()=>{
    const { data: profiles } = await supabase.from('profiles').select('subscription_tier, monthly_uploads_used, created_at, subscription_status');
    // Simple mocks: monthly sums by created_at month
    const byMonth: Record<string, number> = {};
    (profiles||[]).forEach((p:any)=>{
      const m = (p.created_at||'').slice(0,7);
      byMonth[m] = (byMonth[m]||0) + (p.monthly_uploads_used||0);
    });
    setUploadsPerMonth(Object.entries(byMonth).map(([month, sum])=>({ month, uploads: sum })));
    const active = Object.entries(byMonth).map(([month, sum])=>({ month, users: Math.max(1, Math.round(Number(sum)/5)) }));
    setActiveUsers(active);
    const plans: Record<string, number> = {};
    (profiles||[]).forEach((p:any)=>{ plans[p.subscription_tier] = (plans[p.subscription_tier]||0)+1; });
    setPlanUsage(Object.entries(plans).map(([name, value])=>({ name, value })));
  })(); },[]);

  // Simple derived metrics (optional)
  const signupsPerDay = uploadsPerMonth.map(x=>({ ...x }));
  const trialToPaid = (()=>{
    const paid = (planUsage||[]).filter((p:any)=>['starter','pro','business','enterprise'].includes((p.name||'').toLowerCase())).reduce((s:number,r:any)=>s+Number(r.value||0),0);
    const total = (planUsage||[]).reduce((s:number,r:any)=>s+Number(r.value||0),0);
    const rate = total>0 ? Math.round((paid/total)*100) : 0;
    return rate;
  })();

  const colors = ['#8884d8','#82ca9d','#ffc658','#ff8042','#8dd1e1'];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader><CardTitle>Uploads per Month</CardTitle></CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={uploadsPerMonth}><XAxis dataKey="month" /><YAxis /><Tooltip /><Bar dataKey="uploads" fill="#8884d8" /></BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Active Users</CardTitle></CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={250}>
            <LineChart data={activeUsers}><XAxis dataKey="month" /><YAxis /><Tooltip /><Line type="monotone" dataKey="users" stroke="#82ca9d" /></LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Plan Usage</CardTitle></CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={250}>
            <RePie><Pie data={planUsage} dataKey="value" nameKey="name" outerRadius={80}>
              {planUsage.map((_, i)=>(<Cell key={i} fill={colors[i%colors.length]} />))}
            </Pie></RePie>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}
