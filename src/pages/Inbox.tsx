import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function Inbox() {
  const [userId, setUserId] = useState<string>("");
  const [rows, setRows] = useState<any[]>([]);

  useEffect(()=>{ supabase.auth.getSession().then(({ data: { session } }) => setUserId(session?.user?.id || "")); },[]);
  useEffect(()=>{
    if (!userId) return;
    (async()=>{
      const { data } = await supabase
        .from('attachments')
        .select('id, file_url, linked_table, linked_id, created_at')
        .eq('company_id', userId)
        .order('created_at', { ascending: false });
      setRows(data || []);
    })();
  },[userId]);

  const previewUrl = async (path: string): Promise<string> => {
    const { data } = await supabase.storage.from('receipts').createSignedUrl(path, 60);
    return data?.signedUrl || '#';
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle>Receipts Inbox</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {rows.map((r)=>(
            <InboxRow key={r.id} row={r} previewUrl={previewUrl} />
          ))}
          {rows.length===0 && <div className="text-sm opacity-70">No attachments found.</div>}
        </CardContent>
      </Card>
    </div>
  );
}

function InboxRow({ row, previewUrl }: { row: any; previewUrl: (p:string)=>Promise<string> }) {
  const [url, setUrl] = useState<string>("");
  useEffect(()=>{ previewUrl(row.file_url).then(setUrl); },[row.file_url]);
  const isImage = /\.(png|jpg|jpeg|webp|gif)$/i.test(row.file_url);
  return (
    <div className="flex items-center gap-3 border rounded p-2 text-sm">
      {isImage && url ? <img src={url} className="h-10 w-10 object-cover rounded" /> : <div className="h-10 w-10 grid place-items-center bg-muted rounded">PDF</div>}
      <div className="flex-1">
        <div className="opacity-80">{row.file_url.split('/').pop()}</div>
        <div className="text-xs opacity-60">Linked: {row.linked_table || 'Unlinked'} {row.linked_id || ''}</div>
      </div>
      <a className="underline text-xs" href={url} target="_blank" rel="noreferrer">View</a>
    </div>
  );
}
