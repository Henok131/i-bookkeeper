// Xero adapter stub - keep modular and isolated
export interface XeroConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export class XeroAdapter {
  constructor(private cfg: XeroConfig) {}
  // TODO: Implement OAuth2 handshake and token storage (server-side)
  // TODO: Implement push of transactions/vendors using Xero APIs
}
