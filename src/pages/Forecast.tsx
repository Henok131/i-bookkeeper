import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from "recharts";

export default function Forecast() {
  const [userId, setUserId] = useState<string>("");
  const [cash, setCash] = useState<any[]>([]);
  const [income, setIncome] = useState<any[]>([]);

  useEffect(()=>{
    supabase.auth.getSession().then(({ data: { session } }) => setUserId(session?.user?.id || ""));
  },[]);

  useEffect(()=>{
    if (!userId) return;
    const base = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/forecast`;
    fetch(`${base}/cashflow?company_id=${userId}`).then(r=>r.json()).then(d=>setCash(d.points||[]));
    fetch(`${base}/income?company_id=${userId}`).then(r=>r.json()).then(d=>setIncome(d.points||[]));
  },[userId]);

  const cashDip = cash.some((p:any)=>p.balance<0);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader><CardTitle>Cashflow Projection (30/90 Days)</CardTitle></CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={cash}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis />
              <Tooltip />
              <Line type="monotone" dataKey="balance" stroke="#8884d8" />
            </LineChart>
          </ResponsiveContainer>
          {cashDip && <div className="text-sm text-destructive mt-2">Alert: Cash may dip below $0 in the projection.</div>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Income Forecast (12 Months)</CardTitle></CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={income}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="income" fill="#82ca9d" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}
