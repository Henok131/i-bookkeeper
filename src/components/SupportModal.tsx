import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { t } from "@/i18n";

type SupportModalProps = {
  open: boolean;
  onClose: () => void;
};

const ALLOWED_TYPES = [
  "image/png",
  "image/jpeg",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];
const MAX_TOTAL_BYTES = 5 * 1024 * 1024; // 5MB

export default function SupportModal({ open, onClose }: SupportModalProps) {
  const [subject, setSubject] = useState("");
  const [projectId, setProjectId] = useState("");
  const [message, setMessage] = useState("");
  const [priority, setPriority] = useState<"normal" | "high" | "urgent">("normal");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const dropRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    supabase.auth.getSession().then(({ data: { session } }) => {
      setEmail(session?.user?.email || "");
    });
  }, [open]);

  const totalSize = useMemo(() => files.reduce((s, f) => s + f.size, 0), [files]);

  const onFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    addFiles(picked);
  };

  const addFiles = (picked: File[]) => {
    const merged = [...files, ...picked];
    // validate types
    for (const f of picked) {
      if (!ALLOWED_TYPES.includes(f.type)) {
        toast.error(t("support.invalid_file_type"));
        return;
      }
    }
    // validate size
    const size = merged.reduce((s, f) => s + f.size, 0);
    if (size > MAX_TOTAL_BYTES) {
      toast.error(t("support.max_size_reached"));
      return;
    }
    setFiles(merged);
  };

  const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const picked = Array.from(e.dataTransfer.files || []);
    addFiles(picked);
  };

  const onDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  };

  const validate = () => {
    if (!subject.trim()) {
      toast.error(t("support.subject_required"));
      return false;
    }
    if (!message.trim()) {
      toast.error(t("support.message_required"));
      return false;
    }
    return true;
  };

  const submit = async () => {
    if (!validate()) return;
    setBusy(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error("Unauthorized");

      // Create ticket
      const res = await fetch(`${import.meta.env.VITE_BACKEND_URL}/api/support/tickets`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ subject, project_id: projectId || undefined, message, priority, language: (localStorage.getItem('lang') || 'en') })
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) throw new Error(json?.error || "Failed to create ticket");

      const ticketId = json.ticketId;

      if (files.length > 0) {
        const form = new FormData();
        files.forEach((f) => form.append("files", f));
        const up = await fetch(`${import.meta.env.VITE_BACKEND_URL}/api/support/tickets/${ticketId}/attachments`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: form,
        });
        const upJson = await up.json();
        if (!up.ok || !upJson?.ok) throw new Error(upJson?.error || "Upload failed");
      }

      toast.success(t("support.submit_success"));
      onClose();
      // reset
      setSubject(""); setProjectId(""); setMessage(""); setPriority("normal"); setFiles([]);
    } catch (e: any) {
      toast.error(e.message || t("support.submit_failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={() => !busy && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('support.modal_title')}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label htmlFor="support-email">{t('support.email')}</Label>
            <Input id="support-email" value={email} disabled className="mt-1" />
          </div>
          <div>
            <Label htmlFor="support-subject">{t('support.subject')}</Label>
            <Input id="support-subject" value={subject} onChange={(e)=>setSubject(e.target.value)} className="mt-1" placeholder={t('support.subject_placeholder')} />
          </div>
          <div>
            <Label htmlFor="support-project">{t('support.project')}</Label>
            <select id="support-project" value={projectId} onChange={(e)=>setProjectId(e.target.value)} className="mt-1 w-full border rounded px-3 py-2 bg-transparent">
              <option value="">{t('support.select_project')}</option>
              <option value="general">{t('support.project_general')}</option>
              <option value="invoices">{t('support.project_invoices')}</option>
              <option value="billing">{t('support.project_billing')}</option>
              <option value="integration">{t('support.project_integration')}</option>
            </select>
          </div>
          <div>
            <Label htmlFor="support-message">{t('support.message')}</Label>
            <Textarea id="support-message" value={message} onChange={(e)=>setMessage(e.target.value)} className="mt-1" rows={5} placeholder={t('support.message_placeholder')} />
          </div>
          <div>
            <Label htmlFor="support-priority">{t('support.priority')}</Label>
            <select id="support-priority" value={priority} onChange={(e)=>setPriority(e.target.value as any)} className="mt-1 w-full border rounded px-3 py-2 bg-transparent">
              <option value="normal">{t('support.priority_normal')}</option>
              <option value="high">{t('support.priority_high')}</option>
              <option value="urgent">{t('support.priority_urgent')}</option>
            </select>
          </div>
          <div>
            <Label>{t('support.attachments')}</Label>
            <div
              ref={dropRef}
              onDragOver={onDragOver}
              onDrop={onDrop}
              aria-label={t('support.attachments_aria')}
              className="mt-1 border border-dashed rounded p-4 text-xs text-muted-foreground"
            >
              <div>{t('support.attachments_hint')}</div>
              <Input type="file" multiple accept=".png,.jpg,.jpeg,.pdf,.doc,.docx" onChange={onFilePick} className="mt-2" />
              <div className="mt-2 space-y-1">
                {files.map((f, idx)=> (
                  <div key={idx} className="flex justify-between">
                    <span>{f.name}</span>
                    <span>{(f.size/1024).toFixed(1)} KB</span>
                  </div>
                ))}
                {files.length>0 && (
                  <div className="text-right">{t('support.total')}: {(totalSize/1024).toFixed(1)} KB</div>
                )}
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose} disabled={busy}>{t('support.cancel')}</Button>
            <Button onClick={submit} disabled={busy}>{busy ? t('support.submitting') : t('support.submit')}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
