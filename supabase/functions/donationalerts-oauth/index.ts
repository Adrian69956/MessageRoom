import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const REDIRECT_URI = "https://dcjttptbuiaxkwiagjtm.supabase.co/functions/v1/donationalerts-oauth";
const AUTHORIZE_URL = "https://www.donationalerts.com/oauth/authorize";
const TOKEN_URL = "https://www.donationalerts.com/oauth/token";
const SCOPES = ["oauth-user-show", "oauth-donation-index", "oauth-donation-subscribe"];

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function page(title: string, message: string, status = 200) {
  const safeTitle = title.replace(/[<>&"]/g, "");
  const safeMessage = message.replace(/[<>&"]/g, "");
  return new Response(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${safeTitle}</title><body style="font:16px system-ui;max-width:620px;margin:12vh auto;padding:24px;color:#202124"><h2>${safeTitle}</h2><p>${safeMessage}</p><p>Можно закрыть эту страницу.</p></body></html>`, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

async function sha256(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function dbHeaders(serviceKey: string, extra: Record<string, string> = {}) {
  return { apikey: serviceKey, authorization: `Bearer ${serviceKey}`, "content-type": "application/json", ...extra };
}

Deno.serve(async (req: Request) => {
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);

  const url = new URL(req.url);
  const clientId = Deno.env.get("DONATIONALERTS_CLIENT_ID");
  const clientSecret = Deno.env.get("DONATIONALERTS_CLIENT_SECRET");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!clientId || !clientSecret || !supabaseUrl || !serviceKey) {
    return json({ error: "OAuth configuration is incomplete. Check Edge Function secrets." }, 500);
  }

  const action = url.searchParams.get("action");
  if (action === "start") {
    const state = Array.from(crypto.getRandomValues(new Uint8Array(32)))
      .map((b) => b.toString(16).padStart(2, "0")).join("");
    const stateHash = await sha256(state);
    const stateResponse = await fetch(`${supabaseUrl}/rest/v1/donationalerts_oauth_state`, {
      method: "POST",
      headers: dbHeaders(serviceKey, { Prefer: "return=minimal" }),
      body: JSON.stringify({ state_hash: stateHash, expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString() }),
    });
    if (!stateResponse.ok) {
      return json({ error: "Could not initialize OAuth state." }, 500);
    }
    const authorize = new URL(AUTHORIZE_URL);
    authorize.searchParams.set("client_id", clientId);
    authorize.searchParams.set("redirect_uri", REDIRECT_URI);
    authorize.searchParams.set("response_type", "code");
    authorize.searchParams.set("scope", SCOPES.join(" "));
    authorize.searchParams.set("state", state);
    return Response.redirect(authorize.toString(), 302);
  }

  const oauthError = url.searchParams.get("error");
  if (oauthError) return page("Авторизация не завершена", "DonationAlerts отклонил запрос или пользователь отменил доступ.", 400);

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) {
    return page("DonationAlerts OAuth", "Для подключения откройте ссылку авторизации с параметром action=start.");
  }

  const stateHash = await sha256(state);
  const stateCheck = await fetch(
    `${supabaseUrl}/rest/v1/donationalerts_oauth_state?state_hash=eq.${stateHash}&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&select=state_hash`,
    { method: "DELETE", headers: dbHeaders(serviceKey, { Prefer: "return=representation" }) },
  );
  if (!stateCheck.ok) return json({ error: "OAuth state validation failed." }, 500);
  const consumed = await stateCheck.json();
  if (!Array.isArray(consumed) || consumed.length !== 1) {
    return page("Ссылка авторизации устарела", "Защита OAuth не подтвердила запрос. Начните подключение заново.", 400);
  }

  const tokenBody = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: REDIRECT_URI,
    code,
  });
  const tokenResponse = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "accept": "application/json" },
    body: tokenBody,
  });
  const tokenData = await tokenResponse.json().catch(() => ({}));
  if (!tokenResponse.ok || !tokenData.access_token) {
    return page("Не удалось подключить DonationAlerts", "Сервис не выдал токен. Проверьте Client ID, Client Secret и Redirect URI, затем попробуйте снова.", 502);
  }

  const expiresAt = Number.isFinite(Number(tokenData.expires_in))
    ? new Date(Date.now() + Number(tokenData.expires_in) * 1000).toISOString()
    : null;
  const saveResponse = await fetch(
    `${supabaseUrl}/rest/v1/donationalerts_oauth_tokens?on_conflict=id`,
    {
      method: "POST",
      headers: dbHeaders(serviceKey, { Prefer: "resolution=merge-duplicates,return=minimal" }),
      body: JSON.stringify({
        id: true,
        access_token: tokenData.access_token,
        refresh_token: tokenData.refresh_token ?? null,
        token_type: tokenData.token_type ?? "Bearer",
        scope: tokenData.scope ?? SCOPES.join(" "),
        expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      }),
    },
  );
  if (!saveResponse.ok) {
    return page("Ошибка сохранения", "DonationAlerts выдал токен, но сохранить его не удалось. Обратитесь к администратору.", 500);
  }

  return page("DonationAlerts подключён", "Авторизация MessageRoom успешно завершена. Теперь можно закрыть эту страницу.");
});
