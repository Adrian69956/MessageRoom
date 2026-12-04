import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const flashToken = Deno.env.get("FLASHCALL_TOKEN");

    const authHeader = req.headers.get("Authorization") || "";
    const jwt = authHeader.replace(/^Bearer\s+/i, "");
    if (!jwt) return json({ error: "Требуется авторизация" }, 401);

    const authClient = createClient(url, anonKey, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await authClient.auth.getUser(jwt);
    if (authError || !authData.user) return json({ error: "Сессия истекла. Войдите снова." }, 401);
    const userId = authData.user.id;

    const db = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    if (action === "state") {
      const { data, error } = await db.from("user_private_phones")
        .select("phone,verified_at").eq("user_id", userId).maybeSingle();
      if (error) throw error;
      return json({ verified: !!data, verified_at: data?.verified_at || null, phone: data?.phone || null });
    }

    if (action === "lookup" || action === "save-contact") {
      const rawPhone = String(body.phone || "").replace(/[^\d+]/g, "");
      if (!/^\+7\d{10}$/.test(rawPhone)) return json({ found: false });
      const { data: phoneRow, error: phoneError } = await db.from("user_private_phones")
        .select("user_id").eq("phone", rawPhone).maybeSingle();
      if (phoneError) throw phoneError;
      if (!phoneRow || phoneRow.user_id === userId) return json({ found: false });

      const targetUserId = phoneRow.user_id;
      const { data: targetProfile, error: profileError } = await db.from("profiles")
        .select("phone_privacy,allow_dm").eq("id", targetUserId).maybeSingle();
      if (profileError) throw profileError;
      if (!targetProfile) return json({ found: false });

      if (targetProfile.phone_privacy === "nobody" || !targetProfile.phone_privacy) {
        return json({ found: false });
      }
      if (targetProfile.phone_privacy === "contacts") {
        const { data: contactLink, error: contactError } = await db.from("user_contacts")
          .select("owner_id").eq("owner_id", targetUserId).eq("contact_id", userId).maybeSingle();
        if (contactError) throw contactError;
        if (!contactLink) return json({ found: false });
      }

      if (action === "save-contact") {
        const { error: saveContactError } = await db.from("user_contacts").upsert({
          owner_id: userId, contact_id: targetUserId
        }, { onConflict: "owner_id,contact_id" });
        if (saveContactError) throw saveContactError;
        return json({ found: true, saved: true, userId: targetUserId });
      }

      const { data: chatId, error: chatError } = await authClient.rpc("start_private_chat", {
        other_user: targetUserId
      });
      if (chatError) {
        if (String(chatError.message || "").includes("dm_not_allowed")) {
          return json({ found: true, canChat: false, message: "Пользователь не разрешает новые чаты для вашего аккаунта." });
        }
        throw chatError;
      }

      const { error: saveContactError } = await authClient.from("user_contacts").insert({
        owner_id: userId, contact_id: targetUserId
      });
      if (saveContactError && saveContactError.code !== "23505") {
        console.error("Could not save phone contact", saveContactError);
      }
      return json({ found: true, canChat: true, chatId });
    }

    if (action === "start") {
      if (!flashToken) return json({ error: "На сервере не настроен ключ FlashCall" }, 503);
      const phone = String(body.phone || "").replace(/[\s()-]/g, "");
      if (!/^\+7\d{10}$/.test(phone)) {
        return json({ error: "Введите российский номер в формате +7 и 10 цифр" }, 400);
      }

      const { data: existing, error: existingError } = await db.from("user_private_phones")
        .select("user_id, phone").eq("phone", phone).maybeSingle();
      if (existingError) throw existingError;
      if (existing && existing.user_id !== userId) {
        return json({ error: "Этот номер уже привязан к другому аккаунту" }, 409);
      }
      if (existing?.user_id === userId) return json({ verified: true });

      const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const { count, error: countError } = await db.from("phone_verification_sessions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId).gte("created_at", since);
      if (countError) throw countError;
      if ((count || 0) >= 5) return json({ error: "Слишком много попыток. Попробуйте через час." }, 429);

      const providerRes = await fetch("https://flashcall.ru/api/v1/get-phone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: flashToken, phone }),
        signal: AbortSignal.timeout(10000),
      });
      const providerData = await providerRes.json().catch(() => ({}));
      if (!providerRes.ok || !providerData.id || !providerData.phone || !Number.isFinite(Number(providerData.expiresIn))) {
        console.error("FlashCall get-phone failed", providerRes.status, providerData);
        const providerMessage = String(providerData.message || providerData.error || "");
        const message = /недостаточно средств|insufficient funds|not enough money/i.test(providerMessage)
          ? "На балансе FlashCall недостаточно средств. Пополните баланс проекта FlashCall и попробуйте снова."
          : providerRes.status === 400
          ? (providerMessage || "FlashCall отклонил запрос. Проверьте номер и настройки проекта.")
          : providerRes.status === 404
          ? "FlashCall не распознал API-ключ или проект. Проверьте секрет FLASHCALL_TOKEN."
          : providerRes.status === 503
          ? "Сейчас нет свободных номеров FlashCall. Попробуйте позже."
          : "Не удалось создать проверку FlashCall. Попробуйте позже.";
        // Expected provider errors are returned as HTTP 200 so supabase.functions.invoke
        // can expose the readable message instead of hiding it behind a generic non-2xx error.
        return json({ error: message, providerStatus: providerRes.status });
      }

      const expiresAt = new Date(Date.now() + Number(providerData.expiresIn) * 1000).toISOString();
      const { data: session, error: insertError } = await db.from("phone_verification_sessions")
        .insert({
          user_id: userId, phone, flashcall_id: String(providerData.id),
          call_to: String(providerData.phone), expires_at: expiresAt, status: "PENDING",
        })
        .select("id").single();
      if (insertError) throw insertError;
      return json({ id: session.id, callTo: providerData.phone, expiresIn: Number(providerData.expiresIn) });
    }

    if (action === "status") {
      if (!flashToken) return json({ error: "На сервере не настроен ключ FlashCall" }, 503);
      const sessionId = String(body.id || "");
      const { data: session, error: sessionError } = await db.from("phone_verification_sessions")
        .select("id,user_id,phone,flashcall_id,status,expires_at")
        .eq("id", sessionId).eq("user_id", userId).maybeSingle();
      if (sessionError) throw sessionError;
      if (!session) return json({ error: "Проверка не найдена" }, 404);
      if (session.status !== "PENDING") return json({ status: session.status });

      const query = new URLSearchParams({ token: flashToken, id: session.flashcall_id });
      const statusRes = await fetch(`https://flashcall.ru/api/v1/status?${query}`, {
        signal: AbortSignal.timeout(10000),
      });
      const statusData = await statusRes.json().catch(() => ({}));
      if (!statusRes.ok) {
        console.error("FlashCall status failed", statusRes.status, statusData);
        return json({ error: "Не удалось проверить звонок. Попробуйте ещё раз." }, 502);
      }

      if (statusData.status === "CONFIRMED") {
        const callerPhone = String(statusData.callerPhone || "").replace(/[\s()-]/g, "");
        if (callerPhone !== session.phone) {
          return json({ error: "FlashCall вернул несовпадающий номер. Проверка не засчитана." }, 409);
        }
        const { error: saveError } = await db.from("user_private_phones").upsert({
          user_id: userId, phone: session.phone, verified_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }, { onConflict: "user_id" });
        if (saveError) {
          if (saveError.code === "23505") return json({ error: "Этот номер уже привязан к другому аккаунту" }, 409);
          throw saveError;
        }
        const { error: updateError } = await db.from("phone_verification_sessions")
          .update({ status: "CONFIRMED", confirmed_at: new Date().toISOString() }).eq("id", session.id);
        if (updateError) throw updateError;
        return json({ status: "CONFIRMED" });
      }

      if (statusData.status === "EXPIRED" || Date.now() >= new Date(session.expires_at).getTime()) {
        await db.from("phone_verification_sessions").update({ status: "EXPIRED" }).eq("id", session.id);
        return json({ status: "EXPIRED" });
      }
      if (statusData.status !== "PENDING") return json({ error: "Неизвестный статус FlashCall" }, 502);
      return json({ status: "PENDING", expiresIn: Number(statusData.expiresIn) || 0 });
    }

    return json({ error: "Неизвестное действие" }, 400);
  } catch (error) {
    console.error("phone-verification error", error);
    return json({ error: "Внутренняя ошибка проверки номера" }, 500);
  }
});