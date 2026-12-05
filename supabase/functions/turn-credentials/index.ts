import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function responseHeaders(origin: string | null) {
  const allowed = new Set([
    "https://msgroom.pages.dev",
    "https://messageroom.adrian-litvin.workers.dev",
  ]);
  return {
    ...corsHeaders,
    "Access-Control-Allow-Origin": origin && allowed.has(origin) ? origin : "https://msgroom.pages.dev",
    "Content-Type": "application/json",
  };
}

Deno.serve(async (req: Request) => {
  const headers = responseHeaders(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers });

  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) {
    return new Response(JSON.stringify({ error: "Authentication required" }), { status: 401, headers });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const turnKeyId = Deno.env.get("TURN_KEY_ID");
  const turnKeySecret = Deno.env.get("TURN_KEY_API_TOKEN");
  if (!supabaseUrl || !supabaseKey || !turnKeyId || !turnKeySecret) {
    return new Response(JSON.stringify({ error: "TURN service is not configured" }), { status: 503, headers });
  }

  try {
    const userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { Authorization: authorization, apikey: supabaseKey },
    });
    if (!userResponse.ok) {
      return new Response(JSON.stringify({ error: "Invalid session" }), { status: 401, headers });
    }

    const turnResponse = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(turnKeyId)}/credentials/generate-ice-servers`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${turnKeySecret}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ttl: 86400 }),
      },
    );
    if (!turnResponse.ok) {
      console.error("Cloudflare TURN credential generation failed:", turnResponse.status, await turnResponse.text());
      return new Response(JSON.stringify({ error: "Could not generate TURN credentials" }), { status: 502, headers });
    }

    const payload = await turnResponse.json();
    if (!Array.isArray(payload.iceServers) || !payload.iceServers.length) {
      return new Response(JSON.stringify({ error: "Cloudflare returned no ICE servers" }), { status: 502, headers });
    }
    return new Response(JSON.stringify({ iceServers: payload.iceServers }), { status: 200, headers });
  } catch (error) {
    console.error("TURN credentials error:", error);
    return new Response(JSON.stringify({ error: "TURN service unavailable" }), { status: 502, headers });
  }
});
