import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = {
  "access-control-allow-origin": "https://msgroom.pages.dev",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
};
function reply(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: cors });
}
function serviceHeaders(key: string, extra: Record<string,string> = {}) {
  return { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json", ...extra };
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "GET" && req.method !== "POST") return reply({error:"Method not allowed"},405);

  const auth = req.headers.get("authorization") || "";
  const jwt = auth.replace(/^Bearer\s+/i, "");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!jwt || !supabaseUrl || !anonKey || !serviceKey) return reply({error:"Unauthorized"},401);

  const adminCheck = await fetch(`${supabaseUrl}/rest/v1/rpc/is_admin`, {
    method:"POST",
    headers:{apikey:anonKey, authorization:`Bearer ${jwt}`, "content-type":"application/json"},
    body:"{}",
  });
  if (!adminCheck.ok || await adminCheck.json().catch(()=>false) !== true) return reply({error:"Forbidden"},403);

  const userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers:{apikey:anonKey, authorization:`Bearer ${jwt}`},
  });
  if (!userResponse.ok) return reply({error:"Invalid session"},401);
  const user = await userResponse.json();

  const tokenResponse = await fetch(`${supabaseUrl}/rest/v1/donationalerts_oauth_tokens?id=eq.true&select=*`, {
    headers:serviceHeaders(serviceKey),
  });
  const tokenRows = await tokenResponse.json().catch(()=>[]);
  if (!tokenResponse.ok || !Array.isArray(tokenRows) || !tokenRows[0]?.access_token) {
    return reply({error:"DonationAlerts не подключён. Подключите аккаунт заново."},409);
  }
  let token = tokenRows[0];
  if (token.expires_at && new Date(token.expires_at).getTime() < Date.now() + 60_000) {
    if (!token.refresh_token) return reply({error:"Токен DonationAlerts истёк. Переподключите аккаунт."},409);
    const refresh = await fetch("https://www.donationalerts.com/oauth/token", {
      method:"POST", headers:{"content-type":"application/x-www-form-urlencoded","accept":"application/json"},
      body:new URLSearchParams({
        grant_type:"refresh_token",
        client_id:Deno.env.get("DONATIONALERTS_CLIENT_ID") || "",
        client_secret:Deno.env.get("DONATIONALERTS_CLIENT_SECRET") || "",
        refresh_token:token.refresh_token,
      }),
    });
    const refreshed = await refresh.json().catch(()=>({}));
    if (!refresh.ok || !refreshed.access_token) return reply({error:"Не удалось обновить токен DonationAlerts. Переподключите аккаунт."},502);
    token = {...token, access_token:refreshed.access_token, refresh_token:refreshed.refresh_token || token.refresh_token,
      expires_at:refreshed.expires_in ? new Date(Date.now()+Number(refreshed.expires_in)*1000).toISOString() : null};
    await fetch(`${supabaseUrl}/rest/v1/donationalerts_oauth_tokens?id=eq.true`, {
      method:"PATCH", headers:serviceHeaders(serviceKey,{Prefer:"return=minimal"}),
      body:JSON.stringify({access_token:token.access_token,refresh_token:token.refresh_token,expires_at:token.expires_at,updated_at:new Date().toISOString()}),
    });
  }

  const body = req.method === "POST" ? await req.json().catch(()=>({})) : {};
  if (req.method === "POST" && body.action === "review") {
    const donationId = String(body.donationId || "").trim();
    if (!/^\d{1,30}$/.test(donationId)) return reply({error:"Некорректный ID доната"},400);
    const result = await fetch(`${supabaseUrl}/rest/v1/donationalerts_donations?donation_id=eq.${encodeURIComponent(donationId)}`, {
      method:"PATCH", headers:serviceHeaders(serviceKey,{Prefer:"return=representation"}),
      body:JSON.stringify({reviewed_at:new Date().toISOString(),reviewed_by:user.id}),
    });
    if (!result.ok) return reply({error:"Не удалось отметить донат"},500);
    return reply({success:true});
  }

  const api = await fetch("https://www.donationalerts.com/api/v1/alerts/donations?page=1", {
    headers:{authorization:`Bearer ${token.access_token}`,accept:"application/json"},
  });
  const payload = await api.json().catch(()=>({}));
  if (!api.ok) return reply({error:"DonationAlerts API вернул ошибку. Проверьте доступ oauth-donation-index."},502);

  const donations = Array.isArray(payload.data) ? payload.data : [];
  const rows = donations.map((d:any)=>({
    donation_id:String(d.id),
    donor_name:String(d.username || d.name || "Аноним"),
    message:String(d.message || ""),
    amount:Number(d.amount || 0),
    currency:String(d.currency || ""),
    donated_at:d.created_at ? new Date(d.created_at.replace(" ","T")+"Z").toISOString() : null,
  }));
  if (rows.length) {
    const save = await fetch(`${supabaseUrl}/rest/v1/donationalerts_donations?on_conflict=donation_id`, {
      method:"POST", headers:serviceHeaders(serviceKey,{Prefer:"resolution=merge-duplicates,return=minimal"}),
      body:JSON.stringify(rows),
    });
    if (!save.ok) return reply({error:"Не удалось сохранить список донатов"},500);
  }
  const ids = rows.map(r=>r.donation_id);
  if (!ids.length) return reply({donations:[],nextPage:payload.links?.next || null});
  const inFilter = ids.map(id=>`"${id}"`).join(",");
  const stored = await fetch(`${supabaseUrl}/rest/v1/donationalerts_donations?donation_id=in.(${encodeURIComponent(inFilter)})&order=donated_at.desc&select=donation_id,donor_name,message,amount,currency,donated_at,reviewed_at,reviewed_by`, {
    headers:serviceHeaders(serviceKey),
  });
  const storedRows = await stored.json().catch(()=>[]);
  if (!stored.ok) return reply({error:"Не удалось прочитать список донатов"},500);
  return reply({donations:storedRows,nextPage:payload.links?.next || null});
});