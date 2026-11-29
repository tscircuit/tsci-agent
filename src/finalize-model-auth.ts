import type { Args, AuthStorage } from "@earendil-works/pi-coding-agent";
import { resolveRuntimeApiKeyProvider } from "./pi-sdk-options";
import { getTscircuitSessionToken, TSCI_LOGIN_MESSAGE } from "./tsci-auth";
import { TSCIRCUIT_AI_GATEWAY_PROVIDER } from "./tscircuit-ai-gateway";

export function finalizeModelAuth(authStorage: AuthStorage, options: { parsed: Args; resolvedProvider?: string }): void {
  const { parsed, resolvedProvider } = options;
  if (parsed.apiKey && resolvedProvider && !parsed.provider) {
    authStorage.setRuntimeApiKey(resolvedProvider, parsed.apiKey);
  }

  const targetProvider = resolvedProvider ?? resolveRuntimeApiKeyProvider(parsed);
  if (targetProvider === TSCIRCUIT_AI_GATEWAY_PROVIDER && !parsed.apiKey && !getTscircuitSessionToken()) {
    throw new Error(TSCI_LOGIN_MESSAGE);
  }
}
