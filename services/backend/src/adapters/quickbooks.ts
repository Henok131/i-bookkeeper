// QuickBooks adapter stub - keep modular and isolated
export interface QuickBooksConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export class QuickBooksAdapter {
  constructor(private cfg: QuickBooksConfig) {}
  // TODO: Implement OAuth2 handshake and token storage (server-side)
  // TODO: Implement push of transactions/vendors using QuickBooks Online APIs
}
