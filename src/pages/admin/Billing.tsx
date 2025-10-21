import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function AdminBilling() {
  return (
    <Card>
      <CardHeader><CardTitle>Billing (Placeholder)</CardTitle></CardHeader>
      <CardContent>
        <div className="text-sm opacity-80">Stripe customer lookup, invoices, refunds (coming soon)</div>
      </CardContent>
    </Card>
  );
}
