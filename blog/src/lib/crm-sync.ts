/**
 * Copies a new newsletter subscriber into the Trading With Sidhant CRM.
 *
 * Server only: the key must never reach a browser. Off when
 * TWS_LEAD_INTAKE_KEY is unset. It swallows its own errors and the caller runs
 * it after the response, so the CRM can neither fail nor slow a subscription.
 */
const DEFAULT_INTAKE_URL = "https://api.twsgurukulx.com/webhook/lead-intake";
const TIMEOUT_MS = 3000;
// The n8n webhook has "ignore bots" on and answers 403 to Node's default "node" agent.
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export async function syncSubscriberToCrm(email: string): Promise<void> {
  const key = process.env.TWS_LEAD_INTAKE_KEY?.trim();
  if (!key) return;
  try {
    const res = await fetch(process.env.TWS_LEAD_INTAKE_URL?.trim() || DEFAULT_INTAKE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Webhook-Key": key, "User-Agent": USER_AGENT },
      body: JSON.stringify({ email, source: "blog_newsletter" }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) console.error("[crm-sync] intake answered", res.status);
  } catch (err) {
    // The error name only: a message could carry the address.
    console.error("[crm-sync] failed:", err instanceof Error ? err.name : "unknown error");
  }
}
