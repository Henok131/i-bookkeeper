import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { extractFile, insertTransactionsFromParsedText, canUploadToday, recordReceiptUpload, insertTransactionFromReceipt } from "@/lib/api";
import { supabase } from "@/integrations/supabase/client";
import { canUploadReceipts } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { t } from "@/i18n";

// 🧠 1. Parse lines like: 01.04.2025 Lidl -8,90 €
function parseBankText(text: string): {
  date: string;
  description: string;
  amount: string;
}[] {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const transactions = [];

  for (const line of lines) {
    const match = line.match(/^(\d{2}\.\d{2}\.\d{4})\s+(.+?)\s+([+-]?\d{1,6},\d{2}) ?€?$/);
    if (match) {
      transactions.push({
        date: match[1],
        description: match[2],
        amount: match[3],
      });
    }
  }

  return transactions;
}

export default function Upload() {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parsedRows, setParsedRows] = useState<any[]>([]);
  const [manualMode, setManualMode] = useState(false);
  const [manual, setManual] = useState({ date: new Date().toISOString().slice(0,10), vendor: '', amount: '', categoryId: '', notes: '', currency: 'USD' });
  const [accounts, setAccounts] = useState<any[]>([]);

  const navigate = useNavigate();

  // 🔄 2. Upload, extract text, parse, insert to DB
  const handleProcess = async () => {
    if (!file) {
      setError("Please choose a file first.");
      return;
    }

    setBusy(true);
    setError(null);
    setParsedRows([]);

    try {
      // RBAC: ensure role permitted to upload
      const allowedRole = await canUploadReceipts();
      if (!allowedRole) {
        throw new Error("You do not have permission to upload receipts");
      }

      // Usage limits: allow only 2 uploads/day for free tier
      const allowed = await canUploadToday();
      if (!allowed.allowed) {
        throw new Error(allowed.reason || "Upload limit reached");
      }

      // ✅ Extract
      const { text: extractedText, receipt } = await extractFile(file);
      const rows = extractedText ? parseBankText(extractedText) : [];
      setParsedRows(rows);

      // Record a receipt upload for tracking
      const receiptInsert = await recordReceiptUpload(file);
      if (!receiptInsert.ok) throw new Error(receiptInsert.error || "Failed to record receipt");

      // If we have structured receipt, insert one transaction as well
      if (receipt && receiptInsert.receiptId) {
        const date = receipt.date || new Date().toISOString().slice(0,10);
        const description = receipt.merchant || 'Receipt';
        const amount = Number(receipt.total || 0);
        if (amount > 0) {
          await insertTransactionFromReceipt({
            date,
            description,
            amount,
            category: receipt.category,
            confidence: receipt.confidence,
            receiptId: receiptInsert.receiptId,
          });
        }
      }

      const result = await insertTransactionsFromParsedText(rows, { receiptId: receiptInsert.receiptId });
      if (!result.ok) {
        throw new Error(`❌ Failed to save to database: ${result.error}`);
      }

      toast.success("✅ Transactions uploaded and saved!");
      navigate("/ledger?tab=review");
    } catch (e: any) {
      setError(e.message || "Failed to process file");
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(()=>{
    (async()=>{
      const { data: { session } } = await supabase.auth.getSession();
      const userId = session?.user?.id;
      if (!userId) return;
      const { data } = await supabase.from('accounts').select('id, code, name').eq('company_id', userId).order('code');
      setAccounts(data || []);
    })();
  },[]);

  const submitManual = async () => {
    try {
      if (!manual.date || !manual.vendor || !manual.amount || !manual.categoryId) {
        setError('Please fill all required fields');
        return;
      }
      setBusy(true); setError(null);
      // Record a receipt entry as source manual
      const fakeFile: File = new File([new Blob()], `${manual.vendor}.txt`);
      const receiptInsert = await recordReceiptUpload(fakeFile);
      if (!receiptInsert.ok) throw new Error(receiptInsert.error || 'Failed to record receipt');

      // Categorize via classifier if needed (we pass category via account mapping by code later)
      const amountNum = parseFloat(manual.amount)||0;
      await insertTransactionFromReceipt({
        date: manual.date,
        description: manual.vendor,
        amount: amountNum,
        receiptId: receiptInsert.receiptId,
        source: 'manual',
      });

      setManualMode(false);
      setManual({ date: new Date().toISOString().slice(0,10), vendor: '', amount: '', categoryId: '', notes: '', currency: 'USD' });
    } catch (e:any) {
      setError(e.message || 'Manual entry failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-6 text-white">
      <h1 className="text-2xl font-bold mb-4">{t('upload.title')}</h1>

      <div className="mb-4 flex items-center gap-3">
        <button onClick={()=>setManualMode(m=>!m)} className="px-3 py-1 border rounded text-sm">
          {manualMode ? 'Back to Scan' : 'Scan failed? Enter manually'}
        </button>
      </div>

      {!manualMode && (
      <input
        type="file"
        accept=".pdf,.csv,.docx,.png,.jpg,.jpeg,.webp"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        className="text-sm text-white mb-4"
      />)}

      {!manualMode && (<button
        onClick={handleProcess}
        disabled={busy}
        className="mt-2 px-4 py-2 rounded bg-blue-600 text-white hover:bg-blue-700"
      >
        {busy ? t('upload.processing') : t('upload.upload_and_process')}
      </button>)}

      {manualMode && (
        <div className="space-y-3 border rounded p-3 bg-black/20">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-xs opacity-70">Date</label>
              <input type="date" className="w-full bg-transparent border rounded px-2 py-1" value={manual.date} onChange={(e)=>setManual({...manual, date: e.target.value})} />
            </div>
            <div>
              <label className="text-xs opacity-70">Vendor</label>
              <input className="w-full bg-transparent border rounded px-2 py-1" value={manual.vendor} onChange={(e)=>setManual({...manual, vendor: e.target.value})} />
            </div>
            <div>
              <label className="text-xs opacity-70">Amount</label>
              <input className="w-full bg-transparent border rounded px-2 py-1" value={manual.amount} onChange={(e)=>setManual({...manual, amount: e.target.value})} />
            </div>
            <div>
              <label className="text-xs opacity-70">Category</label>
              <select className="w-full bg-transparent border rounded px-2 py-1" value={manual.categoryId} onChange={(e)=>setManual({...manual, categoryId: e.target.value})}>
                <option value="">Select</option>
                {accounts.map((a:any)=>(<option key={a.id} value={a.id}>{a.code} – {a.name}</option>))}
              </select>
            </div>
            <div>
              <label className="text-xs opacity-70">Currency</label>
              <input className="w-full bg-transparent border rounded px-2 py-1" value={manual.currency} onChange={(e)=>setManual({...manual, currency: e.target.value})} />
            </div>
            <div className="md:col-span-3">
              <label className="text-xs opacity-70">Notes</label>
              <input className="w-full bg-transparent border rounded px-2 py-1" value={manual.notes} onChange={(e)=>setManual({...manual, notes: e.target.value})} />
            </div>
          </div>
          <div className="flex justify-end">
            <button onClick={submitManual} disabled={busy} className="px-3 py-2 border rounded bg-primary">Save Manual Entry</button>
          </div>
        </div>
      )}

      {error && <p className="text-red-400 mt-3">{error}</p>}

      {/* 📊 Parsed Table Preview */}
      {parsedRows.length > 0 && (
        <table className="mt-6 w-full text-left border-collapse border border-gray-700 text-sm">
          <thead className="bg-gray-800 text-white">
            <tr>
              <th className="p-2 border border-gray-700">Date</th>
              <th className="p-2 border border-gray-700">Description</th>
              <th className="p-2 border border-gray-700">Amount</th>
            </tr>
          </thead>
          <tbody className="text-white">
            {parsedRows.map((tx, i) => (
              <tr key={i} className="hover:bg-gray-900">
                <td className="p-2 border border-gray-700">{tx.date}</td>
                <td className="p-2 border border-gray-700">{tx.description}</td>
                <td className="p-2 border border-gray-700">{tx.amount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
