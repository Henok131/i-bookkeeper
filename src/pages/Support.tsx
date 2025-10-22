import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { BookOpen, Headphones } from "lucide-react";
import { Link } from "react-router-dom";
import SupportModal from "@/components/SupportModal";
import { t } from "@/i18n";

export default function Support() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="space-y-6">
      <div className="text-center space-y-2">
        <h1 className="text-3xl md:text-4xl font-bold">{t('support.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('support.description')}</p>
      </div>

      {/* Support grid */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="stat-card hover-glow">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {/* Discord-like community */}
              <span className="text-xl">💬</span>
              {t('support.community')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground mb-3">{t('support.community_desc')}</p>
            <a href="https://discord.gg/asenaytech" target="_blank" rel="noreferrer" className="text-xs underline">{t('support.open_discord')}</a>
          </CardContent>
        </Card>

        <Card className="stat-card hover-glow">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-primary" />
              {t('support.docs')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground mb-3">{t('support.docs_desc')}</p>
            <a href="https://asenaytech.com" target="_blank" rel="noreferrer" className="text-xs underline">{t('support.open_docs')}</a>
          </CardContent>
        </Card>

        <Card className="stat-card hover-glow">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Headphones className="h-5 w-5 text-primary" />
              {t('support.contact_support')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground mb-3">{t('support.contact_desc')}</p>
            <Button variant="outline" onClick={() => setIsOpen(true)}>{t('support.contact_support')}</Button>
          </CardContent>
        </Card>
      </div>

      <div className="text-center text-sm">
        {t('support.contact_line')}: {" "}
        <a className="underline" href="mailto:support@asenaytech.com">support@asenaytech.com</a>
      </div>

      {/* My Tickets CTA */}
      <Card className="stat-card hover-glow">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <span className="text-xl">🎫</span>
            {t('support.my_tickets')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-3">{t('support.my_tickets_desc')}</p>
          <Button asChild variant="outline"><Link to="/support/tickets">{t('support.view_my_tickets')}</Link></Button>
        </CardContent>
      </Card>

      <SupportModal open={isOpen} onClose={() => setIsOpen(false)} />
    </div>
  );
}
