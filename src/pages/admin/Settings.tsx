import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function AdminSettings() {
  const [settings, setSettings] = useState<{ id?: string; maintenance_mode?: boolean; upload_warning_threshold?: number }>({});

  const load = async () => {
    const { data } = await supabase.from('system_settings').select('*').limit(1).maybeSingle();
    setSettings(data || {});
  };
  useEffect(()=>{ load(); },[]);

  const save = async () => {
    if (settings.id) {
      await supabase.from('system_settings').update({ maintenance_mode: !!settings.maintenance_mode, upload_warning_threshold: settings.upload_warning_threshold||80 }).eq('id', settings.id);
    } else {
      await supabase.from('system_settings').insert({ maintenance_mode: !!settings.maintenance_mode, upload_warning_threshold: settings.upload_warning_threshold||80 });
    }
    load();
  };

  return (
    <Card>
      <CardHeader><CardTitle>System Settings</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center gap-2">
          <input type="checkbox" checked={!!settings.maintenance_mode} onChange={(e)=>setSettings({...settings, maintenance_mode: e.target.checked})} />
          <span>Maintenance Mode</span>
        </div>
        <div className="flex items-center gap-2">
          <span>Upload Warning Threshold (%)</span>
          <input className="border rounded px-2 py-1 w-24" value={settings.upload_warning_threshold||80} onChange={(e)=>setSettings({...settings, upload_warning_threshold: parseInt(e.target.value||'80')})} />
        </div>
        <Button onClick={save}>Save</Button>
      </CardContent>
    </Card>
  );
}
