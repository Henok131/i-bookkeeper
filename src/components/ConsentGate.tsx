import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { t } from '@/i18n';
import { Link } from 'react-router-dom';

export default function ConsentGate() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      const accepted = localStorage.getItem('cookieConsent') === 'true';
      if (!accepted) setOpen(true);
    } catch {}
  }, []);

  const accept = () => {
    try { localStorage.setItem('cookieConsent', 'true'); } catch {}
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={()=>{}}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('consent.title')}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <p>{t('consent.message')}</p>
          <div className="text-xs text-muted-foreground space-x-3">
            <Link to="/terms" className="underline">Terms</Link>
            <Link to="/privacy" className="underline">Privacy</Link>
            <Link to="/consent" className="underline">Consent</Link>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" asChild><Link to="/privacy">{t('consent.review')}</Link></Button>
            <Button onClick={accept}>{t('consent.accept')}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
