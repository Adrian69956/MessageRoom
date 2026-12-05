// ---------- Подключение к Supabase ----------
const sb = window.supabase.createClient(window.APP_CONFIG.supabaseUrl, window.APP_CONFIG.supabaseKey);

// ---------- Элементы экрана входа ----------
const authScreen = document.getElementById("authScreen");
const authTitle = document.getElementById("authTitle");
const authUsernameWrap = document.getElementById("authUsernameWrap");
const authUsername = document.getElementById("authUsername");
const authHandleWrap = document.getElementById("authHandleWrap");
const authHandle = document.getElementById("authHandle");
const authEmail = document.getElementById("authEmail");
const authPassword = document.getElementById("authPassword");
const authPasswordConfirm = document.getElementById("authPasswordConfirm");
const authRecoveryCode = document.getElementById("authRecoveryCode");
const authRecoveryCodeWrap = document.getElementById("authRecoveryCodeWrap");
const authError = document.getElementById("authError");
const authSubmit = document.getElementById("authSubmit");
const authSwitch = document.getElementById("authSwitch");
const authForgot = document.getElementById("authForgot");
const logoutBtn = document.getElementById("logoutBtn");

let authMode = "login";     // login (вход), register (регистрация), setup (юзернейм), recovery (новый пароль)
let pendingUser = null;     // кому нужно выбрать юзернейм
let pendingProfile = null;
let pendingRecovery = false; // подтверждённый recovery OTP-сеанс
let activeUserId = null;

const HANDLE_RULE = /^[A-Za-z][A-Za-z0-9_]{4,31}$/;
const HANDLE_HELP = "Юзернейм: 5–32 символа, латиница, цифры и _, первая — буква";
function isReservedBrandHandle(value) {
  const normalized = String(value || "").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "");
  return normalized.includes("messageroom") || /^(message|room)(official|support|admin|team|bot|help)?$/.test(normalized);
}

function setAuthMode(mode) {
  authMode = mode;
  const reg = mode === "register";
  const setup = mode === "setup";
  const recovery = mode === "recovery";
  const recoveryCode = mode === "recovery-code";
  authUsernameWrap.style.display = reg ? "block" : "none";
  authHandleWrap.style.display = reg || setup ? "block" : "none";
  authEmail.style.display = setup || recovery ? "none" : "block";
  authPassword.style.display = setup || recoveryCode ? "none" : "block";
  if (authPasswordConfirm) authPasswordConfirm.style.display = recovery ? "block" : "none";
  if (authRecoveryCodeWrap) authRecoveryCodeWrap.style.display = recoveryCode ? "block" : "none";
  authForgot.style.display = setup || recovery || recoveryCode ? "none" : "block";
  authTitle.textContent = recovery ? "Новый пароль" : recoveryCode ? "Код из письма" : setup ? "Придумайте юзернейм" : reg ? "Регистрация" : "Вход";
  authSubmit.textContent = recovery ? "Продолжить" : recoveryCode ? "Подтвердить код" : setup ? "Сохранить" : reg ? "Зарегистрироваться" : "Войти";
  authSwitch.textContent = recovery || recoveryCode ? "Назад ко входу"
    : setup ? "Выйти из аккаунта"
    : reg ? "Уже есть аккаунт? Войти" : "Нет аккаунта? Зарегистрироваться";
  authError.textContent = "";
}
function showAuth() { authScreen.style.display = "flex"; }

function translateError(message) {
  if (message.includes("Invalid login credentials")) return "Неверная почта или пароль";
  if (message.includes("already registered")) return "Эта почта уже зарегистрирована";
  if (message.includes("at least 6")) return "Пароль должен быть не короче 6 символов";
  if (message.includes("valid email") || message.includes("invalid format")) return "Введите настоящую почту";
  if (message.includes("Email not confirmed")) return "Почта не подтверждена — проверьте письмо";
  if (message.includes("Database error")) return "Не удалось создать аккаунт (возможно, юзернейм занят)";
  if (/security purposes|rate limit|too many/i.test(message)) return "Слишком много попыток. Подождите минуту и попробуйте снова";
  return message;
}

// Проверка юзернейма: формат и уникальность
async function checkHandle(handle) {
  if (!HANDLE_RULE.test(handle)) return HANDLE_HELP;
  if (isReservedBrandHandle(handle)) return "Этот юзернейм зарезервирован MessageRoom";
  const { data, error } = await sb.rpc("username_available", { handle: handle });
  if (error) return translateError(error.message);
  if (!data) return "Этот юзернейм уже занят";
  return "";
}

async function doLogin() {
  const email = authEmail.value.trim();
  const password = authPassword.value;
  if (!email || !password) { authError.textContent = "Введите почту и пароль"; return; }
  const { error } = await sb.auth.signInWithPassword({ email: email, password: password });
  if (error) authError.textContent = translateError(error.message);
}

async function doRegister() {
  const name = authUsername.value.trim();
  const handle = authHandle.value.trim().replace(/^@/, "");
  const email = authEmail.value.trim();
  const password = authPassword.value;
  if (!name) { authError.textContent = "Введите имя"; return; }
  if (!email || !password) { authError.textContent = "Введите почту и пароль"; return; }
  const problem = await checkHandle(handle);
  if (problem) { authError.textContent = problem; return; }
  const { data, error } = await sb.auth.signUp({
    email: email,
    password: password,
    options: { data: { display_name: name, username: handle }, emailRedirectTo: location.origin + location.pathname }
  });
  if (error) { authError.textContent = translateError(error.message); return; }
  if (!data.session) {
    authError.textContent = "Мы отправили письмо для подтверждения. Подтвердите почту и войдите.";
  }
}

async function doSetup() {
  const handle = authHandle.value.trim().replace(/^@/, "");
  const problem = await checkHandle(handle);
  if (problem) { authError.textContent = problem; return; }
  const { error } = await sb.from("profiles").update({ username: handle }).eq("id", pendingUser.id);
  if (error) {
    authError.textContent = error.code === "23505" ? "Этот юзернейм уже занят" : translateError(error.message);
    return;
  }
  enterApp(pendingUser, { display_name: pendingProfile.display_name, username: handle });
}

async function submitAuth() {
  authError.textContent = "";
  authSubmit.disabled = true;
  try {
    if (authMode === "setup") await doSetup();
    else if (authMode === "register") await doRegister();
    else if (authMode === "recovery-code") await verifyRecoveryCode();
    else if (authMode === "recovery") await doRecovery();
    else await doLogin();
  } finally {
    authSubmit.disabled = false;
  }
}

// Пришёл по ссылке «восстановить пароль» — просим новый
async function doRecovery() {
  const password = authPassword.value;
  const confirmation = authPasswordConfirm?.value || "";
  if (password.length < 6) { authError.textContent = "Пароль должен быть не короче 6 символов"; return; }
  if (password !== confirmation) { authError.textContent = "Пароли не совпадают"; return; }
  const { error } = await sb.auth.updateUser({ password: password });
  if (error) { authError.textContent = translateError(error.message); return; }
  pendingRecovery = false;
  authPassword.value = "";
  if (authPasswordConfirm) authPasswordConfirm.value = "";
  authError.textContent = "";
  const { data } = await sb.auth.getUser();
  if (data && data.user) { hideStatusScreen(); enterApp(data.user, null); }
  else setAuthMode("login");
}

// ---------- Подтверждение телефона через FlashCall ----------
let pendingPhoneUser = null;
let pendingPhoneProfile = null;
let phoneGateNode = null;
let phonePollTimer = null;
let phoneGateBusy = false;

function ensurePhoneGate() {
  if (phoneGateNode) return phoneGateNode;
  const box = authScreen.querySelector(".auth-box");
  phoneGateNode = document.createElement("div");
  phoneGateNode.id = "phoneGate";
  phoneGateNode.style.display = "none";
  phoneGateNode.style.width = "100%";
  phoneGateNode.style.marginTop = "12px";

  const intro = document.createElement("p");
  intro.textContent = "Подтвердите российский номер. Мы сохраним его приватно — другим пользователям он не виден.";
  intro.style.cssText = "font-size:13px;line-height:1.45;color:var(--muted,#888);margin:8px 0 14px";
  const phone = document.createElement("input");
  phone.id = "phoneGateInput";
  phone.type = "tel";
  phone.inputMode = "tel";
  phone.autocomplete = "tel";
  phone.placeholder = "+7 (999) 999-99-99";
  phone.value = "+7";
  phone.maxLength = 18;
  const formatRussianPhone = (value) => {
    let digits = String(value || "").replace(/\D/g, "");
    if (digits.startsWith("7") || digits.startsWith("8")) digits = digits.slice(1);
    digits = digits.slice(0, 10);
    let formatted = "+7";
    if (digits.length) formatted += " (" + digits.slice(0, 3);
    if (digits.length >= 3) formatted += ")";
    if (digits.length > 3) formatted += " " + digits.slice(3, 6);
    if (digits.length > 6) formatted += "-" + digits.slice(6, 8);
    if (digits.length > 8) formatted += "-" + digits.slice(8, 10);
    return { formatted, digits, valid: digits.length === 10 };
  };
  const start = document.createElement("button");
  start.className = "auth-submit";
  start.type = "button";
  start.disabled = true;
  start.textContent = "Получить номер для звонка";
  const syncPhoneInput = () => {
    const cursor = phone.selectionStart || 0;
    const digitsBeforeCursor = phone.value.slice(0, cursor).replace(/\D/g, "").replace(/^7/, "").replace(/^8/, "").length;
    const parsed = formatRussianPhone(phone.value);
    phone.value = parsed.formatted;
    start.disabled = !parsed.valid || phoneGateBusy;
    let pos = 2, seen = 0;
    while (pos < phone.value.length && seen < digitsBeforeCursor) {
      if (/\d/.test(phone.value[pos])) seen++;
      pos++;
    }
    try { phone.setSelectionRange(pos, pos); } catch (_) {}
    error.textContent = "";
  };
  phone.addEventListener("focus", () => { if (!phone.value) phone.value = "+7"; });
  phone.addEventListener("input", syncPhoneInput);
  phone.addEventListener("keydown", (event) => {
    if ((event.key === "Backspace" || event.key === "Delete") &&
        phone.selectionStart <= 2 && phone.selectionEnd <= 2) event.preventDefault();
  });
  const result = document.createElement("div");
  result.id = "phoneGateResult";
  result.style.cssText = "font-size:14px;line-height:1.5;margin:12px 0;overflow-wrap:anywhere";
  const error = document.createElement("div");
  error.id = "phoneGateError";
  error.className = "auth-error";
  const back = document.createElement("div");
  back.className = "auth-switch";
  back.textContent = "Выйти из аккаунта";
  back.addEventListener("click", () => sb.auth.signOut());
  start.addEventListener("click", async () => {
    if (phoneGateBusy) return;
    const parsedPhone = formatRussianPhone(phone.value);
    if (!parsedPhone.valid) {
      error.textContent = "Введите все 10 цифр номера после +7.";
      phone.focus();
      return;
    }
    const normalized = "+7" + parsedPhone.digits;
    phoneGateBusy = true;
    start.disabled = true;
    error.textContent = "";
    result.textContent = "Создаём проверку…";
    try {
      const { data, error: invokeError } = await sb.functions.invoke("phone-verification", {
        body: { action: "start", phone: normalized }
      });
      if (invokeError || data?.error) throw new Error(data?.error || invokeError.message);
      if (data?.verified) {
        await finishPhoneGate();
        return;
      }
      if (!data?.id || !data?.callTo || !Number.isFinite(data?.expiresIn)) {
        throw new Error("Сервис вернул неполный ответ. Попробуйте ещё раз.");
      }
      const deadline = Date.now() + data.expiresIn * 1000;
      result.innerHTML = "";
      const label = document.createElement("div");
      label.textContent = "Позвоните с подтверждаемого номера на:";
      const link = document.createElement("a");
      link.href = "tel:" + data.callTo;
      link.textContent = data.callTo;
      link.style.cssText = "display:block;font-size:22px;font-weight:700;margin:8px 0";
      const note = document.createElement("div");
      note.textContent = "Отвечать на звонок не нужно. Проверка действует ограниченное время.";
      const timer = document.createElement("div");
      timer.style.cssText = "margin-top:8px;color:var(--muted,#888)";
      result.append(label, link, note, timer);
      phone.style.display = "none";
      start.style.display = "none";
      const poll = async () => {
        const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
        timer.textContent = "Ожидаем звонок: " + left + " сек.";
        try {
          const { data: statusData, error: statusError } = await sb.functions.invoke("phone-verification", {
            body: { action: "status", id: data.id }
          });
          if (statusError || statusData?.error) throw new Error(statusData?.error || statusError.message);
          if (statusData.status === "CONFIRMED") {
            timer.textContent = "Номер подтверждён!";
            await finishPhoneGate();
            return;
          }
          if (statusData.status === "EXPIRED" || Date.now() >= deadline) {
            timer.textContent = "Время вышло. Запустите проверку ещё раз.";
            phone.style.display = "block";
            start.style.display = "block";
            start.disabled = false;
            phoneGateBusy = false;
            return;
          }
          phonePollTimer = setTimeout(poll, 2000);
        } catch (err) {
          error.textContent = err.message || "Не удалось проверить звонок.";
          phone.style.display = "block";
          start.style.display = "block";
          start.disabled = false;
          phoneGateBusy = false;
        }
      };
      await poll();
    } catch (err) {
      error.textContent = err.message || "Не удалось начать проверку. Попробуйте ещё раз.";
      result.textContent = "";
      start.disabled = false;
      phoneGateBusy = false;
    }
  });

  phoneGateNode.append(intro, phone, start, result, error, back);
  authTitle.insertAdjacentElement("afterend", phoneGateNode);
  return phoneGateNode;
}

function showPhoneGate(user, profile) {
  pendingPhoneUser = user;
  pendingPhoneProfile = profile;
  clearTimeout(phonePollTimer);
  ensurePhoneGate();
  [authUsernameWrap, authHandleWrap, authEmail, authPassword, authPasswordConfirm,
    authRecoveryCodeWrap, authForgot, authError, authSubmit, authSwitch].filter(Boolean)
    .forEach(el => el.style.display = "none");
  authTitle.textContent = "Подтвердите номер телефона";
  phoneGateNode.style.display = "block";
  authScreen.style.display = "flex";
}

async function finishPhoneGate() {
  clearTimeout(phonePollTimer);
  phoneGateBusy = false;
  const user = pendingPhoneUser;
  const profile = pendingPhoneProfile;
  pendingPhoneUser = null;
  pendingPhoneProfile = null;
  phoneGateNode.style.display = "none";
  setAuthMode("login");
  if (user && profile && !profile.username) {
    pendingUser = user;
    pendingProfile = profile;
    showAuth();
    setAuthMode("setup");
  } else if (user) {
    enterApp(user, profile);
  }
}

// ---------- Вход в приложение и выход ----------
// ---------- Состояние сайта: техперерыв и блокировка ----------
const statusScreen = document.getElementById("statusScreen");
const statusTitle = document.getElementById("statusTitle");
const statusText = document.getElementById("statusText");
const statusAdminLogin = document.getElementById("statusAdminLogin");
const statusLogout = document.getElementById("statusLogout");
window.appStatus = { maintenance: false, is_admin: false, is_owner: false, is_admin_role: false, is_moderator: false, role: "user", banned: false, system_chat_id: null };
let statusShown = null;     // null, "maintenance" или "banned"
let statusTimer = null;
let adminLoginOpen = false;

async function loadStatus() {
  const { data, error } = await sb.rpc("get_app_status");
  if (!error && data) window.appStatus = data;
  return window.appStatus;
}

function blockedReason(st, signedIn) {
  if (signedIn && st.banned) return "banned";
  if (st.maintenance && !st.is_admin) return "maintenance";
  return null;
}

function showStatusScreen(reason, signedIn) {
  statusShown = reason;
  if (reason === "banned") {
    statusTitle.textContent = "Аккаунт заблокирован";
    statusText.textContent = "Администратор заблокировал ваш аккаунт.";
  } else {
    statusTitle.textContent = "Технический перерыв";
    statusText.textContent = window.appStatus.maintenance_text;
  }
  statusAdminLogin.style.display = reason === "maintenance" && !signedIn ? "block" : "none";
  statusLogout.style.display = signedIn ? "block" : "none";
  statusScreen.style.display = "flex";
}

function hideStatusScreen() {
  statusShown = null;
  statusScreen.style.display = "none";
}

// Раз в 30 секунд проверяем, не начался ли техперерыв и не заблокирован ли аккаунт
async function checkStatus() {
  const signedIn = activeUserId !== null;
  if (signedIn) {
    const { data: profile, error: profileError } = await sb.from("profiles")
      .select("deleted_at").eq("id", activeUserId).maybeSingle();
    if (!profileError && (!profile || profile.deleted_at)) {
      stopApp();
      await sb.auth.signOut();
      activeUserId = null;
      showAuth();
      setAuthMode("login");
      authError.textContent = "Этот аккаунт удалён. Его нельзя восстановить — для нового аккаунта пройдите регистрацию заново.";
      return;
    }
  }
  const st = await loadStatus();
  const reason = blockedReason(st, signedIn);
  if (reason && reason !== statusShown && !(reason === "maintenance" && adminLoginOpen && !signedIn)) {
    if (signedIn) stopApp();
    showStatusScreen(reason, signedIn);
  } else if (!reason && statusShown) {
    location.reload();
  }
}
function startStatusPolling() {
  clearInterval(statusTimer);
  statusTimer = setInterval(checkStatus, 30000);
}

statusAdminLogin.addEventListener("click", () => {
  adminLoginOpen = true;
  hideStatusScreen();
  showAuth();
  setAuthMode("login");
});
const statusRefresh = document.getElementById("statusRefresh");
if (statusRefresh) statusRefresh.addEventListener("click", () => {
  statusRefresh.disabled = true;
  statusRefresh.textContent = "Обновляем…";
  window.location.reload();
});
statusLogout.addEventListener("click", () => sb.auth.signOut());

function enterApp(user, prof) {
  authScreen.style.display = "none";
  startApp(user);
}

async function handleSession(user) {
  if (pendingRecovery) { showAuth(); setAuthMode("recovery"); return; }
  if (activeUserId === user.id) return;
  activeUserId = user.id;
  const { data: prof, error } = await sb.from("profiles")
    .select("display_name, username, deleted_at").eq("id", user.id).maybeSingle();
  if (error || !prof) {
    activeUserId = null;
    showAuth();
    authError.textContent = "Не удалось загрузить профиль. Обновите страницу.";
    return;
  }
  if (prof.deleted_at) {
    await sb.auth.signOut();
    activeUserId = null;
    showAuth();
    authError.textContent = "Этот аккаунт удалён и не может быть восстановлен. Для нового аккаунта зарегистрируйтесь заново.";
    return;
  }
  const st = await loadStatus();
  const deleteAccountBtn = document.getElementById("deleteAccountBtn");
  if (deleteAccountBtn) deleteAccountBtn.style.display = st.is_owner ? "none" : "block";
  const reason = blockedReason(st, true);
  if (reason) {
    authScreen.style.display = "none";
    showStatusScreen(reason, true);
    return;
  }
  hideStatusScreen();
  // Owner account exemption: this account may use MessageRoom without phone verification.
  if (String(user.email || "").trim().toLowerCase() === "adrian.litvinov.00@mail.ru") {
    if (!prof.username) {
      pendingUser = user;
      pendingProfile = prof;
      showAuth();
      setAuthMode("setup");
      return;
    }
    enterApp(user, prof);
    return;
  }
  const { data: phoneState, error: phoneStateError } = await sb.functions.invoke("phone-verification", {
    body: { action: "state" }
  });
  if (phoneStateError || !phoneState?.verified) {
    showPhoneGate(user, prof);
    const gateError = document.getElementById("phoneGateError");
    if (phoneStateError && gateError) gateError.textContent = "Не удалось проверить статус номера. Попробуйте обновить страницу.";
    return;
  }
  if (!prof.username) {            // юзернейм обязателен
    pendingUser = user;
    pendingProfile = prof;
    showAuth();
    setAuthMode("setup");
    return;
  }
  enterApp(user, prof);
}

async function handleSignedOut() {
  activeUserId = null;
  pendingUser = null;
  pendingPhoneUser = null;
  pendingPhoneProfile = null;
  phoneGateBusy = false;
  clearTimeout(phonePollTimer);
  if (phoneGateNode) phoneGateNode.style.display = "none";
  stopApp();
  const st = await loadStatus();
  if (blockedReason(st, false) && !adminLoginOpen) {
    authScreen.style.display = "none";
    showStatusScreen("maintenance", false);
    return;
  }
  hideStatusScreen();
  showAuth();
  setAuthMode("login");
}

// ---------- Кнопки ----------
authSubmit.addEventListener("click", submitAuth);
authSwitch.addEventListener("click", async () => {
  if (authMode === "setup") { await sb.auth.signOut(); return; }
  if (authMode === "recovery" || authMode === "recovery-code") {
    pendingRecovery = false;
    await sb.auth.signOut();
    setAuthMode("login");
    return;
  }
  setAuthMode(authMode === "login" ? "register" : "login");
});

authForgot.addEventListener("click", async () => {
  const email = authEmail.value.trim();
  if (!email) { authError.textContent = "Сначала введите почту в поле выше"; return; }
  authForgot.style.pointerEvents = "none";
  try {
    const redirectTo = location.origin + location.pathname;
    const { error } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo
    });
    if (error) { authError.textContent = translateError(error.message); return; }
    authError.textContent = "Мы отправили ссылку для восстановления на " + email + ". Откройте письмо и перейдите по ссылке — здесь появится форма нового пароля.";
  } finally { authForgot.style.pointerEvents = ""; }
});

async function verifyRecoveryCode() {
  const email = authRecoveryCode.dataset.email || authEmail.value.trim();
  const token = authRecoveryCode.value.trim().replace(/\s/g, "");
  if (!email) { authError.textContent = "Не найдена почта для восстановления. Вернитесь ко входу."; return; }
  if (!/^\d{6}$/.test(token)) { authError.textContent = "Введите шестизначный код из письма"; return; }
  const { data, error } = await sb.auth.verifyOtp({ email, token, type: "recovery" });
  if (error) { authError.textContent = translateError(error.message); return; }
  pendingRecovery = true;
  setAuthMode("recovery");
  authPassword.value = "";
  if (authPasswordConfirm) authPasswordConfirm.value = "";
  authError.textContent = "Код подтверждён. Придумайте новый пароль.";
  authPassword.focus();
}
[authEmail, authPassword, authPasswordConfirm, authRecoveryCode, authUsername, authHandle].filter(Boolean).forEach((field) => {
  field.addEventListener("keydown", (e) => { if (e.key === "Enter") submitAuth(); });
});
logoutBtn.addEventListener("click", async (event) => {
  event.preventDefault();
  if (logoutBtn.disabled || !confirm("Выйти из аккаунта?")) return;
  logoutBtn.disabled = true;
  try {
    const { error } = await sb.auth.signOut({ scope: "local" });
    if (error) throw error;
    activeUserId = null;
    await handleSignedOut();
  } catch (error) {
    const message = "Не удалось выйти: " + (error?.message || "ошибка соединения");
    const target = document.getElementById("setMsg");
    if (target) { target.textContent = message; target.className = "settings-msg error"; }
    else alert(message);
  } finally { logoutBtn.disabled = false; }
});

const deleteAccountBtn = document.getElementById("deleteAccountBtn");
if (deleteAccountBtn) {
  deleteAccountBtn.addEventListener("click", async () => {
    if (!confirm("Удалить аккаунт навсегда? Профиль, публикации, сообщения и связанные данные будут удалены. Это действие нельзя отменить.")) return;
    deleteAccountBtn.disabled = true;
    const msg = document.getElementById("deleteAccountMsg");
    if (msg) msg.textContent = "Удаляем аккаунт…";
    const { data, error } = await sb.functions.invoke("delete-account", { body: {} });
    if (error || !data?.success) {
      if (msg) msg.textContent = "Не удалось удалить аккаунт: " + (data?.error || error?.message || "неизвестная ошибка");
      deleteAccountBtn.disabled = false;
      return;
    }
    await sb.auth.signOut();
    location.reload();
  });
}

// Запускаем, когда загружены все файлы страницы
document.addEventListener("DOMContentLoaded", () => {
  startStatusPolling();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  sb.auth.onAuthStateChange((event, session) => {
    setTimeout(() => {
      if (event === "PASSWORD_RECOVERY") {
        pendingRecovery = true;
        showAuth();
        setAuthMode("recovery");
        return;
      }
      if (session) handleSession(session.user); else handleSignedOut();
    }, 0);
  });
});