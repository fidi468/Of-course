// Of Course — send-emails Supabase Edge Function
// E-poçt növbəsini işləyir: notification_queue (pending) → emailService (Resend / Brevo / SendGrid).
// Çağırış: pg_cron (pg_net) hər dəqiqə, Authorization: Bearer <service_role_key>.
// Sirrlər yalnız mühit dəyişənlərində saxlanılır (RESEND_API_KEY / BREVO_API_KEY / SENDGRID_API_KEY).

import {
  buildEmail,
  computeRetryBackoffMinutes,
  dispatchQueueRowEmail,
  type EmailProviderName,
  type ProviderConfig,
  type QueueRow,
} from "./emailService.ts";

function resolveProviderConfig(): ProviderConfig | null {
  const explicit = (Deno.env.get("EMAIL_PROVIDER") || "").toLowerCase() as EmailProviderName;
  const resendKey = Deno.env.get("RESEND_API_KEY") || "";
  const brevoKey = Deno.env.get("BREVO_API_KEY") || "";
  const sendgridKey = Deno.env.get("SENDGRID_API_KEY") || "";

  const fromName = Deno.env.get("EMAIL_FROM_NAME") || "Of Course";
  const fromEmail =
    Deno.env.get("EMAIL_FROM") ||
    Deno.env.get("RESEND_FROM") ||
    "Of Course <notifications@ofcourse.az>";

  if (explicit === "brevo" && brevoKey) {
    return { provider: "brevo", apiKey: brevoKey, fromEmail, fromName };
  }
  if (explicit === "sendgrid" && sendgridKey) {
    return { provider: "sendgrid", apiKey: sendgridKey, fromEmail, fromName };
  }
  if (resendKey) {
    return { provider: "resend", apiKey: resendKey, fromEmail, fromName };
  }
  if (brevoKey) {
    return { provider: "brevo", apiKey: brevoKey, fromEmail, fromName };
  }
  if (sendgridKey) {
    return { provider: "sendgrid", apiKey: sendgridKey, fromEmail, fromName };
  }
  return null;
}

Deno.serve(async (req) => {
  // Service-role autentifikasiyası: app_settings RLS-də bağlı olduğundan yalnız service_role oxuya bilir
  const auth = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const url = Deno.env.get("SUPABASE_URL") || "";
  if (!auth || !url) {
    return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 });
  }

  const headers = {
    Authorization: `Bearer ${auth}`,
    apikey: auth,
    "Content-Type": "application/json",
  };

  const probe = await fetch(`${url}/rest/v1/app_settings?select=key&limit=1`, {
    headers: { Authorization: `Bearer ${auth}`, apikey: auth },
  });
  let probeRows: unknown = null;
  try {
    probeRows = await probe.json();
  } catch {
    /* ignore */
  }
  if (!probe.ok || !Array.isArray(probeRows) || probeRows.length === 0) {
    return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 });
  }

  const providerCfg = resolveProviderConfig();
  if (!providerCfg) {
    return new Response(
      JSON.stringify({
        processed: 0,
        skipped: "Email provider API key not configured (RESEND_API_KEY / BREVO_API_KEY / SENDGRID_API_KEY)",
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }

  let limit = 8;
  try {
    const b = await req.json();
    if (b && b.limit) limit = Math.min(25, Math.max(1, Number(b.limit)));
  } catch {
    /* default limit */
  }

  // Yalnız vaxtı çatmış pending sətirləri və ya 10 dəqiqədən çox processing-də ilişib qalmış sətirləri götür
  const staleProcessingIso = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const nowIso = new Date().toISOString();
  const listRes = await fetch(
    `${url}/rest/v1/notification_queue?` +
      new URLSearchParams({
        or: `(status.eq.pending,and(status.eq.processing,scheduled_at.lte.${staleProcessingIso}))`,
        attempts: "lt.5",
        scheduled_at: `lte.${nowIso}`,
        order: "scheduled_at.asc",
        limit: String(limit),
        select: "id,user_id,event_type,recipient_email,lang,subject,payload,attempts,status",
      }),
    { headers }
  );

  const rows = (await listRes.json().catch(() => [])) as Array<QueueRow & { status?: string }>;
  if (!Array.isArray(rows) || rows.length === 0) {
    return new Response(JSON.stringify({ processed: 0, sent: 0, failed: 0 }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  const results = { sent: 0, failed: 0, skipped_concurrent: 0 };

  for (const row of rows) {
    // Atomik claim: eyni sətiri paralel cron işçisi eyni anda göndərməsin
    const claimRes = await fetch(
      `${url}/rest/v1/notification_queue?id=eq.${row.id}&status=eq.${row.status || "pending"}`,
      {
        method: "PATCH",
        headers: { ...headers, Prefer: "return=representation" },
        body: JSON.stringify({
          status: "processing",
          subject: row.subject || buildEmail(row).subject,
        }),
      }
    );
    const claimed = await claimRes.json().catch(() => []);
    if (!Array.isArray(claimed) || claimed.length === 0) {
      results.skipped_concurrent++;
      continue;
    }

    try {
      await dispatchQueueRowEmail(row, providerCfg);

      await fetch(`${url}/rest/v1/notification_queue?id=eq.${row.id}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          status: "sent",
          attempts: (row.attempts || 0) + 1,
          sent_at: new Date().toISOString(),
          error_message: null,
        }),
      });
      results.sent++;
    } catch (err: unknown) {
      const attempts = (row.attempts || 0) + 1;
      const backoffMin = computeRetryBackoffMinutes(attempts);
      const errMsg = err instanceof Error ? err.message : String(err);
      await fetch(`${url}/rest/v1/notification_queue?id=eq.${row.id}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          status: attempts >= 5 ? "failed" : "pending",
          attempts,
          scheduled_at: new Date(Date.now() + backoffMin * 60_000).toISOString(),
          error_message: errMsg.slice(0, 300),
        }),
      });
      results.failed++;
    }
  }

  return new Response(
    JSON.stringify({
      processed: rows.length,
      provider: providerCfg.provider,
      ...results,
    }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
});
