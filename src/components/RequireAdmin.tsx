import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export default function RequireAdmin({ children }: { children: any }) {
  const [allowed, setAllowed] = useState<boolean>(false);
  const [checked, setChecked] = useState<boolean>(false);

  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      const email = session?.user?.email || '';
      if (email === 'henokasenay100@gmail.com') {
        setAllowed(true); setChecked(true); return;
      }
      const { data } = await supabase.from('user_roles').select('role').eq('user_id', session?.user?.id || '').limit(10);
      const roles = (data || []).map((r: any) => r.role);
      setAllowed(roles.includes('admin') || roles.includes('owner'));
      setChecked(true);
    })();
  }, []);

  if (!checked) return null;
  if (!allowed) return <div className="p-6">Access denied.</div>;
  return children;
}
