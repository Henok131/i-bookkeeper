import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { adminSupabase } from "../lib/supabase";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";

const router = Router();

router.get("/xlsx", requireAuth, async (req, res) => {
  try {
    const userId = req.auth!.userId;
    const { data, error } = await adminSupabase
      .from("transactions")
      .select("date, description, amount, category, vendor, notes")
      .eq("user_id", userId)
      .order("date", { ascending: true });

    if (error) throw error;

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Transactions");
    sheet.columns = [
      { header: "Date", key: "date", width: 15 },
      { header: "Description", key: "description", width: 40 },
      { header: "Amount", key: "amount", width: 12 },
      { header: "Category", key: "category", width: 20 },
      { header: "Vendor", key: "vendor", width: 20 },
      { header: "Notes", key: "notes", width: 30 },
    ];
    (data || []).forEach((row) => sheet.addRow(row));

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", "attachment; filename=transactions.xlsx");

    await workbook.xlsx.write(res);
    res.end();
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err.message || "XLSX export failed" });
  }
});

router.get("/pdf", requireAuth, async (req, res) => {
  try {
    const userId = req.auth!.userId;
    const { data, error } = await adminSupabase
      .from("transactions")
      .select("date, description, amount, category, vendor, notes")
      .eq("user_id", userId)
      .order("date", { ascending: true });

    if (error) throw error;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", "attachment; filename=transactions.pdf");

    const doc = new PDFDocument({ margin: 40, size: "A4" });
    doc.pipe(res);
    doc.fontSize(18).text("Transactions", { underline: true });
    doc.moveDown();

    (data || []).forEach((row) => {
      doc.fontSize(10).text(`${row.date} | ${row.description} | ${row.amount} | ${row.category} | ${row.vendor || ''}`);
    });

    doc.end();
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err.message || "PDF export failed" });
  }
});

export default router;
}