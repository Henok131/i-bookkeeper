import { createClient } from "@supabase/supabase-js";

// ✅ Initialize Supabase client
const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL!,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY!
);

// ✅ Extract text (or structured receipt) from uploaded file using OCR microservice
export async function extractFile(
  file: File
): Promise<{ ok: boolean; text?: string; receipt?: any; error?: string }> {
  try {
    const formData = new FormData();
    formData.append("file", file);

    const response = await fetch(import.meta.env.VITE_EXTRACT_URL!, {
      method: "POST",
      body: formData,
    });

    if (!response.ok) {
      throw new Error("❌ Failed to extract text from file.");
    }

    const data = await response.json();
    if (typeof data?.text === "string") {
      return { ok: true, text: data.text };
    }
    // Support Supabase edge function `process-receipt` response shape
    if (data && (data.merchant || data.total || data.category)) {
      return { ok: true, receipt: data };
    }
    return { ok: true, text: "" };
  } catch (error: any) {
    return { ok: false, error: error.message || "Unexpected error during extraction." };
  }
}

// ✅ Helper: classify a single expense via Edge Function
export async function classifyExpense(input: {
  description?: string;
  amount?: number;
  text?: string;
}): Promise<{ category: string; confidence: number }> {
  const { data, error } = await supabase.functions.invoke("ml-classifier", {
    body: input,
  });

  if (error) {
    return { category: "other", confidence: 0 };
  }
  const category = typeof data?.category === "string" ? data.category : "other";
  const confidence = typeof data?.confidence === "number" ? data.confidence : 0;
  return { category, confidence };
}

// ✅ Insert a single transaction from structured receipt data
export async function insertTransactionFromReceipt(params: {
  date: string;
  description: string;
  amount: number;
  category?: string;
  confidence?: number;
  receiptId?: string;
  source?: string;
}) {
  const user = await supabase.auth.getUser();
  const user_id = user.data.user?.id;
  if (!user_id) return { ok: false, error: "User not authenticated" };

  let category = params.category;
  let confidence = params.confidence ?? 0;
  if (!category) {
    const clf = await classifyExpense({ description: params.description, amount: params.amount });
    category = clf.category;
    confidence = clf.confidence;
  }

  const needs_review = (confidence ?? 0) < 0.7;
  const row: any = {
    user_id,
    date: params.date,
    description: params.description,
    amount: params.amount,
    category: category as any,
    confidence,
    needs_review,
    receipt_id: params.receiptId ?? null,
    source: params.source ?? 'manual',
  };

  const { error } = await supabase.from('transactions').insert(row);
  return { ok: !error, error: error?.message };
}

// ✅ Insert parsed rows into Supabase "transactions" table with AI categorization
export async function insertTransactionsFromParsedText(
  rows: { date: string; description: string; amount: string }[],
  opts?: { receiptId?: string }
) {
  const user = await supabase.auth.getUser();
  const user_id = user.data.user?.id;

  if (!user_id) {
    return { ok: false, error: "User not authenticated" };
  }

  // Classify all rows in parallel
  const classifications = await Promise.all(
    rows.map(async (row) => {
      const parsedAmount = parseFloat(
        row.amount.replace(",", ".").replace("€", "").trim()
      );
      return classifyExpense({ description: row.description, amount: parsedAmount });
    })
  );

  const formatted = rows.map((row, idx) => {
    const parsedAmount = parseFloat(
      row.amount.replace(",", ".").replace("€", "").trim()
    );
    const { category, confidence } = classifications[idx] ?? { category: "other", confidence: 0 };
    const needs_review = (confidence ?? 0) < 0.7;
    return {
      user_id,
      date: row.date.split(".").reverse().join("-"),
      description: row.description,
      amount: parsedAmount,
      category,
      confidence,
      needs_review,
      receipt_id: opts?.receiptId ?? null,
    } as any;
  });

  const { error } = await supabase.from("transactions").insert(formatted);
  return { ok: !error, error: error?.message };
}

// ✅ Daily free-tier limit check (2 uploads/day) using receipts row count
export async function canUploadToday(): Promise<{ allowed: boolean; reason?: string }> {
  const { data: auth } = await supabase.auth.getUser();
  const userId = auth.user?.id;
  if (!userId) return { allowed: false, reason: "Not authenticated" };

  const { data: profile } = await supabase
    .from("profiles")
    .select("subscription_tier")
    .eq("id", userId)
    .single();

  const tier = (profile?.subscription_tier as string) || "free";
  if (tier !== "free") return { allowed: true };

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const { count } = await supabase
    .from("receipts")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("uploaded_at", startOfDay.toISOString());

  const used = count || 0;
  if (used >= 2) return { allowed: false, reason: "Daily upload limit reached (free tier)" };
  return { allowed: true };
}

// ✅ Record a placeholder receipt row to track uploads
export async function recordReceiptUpload(file: File): Promise<{ ok: boolean; receiptId?: string; error?: string }> {
  const { data: auth } = await supabase.auth.getUser();
  const userId = auth.user?.id;
  if (!userId) return { ok: false, error: "Not authenticated" };

  const fileType = file.type || (file.name.split(".").pop() || "unknown");
  const fileUrl = `local://uploads/${Date.now()}-${encodeURIComponent(file.name)}`;
  const { data, error } = await supabase
    .from("receipts")
    .insert({
      user_id: userId,
      file_name: file.name,
      file_url: fileUrl,
      file_type: fileType,
      status: "processed",
    } as any)
    .select("id")
    .single();

  if (error) return { ok: false, error: error.message };
  return { ok: true, receiptId: data?.id };
}
