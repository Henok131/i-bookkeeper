import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { HelpCircle, BookOpen, Headphones } from "lucide-react";

export default function Support() {
  const [query, setQuery] = useState("");

  return (
    <div className="space-y-6">
      {/* Title */}
      <div className="text-center">
        <h1 className="text-3xl md:text-4xl font-bold">Help & Support</h1>
      </div>

      {/* Search */}
      <div className="flex items-center justify-center">
        <div className="w-full max-w-2xl flex items-center gap-2">
          <div className="relative flex-1">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ask anything..."
              className="w-full"
            />
            <HelpCircle className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          </div>
          <Button variant="outline">Search</Button>
        </div>
      </div>

      {/* Support Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="stat-card hover-glow">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-primary" />
              Asenay Documentation
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground mb-3">
              Learn how to use Asenay Tech with our expert documentation and tutorials.
            </p>
            <a
              href="https://asenaytech.com"
              target="_blank"
              rel="noreferrer"
              className="text-xs underline"
            >
              Open Documentation
            </a>
          </CardContent>
        </Card>

        <Card className="stat-card hover-glow">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Headphones className="h-5 w-5 text-primary" />
              Asenay Support
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Need help? Email us directly at
              {" "}
              <a className="underline" href="mailto:support@asenaytech.com">support@asenaytech.com</a>
              {" "}
              (for paying users).
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Contact line */}
      <Card className="stat-card">
        <CardContent className="pt-4">
          <div className="text-sm">
            Contact our team anytime: {" "}
            <a className="underline" href="mailto:support@asenaytech.com">support@asenaytech.com</a>
          </div>
        </CardContent>
      </Card>

      {/* Optional: Get Involved */}
      <Card className="stat-card">
        <CardHeader>
          <CardTitle>Get Involved</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3 text-sm">
            <a className="underline" href="https://discord.gg/asenaytech" target="_blank" rel="noreferrer">Join our Discord</a>
            <a className="underline" href="https://asenaytech.com" target="_blank" rel="noreferrer">Docs</a>
            <a className="underline" href="mailto:support@asenaytech.com">Email Support</a>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
