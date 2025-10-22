import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

function uuid() {
  return crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2);
}

export default function AttachmentUploader({ linkedTable, linkedId }: { linkedTable: string; linkedId: string }) {
  const [userId, setUserId] = useState<string>("");
  const [files, setFiles] = useState<any[]>([]);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => setUserId(session?.user?.id || ""));
  }, []);

  useEffect(() => {
    if (!linkedId) return;
    (async () => {
      const { data } = await supabase
        .from('attachments')
        .select('id, file_url, created_at')
        .eq('company_id', userId)
        .eq('linked_table', linkedTable)
        .eq('linked_id', linkedId)
        .order('created_at', { ascending: false });
      setFiles(data || []);
    })();
  }, [linkedId, linkedTable, userId]);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !userId) return;
    setUploading(true);
    try {
      const path = `${userId}/attachments/${uuid()}-${file.name}`;
      const { error: upErr } = await supabase.storage.from('receipts').upload(path, file, { upsert: false });
      if (upErr) throw upErr;
      const { error: insErr } = await supabase.from('attachments').insert({ company_id: userId, file_url: path, linked_table: linkedTable, linked_id: linkedId });
      if (insErr) throw insErr;
      toast.success('Attachment uploaded');
      const { data } = await supabase
        .from('attachments')
        .select('id, file_url, created_at')
        .eq('company_id', userId)
        .eq('linked_table', linkedTable)
        .eq('linked_id', linkedId)
        .order('created_at', { ascending: false });
      setFiles(data || []);
    } catch (e: any) {
      toast.error(e.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const previewUrl = async (path: string): Promise<string> => {
    const { data } = await supabase.storage.from('receipts').createSignedUrl(path, 60);
    return data?.signedUrl || '#';
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Input type="file" onChange={onFile} disabled={uploading} />
      </div>
      <div className="space-y-1">
        {files.map((f) => (
          <AttachmentRow key={f.id} fileUrl={f.file_url} previewUrl={previewUrl} />
        ))}
        {files.length === 0 && <div className="text-xs opacity-70">No attachments</div>}
      </div>
    </div>
  );
}

function AttachmentRow({ fileUrl, previewUrl }: { fileUrl: string; previewUrl: (p: string) => Promise<string> }) {
  const [url, setUrl] = useState<string>("");
  useEffect(() => { previewUrl(fileUrl).then(setUrl); }, [fileUrl]);
  const isImage = /\.(png|jpg|jpeg|webp|gif)$/i.test(fileUrl);
  return (
    <div className="flex items-center gap-2 text-xs">
      {isImage && url ? <img src={url} className="h-10 w-10 object-cover rounded" /> : <div className="h-10 w-10 grid place-items-center bg-muted rounded">PDF</div>}
      <a href={url} target="_blank" rel="noreferrer" className="underline">View</a>
    </div>
  );
}
