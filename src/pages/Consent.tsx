import DashboardLayout from '@/components/layout/DashboardLayout';
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';

export default function Consent() {
  const [user, setUser] = useState<any>(null);
  useEffect(()=>{ supabase.auth.getSession().then(({ data: { session } }) => setUser(session?.user||null)); },[]);
  return (
    <DashboardLayout user={user}>
      <div className="space-y-3">
        <div className="flex justify-between items-center">
          <h1 className="text-xl font-semibold">Cookie Consent</h1>
          <Button asChild variant="outline"><Link to="/dashboard">Back to App</Link></Button>
        </div>
        <div className="border rounded overflow-hidden">
          <iframe src="https://asenaytech.com/consent.html" className="w-full h-[70vh]" title="Consent" />
        </div>
      </div>
    </DashboardLayout>
  );
}
