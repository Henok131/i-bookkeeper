import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

 type LogRow = { id: string; level: string; message: string; context: any; user_id: string | null; route: string | null; timestamp: string };

export default function AdminLogs() {
  const [rows, setRows] = useState<LogRow[]>([]);
  const [level, setLevel] = useState("");
  const [route, setRoute] = useState("");
  const [user, setUser] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");

  useEffect(()=>{ load(); }, []);

  const load = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user?.id) return;
    const { data } = await supabase.from('app_logs').select('*').order('timestamp', { ascending: false }).limit(500);
    setRows(data || []);
  };

  const filtered = useMemo(()=> rows.filter(r => {
    if (level && r.level !== level) return false;
    if (route && !(r.route||'').includes(route)) return false;
    if (user && (r.user_id||'') !== user) return false;
    if (start && new Date(r.timestamp) < new Date(start)) return false;
    if (end && new Date(r.timestamp) > new Date(end)) return false;
    return true;
  }), [rows, level, route, user, start, end]);

  const exportCSV = () => {
    const header = ["id","level","message","route","user_id","timestamp","context"];
    const lines = [header.join(","), ...filtered.map(r => [r.id, r.level, JSON.stringify(r.message), r.route||"", r.user_id||"", r.timestamp, JSON.stringify(r.context||{})].join(","))];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `app_logs_${Date.now()}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Logs</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-6 gap-2">
            <select value={level} onChange={(e)=>setLevel(e.target.value)} className="border rounded px-2 py-2">
              <option value="">Level</option>
              <option value="info">info</option>
              <option value="error">error</option>
            </select>
            <Input placeholder="Route" value={route} onChange={(e)=>setRoute(e.target.value)} />
            <Input placeholder="User ID" value={user} onChange={(e)=>setUser(e.target.value)} />
            <Input type="date" value={start} onChange={(e)=>setStart(e.target.value)} />
            <Input type="date" value={end} onChange={(e)=>setEnd(e.target.value)} />
            <div className="flex items-center justify-end"><Button variant="outline" onClick={exportCSV}>Export CSV</Button></div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr><th className="p-2 text-left">Time</th><th className="p-2">Level</th><th className="p-2 text-left">Message</th><th className="p-2 text-left">Route</th><th className="p-2 text-left">User</th><th className="p-2 text-left">Context</th></tr></thead>
              <tbody>
                {filtered.map(r => (
                  <tr key={r.id} className="border-b align-top">
                    <td className="p-2 whitespace-nowrap">{new Date(r.timestamp).toLocaleString()}</td>
                    <td className="p-2"><span className={`px-2 py-0.5 rounded text-xs ${r.level==='error'?'bg-red-500/20 text-red-700 dark:text-red-300':'bg-blue-500/20 text-blue-700 dark:text-blue-300'}`}>{r.level}</span></td>
                    <td className="p-2 whitespace-pre-wrap">{r.message}</td>
                    <td className="p-2">{r.route}</td>
                    <td className="p-2">{r.user_id}</td>
                    <td className="p-2 text-xs"><pre className="whitespace-pre-wrap">{JSON.stringify(r.context||{}, null, 2)}</pre></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
