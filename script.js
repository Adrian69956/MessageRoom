// ===================== MessageRoom: основная логика =====================

// ---------- Состояние ----------
let me = null;              // { id, email }
let profiles = {};          // id -> профиль
let chats = [];
let currentId = null;
let currentContentTab = "media";
let searchResults = [];
let channel = null;
let typingChannels = {};    // chatId -> канал «печатает...»
let typingState = {};       // chatId -> { user, until }
let presence = {};          // userId -> { last_seen, approx }
let blocked = new Set();    // кого я заблокировал
let replyTo = null;         // сообщение, на которое отвечаем
let editing = null;         // сообщение, которое редактируем
let unreadFrom = 0;         // откуда начинаются непрочитанные в открытом чате
let reloadTimer = null, searchTimer = null, presenceTimer = null, lastTypingSent = 0;
let screenStack = ["scrChats"];

// Состояние ленты объявлено до любых обработчиков навигации: пользователь
// может открыть ленту, пока остальная инициализация ещё продолжается.
const REACTIONS = ["❤️"];
let feedPosts = [];
let feedViewedByMe = new Set();
let feedHiddenAuthors = new Set();
let feedViewObserver = null;
let feedSortMode = "newest";
let feedReloadTimer = null;
let feedBusy = false;
let feedReloadRequested = false;

const prefs = Object.assign({ notifMsgs: true, sound: true, enterSend: true, wallpaper: 0, scale: 100, theme: "light" },
  (() => { try { return JSON.parse(localStorage.getItem("prefs") || "{}"); } catch (e) { return {}; } })());
try {   // настройки из старой версии сайта
  if (localStorage.getItem("theme")) prefs.theme = localStorage.getItem("theme");
  if (localStorage.getItem("scale")) prefs.scale = Number(localStorage.getItem("scale")) || 100;
} catch (e) {}
function savePrefs() { try { localStorage.setItem("prefs", JSON.stringify(prefs)); } catch (e) {} }
let chatPrefs = (() => { try { return JSON.parse(localStorage.getItem("chatPrefs") || "{}"); } catch (e) { return {}; } })();
function getChatPrefs(chatId) { return chatPrefs[chatId] || {}; }
function saveChatPrefs(chatId, patch) { chatPrefs[chatId] = Object.assign({}, getChatPrefs(chatId), patch); try { localStorage.setItem("chatPrefs", JSON.stringify(chatPrefs)); } catch (e) {} }

const ICONS = {
  pin: '<svg viewBox="0 0 24 24"><line x1="12" x2="12" y1="17" y2="22"/><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"/></svg>',
  mute: '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H2v6h4l5 4z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/></svg>',
  tick1: '<svg viewBox="0 0 18 12" class="tk"><path d="M1.5 6.5 5 10l7-8"/></svg>',
  tick2: '<svg viewBox="0 0 18 12" class="tk"><path d="M1.5 6.5 5 10l7-8"/><path d="M8.5 9.5 9 10l7-8"/></svg>',
  verified: '<svg viewBox="0 0 24 24" class="verified"><path d="M12 1l2.6 2.2 3.4-.4.9 3.3 3 1.7-1.4 3.2 1.4 3.2-3 1.7-.9 3.3-3.4-.4L12 23l-2.6-2.2-3.4.4-.9-3.3-3-1.7L3.5 13 2.1 9.8l3-1.7.9-3.3 3.4.4z"/><path d="m8 12 3 3 5-6" class="vcheck"/></svg>',
  logo: '<img class="system-brand-logo" src="icon.svg?v=20261129-mr-logo-1" alt="MR">',
  archive: '<svg viewBox="0 0 24 24" class="logo"><rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/></svg>',
  reply: '<svg class="ic" viewBox="0 0 24 24"><polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></svg>',
  edit: '<svg class="ic" viewBox="0 0 24 24"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>',
  copy: '<svg class="ic" viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  trash: '<svg class="ic" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>',
  pinI: '<svg class="ic" viewBox="0 0 24 24"><line x1="12" x2="12" y1="17" y2="22"/><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"/></svg>',
  archI: '<svg class="ic" viewBox="0 0 24 24"><rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/></svg>',
  bell: '<svg class="ic" viewBox="0 0 24 24"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>',
  bellOff: '<svg class="ic" viewBox="0 0 24 24"><path d="M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5"/><path d="M17 17H3s3-2 3-9a4.67 4.67 0 0 1 .3-1.7"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/><path d="m2 2 20 20"/></svg>',
  read: '<svg class="ic" viewBox="0 0 24 24"><path d="M18 6 7 17l-5-5"/><path d="m22 10-7.5 7.5L13 16"/></svg>',
  block: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/></svg>',
  at: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/></svg>',
  info: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>',
  broom: '<svg class="ic" viewBox="0 0 24 24"><path d="m13 11 9-9"/><path d="M14.6 12.6c.8.8.9 2.1.2 3L10 22l-8-8 6.4-4.8c.9-.7 2.2-.6 3 .2Z"/><path d="m6.8 10.4 6.8 6.8"/></svg>'
};
const EMOJI = "😀😃😄😁😆😅😂🤣😊😇🙂😉😍🥰😘😋😛😜🤪😎🤩🥳😏😒😞😔😟😕🙁😣😖😫😩🥺😢😭😤😠😡🤯😳🥵🥶😱😨😰😥🤗🤔🤭🤫😶😐😑😬🙄😯😮😲🥱😴🤤😷🤒🤕🤑🤠😈👿💩🤡👻💀👽🤖🎃😺👍👎👌✌️🤞🤟🤘👏🙌🙏💪👋🤝❤️🧡💛💚💙💜🖤🤍💔💯🔥✨⭐🎉🎁🎂🌹🌸☀️🌙⚡☕🍕🍔🍺⚽🎮🎵📌✅❌❓❗";
const WALLPAPERS = ["default", "blue", "green", "pink", "sunset", "plain"];
const AV_COLORS = 7;

// ---------- Элементы ----------
const $ = (id) => document.getElementById(id);
const app = $("app");
// Bind the main Feed navigation immediately, before the rest of the app initializes.
const feedNavButton = $("railFeed");
if (feedNavButton) feedNavButton.addEventListener("click", (event) => {
  event.preventDefault();
  event.stopPropagation();
  try { enterFeed(); }
  catch (error) {
    console.error("Could not open feed:", error);
    if (typeof toast === "function") toast("Не удалось открыть ленту. Обнови страницу.");
  }
});

// Нажатие на логотип MessageRoom перезагружает приложение.
const appLogo = document.querySelector(".rail-logo");
if (appLogo) {
  appLogo.setAttribute("role", "button");
  appLogo.setAttribute("tabindex", "0");
  appLogo.setAttribute("aria-label", "Обновить MessageRoom");
  appLogo.addEventListener("click", () => window.location.reload());
  appLogo.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      window.location.reload();
    }
  });
}

// Обработчики ленты регистрируются в начале файла, чтобы поздняя ошибка
// в другом модуле не отключала публикацию и переключение сортировки.
document.querySelectorAll("[data-feed-sort]").forEach((button) => {
  button.addEventListener("click", () => {
    feedSortMode = button.dataset.feedSort === "popular" ? "popular" : "newest";
    updateFeedSortButtons();
    renderFeed();
  });
});
const chatList = $("chatList"), archiveList = $("archiveList");
const search = $("search");
const messagesBox = $("messages");
const input = $("messageInput");
const richInput = $("messageRichInput");
const headAvatar = $("headAvatar"), headName = $("headName"), headStatus = $("headStatus");
const ctxMenu = $("ctxMenu"), mainMenu = $("mainMenu");
const composer = $("composer"), composeBar = $("composeBar"), readonlyBar = $("readonlyBar");
const toBottom = $("toBottom");
const infoPanel = $("infoPanel");

// ---------- Вспомогательные функции ----------
function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}
function svgEl(html, className) { const s = el("span", className); s.innerHTML = html; return s; }
function initial(s) { return Array.from((s || "?").trim() || "?")[0].toUpperCase(); }
function colorIndex(id) { let h = 0; for (const ch of String(id || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % AV_COLORS; }
function currentChat() { return chats.find((c) => c.id === currentId); }
function profileIsDeleted(id) { const p = profiles[id]; return !!(p && p.deleted_at); }
function nameOf(id) { const p = profiles[id]; if (p && p.deleted_at) return "Пользователь удалён"; return (p && p.display_name) || (id === me?.id ? "Вы" : "Пользователь"); }
function otherUserId(c) { return c.members.find((id) => id !== me.id); }
function chatTitle(c) { return c.type === "saved" ? "Избранное" : c.type === "private" ? nameOf(otherUserId(c)) : c.type === "notice" ? "Служебные уведомления" : (c.title || "Чат"); }
function isBlockedChat(c) { return c.type === "private" && blocked.has(otherUserId(c)); }
function verifiedChannelBadge(c){
 if(!c||c.type!=="channel"||!c.isVerified)return null;
 const badge=el("button","mr-verified-badge");badge.type="button";badge.title="Канал подтверждён в MessageRoom";badge.setAttribute("aria-label","Канал подтверждён в MessageRoom");
 badge.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.2 14.7 4l3.2-.2.9 3 2.7 1.8-1.1 3.1 1.1 3.1-2.7 1.8-.9 3-3.2-.2L12 21.2 9.3 19l-3.2.2-.9-3-2.7-1.8 1.1-3.1-1.1-3.1 2.7-1.8.9-3 3.2.2z" fill="currentColor"/><path d="m7.8 12.1 2.7 2.7 5.8-6" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
 badge.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();const existing=badge.querySelector(".mr-verified-popover");if(existing){existing.remove();return;}const pop=el("span","mr-verified-popover","Этот канал подтверждён в MessageRoom");badge.append(pop);const close=e=>{if(!badge.contains(e.target)){pop.remove();document.removeEventListener("click",close,true);}};setTimeout(()=>document.addEventListener("click",close,true),0);});
 return badge;
}
function openChannelVerificationRequest(c){
 if(!c||c.type!=="channel"||c.role!=="owner"){toast("Подать заявку может владелец канала");return;}
 if(c.isVerified){toast("Канал уже подтверждён");return;}
 const overlay=el("div","mr-verification-overlay"),panel=el("section","mr-verification-panel");
 panel.append(el("h3","","Подтверждение канала"),el("p","","Выберите подходящий способ подачи заявки."));
 const modeWrap=el("label","mr-verification-field","Способ подтверждения");
 const mode=el("select");mode.innerHTML='<option value="organization">Подтвердить от имени организации</option><option value="basic">Оставить обычную заявку</option>';modeWrap.append(mode);panel.append(modeWrap);
 const fields=el("div","mr-channel-verification-fields");
 const makeField=(label,tag,placeholder,max,rows)=>{const wrap=el("label","mr-verification-field",label),field=el(tag);field.maxLength=max;field.placeholder=placeholder;if(rows)field.rows=rows;if(tag==="input")field.type=label==="Официальный сайт"?"url":"text";wrap.append(field);fields.append(wrap);return field;};
 const org=makeField("Название организации или проекта","input","Официальное название",120),site=makeField("Официальный сайт","input","https://example.com",300),social=makeField("Официальные страницы в других соцсетях","textarea","Ссылки на подтверждённые страницы",1000,2),details=makeField("Дополнительная информация","textarea","Расскажите о связи канала с организацией",1500,3);
 const status=el("div","mr-verification-status",""),actions=el("div","mr-verification-actions"),cancel=el("button","link-btn","Отмена"),send=el("button","save-btn","Отправить заявку");cancel.type=send.type="button";cancel.addEventListener("click",()=>overlay.remove());
 const updateMode=()=>{const organization=mode.value==="organization";org.parentElement.style.display=organization?"":"none";site.parentElement.style.display=organization?"":"none";social.parentElement.style.display=organization?"":"none";details.placeholder=organization?"Расскажите о связи канала с организацией":"Кратко опишите канал и причину, по которой его стоит подтвердить";};
 mode.addEventListener("change",updateMode);updateMode();panel.append(fields);
 send.addEventListener("click",async()=>{if(mode.value==="organization"&&!org.value.trim()){status.textContent="Укажите название организации или проекта.";return;}send.disabled=true;status.textContent="Отправляем заявку…";const {error}=await sb.rpc("submit_channel_verification_request",{p_chat_id:c.id,p_organization_name:mode.value==="organization"?org.value.trim():"",p_website_url:mode.value==="organization"?site.value.trim():"",p_social_links:mode.value==="organization"?social.value.trim():"",p_details:(mode.value==="basic"?"Обычная заявка без подтверждения от организации. ":"")+details.value.trim()});if(error){status.textContent=({channel_owner_only:"Только владелец канала может подать заявку.",channel_must_be_public:"Сначала сделайте канал публичным и задайте ему ссылку.",verification_pending:"Заявка уже находится на рассмотрении.",already_verified:"Канал уже подтверждён.",invalid_website_url:"Укажите действительный адрес сайта с https://."}[error.message]||("Не удалось отправить: "+error.message));send.disabled=false;return;}overlay.remove();toast("Заявка отправлена на проверку");});
 actions.append(cancel,send);panel.append(status,actions);overlay.append(panel);overlay.addEventListener("click",e=>{if(e.target===overlay)overlay.remove();});document.body.append(overlay);
}
function officialAccountBadge(){
 const badge=el("button","mr-official-badge");badge.type="button";badge.title="Официальный аккаунт MessageRoom";
 badge.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.2a9.8 9.8 0 1 0 0 19.6 9.8 9.8 0 0 0 0-19.6Z" fill="currentColor"/><path d="m7.2 12.2 3.1 3.1 6.6-7" fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>';
 badge.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();const old=badge.querySelector(".mr-official-popover");if(old){old.remove();return;}const pop=el("span","mr-official-popover","ОФИЦИАЛЬНЫЙ АККАУНТ MESSAGE ROOM");badge.append(pop);const close=e=>{if(!badge.contains(e.target)){pop.remove();document.removeEventListener("click",close,true);}};setTimeout(()=>document.addEventListener("click",close,true),0);});
 return badge;
}
function profileVerificationBadge(p){
 if(!p||!p.verified_until||new Date(p.verified_until).getTime()<=Date.now())return null;
 const badge=el("span","mr-profile-verified-badge");badge.title="Аккаунт подтверждён в MessageRoom";
 badge.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.2 14.7 4l3.2-.2.9 3 2.7 1.8-1.1 3.1 1.1 3.1-2.7 1.8-.9 3-3.2-.2L12 21.2 9.3 19l-3.2.2-.9-3-2.7-1.8 1.1-3.1-1.1-3.1 2.7-1.8.9-3 3.2.2z" fill="currentColor"/><path d="m7.8 12.1 2.7 2.7 5.8-6" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
 return badge;
}
function isSystemChat(c) { return c.type === "system" || c.type === "notice"; }
function canWrite(c) { if (!c || isBlockedChat(c) || c.type === "notice" || window.__mrChatRestricted) return false; if (isSystemChat(c)) return !!window.appStatus.is_admin; if (c.type === "channel") return ["owner","admin"].includes(c.role); return c.memberSettings ? c.memberSettings.can_send_messages !== false : true; }
function lastMessage(c) { return c.messages[c.messages.length - 1]; }
function fmtMs(ms) {
  const total = Math.max(0, Math.round((ms || 0) / 1000));
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}
function previewOf(m) {
  if (!m) return "";
  if (m.text && m.text.startsWith("calllog|")) return "☎ Звонок";
  if (m.text && m.text.startsWith("poll|")) return "📊 Опрос";
  if (m.text) {
    const source = m.text.replace(/\s+/g, " ").trim();
    try {
      const plain = document.createElement("div");
      plain.innerHTML = markdownToEditorHtml(source);
      return (plain.textContent || source).replace(/\s+/g, " ").trim();
    } catch (_) {
      return source.replace(/\*\*|__|~~|\*|_/g, "");
    }
  }
  if (m.voice_path) return "🎤 Голосовое сообщение" + (m.voice_ms ? " · " + fmtMs(m.voice_ms) : "");
  return "";
}
function lastTime(c) { const m = lastMessage(c); return m ? new Date(m.created_at).getTime() : c.createdAt; }
function unreadCount(c) { return c.unread || 0; }
function sortChats() { chats.sort((a, b) => lastTime(b) - lastTime(a)); }
function isTyping(c) { const t = typingState[c.id]; return t && t.until > Date.now() ? t : null; }

function deletedUserAvatar(a) {
  a.classList.add("av-deleted");
  a.innerHTML = '<svg class="deleted-ghost" viewBox="0 0 40 40" role="img" aria-label="Пользователь удалён"><path d="M20 4C11.7 4 6 10.7 6 19v14c0 2 3 3 3.5 1.8L14 31l6 4 6-4 4.5 3.8C32 36 34 35 34 33V19C34 10.7 28.3 4 20 4Z" fill="currentColor" opacity=".92"/><circle cx="15" cy="18" r="2" fill="#fff"/><circle cx="25" cy="18" r="2" fill="#fff"/></svg>';
  return a;
}
function makeAvatar(c_or_p, size) {
  const a = el("div", "avatar" + (size ? " " + size : ""));
  let name, id, url;
  if (c_or_p.kind === "archive") { a.classList.add("av-archive"); a.innerHTML = ICONS.archive; return a; }
  if (c_or_p.members) {
    if (c_or_p.type === "saved") { a.classList.add("av-saved"); a.textContent = "★"; return a; }
    if (isSystemChat(c_or_p)) { a.classList.add("av-system"); const img=el("img");img.src="/MessageRoom.svg";img.alt="MessageRoom";a.append(img);return a; }
    const p = c_or_p.type === "private" ? profiles[otherUserId(c_or_p)] : null;
    if (c_or_p.type === "private" && p && p.deleted_at) return deletedUserAvatar(a);
    name = chatTitle(c_or_p); id = p ? p.id : (c_or_p.type === "private" ? otherUserId(c_or_p) : c_or_p.id); url = c_or_p.type === "private" ? (p && p.avatar_url) : (c_or_p.photo_path || null);
  } else {
    if (c_or_p.deleted_at) return deletedUserAvatar(a);
    name = c_or_p.display_name; id = c_or_p.id; url = c_or_p.avatar_url;
  }
  a.classList.add("av" + colorIndex(id));
  if (url) { const img = el("img"); img.src = url; img.alt = ""; img.onerror = () => img.remove(); a.append(img); }
  a.append(el("span", "av-letter", initial(name)));
  return a;
}
function setAvatar(target, src) { const a = makeAvatar(src, ""); target.className = a.className + " " + Array.from(target.classList).filter((x) => ["big", "huge", "editable"].includes(x)).join(" "); target.innerHTML = a.innerHTML; }

const sameDay = (a, b) => a.toDateString() === b.toDateString();
function fmtTime(iso) { return new Date(iso).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }); }
function fmtListTime(iso) {
  const d = new Date(iso), now = new Date();
  if (sameDay(d, now)) return fmtTime(iso);
  if (now - d < 6 * 86400000) return d.toLocaleDateString("ru-RU", { weekday: "short" });
  if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" }).replace(".", "");
  return d.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "2-digit" });
}
function fmtDay(d) {
  const now = new Date(), y = new Date(now.getTime() - 86400000);
  if (sameDay(d, now)) return "Сегодня";
  if (sameDay(d, y)) return "Вчера";
  return d.toLocaleDateString("ru-RU", d.getFullYear() === now.getFullYear() ? { day: "numeric", month: "long" } : { day: "numeric", month: "long", year: "numeric" });
}
function lastSeenText(uid) {
  const p = presence[uid];
  if (!p) return "был(а) недавно";
  if (p.last_seen) {
    const t = new Date(p.last_seen), diff = Date.now() - t.getTime();
    if (diff < 120000) return "в сети";
    if (diff < 3600000) return "был(а) " + Math.floor(diff / 60000) + " мин. назад";
    if (sameDay(t, new Date())) return "был(а) в " + fmtTime(p.last_seen);
    if (sameDay(t, new Date(Date.now() - 86400000))) return "был(а) вчера в " + fmtTime(p.last_seen);
    return "был(а) " + t.toLocaleDateString("ru-RU");
  }
  return { recently: "был(а) недавно", week: "был(а) на этой неделе", month: "был(а) в этом месяце" }[p.approx] || "был(а) давно";
}
function isOnline(uid) { const p = presence[uid]; return !!(p && p.last_seen && Date.now() - new Date(p.last_seen).getTime() < 120000); }
function chatStatus(c) {
  if (c.type === "saved") return { text: "Личные заметки и сохранённые сообщения", online: false };
  if (c.type === "notice") return { text: "личные уведомления", online: false };
  if (isSystemChat(c)) return { text: "служебные уведомления", online: false };
  if (c.type !== "private") return { text: c.members.length + (c.type === "channel" ? " подписчиков" : " участников"), online: false };
  if (isTyping(c)) return { text: "печатает...", online: true };
  const uid = otherUserId(c);
  return profileIsDeleted(uid) ? { text: "Пользователь удалён", online: false } : { text: lastSeenText(uid), online: isOnline(uid) };
}
function appendText(target, text) {   // текст со ссылками
  const parts = text.split(/(https?:\/\/[^\s<]+)/g);
  parts.forEach((part, i) => {
    if (i % 2) { const a = el("a", "", part); a.href = part; a.target = "_blank"; a.rel = "noopener noreferrer"; target.append(a); }
    else if (part) target.append(document.createTextNode(part));
  });
}

// Безопасный рендер текста публикаций и сообщений с поддержкой форматирования.
// markdownToEditorHtml экранирует исходный HTML перед добавлением разрешённых тегов.
function renderSpecialMessage(target,value){
 const raw=String(value||"");
 if(raw.startsWith("sticker|")){
  const sticker=raw.slice(8);if(!STICKER_PACKS.includes(sticker))return false;
  target.append(el("div","chat-sticker",sticker));return true;
 }
 if(raw.startsWith("gif|")){
  const link=raw.slice(4);let url;
  try{url=new URL(link);}catch(e){target.append(document.createTextNode("GIF недоступен"));return true;}
  const host=url.hostname.toLowerCase(),allowed=["media.tenor.com","c.tenor.com","media.giphy.com","i.giphy.com","giphy.com"];
  if(url.protocol!=="https:"||!allowed.some(h=>host===h||host.endsWith("."+h))||!(/\\.gif(?:$|[?#])/i.test(url.pathname+url.search))){target.append(document.createTextNode("GIF недоступен"));return true;}
  const img=document.createElement("img");img.className="chat-gif";img.src=url.href;img.alt="GIF";img.loading="lazy";img.referrerPolicy="no-referrer";img.onerror=()=>{img.replaceWith(document.createTextNode("GIF недоступен"));};target.append(img);return true;
 }
 return false;
}


function parsePollMessage(value){try{const p=JSON.parse(String(value).slice(5));return p&&p.v===1&&typeof p.question==="string"&&Array.isArray(p.options)?p:null;}catch(e){return null;}}
const pollVoteCache=new Map();
function pollStatsFor(poll,votes){
 const serverTotal=votes.length&&votes[0].total_voters!=null?Number(votes[0].total_voters):null;
 const counts=poll.options.map((_,i)=>{
  const row=votes.find(v=>Number(v.option_index)===i&&v.option_votes!=null);
  return row?Number(row.option_votes):votes.filter(v=>Number(v.option_index)===i).length;
 });
 const total=serverTotal!=null?serverTotal:(poll.multiple?new Set(votes.map(v=>v.user_id||"mine:"+v.option_index)).size:votes.length);
 return {counts,total};
}
async function fetchPollVotes(messageId){
 const q=await sb.rpc("get_poll_vote_results",{p_message_id:messageId});
 if(q.error){console.error(q.error);toast("Не удалось загрузить голоса: "+q.error.message);return null;}
 pollVoteCache.set(messageId,q.data||[]);return q.data||[];
}
function pollMineVotes(votes){
 return (votes||[]).filter(v=>v.is_mine===true||v.user_id===me.id);
}
function pollTotalLabel(total){
 if(!total)return "Никто не проголосовал";
 return "Проголосовало "+total;
}
function pollTimeLabel(value){
 if(!value)return "";
 const d=new Date(value);if(Number.isNaN(d.getTime()))return "";
 return d.toLocaleString("ru-RU",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"});
}
function ensurePollScreenRoot(){
 let root=$("pollScreenRoot");
 if(!root){
  root=el("div","poll-screen-root");root.id="pollScreenRoot";
  $("chatPane").append(root);
 }
 return root;
}
function closePollScreen(){
 const root=$("pollScreenRoot");if(root)root.remove();
 pollLongPressSuppressed=false;
}
function pollPageHeader(title,onBack){
 const header=el("header","poll-page-header");
 const back=el("button","poll-page-back","←");back.type="button";back.setAttribute("aria-label","Назад");back.addEventListener("click",onBack);
 const label=el("strong","poll-page-title",title);
 header.append(back,label,el("span","poll-page-header-spacer",""));
 return header;
}
let pollLongPressTimer=null;
let pollLongPressSuppressed=false;
function attachPollLongPress(wrap,message,poll,chat){
 const markLongPress=()=>{pollLongPressSuppressed=true;setTimeout(()=>{pollLongPressSuppressed=false;},1400);};
 const start=e=>{
  if(e.pointerType==="mouse"&&e.button!==0)return;
  clearTimeout(pollLongPressTimer);
  pollLongPressTimer=setTimeout(()=>{
   markLongPress();
   showPollActionSheet(message,poll,chat);
  },560);
 };
 const stop=()=>clearTimeout(pollLongPressTimer);
 wrap.addEventListener("pointerdown",start);
 wrap.addEventListener("pointerup",stop);
 wrap.addEventListener("pointerleave",stop);
 wrap.addEventListener("pointercancel",stop);
 wrap.addEventListener("contextmenu",e=>{
  e.preventDefault();stop();markLongPress();showPollActionSheet(message,poll,chat);
 });
 wrap.addEventListener("click",e=>{
  if(pollLongPressSuppressed){
   pollLongPressSuppressed=false;e.preventDefault();e.stopPropagation();
  }
 },true);
}
async function showPollActionSheet(message,poll,chat){
 const root=ensurePollScreenRoot();root.replaceChildren();root.dataset.page="actions";
 const cached=pollVoteCache.has(message.id)?pollVoteCache.get(message.id):(await fetchPollVotes(message.id)||[]);
 if(currentId!==chat.id){if(root.isConnected)root.remove();return;}
 const backdrop=el("div","poll-action-backdrop");
 backdrop.addEventListener("click",e=>{if(e.target===backdrop)closePollScreen();});
 const sheet=el("section","poll-action-sheet");
 sheet.append(el("div","poll-action-grabber"));
 sheet.append(el("strong","poll-action-question",poll.question));
 const results=el("button","poll-action-button","Результаты опроса");results.type="button";
 results.addEventListener("click",()=>openPollStats(message,poll));sheet.append(results);
 const mine=pollMineVotes(cached);
 if(poll.allowRevote!==false&&mine.length){
  const revote=el("button","poll-action-button poll-action-revote","↻ Переголосовать");revote.type="button";
  revote.addEventListener("click",()=>resetPollVote(message,poll,chat));sheet.append(revote);
 }
 const cancel=el("button","poll-action-cancel","Отмена");cancel.type="button";cancel.addEventListener("click",closePollScreen);sheet.append(cancel);
 backdrop.append(sheet);root.append(backdrop);
}
async function resetPollVote(message,poll,chat){
 if(poll.allowRevote===false){toast("Переголосование отключено автором");return;}
 const q=await sb.from("poll_votes").delete().eq("message_id",message.id).eq("user_id",me.id);
 if(q.error){toast("Не удалось сбросить голос: "+q.error.message);return;}
 pollVoteCache.delete(message.id);
 const votes=await fetchPollVotes(message.id);
 closePollScreen();
 if(votes&&currentId===chat.id)renderMessages();
 toast("Голос сброшен — выберите новый вариант");
}
function renderPollMessage(target,message,chat){
 const poll=parsePollMessage(message.text);if(!poll){target.textContent="Опрос недоступен";return;}
 if(!Array.isArray(poll.options)||poll.options.length>11){target.textContent="Опрос содержит слишком много вариантов";return;}
 const wrap=el("section","chat-poll");
 const title=el("strong","chat-poll-question",poll.question);wrap.append(title);
 const cached=pollVoteCache.get(message.id)||[];
 const myVotes=pollMineVotes(cached).map(v=>Number(v.option_index));
 const {counts,total}=pollStatsFor(poll,cached);
 const hint=el("div","chat-poll-hint",poll.multiple?"Можно выбрать несколько вариантов":(myVotes.length?"Вы уже проголосовали":"Выберите вариант"));
 wrap.append(hint);
 poll.options.forEach((option,i)=>{
  const count=counts[i]||0,percent=total?Math.round(count/total*100):0,chosen=myVotes.includes(i);
  const line=el("button","poll-choice-row"+(chosen?" selected":""),"");line.type="button";line.disabled=poll.closed===true;
  const top=el("span","poll-choice-top");
  const radio=el("span","poll-choice-radio",chosen?"✓":"");
  const label=el("span","poll-choice-label",option);
  const countLabel=el("b","poll-choice-count",total?String(count):"");
  top.append(radio,label,countLabel);line.append(top);
  if(total){
   const bar=el("span","poll-choice-track");const fill=el("i","poll-choice-fill");fill.style.width=Math.max(0,Math.min(100,percent))+"%";bar.append(fill);line.append(bar);
  }
  line.addEventListener("click",()=>voteInPoll(message,poll,i,chat));wrap.append(line);
 });
 const foot=el("button","poll-voters-open",pollTotalLabel(total)+"  ·  Подробнее");foot.type="button";
 foot.addEventListener("click",()=>openPollStats(message,poll));wrap.append(foot);
 target.append(wrap);
 attachPollLongPress(wrap,message,poll,chat);
 if(!pollVoteCache.has(message.id)){
  fetchPollVotes(message.id).then(votes=>{if(votes&&currentId===chat.id){renderMessages();}});
 }
}
async function voteInPoll(message,poll,index,chat){
 if(!Number.isInteger(index)||index<0||index>=poll.options.length)return;
 if(poll.closed===true){toast("Опрос завершён");return;}
 const existing=pollVoteCache.get(message.id)||await fetchPollVotes(message.id)||[];
 const mine=pollMineVotes(existing);
 const already=mine.some(v=>Number(v.option_index)===index);
 let error=null;
 if(poll.multiple){
  if(already){
   if(poll.allowRevote===false){toast("Переголосование отключено автором");return;}
   const q=await sb.from("poll_votes").delete().eq("message_id",message.id).eq("user_id",me.id).eq("option_index",index);error=q.error;
  }else{
   const q=await sb.from("poll_votes").insert({message_id:message.id,user_id:me.id,option_index:index});error=q.error;
  }
 }else{
  if(mine.length&&poll.allowRevote===false){
   if(already)return;
   toast("Переголосование отключено автором");return;
  }
  const del=await sb.from("poll_votes").delete().eq("message_id",message.id).eq("user_id",me.id);error=del.error;
  if(!error&&!already){const q=await sb.from("poll_votes").insert({message_id:message.id,user_id:me.id,option_index:index});error=q.error;}
 }
 if(error){toast("Не удалось сохранить голос: "+error.message);return;}
 const votes=await fetchPollVotes(message.id);
 if(votes&&currentId===chat.id)renderMessages();
}
async function openPollStats(message,poll){
 const root=ensurePollScreenRoot();root.replaceChildren();root.dataset.page="results";root.dataset.messageId=message.id;
 const page=el("section","poll-page poll-results-page");
 page.append(pollPageHeader("Результаты опроса",closePollScreen));
 const body=el("main","poll-results-body");
 body.append(el("h2","poll-results-question",poll.question));
 const summary=el("div","poll-results-summary");
 summary.append(el("strong","poll-results-total","…"),el("span","poll-results-caption","Загрузка результатов"));
 body.append(summary);
 const content=el("div","poll-results-options");body.append(content);page.append(body);root.append(page);
 const votes=await fetchPollVotes(message.id);
 if(!votes)return;
 if(!root.isConnected||root.dataset.messageId!==message.id)return;
 const {counts,total}=pollStatsFor(poll,votes);
 summary.replaceChildren(el("strong","poll-results-total",String(total)),el("span","poll-results-caption",total===1?"человек проголосовал": "человек проголосовало"));
 content.replaceChildren();
 const order=poll.options.map((option,index)=>({option,index,count:counts[index]||0})).sort((a,b)=>b.count-a.count||a.index-b.index);
 const votersVisible=message.sender_id===me.id || (typeof poll.showVoters==="boolean"?poll.showVoters:poll.anonymous!==true);
 order.forEach(item=>{
  const percent=total?Math.round(item.count/total*100):0;
  const section=el("section","poll-result-option");
  const head=el("div","poll-result-option-head");
  const label=el("strong","poll-result-option-label",item.option);
  const stats=el("span","poll-result-option-stats",item.count+" · "+percent+"%");
  head.append(label,stats);
  if(item.count>0&&item.count===order[0].count)head.append(el("span","poll-result-trophy","🏆"));
  section.append(head);
  const track=el("div","poll-result-track");const fill=el("i");fill.style.width=Math.max(0,Math.min(100,percent))+"%";track.append(fill);section.append(track);
  const people=el("div","poll-result-voters");
  if(!votersVisible){
   people.append(el("div","poll-result-hidden","Список участников скрыт. Его видит автор опроса."));
  }else{
   const voters=votes.filter(v=>Number(v.option_index)===item.index&&v.user_id).sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
   if(!voters.length)people.append(el("div","poll-result-empty","Пока никто не выбрал этот вариант"));
   else voters.forEach(v=>{
    const person=el("div","poll-result-voter");
    const profile=profiles[v.user_id];
    const avatar=el("span","poll-voter-avatar",profile?.avatar_url?"":(nameOf(v.user_id)||"?").slice(0,1).toUpperCase());
    if(profile?.avatar_url){const img=document.createElement("img");img.src=profile.avatar_url;img.alt="";avatar.replaceChildren(img);}
    person.append(avatar,el("span","poll-result-voter-name",nameOf(v.user_id)||"Пользователь"),el("time","poll-result-voter-time",pollTimeLabel(v.created_at)));
    people.append(person);
   });
  }
  section.append(people);content.append(section);
 });
}

function appendAnimatedMessageText(target, value) {
  target.innerHTML = markdownToEditorHtml(String(value || ""));
}
let toastTimer = null;
function toast(text) {
  const t = $("toast"); t.textContent = text; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
}
function copyText(text, note) { navigator.clipboard.writeText(text).then(() => toast(note || "Скопировано")).catch(() => {}); }

// ---------- Загрузка данных ----------
const MSG_PAGE = 30;        // сколько сообщений одного чата грузим за раз
const MSG_COLUMNS = "id, chat_id, sender_id, text, created_at, edited_at, reply_to, voice_path, voice_ms, media_path, media_type, media_mime, media_size, media_duration_ms";

// Последние MSG_PAGE сообщений чата. before — подгрузить те, что старше указанной даты.
async function fetchMessages(chatId, before, clearedAt) {
  let query = sb.from("messages").select(MSG_COLUMNS)
    .eq("chat_id", chatId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(MSG_PAGE);
  if (before) query = query.lt("created_at", before);
  if (clearedAt) query = query.gt("created_at", new Date(clearedAt).toISOString());
  const { data, error } = await query;
  if (error) { console.error(error); return []; }
  return (data || []).reverse();
}

async function loadAll() {
  const previousChats = new Map(chats.map(c => [c.id, c]));
  const readEpochAtLoad = new Map(chats.map(c => [c.id, readEpoch[c.id] || 0]));
  const { data: rows, error } = await sb.from("chat_members")
    .select("chat_id, user_id, pinned, archived, muted, cleared_at, last_read_at, role, can_send_messages, can_send_media, can_add_members, can_pin_messages, can_change_info, chats(id, type, title, description, photo_path, visibility, username, join_approval, history_visible, slow_mode_seconds, reactions_enabled, can_send_media, allowed_reactions, allow_polls, allow_links, protect_content, sign_messages, hide_member_list, username_changed_at, created_at, is_verified, verified_at, is_official)");
  if (error) { console.error(error); return; }
  const ids = [...new Set(rows.map((r) => r.chat_id))];
  const userIds = [...new Set(rows.map((r) => r.user_id).concat(me.id, [...blocked]))];
  await loadProfiles(userIds);

  chats = ids.map((id) => {
    const group = rows.filter((r) => r.chat_id === id);
    const mine = group.find((r) => r.user_id === me.id);
    if (!mine || !mine.chats) return null;
    const others = group.filter((r) => r.user_id !== me.id);
    const clearedAt = mine.cleared_at ? new Date(mine.cleared_at).getTime() : 0;
    return {
      id: id, type: mine.chats.type, title: mine.chats.title, description: mine.chats.description || "", visibility: mine.chats.visibility || "private", username: mine.chats.username || null, joinApproval: !!mine.chats.join_approval, historyVisible: mine.chats.history_visible !== false, slowModeSeconds: mine.chats.slow_mode_seconds || 0, canSendMedia: mine.chats.can_send_media !== false, reactionsEnabled: mine.chats.reactions_enabled !== false, allowedReactions: mine.chats.type === "private" ? ["❤️","👍","🔥","😂","😮","👎","🎉","😁","😢","😡","🥰","😍","🤔","👏","🙌","🙏","💯","✨","💔","🥳","😎","🤩","😭","🤝","🫶"] : (mine.chats.allowed_reactions || ["❤️","👍","👎","🔥","🎉","😁","😢","😡"]), allowPolls:mine.chats.allow_polls!==false, allowLinks:mine.chats.allow_links!==false, protectContent:!!mine.chats.protect_content, signMessages:!!mine.chats.sign_messages, hideMemberList:!!mine.chats.hide_member_list, usernameChangedAt: mine.chats.username_changed_at || null, isVerified: !!mine.chats.is_verified, verifiedAt: mine.chats.verified_at || null, isOfficial: !!mine.chats.is_official, role: mine.role || "member", memberSettings: mine,
      createdAt: new Date(mine.chats.created_at).getTime(),
      pinned: mine.pinned, archived: mine.archived, muted: mine.muted, clearedAt: clearedAt,
      lastRead: new Date(mine.last_read_at).getTime(),
      otherRead: others.length ? Math.max(...others.map((o) => new Date(o.last_read_at).getTime())) : 0,
      members: group.map((r) => r.user_id),
      messages: previousChats.has(id) ? previousChats.get(id).messages : [], reactions: previousChats.has(id) ? (previousChats.get(id).reactions || []) : [], hasMore: previousChats.has(id) ? previousChats.get(id).hasMore : false, loadingOlder: false
    };
  }).filter(Boolean);
  // История грузится отдельно для каждого чата: раньше один общий лимит на 1000
  // сообщений «съедал» старые переписки, теперь у каждого чата своя страница.
  await Promise.all(chats.map(async (c) => {
    const fresh = await fetchMessages(c.id, null, c.clearedAt);
    const previous = previousChats.get(c.id);
    if (previous && previous.messages && previous.messages.length) {
      const byId = new Map(previous.messages.map(m => [m.id, m]));
      fresh.forEach(m => byId.set(m.id, m));
      c.messages = [...byId.values()].sort((a,b) => new Date(a.created_at)-new Date(b.created_at));
    } else c.messages = fresh;
    const reactionRows = await sb.from("message_reactions").select("message_id,user_id,emoji").in("message_id", c.messages.map(m=>m.id));
    c.reactions = reactionRows.error ? [] : (reactionRows.data || []);
    c.hasMore = c.messages.length >= MSG_PAGE;
    // Точное число непрочитанных берём у базы: в памяти лежит только страница истории
    const { count } = await sb.from("messages").select("id", { count: "exact", head: true })
      .eq("chat_id", c.id)
      .gt("created_at", new Date(c.lastRead).toISOString())
      .neq("sender_id", me.id);
    if ((readEpoch[c.id] || 0) === (readEpochAtLoad.get(c.id) || 0)) c.unread = count || 0;
  }));
  sortChats();
  if (currentId && !currentChat()) closeChat();
  syncTypingChannels();
  syncCallChannels();
  renderAll();
}
async function loadProfiles(ids) {
  if (!ids.length) return;
  const { data } = await sb.from("profiles").select("id, display_name, username, bio, allow_dm, avatar_url, last_seen_privacy, phone_privacy, status, show_extra, deleted_at, is_official, verified_until").in("id", ids);
  (data || []).forEach((p) => { profiles[p.id] = p; });
}
async function loadBlocked() {
  const { data } = await sb.from("user_blocks").select("blocked");
  blocked = new Set((data || []).map((r) => r.blocked));
}
function scheduleReload() { clearTimeout(reloadTimer); reloadTimer = setTimeout(loadAll, 300); }
function renderAll() { renderChatList(); renderHeader(); renderMessages(); refreshInfo(); updateTitle(); }

// ---------- Онлайн и «был(а) в сети» ----------
async function touchPresence() { if (me && !document.hidden) await sb.rpc("touch_presence"); }
async function refreshPresence() {
  if (!me) return;
  const ids = [...new Set(chats.filter((c) => c.type === "private").map(otherUserId).filter(Boolean))];
  if (!ids.length) return;
  const { data } = await sb.rpc("get_presence", { ids: ids });
  presence = {};
  (data || []).forEach((r) => { presence[r.user_id] = r; });
  renderHeader(); refreshInfo();
}

// ---------- Список чатов ----------
function chatItem(c) {
  const title = chatTitle(c), last = lastMessage(c), unread = unreadCount(c);
  const item = el("div", "chat-item" + (c.id === currentId ? " active" : ""));
  item.dataset.id = c.id;
  const av = makeAvatar(c, "");
  if (c.type === "private" && isOnline(otherUserId(c))) av.append(el("span", "dot"));
  item.append(av);
  const info = el("div", "chat-info");
  const top = el("div", "chat-top");
  const nm = el("div", "chat-name");
  nm.append(el("span", "nm", title));
  if (isSystemChat(c) && !c.isOfficial) nm.append(svgEl(ICONS.verified, "vbadge"));
  if (c.isOfficial || (c.type==="private" && profiles[otherUserId(c)]?.is_official)) nm.append(officialAccountBadge());
  const badgeProfile=c.type==="private"?profiles[otherUserId(c)]:null;const profileBadge=profileVerificationBadge(badgeProfile);if(profileBadge)nm.append(profileBadge);
  const listVerified=verifiedChannelBadge(c);if(listVerified)nm.append(listVerified);
  if (c.muted) nm.append(svgEl(ICONS.mute, "mute-ic"));
  top.append(nm);
  const date = el("div", "chat-date");
  if (last && last.sender_id === me.id && !isSystemChat(c)) {
    date.append(svgEl(c.otherRead >= new Date(last.created_at).getTime() ? ICONS.tick2 : ICONS.tick1, "ticks"));
  }
  date.append(document.createTextNode(last ? fmtListTime(last.created_at) : ""));
  top.append(date);
  const bottom = el("div", "chat-bottom");
  const lastBox = el("div", "chat-last");
  if (isTyping(c)) lastBox.append(el("span", "typing", "печатает..."));
  else if (last) {
    const localPrefs = getChatPrefs(c.id);
    if (localPrefs.hidePreview) lastBox.textContent = "Новое сообщение";
    else { if (last.sender_id === me.id) lastBox.append(el("span", "you", "Вы: ")); lastBox.append(document.createTextNode(previewOf(last))); }
  } else lastBox.textContent = c.clearedAt ? "История очищена" : "Нет сообщений";
  bottom.append(lastBox);
  if (unread > 0) bottom.append(el("div", "badge" + (c.muted ? " muted" : ""), unread > 999 ? "999+" : String(unread)));
  else if (c.pinned) bottom.append(svgEl(ICONS.pin, "pin"));
  info.append(top, bottom);
  item.append(info);
  return item;
}
function archiveItem(list) {
  const item = el("div", "chat-item archive-row");
  item.append(makeAvatar({ kind: "archive" }, ""));
  const info = el("div", "chat-info");
  const top = el("div", "chat-top"); top.append(el("div", "chat-name", "Архив"));
  const bottom = el("div", "chat-bottom");
  bottom.append(el("div", "chat-last", list.map(chatTitle).join(", ")));
  const unread = list.reduce((s, c) => s + unreadCount(c), 0);
  if (unread) bottom.append(el("div", "badge muted", String(unread)));
  info.append(top, bottom); item.append(info);
  item.addEventListener("click", () => go("scrArchive"));
  return item;
}
function personItem(p) {
  const item = el("div", "chat-item");
  item.append(makeAvatar(p, ""));
  const info = el("div", "chat-info");
  const personName=el("div","chat-name",p.display_name);if(p.is_official)personName.append(officialAccountBadge());const personVerified=profileVerificationBadge(p);if(personVerified)personName.append(personVerified);info.append(personName, el("div", "chat-last", "@" + p.username));
  item.append(info);
  item.addEventListener("click", () => startChatWith(p.id));
  return item;
}
function visibleInList(c) { return !(c.clearedAt && !c.messages.length && c.id !== currentId); }

// Delegated click handling keeps chat rows responsive across desktop and touch layouts.
chatList.addEventListener("click", (e) => {
  const item = e.target.closest(".chat-item[data-id]");
  if (!item || !chatList.contains(item)) return;
  const chat = chats.find((c) => c.id === item.dataset.id);
  if (chat) openChat(chat.id);
});
archiveList.addEventListener("click", (e) => {
  const item = e.target.closest(".chat-item[data-id]");
  if (!item || !archiveList.contains(item)) return;
  const chat = chats.find((c) => c.id === item.dataset.id);
  if (chat) openChat(chat.id);
});

let chatFolderFilter="all";
let customChatFolders=(()=>{try{const a=JSON.parse(localStorage.getItem("customChatFolders")||"[]");return Array.isArray(a)?a.slice(0,3):[];}catch(e){return[];}})();
function chatFolderMatches(c){if(chatFolderFilter==="all")return true;const f=customChatFolders.find(x=>x.id===chatFolderFilter);return !!f&&f.chatIds.includes(c.id);}
function renderCustomFolderTabs(){const host=$("customFolderTabs");if(!host)return;host.innerHTML="";customChatFolders.forEach(f=>{const b=el("button","chat-folder"+(chatFolderFilter===f.id?" active":""),f.name);b.type="button";b.dataset.chatFolder=f.id;host.append(b);});$("customFolderAdd").hidden=customChatFolders.length>=3;}
function saveCustomFolders(){try{localStorage.setItem("customChatFolders",JSON.stringify(customChatFolders));}catch(e){}}
const chatFolders=$("chatFolders");renderCustomFolderTabs();
if(chatFolders)chatFolders.addEventListener("click",e=>{const b=e.target.closest("[data-chat-folder]");if(!b)return;chatFolderFilter=b.dataset.chatFolder;chatFolders.querySelectorAll("[data-chat-folder]").forEach(x=>{x.classList.toggle("active",x===b);x.setAttribute("aria-pressed",x===b?"true":"false");});renderCustomFolderTabs();renderChatList();});

let editingCustomFolderId=null;
function renderFolderChoices(selected=[]){const q=$("customFolderSearch").value.trim().toLowerCase(),host=$("customFolderChats");host.innerHTML="";chats.filter(c=>!c.archived&&(!q||chatTitle(c).toLowerCase().includes(q))).forEach(c=>{const l=el("label","custom-folder-choice"),i=el("input");i.type="checkbox";i.value=c.id;i.checked=selected.includes(c.id);l.append(i,el("span","",chatTitle(c)+(c.pinned?" · Избранное":"")));host.append(l);});if(!host.children.length)host.append(el("div","list-note","Чаты не найдены"));}
function openCustomFolderEditor(id){const f=customChatFolders.find(x=>x.id===id);if(!f)return;editingCustomFolderId=id;$("customFolderTitle").textContent="Настроить папку";$("customFolderName").value=f.name;$("customFolderSearch").value="";$("customFolderDelete").hidden=false;$("customFolderSave").textContent="Сохранить";renderFolderChoices(f.chatIds);$("customFolderModal").hidden=false;}
$("customFolderAdd").addEventListener("click",()=>{if(customChatFolders.length>=3){toast("Можно создать не больше трёх папок");return;}editingCustomFolderId=null;$("customFolderTitle").textContent="Новая папка";$("customFolderName").value="";$("customFolderSearch").value="";$("customFolderDelete").hidden=true;$("customFolderSave").textContent="Создать папку";renderFolderChoices();$("customFolderModal").hidden=false;$("customFolderName").focus();});
$("customFolderSearch").addEventListener("input",()=>{const selected=[...$("customFolderChats").querySelectorAll("input:checked")].map(x=>x.value);renderFolderChoices(selected);});
$("customFolderClose").addEventListener("click",()=>$("customFolderModal").hidden=true);
$("customFolderModal").addEventListener("click",e=>{if(e.target===$("customFolderModal"))$("customFolderModal").hidden=true;});
$("customFolderSave").addEventListener("click",()=>{const name=$("customFolderName").value.trim(),chosen=[...$("customFolderChats").querySelectorAll("input:checked")].map(x=>x.value);if(!name){toast("Введите название папки");return;}if(!chosen.length){toast("Выберите хотя бы один чат");return;}if(editingCustomFolderId){const f=customChatFolders.find(x=>x.id===editingCustomFolderId);if(f){f.name=name;f.chatIds=chosen;}}else{const id="folder_"+(crypto.randomUUID?crypto.randomUUID():Date.now());customChatFolders.push({id,name,chatIds:chosen});chatFolderFilter=id;}saveCustomFolders();renderCustomFolderTabs();$("customFolderModal").hidden=true;renderChatList();});
$("customFolderDelete").addEventListener("click",()=>{if(!editingCustomFolderId)return;const id=editingCustomFolderId;if(!confirm("Удалить эту папку? Чаты не будут удалены."))return;customChatFolders=customChatFolders.filter(f=>f.id!==id);if(chatFolderFilter===id)chatFolderFilter="all";saveCustomFolders();renderCustomFolderTabs();$("customFolderModal").hidden=true;renderChatList();});
let folderHoldTimer=null,folderHoldTarget=null;
$("customFolderTabs").addEventListener("pointerdown",e=>{const b=e.target.closest("[data-chat-folder]");if(!b)return;folderHoldTarget=b;folderHoldTimer=setTimeout(()=>{folderHoldTimer=null;openCustomFolderEditor(b.dataset.chatFolder);},550);});
["pointerup","pointercancel","pointerleave"].forEach(ev=>$("customFolderTabs").addEventListener(ev,()=>{if(folderHoldTimer)clearTimeout(folderHoldTimer);folderHoldTimer=null;}));
$("customFolderTabs").addEventListener("contextmenu",e=>{const b=e.target.closest("[data-chat-folder]");if(!b)return;e.preventDefault();openCustomFolderEditor(b.dataset.chatFolder);});
function renderChatList() {
  if (!me) return;
  const q = search.value.trim().toLowerCase().replace(/^@/, "");
  chatList.innerHTML = "";
  if (q) {
    const found = chats.filter((c) => {
      const p = c.type === "private" ? profiles[otherUserId(c)] : null;
      return chatTitle(c).toLowerCase().includes(q) || (p && p.username.toLowerCase().includes(q));
    });
    if (found.length) { chatList.append(el("div", "list-title", "Чаты")); found.forEach((c) => chatList.append(chatItem(c))); }
    const known = new Set(chats.filter((c) => c.type === "private").map(otherUserId));
    const people = searchResults.filter((p) => !known.has(p.id));
    if (people.length) { chatList.append(el("div", "list-title", "Глобальный поиск")); people.forEach((p) => chatList.append(personItem(p))); }
    if (!found.length && !people.length) chatList.append(el("div", "list-note", q.length < 2 ? "Введите ещё символ..." : "Ничего не найдено"));
  } else {
    const archived = chats.filter((c) => c.archived && visibleInList(c));
    if (archived.length) chatList.append(archiveItem(archived));
    if (window.appStatus?.is_owner) {
      const serviceItem = el("div", "chat-item service-notice-shortcut");
      serviceItem.append(makeAvatar({ id: "service-notices", display_name: "Служебные уведомления" }, ""));
      const serviceInfo = el("div", "chat-info");
      const serviceTop = el("div", "chat-top");
      serviceTop.append(el("div", "chat-name", "Служебные уведомления"));
      const serviceBottom = el("div", "chat-bottom");
      serviceBottom.append(el("div", "chat-last", "Отправить выбранному пользователю или всем"));
      serviceInfo.append(serviceTop, serviceBottom);
      serviceItem.append(serviceInfo);
      chatList.append(serviceItem);
    }
    const main = chats.filter((c) => !c.archived && visibleInList(c) && chatFolderMatches(c));
    main.sort((a,b)=>lastTime(b)-lastTime(a));
    main.forEach((c) => chatList.append(chatItem(c)));
    if (!main.length) chatList.append(el("div", "list-note", chatFolderFilter === "all" ? "Чатов пока нет. Найдите человека по имени или @юзернейму в поиске." : "В этой папке пока нет чатов."));
  }
  archiveList.innerHTML = "";
  const arch = chats.filter((c) => c.archived && visibleInList(c));
  arch.forEach((c) => archiveList.append(chatItem(c)));
  if (!arch.length) archiveList.append(el("div", "list-note", "Архив пуст. Чтобы убрать чат в архив, нажмите на него правой кнопкой мыши."));
  $("mmArchiveCount").textContent = arch.length ? String(arch.length) : "";
}
function updateTitle() {
  const n = me ? chats.filter((c) => !c.muted).reduce((s, c) => s + unreadCount(c), 0) : 0;
  document.title = (n ? "(" + n + ") " : "") + "MessageRoom";
  $("railBadge").textContent = n ? (n > 99 ? "99+" : String(n)) : "";
  const railAvatar=$("railAvatar"); if (me && railAvatar) setAvatar(railAvatar, Object.assign({ id: me.id }, profiles[me.id] || {}));
}

// ---------- Поиск людей ----------
async function searchPeople() {
  const q = search.value.trim().replace(/^@/, "").replace(/[,()%*_\\]/g, "");
  if (q.length < 2) { searchResults = []; renderChatList(); return; }
  const { data } = await sb.from("profiles").select("id, display_name, username, bio, allow_dm, avatar_url, last_seen_privacy, deleted_at, is_official, verified_until").is("deleted_at", null)
    .or("username.ilike.*" + q + "*,display_name.ilike.*" + q + "*").neq("id", me.id).limit(15);
  searchResults = data || [];
  searchResults.forEach((p) => { profiles[p.id] = p; });
  renderChatList();
}
search.addEventListener("input", () => { renderChatList(); clearTimeout(searchTimer); searchTimer = setTimeout(searchPeople, 300); });
search.addEventListener("keydown", (e) => { if (e.key === "Escape") { search.value = ""; searchResults = []; renderChatList(); search.blur(); } });

const contactsList = $("contactsList"), contactsStatus = $("contactsStatus");
const contactsPermissionPrompt=$("contactsPermissionPrompt"),contactsPopup=$("contactsPopupBackdrop");
let contactRows=[],contactsGranted=false;
const contactsStorageKey=()=> "mr-device-contacts:"+me.id;
let contactsLoadedForUser=null;
async function mrRestoreContactsForSession(){
 if(!me||contactsLoadedForUser===me.id)return;
 contactsLoadedForUser=me.id;
 try{contactRows=mrReadSavedContacts();if(contactRows.length){contactsPermissionPrompt.hidden=true;renderContacts(contactRows);}}catch(_){}
 try{
  const {data:links,error:linksError}=await sb.from("user_contacts").select("contact_id").eq("owner_id",me.id);
  if(linksError||!links?.length)return;
  const ids=links.map(row=>row.contact_id).filter(Boolean);
  if(!ids.length)return;
  const {data:rows,error:profilesError}=await sb.from("profiles").select("id,display_name,username,avatar_url,deleted_at,is_official,verified_until").in("id",ids);
  if(profilesError||!rows)return;
  rows.forEach(profile=>{profiles[profile.id]=profile;});
  const merged=[...contactRows];
  rows.forEach(profile=>{if(!merged.some(row=>row.user_id===profile.id))merged.push({user_id:profile.id,name:profile.display_name});});
  contactRows=merged;
  renderContacts(contactRows);
 }catch(error){console.warn("Не удалось загрузить контакты из аккаунта",error);}
}
function mrNormalizePhone(value){
 let digits=String(value||"").replace(/\D/g,"");
 if(digits.startsWith("8")||digits.startsWith("7"))digits=digits.slice(1);
 digits=digits.slice(0,10);let formatted="+7";
 if(digits.length)formatted+=" ("+digits.slice(0,3);
 if(digits.length>=3)formatted+=")";
 if(digits.length>3)formatted+=" "+digits.slice(3,6);
 if(digits.length>6)formatted+="-"+digits.slice(6,8);
 if(digits.length>8)formatted+="-"+digits.slice(8,10);
 return {formatted,digits,valid:digits.length===10,normalized:digits.length===10?"+7"+digits:null};
}
function mrBindPhoneMask(field){
 if(!field||field.dataset.maskBound)return;field.dataset.maskBound="1";
 field.addEventListener("focus",()=>{if(!field.value)field.value="+7";});
 field.addEventListener("input",()=>{
  const before=field.value.slice(0,field.selectionStart||0).replace(/\D/g,"").replace(/^7/,"").replace(/^8/,"").length;
  const parsed=mrNormalizePhone(field.value);field.value=parsed.formatted;let pos=2,seen=0;
  while(pos<field.value.length&&seen<before){if(/\d/.test(field.value[pos]))seen++;pos++;}
  try{field.setSelectionRange(pos,pos);}catch(_){}
 });
 field.addEventListener("keydown",e=>{if((e.key==="Backspace"||e.key==="Delete")&&(field.selectionStart||0)<=2&&(field.selectionEnd||0)<=2)e.preventDefault();});
  if(!field.value)field.value="+7";
}
mrBindPhoneMask($("contactsPhone"));
function showContactsPopup(panel){
 contactsPopup.hidden=false;$("contactsEmailPanel").hidden=panel!=="email";$("contactsPhonePanel").hidden=panel!=="phone";$("contactsInvitePanel").hidden=panel!=="invite";
 $("contactsLookupStatus").textContent="";$("contactsPopupTitle").textContent=panel==="email"?"Найти по почте":panel==="phone"?"Найти по номеру телефона":panel==="invite"?"Пригласить по ссылке":"Добавить контакт";
}
function hideContactsPopup(){contactsPopup.hidden=true;}
$("contactsPlus").addEventListener("click",()=>{mrRestoreContactsForSession();showContactsPopup("");});
const contactsRailButton=document.querySelector('.rail-btn[data-rail="scrContacts"]');
if(contactsRailButton)contactsRailButton.addEventListener("click",mrRestoreContactsForSession);
$("contactsPopupClose").addEventListener("click",hideContactsPopup);
contactsPopup.addEventListener("click",e=>{if(e.target===contactsPopup)hideContactsPopup();});
$("contactsFindEmail").addEventListener("click",()=>showContactsPopup("email"));
$("contactsFindPhone").addEventListener("click",()=>showContactsPopup("phone"));
$("contactsDeviceImport").addEventListener("click",requestDeviceContacts);
$("contactsInviteOpen").addEventListener("click",()=>{showContactsPopup("invite");$("contactsInviteUrl").value=location.origin+location.pathname+"?startchat="+encodeURIComponent(me.id);});
$("contactsInviteCopy").addEventListener("click",()=>copyText($("contactsInviteUrl").value,"Ссылка скопирована"));
function mrReadSavedContacts(){try{return JSON.parse(localStorage.getItem(contactsStorageKey())||"[]");}catch(_){return [];}}
function mrSaveDeviceContacts(rows){contactRows=rows;try{localStorage.setItem(contactsStorageKey(),JSON.stringify(rows));}catch(_){}}
function mrInviteContact(person){
 const url=location.origin+location.pathname,name=person.name?String(person.name).trim():"";
 copyText("Привет"+(name?", "+name:"")+"! Приглашаю тебя в удобный мессенджер MessageRoom. Присоединяйся: "+url,"Контакт не найден по номеру или почте. Приглашение скопировано.");
}
function renderContacts(rows){
 contactsList.innerHTML="";
 if(!rows.length){contactsList.append(el("div","list-note","Контактов пока нет. Нажмите ＋, чтобы добавить человека по электронной почте или номеру телефона."));return;}
 rows.forEach(p=>{
  const item=el("div","chat-item contact-device-row");
  item.append(makeAvatar(p.user_id?profiles[p.user_id]:{display_name:p.name||"Контакт",id:p.name||p.email||p.phone},""));
  const info=el("div","chat-info"),name=p.user_id?(profiles[p.user_id]?.display_name||p.name||"Пользователь"):(p.name||p.email||p.phone||"Контакт");
  info.append(el("div","chat-name",name));
  const details=[p.user_id&&profiles[p.user_id]?.username?"@"+profiles[p.user_id].username:"",p.email||"",p.phone||""].filter(Boolean).join(" · ");
  info.append(el("div","chat-last",details||(p.user_id?"В MessageRoom":"Не найден в MessageRoom")));item.append(info);
  if(p.user_id||p.chat_id){item.classList.add("is-registered");item.addEventListener("click",async()=>{if(p.chat_id){await loadAll();openChat(p.chat_id);}else startChatWith(p.user_id);});}
  else{const add=el("button","contact-invite-plus","+");add.type="button";add.title="Пригласить в MessageRoom";add.addEventListener("click",e=>{e.stopPropagation();mrInviteContact(p);});item.append(add);}
  contactsList.append(item);
 });
}
async function mrResolveImportedContact(person){
 const row={name:Array.isArray(person.name)?person.name.join(" "):(person.name||person.displayName||person.fn||"Контакт"),
  email:Array.isArray(person.email)?person.email[0]:(person.email||""),
  phone:Array.isArray(person.tel)?person.tel[0]:(person.tel||person.phone||"")};
 if(row.email){
  const {data,error}=await sb.rpc("save_contact_by_email",{p_email:String(row.email).trim().toLowerCase()});
  if(!error&&data){row.user_id=data;return row;}
 }
 const parsed=mrNormalizePhone(row.phone);
 if(parsed.valid){const {data,error}=await sb.functions.invoke("phone-verification",{body:{action:"save-contact",phone:parsed.normalized}});if(!error&&data?.found&&data?.saved&&data.userId)row.user_id=data.userId;}
 return row;
}
async function mrProcessDeviceContacts(picked){
 contactsStatus.textContent="Проверяем выбранные контакты…";const rows=[];
 for(const person of picked){try{rows.push(await mrResolveImportedContact(person));}catch(e){rows.push({name:(person.name||"Контакт"),email:(person.email||[])[0]||"",phone:(person.tel||[])[0]||""});}}
 await loadAll();
 const matchedIds=rows.map(row=>row.user_id).filter(Boolean);
 if(matchedIds.length){
  const {data:matchedProfiles,error:matchedError}=await sb.from("profiles").select("id,display_name,username,avatar_url,deleted_at,is_official,verified_until").in("id",matchedIds);
  if(!matchedError)(matchedProfiles||[]).forEach(profile=>{profiles[profile.id]=profile;});
 }
 mrSaveDeviceContacts(rows);contactsPermissionPrompt.hidden=true;renderContacts(rows);
 const registered=rows.filter(x=>x.user_id||x.chat_id).length;
 hideContactsPopup();contactsStatus.textContent="Импортировано: "+rows.length+" · в MessageRoom: "+registered+" · не найдены или недоступны по настройкам приватности: "+(rows.length-registered);
}
async function requestDeviceContacts(){
 if(!navigator.contacts||typeof navigator.contacts.select!=="function"){
  $("contactsVcardFile").click();
  contactsStatus.textContent="Выберите экспортированный файл контактов .vcf из адресной книги устройства.";
  return;
 }
 try{const picked=await navigator.contacts.select(["name","email","tel"],{multiple:true});contactsGranted=true;await mrProcessDeviceContacts(picked);}
 catch(e){contactsStatus.textContent=e.name==="AbortError"?"Выбор контактов отменён.":"Не удалось получить контакты.";}
}
function mrParseVCard(text){
 const unfolded=String(text||"").replace(/\r?\n[ \t]/g,"");
 return unfolded.split(/BEGIN:VCARD/i).slice(1).map(block=>{
  const lines=block.split(/\r?\n/),row={name:"",email:"",phone:""};
  for(const line of lines){
   const sep=line.indexOf(":");if(sep<0)continue;
   const key=line.slice(0,sep).split(";")[0].toUpperCase(),value=line.slice(sep+1).replace(/\\n/gi," ").replace(/\\,/g,",").trim();
   if(key==="FN"||key==="N"){if(!row.name)row.name=value.replace(/;/g," ").trim();}
   if(key==="EMAIL"&&!row.email)row.email=value;
   if(key==="TEL"&&!row.phone)row.phone=value;
  }
  return row;
 }).filter(row=>row.name||row.email||row.phone);
}
$("contactsVcardFile").addEventListener("change",async event=>{
 const file=event.target.files?.[0];if(!file)return;
 try{const rows=mrParseVCard(await file.text());if(!rows.length)throw new Error("В файле не найдены контакты.");await mrProcessDeviceContacts(rows);}
 catch(error){contactsStatus.textContent="Не удалось импортировать контакты: "+(error.message||error);}
 finally{event.target.value="";}
});
$("contactsSearch").addEventListener("input",()=>{
 const q=$("contactsSearch").value.trim().replace(/^@/,"").toLowerCase();
 if(!q){renderContacts(contactRows);return;}
 renderContacts(contactRows.filter(p=>(p.name||"").toLowerCase().includes(q)||(p.email||"").toLowerCase().includes(q)||(p.phone||"").includes(q)||(p.user_id&&((profiles[p.user_id]?.display_name||"").toLowerCase().includes(q)||(profiles[p.user_id]?.username||"").toLowerCase().includes(q)))));
});
async function mrAddRegisteredContact(userId, details){
 if(!userId)throw new Error("Пользователь не найден.");
 const {data,error}=await sb.from("profiles").select("id,display_name,username,avatar_url,deleted_at,is_official,verified_until").eq("id",userId).maybeSingle();
 if(error)throw error;
 if(!data)throw new Error("Профиль пользователя не найден.");
 if(data.deleted_at)throw new Error("Этот пользователь удалён из MessageRoom.");
 profiles[data.id]=data;
 const row={user_id:data.id,name:details?.name||data.display_name||"Контакт",email:details?.email||"",phone:details?.phone||""};
 const next=contactRows.filter(x=>x.user_id!==row.user_id);
 next.push(row);mrSaveDeviceContacts(next);contactsPermissionPrompt.hidden=true;renderContacts(contactRows);
 return row;
}
$("contactsEmailFind").addEventListener("click",async()=>{
 const email=$("contactsEmail").value.trim().toLowerCase();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)){$("contactsLookupStatus").textContent="Введите корректный email.";return;}
 const b=$("contactsEmailFind");b.disabled=true;b.textContent="Добавляем…";
 try{
  const {data,error}=await sb.rpc("save_contact_by_email",{p_email:email});
  if(error)throw error;
  if(!data){$("contactsLookupStatus").textContent="Пользователь с такой почтой не найден.";return;}
  await mrAddRegisteredContact(data,{email});
  $("contactsLookupStatus").textContent="Контакт добавлен в ваш список.";
  hideContactsPopup();toast("Контакт добавлен");
 }catch(e){
  const msg=String(e?.message||"");
  $("contactsLookupStatus").textContent=msg.includes("cannot_add_self")?"Нельзя добавить самого себя.":msg.includes("not authenticated")?"Войдите в аккаунт и повторите попытку.":"Не удалось сохранить контакт. Проверьте почту и попробуйте ещё раз.";
 }finally{b.disabled=false;b.textContent="Найти";}
});
$("contactsPhoneFind").addEventListener("click",async()=>{
 const parsed=mrNormalizePhone($("contactsPhone").value);
 if(!parsed.valid){$("contactsLookupStatus").textContent="Введите все 10 цифр номера после +7.";return;}
 const b=$("contactsPhoneFind");b.disabled=true;b.textContent="Добавляем…";
 try{
  const {data,error}=await sb.functions.invoke("phone-verification",{body:{action:"save-contact",phone:parsed.normalized}});
  if(error||data?.error)throw new Error(data?.error||error?.message||"Ошибка поиска");
  if(!data?.found||!data?.saved||!data?.userId){$("contactsLookupStatus").textContent="Пользователь с таким номером не найден или запретил поиск по номеру.";return;}
  await mrAddRegisteredContact(data.userId,{phone:parsed.normalized});
  $("contactsLookupStatus").textContent="Контакт добавлен в ваш список.";
  hideContactsPopup();toast("Контакт добавлен");
 }catch(e){$("contactsLookupStatus").textContent=e.message||"Не удалось сохранить контакт. Попробуйте ещё раз.";}
 finally{b.disabled=false;b.textContent="Найти";}
});
async function startChatWith(userId) {
  const { data, error } = await sb.rpc("start_private_chat", { other_user: userId });
  if (error) { toast(error.message.includes("dm_not_allowed") ? "Этот пользователь не принимает новые чаты" : "Не удалось открыть чат: " + error.message); return; }
  search.value = ""; searchResults = [];
  await loadAll();
  openChat(data);
}
mrRestoreContactsForSession();

// ---------- Открытый чат ----------
function renderHeader() {
  const c = currentChat();
  app.classList.toggle("has-chat", !!c);
  if (!c) return;
  headName.innerHTML = "";
  headName.append(el("span", "nm", chatTitle(c)));
  if (isSystemChat(c) && !c.isOfficial) headName.append(svgEl(ICONS.verified, "vbadge"));
  if (c.isOfficial || (c.type==="private" && profiles[otherUserId(c)]?.is_official)) headName.append(officialAccountBadge());
  const headerProfile=c.type==="private"?profiles[otherUserId(c)]:null;const headerProfileBadge=profileVerificationBadge(headerProfile);if(headerProfileBadge)headName.append(headerProfileBadge);
  const headerVerified=verifiedChannelBadge(c);if(headerVerified)headName.append(headerVerified);
  setAvatar(headAvatar, c);
  const st = chatStatus(c);
  headStatus.textContent = st.text;
  headStatus.className = "status" + (st.online ? " online" : "");
  const callAudioButton = $("callAudioButton");
  const callVideoButton = $("callVideoButton");
  const canCall = c.type === "private" && !c.pinned && !isBlockedChat(c) && !!otherUserId(c);
  if (callAudioButton) callAudioButton.hidden = !canCall;
  if (callVideoButton) callVideoButton.hidden = !canCall;
  const writable = canWrite(c);
  composer.style.display = writable ? "flex" : "none";
  readonlyBar.style.display = writable ? "none" : "flex";
  const rb = $("readonlyBtn");
  if (isBlockedChat(c)) { rb.textContent = "Разблокировать"; rb.onclick = () => setBlocked(otherUserId(c), false); }
  else { rb.textContent = c.muted ? "Включить уведомления" : "Выключить уведомления"; rb.onclick = () => setChatFlag(c, "muted", !c.muted); }
}

function isAtBottom() { return messagesBox.scrollHeight - messagesBox.scrollTop - messagesBox.clientHeight < 80; }

function appendCallHistoryCard(container, message, mine) {
  const parts=message.split("|");
  const cancelled=parts[1]==="cancelled";
  const video=parts[2]==="video";
  const duration=parts[3]||"";
  const card=el("div","call-history-card");
  const icon=el("span","call-history-icon",cancelled?"×":(mine?"↗":"↙"));
  if(cancelled)icon.classList.add("cancelled");
  const details=el("span","call-history-details");
  details.append(el("b","",cancelled?"Отменённый звонок":(mine?"Исходящий вызов":"Входящий вызов")));
  details.append(el("small","",(video?"Видео":"Аудио")+(cancelled?"":(" · "+duration))));
  card.append(icon,details);
  container.append(card);
}
function renderMessages(opts) {
  opts = opts || {};
  const c = currentChat();
  const prevTop = messagesBox.scrollTop;
  const boxRect = messagesBox.getBoundingClientRect();
  const anchorNode = [...messagesBox.querySelectorAll(".message[data-id]")].find(n => n.getBoundingClientRect().bottom > boxRect.top);
  const scrollAnchor = anchorNode ? { id: anchorNode.dataset.id, offset: anchorNode.getBoundingClientRect().top - boxRect.top } : null;
  messagesBox.innerHTML = "";
  if (!c) return;
  messagesBox.dataset.wall = WALLPAPERS[prefs.wallpaper] || "default";
  messagesBox.classList.toggle("chat-compact-mode", !!getChatPrefs(c.id).compact);
  if (c.hasMore) {
    const more = el("div", "history-more");
    const btn = el("button", "link-btn", c.loadingOlder ? "Загружаем..." : "Показать более старые");
    btn.disabled = !!c.loadingOlder;
    btn.addEventListener("click", () => loadOlder(c));
    more.append(btn);
    messagesBox.append(more);
  }
  const group = c.type !== "private" && !isSystemChat(c);
  let prevDay = null, unreadPlaced = false;
  c.messages.forEach((m, i) => {
    const d = new Date(m.created_at), mine = m.sender_id === me.id;
    if (!prevDay || !sameDay(prevDay, d)) { const s = el("div", "day-sep"); s.append(el("span", "", fmtDay(d))); messagesBox.append(s); }
    prevDay = d;
    if (!unreadPlaced && unreadFrom && !mine && d.getTime() > unreadFrom) {
      unreadPlaced = true;
      const s = el("div", "unread-sep"); s.id = "unreadSep"; s.append(el("span", "", "Непрочитанные сообщения")); messagesBox.append(s);
    }
    const next = c.messages[i + 1];
    const tail = !next || next.sender_id !== m.sender_id || !sameDay(new Date(next.created_at), d) || new Date(next.created_at) - d > 300000;
    const prev = c.messages[i - 1];
    const first = !prev || prev.sender_id !== m.sender_id || !sameDay(new Date(prev.created_at), d) || d - new Date(prev.created_at) > 300000;
    const div = el("div", "message " + (mine ? "mine" : "their") + (tail ? " tail" : "") + (first ? " first" : ""));
    div.dataset.id = m.id;
    if (group && !mine && first) { const sender=el("div","sender av"+colorIndex(m.sender_id),nameOf(m.sender_id)); if(profileIsDeleted(m.sender_id)){sender.classList.add("av-deleted");sender.textContent="👻";sender.title="Пользователь удалён";} div.append(sender); }
    if (m.reply_to) {
      const orig = c.messages.find((x) => x.id === m.reply_to);
      const q = el("div", "quote");
      q.append(el("div", "q-name", orig ? (orig.sender_id === me.id ? "Вы" : nameOf(orig.sender_id)) : "Сообщение"),
        el("div", "q-text", orig ? (orig.text || "🎤 Голосовое сообщение") : "Сообщение удалено или недоступно"));
      if (orig) q.addEventListener("click", (e) => { e.stopPropagation(); jumpTo(orig.id); });
      div.append(q);
    }
    const body = el("div", "text");
    if (m.voice_path) body.append(voicePlayer(m.voice_path, m.voice_ms));
    if (m.media_path) appendMediaPreview(body, m.media_path, m.media_type, "chat-media");
    if (m.text && m.text.startsWith("calllog|")) appendCallHistoryCard(body,m.text,mine);
    else if (m.text && m.text.startsWith("poll|")) renderPollMessage(body,m,c);
    else if (m.text && !renderSpecialMessage(body,m.text)) appendAnimatedMessageText(body, m.text);
    const meta = el("span", "meta");
    if (m.edited_at) meta.append(el("span", "edited", "изм."));
    meta.append(document.createTextNode(fmtTime(m.created_at)));
    if (mine && !isSystemChat(c)) meta.append(svgEl(c.otherRead >= d.getTime() ? ICONS.tick2 : ICONS.tick1, "ticks"));
    body.append(meta);
    div.append(body);
    const msgReactions=(c.reactions||[]).filter(r=>r.message_id===m.id);
    if(msgReactions.length){const grouped=new Map();msgReactions.forEach(r=>{const x=grouped.get(r.emoji)||{count:0,mine:false};x.count++;if(r.user_id===me.id)x.mine=true;grouped.set(r.emoji,x);});const strip=el("div","message-reactions");grouped.forEach((v,emoji)=>{const chip=el("button","message-reaction"+(v.mine?" mine-reaction":""),emoji+" "+v.count);chip.type="button";chip.addEventListener("click",()=>toggleMessageReaction(m,emoji));strip.append(chip);});div.append(strip);}
    messagesBox.append(div);
  });
  if (!c.messages.length) {
    const empty = el("div", "no-messages");
    empty.append(el("div", "nm-title", c.clearedAt ? "История очищена" : "Здесь пока ничего нет..."),
      el("div", "", canWrite(c) ? "Отправьте сообщение, чтобы начать переписку" : ""));
    messagesBox.append(empty);
  }
  if (opts.scroll === "unread" && $("unreadSep")) $("unreadSep").scrollIntoView({ block: "center" });
  else if (opts.scroll === "bottom" || opts.scroll === "unread") messagesBox.scrollTop = messagesBox.scrollHeight;
  else {
    const anchor = scrollAnchor && messagesBox.querySelector('[data-id="' + scrollAnchor.id + '"]');
    if (anchor) messagesBox.scrollTop += anchor.getBoundingClientRect().top - messagesBox.getBoundingClientRect().top - scrollAnchor.offset;
    else messagesBox.scrollTop = prevTop;
  }
  updateToBottom();
}
function jumpTo(id) {
  const node = messagesBox.querySelector('[data-id="' + id + '"]');
  if (!node) return;
  node.scrollIntoView({ block: "center", behavior: "smooth" });
  node.classList.add("flash"); setTimeout(() => node.classList.remove("flash"), 1200);
}
function updateToBottom() {
  const c = currentChat();
  const show = c && !isAtBottom();
  toBottom.classList.toggle("show", !!show);
  const n = c ? unreadCount(c) : 0;
  $("toBottomBadge").textContent = n ? String(n) : "";
  $("toBottomBadge").style.display = n ? "flex" : "none";
}
messagesBox.addEventListener("scroll", () => {
  updateToBottom();
  if (isAtBottom()) markRead();
  const c = currentChat();
  if (c && c.hasMore && !c.loadingOlder && c.messages.length && messagesBox.scrollTop < 80) loadOlder(c);
});

// Догрузка более старых сообщений открытого чата
async function loadOlder(c) {
  if (!c || c.loadingOlder || !c.hasMore || !c.messages.length) return;
  const before = c.messages[0].created_at;
  c.loadingOlder = true;
  const older = await fetchMessages(c.id, before, c.clearedAt);
  c.messages = older.concat(c.messages);
  c.hasMore = older.length === MSG_PAGE;
  c.loadingOlder = false;
  renderMessages();
}
toBottom.addEventListener("click", () => { messagesBox.scrollTo({ top: messagesBox.scrollHeight, behavior: "smooth" }); });

function openChat(id) {
  const target = chats.find(chat => chat.id === id);
  if (!target) { toast("Чат не найден. Обновляем список…"); scheduleReload(); return; }
  if (recording) stopRecording(false);
  if (app.classList.contains("feed-mode")) {
    app.classList.remove("feed-mode");
    $("feedScreen").style.removeProperty("display");
    $("railFeed").classList.remove("active");
    document.querySelector('.rail-btn[data-rail="scrChats"]').classList.add("active");
  }
  if (currentId !== id) { closePollScreen(); if(typeof mrSaveDraft==="function")mrSaveDraft(); cancelCompose(); input.value = ""; if(richInput) richInput.innerHTML=""; autoGrow(); }
  currentId = target.id;
  if(typeof mrRestoreDraft==="function")mrRestoreDraft(target.id);
  const c = target;
  unreadFrom = c && unreadCount(c) ? c.lastRead : 0;
  app.classList.add("in-chat");
  closeMenus();
  renderHeader();
  renderMessages({ scroll: unreadFrom ? "unread" : "bottom" });
  renderChatList();
  refreshInfo();
  markRead(true);
  if (window.innerWidth > 768) (richInput || input).focus();
}
function closeChat() {
  closePollScreen(); currentId = null; unreadFrom = 0;
  app.classList.remove("in-chat");
  closeInfo(); cancelCompose();
  renderHeader(); renderMessages(); renderChatList();
}

async function markRead(force = false) {
  const c = currentChat();
  if (!c || !me || document.hidden || unreadCount(c) === 0 || (!force && !isAtBottom())) return;
  await markChatRead(c);
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) { markRead(); touchPresence(); } });

// ---------- Поле ввода: отправка, ответ, правка ----------
function autoGrow() { const target = richInput || input; target.style.height = "auto"; target.style.height = Math.min(target.scrollHeight, 180) + "px"; target.style.overflowY = target.scrollHeight > 180 ? "auto" : "hidden"; }
function showComposeBar(kind, m) {
  $("cbIcon").innerHTML = kind === "edit" ? ICONS.edit : ICONS.reply;
  $("cbTitle").textContent = kind === "edit" ? "Редактирование" : "В ответ " + (m.sender_id === me.id ? "себе" : nameOf(m.sender_id));
  $("cbText").textContent = m.text || "🎤 Голосовое сообщение";
  composeBar.classList.add("show");
}
function startReply(m) { editing = null; replyTo = m; showComposeBar("reply", m); (richInput || input).focus(); }
function startEdit(m) { replyTo = null; editing = m; showComposeBar("edit", m); input.value = m.text; if(richInput) richInput.innerHTML = markdownToEditorHtml(m.text||""); autoGrow(); (richInput || input).focus(); }
function cancelCompose() {
  if (editing) { input.value = ""; if(richInput) richInput.innerHTML=""; autoGrow(); }
  replyTo = null; editing = null; composeBar.classList.remove("show");
}
$("cbClose").addEventListener("click", cancelCompose);


// ---------- Фото и видео в сообщениях и ленте ----------
function safeMediaExtension(name) {
  const ext = (String(name).match(/\.[a-z0-9]{1,8}$/i) || [""])[0].toLowerCase();
  return ext || ".bin";
}
function safeMediaFilename(name) {
  const clean = String(name || "photo").normalize("NFKC").replace(/[^a-z0-9а-яё._ -]/gi, "_").trim().replace(/[ .]+/g, "_").slice(0, 80);
  return clean || "photo" + safeMediaExtension(name);
}
async function validateMediaFile(file, isPost) {
  const image = /^image\/(jpeg|png|webp|gif)$/i.test(file.type);
  const video = /^video\/(mp4|webm|quicktime)$/i.test(file.type);
  if (!image && !video) return "Поддерживаются JPG, PNG, WebP, GIF, MP4, WebM и MOV";
  const max = isPost ? 50 : 25;
  if (file.size > max * 1024 * 1024) return "Файл слишком большой. Максимум " + max + " МБ";
  if (isPost && video) {
    const duration = await readVideoDuration(file);
    if (!Number.isFinite(duration) || duration <= 0) return "Не удалось определить длительность видео";
    if (duration > 60) return "Видео для ленты должно быть не длиннее 60 секунд";
    file._mediaDurationMs = Math.round(duration * 1000);
  }
  return "";
}
function readVideoDuration(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file), video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => { const d = video.duration; URL.revokeObjectURL(url); resolve(d); };
    video.onerror = () => { URL.revokeObjectURL(url); resolve(NaN); };
    video.src = url;
  });
}
const mediaSignedUrlCache = new Map();
async function getMediaSignedUrl(bucket, path) {
  const key=bucket+":"+path, cached=mediaSignedUrlCache.get(key);
  if(cached&&cached.expires>Date.now())return cached.promise;
  const promise=sb.storage.from(bucket).createSignedUrl(path,3600).then(({data,error})=>{
    if(error||!data||!data.signedUrl)throw error||new Error("signed URL unavailable");
    return data.signedUrl;
  });
  mediaSignedUrlCache.set(key,{promise,expires:Date.now()+50*60*1000});
  try{return await promise;}catch(error){mediaSignedUrlCache.delete(key);throw error;}
}
async function appendMediaPreview(container, path, type, bucket) {
  const isVideoNote = type === "video_note";
  const isVideo = type === "video" || isVideoNote;
  const isImage = !isVideo && type !== "file";
  const storedName = (String(path).split("/").pop() || "").split("__").slice(1).join("__");
  const isCompressed = /^compressed__/i.test(storedName);
  const filename = storedName.replace(/^compressed__/i, "") || (isImage ? "Фото" : isVideo ? "Видео" : "Файл");
  const wrap = el("div", "media-preview" + (isImage ? " media-attachment-card" : ""));
  wrap.append(el("div", "media-loading", "Загрузка медиа…"));
  container.append(wrap);
  let signedUrl;
  try { signedUrl = await getMediaSignedUrl(bucket, path); }
  catch (error) { wrap.replaceChildren(el("div", "media-error", "Медиа недоступно")); return; }
  wrap.innerHTML = "";
  let node;
  if (type === "file") {
    const link=el("a","media-file-card",filename);link.href=signedUrl;link.target="_blank";link.rel="noopener noreferrer";link.download=filename;link.append(el("small","media-file-size","Скачать файл"));wrap.append(link);return;
  }
  if (isVideo) {
    node = document.createElement("video");
    node.controls = true; node.playsInline = true; node.preload = "metadata";
    if (isVideoNote) { wrap.classList.add("video-note-message"); node.className = "video-note-player"; node.muted = false; }
    node.src = signedUrl;
    wrap.append(node);
    return;
  }
  const card = el("button", "media-file-card" + (isCompressed ? " is-compressed" : ""));
  card.type = "button";
  card.title = "Открыть фото";
  node = document.createElement("img");
  node.alt = filename;
  node.loading = "eager";
  node.decoding = "async";
  node.referrerPolicy = "strict-origin-when-cross-origin";
  node.addEventListener("error", () => {
    const err = el("div", "media-error", "Фото не загрузилось. Нажмите, чтобы повторить.");
    err.addEventListener("click", () => { mediaSignedUrlCache.delete(bucket + ":" + path); appendMediaPreview(container, path, type, bucket); });
    wrap.replaceChildren(err);
  });
  node.src = signedUrl;
  const details = el("span", "media-file-details");
  details.append(el("span", "media-file-title", filename));
  details.append(el("span", "media-file-subtitle", "Фото · нажмите, чтобы открыть"));
  card.append(node, details);
  card.addEventListener("click", () => openPhotoViewer(signedUrl, filename));
  wrap.append(card);
}

function openPhotoViewer(url, filename) {
  let viewer = $("photoViewer");
  if (!viewer) {
    viewer = document.createElement("div");
    viewer.id = "photoViewer";
    viewer.className = "photo-viewer";
    viewer.innerHTML = '<div class="photo-viewer-top"><button type="button" class="photo-viewer-close" aria-label="Закрыть">×</button></div><img class="photo-viewer-image" alt="Фото"><div class="photo-viewer-bottom"><button type="button" class="photo-viewer-save">↓ Сохранить фото</button></div>';
    document.body.append(viewer);
    viewer.addEventListener("click", e => {
      if (e.target === viewer || e.target.closest(".photo-viewer-close")) viewer.classList.remove("show");
    });
    viewer.querySelector(".photo-viewer-save").addEventListener("click", async () => {
      const btn = viewer.querySelector(".photo-viewer-save");
      const image = viewer.querySelector(".photo-viewer-image");
      btn.disabled = true;
      btn.textContent = "Скачивание…";
      try {
        const response = await fetch(image.src);
        if (!response.ok) throw new Error("download failed");
        const blob = await response.blob();
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = viewer.dataset.filename || "messageroom-photo.jpg";
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
      } catch (err) {
        window.open(image.src, "_blank", "noopener");
        toast("Не удалось скачать напрямую — фото открыто отдельно");
      } finally {
        btn.disabled = false;
        btn.textContent = "↓ Сохранить фото";
      }
    });
  }
  viewer.querySelector(".photo-viewer-image").src = url;
  viewer.dataset.filename = (filename || "messageroom-photo.jpg").replace(/[^a-z0-9._-]/gi, "_");
  viewer.classList.add("show");
}
function isQueuedVideo(file){
 if(!file)return false;
 const mime=String(file.type||"").toLowerCase();
 if(mime.startsWith("video/"))return true;
 return /\.(mp4|m4v|mov|webm|ogv|ogg|3gp|mkv)$/i.test(file.name||"");
}
function openQueuedMediaEditor(index){
 const item=pendingChatFiles[index];if(!item)return;
 if(isQueuedVideo(item.file)){
   const open=()=>{
     $("photoEditor").classList.remove("show");
     $("photoEditor").setAttribute("aria-hidden","true");
     photoEditorDrawing=false;
     openVideoEditor(index);
   };
   // Не сохраняем фото поверх выбранного видео: индекс фото-редактора
   // может быть устаревшим после добавления нескольких файлов.
   const photoItem=pendingChatFiles[photoEditorIndex];
   const hasActivePhoto=$("photoEditor").classList.contains("show")
     && photoEditorImage && photoItem && !isQueuedVideo(photoItem.file)
     && photoEditorIndex!==index;
   if(hasActivePhoto)saveCurrentPhotoEdit(open,true);else open();
 }else{
   if(ve("Editor")?.classList.contains("show"))closeVideoEditor();
   openPhotoEditor(index);
 }
}

let pendingChatFiles=[];
let pendingChatFile=null,pendingChatPreviewUrl=null,photoEditorIndex=0;
function clearPendingChatFile(){
  pendingChatFiles.forEach(x=>{if(x.previewUrl)URL.revokeObjectURL(x.previewUrl);});
  pendingChatFiles=[];pendingChatFile=null;pendingChatPreviewUrl=null;updateQueuedVideoFormat();
  const preview=$("chatMediaPending");if(preview){preview.classList.remove("show");preview.innerHTML="";}
  $("chatMediaFile").value="";
}
function renderPendingChatFiles(){
  const preview=$("chatMediaPending");preview.innerHTML="";
  if(!pendingChatFiles.length){preview.classList.remove("show");return;}
  pendingChatFiles.forEach((item,index)=>{
    const card=el("div","chat-media-pending-item");
    const thumb=isQueuedVideo(item.file)?el("video"):el("img");thumb.src=item.previewUrl;thumb.alt=item.file.name;
    if(thumb.tagName==="VIDEO"){thumb.muted=true;thumb.playsInline=true;thumb.preload="metadata";}thumb.addEventListener("click",()=>openQueuedMediaEditor(index));
    const info=el("div","chat-media-pending-info");
    info.append(el("div","chat-media-pending-name",item.file.name),el("div","chat-media-pending-size",Math.max(1,Math.round(item.file.size/1024))+" КБ"));
    if(!isQueuedVideo(item.file)){const edit=el("button","link-btn","Настроить фото");edit.type="button";edit.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();openQueuedMediaEditor(index);});info.append(edit);}else if(isQueuedVideo(item.file)){const edit=el("button","link-btn","Настроить видео");edit.type="button";edit.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();openQueuedMediaEditor(index);});info.append(edit);}
    const remove=el("button","icon-btn chat-media-pending-remove","×");remove.type="button";remove.addEventListener("click",()=>{URL.revokeObjectURL(item.previewUrl);pendingChatFiles.splice(index,1);photoEditorIndex=Math.min(photoEditorIndex,Math.max(0,pendingChatFiles.length-1));pendingChatFile=pendingChatFiles[photoEditorIndex]?.file||null;updateQueuedVideoFormat();renderPendingChatFiles();});
    card.append(thumb,info,remove);preview.append(card);
  });
  const add=el("button","chat-media-add-more","+ Добавить");add.type="button";add.addEventListener("click",()=>$("chatMediaFile").click());preview.append(add);
  preview.classList.add("show");
  renderPhotoEditorThumbnails();renderVideoEditorThumbnails();
}
function showPendingChatFiles(files){
  const incoming=[...files];if(!incoming.length)return;
  if(pendingChatFiles.length+incoming.length>7){toast("Можно отправить не больше 7 файлов за раз");$("chatMediaFile").value="";return;}
  incoming.forEach(file=>pendingChatFiles.push({file,previewUrl:URL.createObjectURL(file)}));
  renderPhotoEditorThumbnails();renderVideoEditorThumbnails();
  photoEditorIndex=pendingChatFiles.length-incoming.length;pendingChatFile=pendingChatFiles[photoEditorIndex].file;updateQueuedVideoFormat();renderPendingChatFiles();
}
function updateQueuedVideoFormat(){const video=pendingChatFiles.find(x=>isQueuedVideo(x.file));const format=video?veFormatName(video.file):"—";if($("videoModeFormat"))$("videoModeFormat").textContent=format;if($("videoModeFormatActive"))$("videoModeFormatActive").textContent=format;}
function showPendingChatFile(file){showPendingChatFiles([file]);}

let photoEditorSourceName="messageroom-photo.jpg";
let photoEditorImage=null,photoEditorDrawing=false,photoEditorStrokes=[],photoEditorText=[],photoEditorPreviewScale=1,photoEditorDown=false;
let photoCropSelection={x:.5,y:.5},photoCropCustom={x:.1,y:.1,w:.8,h:.8},photoCropDrag=null,photoTextDrag=null,photoBrushColor="#ff334f",photoBrushSize=5;
let photoEditorTab="crop";
function setPhotoEditorTab(tab){
  photoEditorTab=tab;photoEditorDrawing=tab==="draw";
  document.querySelectorAll("[data-photo-tab]").forEach(b=>b.classList.toggle("active",b.dataset.photoTab===tab));
  document.querySelectorAll("[data-photo-panel]").forEach(p=>p.classList.toggle("active",p.dataset.photoPanel===tab));
  $("photoEditorCanvas").classList.toggle("drawing",photoEditorDrawing);
  $("photoEditorCanvas").style.touchAction=(tab==="crop"||tab==="draw"||tab==="text")?"none":"pan-y";
  drawPhotoEditor();
}
function openPhotoEditor(index=photoEditorIndex){
  if(!pendingChatFiles[index]||!pendingChatFiles[index].file.type.startsWith("image/"))return;
  photoEditorIndex=index;pendingChatFile=pendingChatFiles[index].file;renderPhotoEditorThumbnails();
  photoEditorSourceName=pendingChatFile.name||"messageroom-photo.jpg";
  const url=URL.createObjectURL(pendingChatFile),img=new Image();
  img.onload=()=>{photoEditorImage=img;photoEditorStrokes=[];photoEditorText=[];photoCropSelection={x:.5,y:.5};photoCropCustom={x:.1,y:.1,w:.8,h:.8};
    $("photoCrop").value="original";$("photoCompress").checked=false;$("photoText").value="";
    $("photoBrushSize").value="5";$("photoBrushValue").textContent="5";$("photoBrushColor").value="#ff334f";
    $("photoTextSize").value="42";$("photoTextColor").value="#ffffff";$("photoTextFont").value="Arial";$("photoTextFill").checked=false;$("photoTextFillColor").value="#000000";
    photoBrushColor="#ff334f";photoBrushSize=5;setPhotoEditorTab("crop");
    $("photoEditor").classList.add("show");$("photoEditor").setAttribute("aria-hidden","false");drawPhotoEditor();URL.revokeObjectURL(url);};
  img.onerror=()=>{URL.revokeObjectURL(url);toast("Не удалось открыть фото");};img.src=url;
}
function photoCropRect(){
  const w=photoEditorImage.naturalWidth,h=photoEditorImage.naturalHeight,ratio=$("photoCrop").value;
  if(ratio==="original")return{x:0,y:0,w,h};
  if(ratio==="custom")return{x:photoCropCustom.x*w,y:photoCropCustom.y*h,w:photoCropCustom.w*w,h:photoCropCustom.h*h};
  const [rw,rh]=ratio.split(":").map(Number),target=rw/rh,current=w/h;
  let cw=w,ch=h;if(current>target)cw=h*target;else ch=w/target;
  return{x:Math.max(0,Math.min(w-cw,photoCropSelection.x*w-cw/2)),y:Math.max(0,Math.min(h-ch,photoCropSelection.y*h-ch/2)),w:cw,h:ch};
}
function drawPhotoEditor(){
  if(!photoEditorImage)return;
  const canvas=$("photoEditorCanvas"),w=photoEditorImage.naturalWidth,h=photoEditorImage.naturalHeight;
  const scale=Math.min(1000/w,650/h,1),rect=photoCropRect();
  photoEditorPreviewScale=scale;canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
  const ctx=canvas.getContext("2d");ctx.drawImage(photoEditorImage,0,0,canvas.width,canvas.height);
  photoEditorStrokes.forEach(stroke=>{ctx.strokeStyle=stroke.color;ctx.lineWidth=stroke.width;ctx.lineCap="round";ctx.lineJoin="round";ctx.beginPath();stroke.points.forEach((p,i)=>{if(!i)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);});ctx.stroke();});
  photoEditorText.forEach(t=>{ctx.save();ctx.font=t.size+"px "+t.font;ctx.textAlign="center";ctx.textBaseline="middle";const x=t.x*canvas.width,y=t.y*canvas.height;
    if(t.fill){const m=ctx.measureText(t.text);ctx.fillStyle=t.fillColor||"#000000";ctx.globalAlpha=.72;ctx.fillRect(x-m.width/2-12,y-t.size*.68,m.width+24,t.size*1.35);ctx.globalAlpha=1;}
    ctx.fillStyle=t.color;ctx.fillText(t.text,x,y);ctx.restore();});
  if(photoEditorTab==="crop"&&$("photoCrop").value!=="original"){
    const x=rect.x*scale,y=rect.y*scale,cw=rect.w*scale,ch=rect.h*scale;
    ctx.save();ctx.fillStyle="rgba(0,0,0,.56)";ctx.fillRect(0,0,canvas.width,y);ctx.fillRect(0,y+ch,canvas.width,canvas.height-y-ch);ctx.fillRect(0,y,x,ch);ctx.fillRect(x+cw,y,canvas.width-x-cw,ch);
    ctx.strokeStyle="#fff";ctx.lineWidth=2;ctx.setLineDash([6,4]);ctx.strokeRect(x+1,y+1,cw-2,ch-2);ctx.setLineDash([]);ctx.strokeStyle="rgba(255,255,255,.72)";ctx.lineWidth=1;
    for(let i=1;i<3;i++){ctx.beginPath();ctx.moveTo(x+cw*i/3,y);ctx.lineTo(x+cw*i/3,y+ch);ctx.stroke();ctx.beginPath();ctx.moveTo(x,y+ch*i/3);ctx.lineTo(x+cw,y+ch*i/3);ctx.stroke();}
    const handle=8;[[x,y],[x+cw,y],[x,y+ch],[x+cw,y+ch]].forEach(([hx,hy])=>{ctx.fillStyle="#fff";ctx.fillRect(hx-handle/2,hy-handle/2,handle,handle);});ctx.restore();
  }
}
$("photoCrop").addEventListener("change",()=>{photoCropSelection={x:.5,y:.5};photoCropCustom={x:.1,y:.1,w:.8,h:.8};drawPhotoEditor();});
document.querySelectorAll("[data-photo-tab]").forEach(b=>b.addEventListener("click",()=>setPhotoEditorTab(b.dataset.photoTab)));
$("photoEditorClose").addEventListener("click",()=>{$("photoEditor").classList.remove("show");$("photoEditor").setAttribute("aria-hidden","true");photoEditorDrawing=false;});
$("photoEditorCancel").addEventListener("click",()=>$("photoEditorClose").click());
$("photoBrushSize").addEventListener("input",e=>{photoBrushSize=Number(e.target.value);$("photoBrushValue").textContent=String(photoBrushSize);});
$("photoBrushColor").addEventListener("input",e=>{photoBrushColor=e.target.value;});
$("photoColorPresets").addEventListener("click",e=>{const b=e.target.closest("[data-color]");if(!b)return;photoBrushColor=b.dataset.color;$("photoBrushColor").value=photoBrushColor;});
$("photoAddText").addEventListener("click",()=>{const text=$("photoText").value.trim();if(!text)return;photoEditorText.push({text,size:Number($("photoTextSize").value),color:$("photoTextColor").value,font:$("photoTextFont").value,fill:$("photoTextFill").checked,fillColor:$("photoTextFillColor").value,x:.5,y:.82});$("photoText").value="";drawPhotoEditor();});
const photoCanvas=$("photoEditorCanvas");
function photoCanvasPoint(e){const r=photoCanvas.getBoundingClientRect();return{x:(e.clientX-r.left)*photoCanvas.width/r.width,y:(e.clientY-r.top)*photoCanvas.height/r.height};}
photoCanvas.addEventListener("pointerdown",e=>{
  if(!photoEditorImage)return;const p=photoCanvasPoint(e);
  if(photoEditorTab==="crop"&&$("photoCrop").value!=="original"){
    const nx=p.x/photoCanvas.width,ny=p.y/photoCanvas.height;
    if($("photoCrop").value==="custom"){
      const q=photoCropCustom;
      photoCropDrag={mode:Math.abs(nx-(q.x+q.w))<.07&&Math.abs(ny-(q.y+q.h))<.07?"resize":"move",startX:nx,startY:ny,initial:{...q}};
    }else photoCropDrag={mode:"ratio",x:e.clientX,y:e.clientY,center:{...photoCropSelection}};
    photoCanvas.setPointerCapture(e.pointerId);return;
  }
  if(photoEditorTab==="text"){
    const hit=photoEditorText.map((t,i)=>({i,d:Math.hypot(t.x*photoCanvas.width-p.x,t.y*photoCanvas.height-p.y),size:t.size})).filter(v=>v.d<Math.max(28,v.size*.9)).sort((a,b)=>a.d-b.d)[0];
    if(hit){photoTextDrag={index:hit.i};photoCanvas.setPointerCapture(e.pointerId);}return;
  }
  if(photoEditorTab!=="draw")return;photoEditorDown=true;photoCanvas.setPointerCapture(e.pointerId);photoEditorStrokes.push({color:photoBrushColor,width:photoBrushSize,points:[p]});drawPhotoEditor();
});
photoCanvas.addEventListener("pointermove",e=>{
  if(photoCropDrag){
    const point=photoCanvasPoint(e),nx=point.x/photoCanvas.width,ny=point.y/photoCanvas.height;
    if(photoCropDrag.mode==="move"||photoCropDrag.mode==="resize"){
      const q=photoCropDrag.initial;
      if(photoCropDrag.mode==="resize"){photoCropCustom.w=Math.max(.08,Math.min(1-q.x,nx-q.x));photoCropCustom.h=Math.max(.08,Math.min(1-q.y,ny-q.y));}
      else{photoCropCustom.x=Math.max(0,Math.min(1-q.w,q.x+nx-photoCropDrag.startX));photoCropCustom.y=Math.max(0,Math.min(1-q.h,q.y+ny-photoCropDrag.startY));}
    }else{
      const r=photoCanvas.getBoundingClientRect(),ratio=photoCropRect(),dx=(e.clientX-photoCropDrag.x)/r.width,dy=(e.clientY-photoCropDrag.y)/r.height,cropW=ratio.w/photoEditorImage.naturalWidth,cropH=ratio.h/photoEditorImage.naturalHeight;
      photoCropSelection={x:Math.max(cropW/2,Math.min(1-cropW/2,photoCropDrag.center.x+dx)),y:Math.max(cropH/2,Math.min(1-cropH/2,photoCropDrag.center.y+dy))};
    }
    drawPhotoEditor();return;
  }
  if(photoTextDrag){const p=photoCanvasPoint(e),t=photoEditorText[photoTextDrag.index];t.x=Math.max(0,Math.min(1,p.x/photoCanvas.width));t.y=Math.max(0,Math.min(1,p.y/photoCanvas.height));drawPhotoEditor();return;}
  if(!photoEditorDown)return;photoEditorStrokes[photoEditorStrokes.length-1].points.push(photoCanvasPoint(e));drawPhotoEditor();
});
["pointerup","pointercancel"].forEach(ev=>photoCanvas.addEventListener(ev,()=>{photoEditorDown=false;photoCropDrag=null;photoTextDrag=null;}));
function saveCurrentPhotoEdit(onDone,silent=false){
  if(!photoEditorImage)return;
  const rect=photoCropRect(),canvas=document.createElement("canvas"),compressed=$("photoCompress").checked;
  const maxSide=compressed?1800:Math.max(rect.w,rect.h),scale=Math.min(1,maxSide/Math.max(rect.w,rect.h));
  canvas.width=Math.max(1,Math.round(rect.w*scale));canvas.height=Math.max(1,Math.round(rect.h*scale));
  const ctx=canvas.getContext("2d");ctx.drawImage(photoEditorImage,rect.x,rect.y,rect.w,rect.h,0,0,canvas.width,canvas.height);
  photoEditorStrokes.forEach(stroke=>{ctx.strokeStyle=stroke.color;ctx.lineWidth=stroke.width/photoEditorPreviewScale*scale;ctx.lineCap="round";ctx.lineJoin="round";ctx.beginPath();stroke.points.forEach((p,i)=>{const x=(p.x/photoEditorPreviewScale-rect.x)*scale,y=(p.y/photoEditorPreviewScale-rect.y)*scale;if(!i)ctx.moveTo(x,y);else ctx.lineTo(x,y);});ctx.stroke();});
  photoEditorText.forEach(t=>{ctx.save();const size=t.size/photoEditorPreviewScale*scale;ctx.font=size+"px "+t.font;ctx.textAlign="center";ctx.textBaseline="middle";const x=(t.x*photoEditorImage.naturalWidth-rect.x)*scale,y=(t.y*photoEditorImage.naturalHeight-rect.y)*scale;if(t.fill){const m=ctx.measureText(t.text);ctx.fillStyle=t.fillColor||"#000000";ctx.globalAlpha=.72;ctx.fillRect(x-m.width/2-12*scale,y-size*.68,m.width+24*scale,size*1.35);ctx.globalAlpha=1;}ctx.fillStyle=t.color;ctx.fillText(t.text,x,y);ctx.restore();});
  canvas.toBlob(blob=>{
    if(!blob){toast("Не удалось обработать фото");return;}
    const item=pendingChatFiles[photoEditorIndex];if(!item)return;
    const name=(compressed?"compressed__":"")+photoEditorSourceName.replace(/^compressed__/,"");
    const out=new File([blob],name,{type:"image/jpeg",lastModified:Date.now()});
    URL.revokeObjectURL(item.previewUrl);item.file=out;item.previewUrl=URL.createObjectURL(out);pendingChatFile=out;
    renderPendingChatFiles();if(!silent)toast("Фото обработано");if(onDone)onDone();
  },"image/jpeg",compressed?0.72:0.94);
}
$("photoEditorSave").addEventListener("click",()=>saveCurrentPhotoEdit(()=>$("photoEditorClose").click()));
function renderPhotoEditorThumbnails(){
 const strip=$("photoEditorThumbnails");if(!strip)return;strip.innerHTML="";
 pendingChatFiles.forEach((item,index)=>{
   const video=isQueuedVideo(item.file),b=el("button","photo-editor-thumb"+(index===photoEditorIndex?" active":""));
   b.type="button";const media=video?el("video"):el("img");media.src=item.previewUrl;media.alt=item.file.name;
   if(video){media.muted=true;media.playsInline=true;media.preload="metadata";}
   b.append(media,el("span","",video?"▶ "+(index+1):String(index+1)));
   b.addEventListener("click",()=>{if(video){openQueuedMediaEditor(index);return;}if(index===photoEditorIndex)return;const open=()=>openPhotoEditor(index);if($("photoEditor").classList.contains("show")&&photoEditorImage)saveCurrentPhotoEdit(open);else open();});
   strip.append(b);
 });
 const add=el("button","chat-media-add-more","+ Добавить фото/видео");add.type="button";add.addEventListener("click",()=>$("chatMediaFile").click());strip.append(add);
}


/* Видео редактор: обрезка, таймлайн и временные слои */
let videoEditIndex=-1,videoEditFile=null,videoEditUrl=null,videoDuration=0,videoTrimA=0,videoTrimB=0,videoMode="crop",videoFreeCrop={x:.1,y:.1,w:.8,h:.8},videoCropDrag=null,videoStrokes=[],videoStroke=null,videoTexts=[],videoOverlayImage=null,videoOverlayUrl=null,videoOverlayPos={x:.72,y:.72},videoOverlayDragging=false,videoRecorder=null,videoExportChunks=[];
const ve=id=>$("video"+id);
function veTime(t){t=Math.max(0,t||0);return Math.floor(t/60)+":"+String(Math.floor(t%60)).padStart(2,"0");}
function veBounds(prefix){const all=ve(prefix+"All").checked;return all?{start:0,end:videoDuration}:{start:Math.max(0,Number(ve(prefix+"In").value)||0),end:Math.min(videoDuration,Number(ve(prefix+"Out").value)||videoDuration)};}
function veVisible(layer,t){return t>=layer.start&&t<=layer.end;}
function setVideoTab(tab){videoMode=tab;$("videoEditorStage").dataset.freeCrop=String(tab==="crop"&&ve("Crop").value==="free");document.querySelectorAll("[data-video-tab]").forEach(b=>b.classList.toggle("active",b.dataset.videoTab===tab));document.querySelectorAll("[data-video-panel]").forEach(p=>p.classList.toggle("active",p.dataset.videoPanel===tab));ve("OverlayCanvas").style.cursor=tab==="draw"?"crosshair":tab==="image"&&videoOverlayImage?"move":"default";drawVideoOverlay();}
function renderVideoEditorThumbnails(){const strip=$("videoEditorThumbnails");if(!strip)return;strip.innerHTML="";pendingChatFiles.forEach((item,index)=>{const b=el("button","photo-editor-thumb"+(index===videoEditIndex?" active":""));b.type="button";const media=isQueuedVideo(item.file)?el("video"):el("img");media.src=item.previewUrl;media.alt=item.file.name;if(media.tagName==="VIDEO"){media.muted=true;media.playsInline=true;media.preload="metadata";}b.append(media,el("span","",isQueuedVideo(item.file)?"▶ "+(index+1):String(index+1)));b.addEventListener("click",()=>{if(index===videoEditIndex)return;if(videoRecorder&&videoRecorder.state!=="inactive"){toast("Дождись завершения экспорта видео");return;}closeVideoEditor();if(isQueuedVideo(item.file))openVideoEditor(index);else openPhotoEditor(index);});strip.append(b);});const add=el("button","chat-media-add-more","+ Добавить фото/видео");add.type="button";add.addEventListener("click",()=>$("chatMediaFile").click());strip.append(add);}
function openVideoEditor(index){
 const item=pendingChatFiles[index];if(!item||!isQueuedVideo(item.file))return;
 try{
   if(videoEditUrl){URL.revokeObjectURL(videoEditUrl);videoEditUrl=null;}
   videoEditIndex=index;videoEditFile=item.file;videoEditUrl=URL.createObjectURL(item.file);
   renderVideoEditorThumbnails();
   videoFreeCrop={x:.1,y:.1,w:.8,h:.8};videoCropDrag=null;videoStrokes=[];videoTexts=[];videoOverlayImage=null;videoDuration=0;videoTrimA=0;videoTrimB=0;
   const v=ve("EditorPlayer");
   if(!v)throw new Error("Не найден видеоплеер редактора");
   v.pause();v.onloadedmetadata=null;v.onerror=null;
   v.onloadedmetadata=()=>{
     videoDuration=Number.isFinite(v.duration)?v.duration:0;
     if(!videoDuration){ve("EditorStatus").textContent="Не удалось определить длительность видео";return;}
     videoTrimA=0;videoTrimB=videoDuration;
     ve("Duration").textContent=veTime(videoDuration);ve("CurrentTime").textContent="0:00";
     ve("TrimStart").value=0;ve("TrimEnd").value=1000;updateVideoTimeline();resizeVideoOverlay();
     ve("EditorStatus").textContent="Видео загружено — выбери обрезку, кадрирование или эффекты";drawVideoOverlay();
   };
   v.onerror=()=>ve("EditorStatus").textContent="Не удалось открыть видео. Попробуй MP4 или WebM.";
   ve("EditorMeta").textContent=item.file.name;
   $("videoEditor").classList.add("show");$("videoEditor").setAttribute("aria-hidden","false");
   ve("EditorStatus").textContent="Загружаю видео…";
   v.src=videoEditUrl;v.load();setVideoTab("crop");
 }catch(error){
   console.error("Video editor failed:",error);
   ve("EditorStatus").textContent="Не удалось открыть редактор: "+(error?.message||"ошибка");
 }
}

function closeVideoEditor(){if(videoRecorder&&videoRecorder.state!=="inactive"){toast("Дождись завершения экспорта видео");return;}const v=ve("EditorPlayer");v.pause();v.removeAttribute("src");v.load();if(videoEditUrl)URL.revokeObjectURL(videoEditUrl);if(videoOverlayUrl)URL.revokeObjectURL(videoOverlayUrl);videoEditUrl=null;videoOverlayUrl=null;ve("Editor").classList.remove("show");ve("Editor").setAttribute("aria-hidden","true");}
function updateVideoTimeline(){const v=ve("EditorPlayer"),d=videoDuration||1;ve("TrimStart").style.setProperty("--range-start",(videoTrimA/d*100)+"%");ve("TrimEnd").style.setProperty("--range-end",(videoTrimB/d*100)+"%");ve("TrimRange").style.left=(videoTrimA/d*100)+"%";ve("TrimRange").style.width=((videoTrimB-videoTrimA)/d*100)+"%";ve("Playhead").style.left=(v.currentTime/d*100)+"%";ve("CurrentTime").textContent=veTime(v.currentTime);}
function resizeVideoOverlay(){const v=ve("EditorPlayer"),c=ve("OverlayCanvas"),stage=ve("EditorStage"),r=v.getBoundingClientRect(),sr=stage.getBoundingClientRect();if(!r.width||!r.height)return;c.style.left=(r.left-sr.left)+"px";c.style.top=(r.top-sr.top)+"px";c.style.width=r.width+"px";c.style.height=r.height+"px";c.width=Math.round(r.width*devicePixelRatio);c.height=Math.round(r.height*devicePixelRatio);drawVideoOverlay();}
function veCropRect(){const v=ve("EditorPlayer"),mode=ve("Crop").value;if(mode==="original")return{x:0,y:0,w:1,h:1};if(mode==="free")return{...videoFreeCrop};const p=mode.split(":").map(Number),target=p[0]/p[1],source=(v.videoWidth||1)/(v.videoHeight||1);let w=1,h=1;if(source>target)w=target/source;else h=source/target;return{x:(1-w)/2,y:(1-h)/2,w,h};}
function veFormatName(file){const ext=(file?.name||"").split(".").pop()?.toUpperCase();return ext&&ext.length<=5?ext:(file?.type?.split("/")[1]||"VIDEO").toUpperCase();}
function drawVideoOverlay(){const v=ve("EditorPlayer"),c=ve("OverlayCanvas");if(!v||!c.width)return;const ctx=c.getContext("2d"),sx=c.width/(v.clientWidth||1),sy=c.height/(v.clientHeight||1),t=v.currentTime||0;ctx.clearRect(0,0,c.width,c.height);ctx.save();ctx.scale(sx,sy);if(videoMode==="crop"&&ve("Crop").value!=="original"){const crop=veCropRect(),x=crop.x*(v.clientWidth||1),y=crop.y*(v.clientHeight||1),w=crop.w*(v.clientWidth||1),h=crop.h*(v.clientHeight||1);ctx.fillStyle="#0008";ctx.fillRect(0,0,v.clientWidth||1,y);ctx.fillRect(0,y+h,v.clientWidth||1,(v.clientHeight||1)-y-h);ctx.fillRect(0,y,x,h);ctx.fillRect(x+w,y,(v.clientWidth||1)-x-w,h);ctx.strokeStyle="#ffd52d";ctx.lineWidth=2;ctx.setLineDash([7,4]);ctx.strokeRect(x,y,w,h);ctx.setLineDash([]);if(ve("Crop").value==="free"){ctx.fillStyle="#ffd52d";[[x,y],[x+w,y],[x,y+h],[x+w,y+h]].forEach(p=>ctx.fillRect(p[0]-5,p[1]-5,10,10));}}
 videoStrokes.filter(x=>veVisible(x,t)).forEach(s=>{ctx.strokeStyle=s.color;ctx.lineWidth=s.width;ctx.lineCap="round";ctx.lineJoin="round";ctx.beginPath();s.points.forEach((p,i)=>i?ctx.lineTo(p.x*(v.clientWidth||1),p.y*(v.clientHeight||1)):ctx.moveTo(p.x*(v.clientWidth||1),p.y*(v.clientHeight||1)));ctx.stroke();});
 videoTexts.filter(x=>veVisible(x,t)).forEach(x=>{ctx.font=x.size+"px Arial";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle=x.color;ctx.fillText(x.text,x.x*(v.clientWidth||1),x.y*(v.clientHeight||1));});
 if(videoOverlayImage&&veVisible(videoOverlayImage,t)){const w=(v.clientWidth||1)*videoOverlayImage.size/100,h=w*videoOverlayImage.image.height/videoOverlayImage.image.width;ctx.drawImage(videoOverlayImage.image,videoOverlayImage.x*(v.clientWidth||1)-w/2,videoOverlayImage.y*(v.clientHeight||1)-h/2,w,h);}
 ctx.restore();}
function veCanvasPoint(e){const r=ve("OverlayCanvas").getBoundingClientRect();return{x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height};}
function veRenderFrame(ctx,v,w,h,t){ctx.fillStyle="#000";ctx.fillRect(0,0,w,h);const crop=veCropRect(),sx=crop.x*v.videoWidth,sy=crop.y*v.videoHeight,sw=crop.w*v.videoWidth,sh=crop.h*v.videoHeight;ctx.drawImage(v,sx,sy,sw,sh,0,0,w,h);
 const scaleX=w/(v.clientWidth||w),scaleY=h/(v.clientHeight||h);ctx.save();ctx.scale(scaleX,scaleY);ctx.translate(-crop.x*(v.clientWidth||w),-crop.y*(v.clientHeight||h));
 videoStrokes.filter(x=>veVisible(x,t)).forEach(s=>{ctx.strokeStyle=s.color;ctx.lineWidth=s.width;ctx.lineCap="round";ctx.lineJoin="round";ctx.beginPath();s.points.forEach((p,i)=>i?ctx.lineTo(p.x*(v.clientWidth||w),p.y*(v.clientHeight||h)):ctx.moveTo(p.x*(v.clientWidth||w),p.y*(v.clientHeight||h)));ctx.stroke();});
 videoTexts.filter(x=>veVisible(x,t)).forEach(x=>{ctx.font=x.size+"px Arial";ctx.fillStyle=x.color;ctx.textAlign="center";ctx.fillText(x.text,x.x*(v.clientWidth||w),x.y*(v.clientHeight||h));});
 if(videoOverlayImage&&veVisible(videoOverlayImage,t)){const ow=(v.clientWidth||w)*videoOverlayImage.size/100,oh=ow*videoOverlayImage.image.height/videoOverlayImage.image.width;ctx.drawImage(videoOverlayImage.image,videoOverlayImage.x*(v.clientWidth||w)-ow/2,videoOverlayImage.y*(v.clientHeight||h)-oh/2,ow,oh);}
 ctx.restore();}
async function exportEditedVideo(){
 const v=ve("EditorPlayer");
 if(!videoEditFile||!videoDuration)return;
 if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream){ve("EditorStatus").textContent="Экспорт видео не поддерживается этим браузером";return;}
 const start=Math.max(0,videoTrimA),end=Math.min(videoDuration,videoTrimB);
 if(end-start<.15){ve("EditorStatus").textContent="Выбери более длинный фрагмент";return;}
 const mimeCandidates=["video/mp4","video/mp4;codecs=avc1.42E01E","video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"];
 const mime=mimeCandidates.find(x=>MediaRecorder.isTypeSupported(x));
 if(!mime){ve("EditorStatus").textContent="Этот браузер не поддерживает экспорт видео. Попробуй Chrome или Safari поновее.";return;}
 const out=document.createElement("canvas"),crop=veCropRect();
 let w=Math.max(2,Math.round(v.videoWidth*crop.w)),h=Math.max(2,Math.round(v.videoHeight*crop.h));
 const scale=Math.min(1280/Math.max(w,h),1);
 out.width=Math.max(2,Math.round(w*scale));out.height=Math.max(2,Math.round(h*scale));
 const ctx=out.getContext("2d"),stream=out.captureStream(30);
 try{const audioStream=v.captureStream?v.captureStream():null;if(audioStream)audioStream.getAudioTracks().forEach(t=>stream.addTrack(t));}catch(e){}
 videoExportChunks=[];
 try{videoRecorder=new MediaRecorder(stream,{mimeType});}
 catch(e){stream.getTracks().forEach(t=>t.stop());ve("EditorStatus").textContent="Не удалось запустить экспорт в этом браузере";return;}
 const exportFileName=videoEditFile.name.replace(/\.[^.]+$/,"")+"_edited"+(mime.includes("mp4")?".mp4":".webm");
 videoRecorder.ondataavailable=e=>{if(e.data&&e.data.size)videoExportChunks.push(e.data);};
 videoRecorder.onerror=()=>{ve("EditorStatus").textContent="Ошибка при обработке видео";ve("EditorSave").disabled=false;stream.getTracks().forEach(t=>t.stop());};
 videoRecorder.onstop=()=>{
   const blob=new Blob(videoExportChunks,{type:mime.split(";")[0]});
   if(!blob.size){ve("EditorStatus").textContent="Не удалось получить обработанное видео";ve("EditorSave").disabled=false;stream.getTracks().forEach(t=>t.stop());return;}
   const file=new File([blob],exportFileName,{type:mime.split(";")[0],lastModified:Date.now()}),item=pendingChatFiles[videoEditIndex];
   if(item){URL.revokeObjectURL(item.previewUrl);item.file=file;item.previewUrl=URL.createObjectURL(file);pendingChatFile=file;renderPendingChatFiles();}
   stream.getTracks().forEach(t=>t.stop());ve("EditorStatus").textContent="Видео сохранено в очередь";ve("EditorSave").disabled=false;
 };
 const oldTime=v.currentTime;
 v.pause();
 try{
   if(Math.abs(v.currentTime-start)>.02){
     const seeked=new Promise((resolve,reject)=>{
       const done=()=>{cleanup();resolve();},fail=()=>{cleanup();reject(new Error("seek failed"));};
       const cleanup=()=>{v.removeEventListener("seeked",done);v.removeEventListener("error",fail);};
       v.addEventListener("seeked",done,{once:true});v.addEventListener("error",fail,{once:true});
     });
     v.currentTime=start;
     await seeked;
   }
 }catch(e){ve("EditorStatus").textContent="Не удалось перейти к началу выбранного фрагмента";stream.getTracks().forEach(t=>t.stop());return;}
 ve("EditorSave").disabled=true;ve("EditorStatus").textContent="Экспортирую видео… не закрывай редактор";
 try{videoRecorder.start(250);}catch(e){ve("EditorStatus").textContent="Браузер не смог начать экспорт";ve("EditorSave").disabled=false;stream.getTracks().forEach(t=>t.stop());return;}
 let stopped=false;
 const frame=()=>{
   if(!videoRecorder||videoRecorder.state!=="recording"||stopped)return;
   try{veRenderFrame(ctx,v,out.width,out.height,v.currentTime);}catch(e){stopped=true;v.pause();videoRecorder.stop();return;}
   if(v.currentTime>=end||v.ended){stopped=true;v.pause();videoRecorder.stop();return;}
   requestAnimationFrame(frame);
 };
 try{await v.play();requestAnimationFrame(frame);}
 catch(e){ve("EditorStatus").textContent="Нажми воспроизведение и повтори сохранение";if(videoRecorder.state==="recording")videoRecorder.stop();else ve("EditorSave").disabled=false;}
}
ve("EditorPlay").addEventListener("click",()=>{const v=ve("EditorPlayer");if(v.paused){if(v.currentTime>=videoTrimB)v.currentTime=videoTrimA;v.play();}else v.pause();});
ve("EditorPlayer").addEventListener("play",()=>ve("EditorPlay").textContent="Ⅱ");ve("EditorPlayer").addEventListener("pause",()=>ve("EditorPlay").textContent="▶");
ve("EditorPlayer").addEventListener("timeupdate",()=>{const v=ve("EditorPlayer");if(v.currentTime>=videoTrimB&& !v.paused){v.pause();v.currentTime=videoTrimB;}updateVideoTimeline();drawVideoOverlay();});
ve("TrimStart").addEventListener("input",e=>{videoTrimA=Number(e.target.value)/1000*videoDuration;if(videoTrimA>=videoTrimB-.1){videoTrimA=Math.max(0,videoTrimB-.1);e.target.value=videoTrimA/videoDuration*1000;}if(ve("EditorPlayer").currentTime<videoTrimA)ve("EditorPlayer").currentTime=videoTrimA;updateVideoTimeline();});
ve("TrimEnd").addEventListener("input",e=>{videoTrimB=Number(e.target.value)/1000*videoDuration;if(videoTrimB<=videoTrimA+.1){videoTrimB=Math.min(videoDuration,videoTrimA+.1);e.target.value=videoTrimB/videoDuration*1000;}if(ve("EditorPlayer").currentTime>videoTrimB)ve("EditorPlayer").currentTime=videoTrimB;updateVideoTimeline();});
ve("Timeline").addEventListener("click",e=>{if(e.target===ve("TrimStart")||e.target===ve("TrimEnd"))return;const r=ve("Timeline").getBoundingClientRect();ve("EditorPlayer").currentTime=Math.max(videoTrimA,Math.min(videoTrimB,(e.clientX-r.left)/r.width*videoDuration));});
document.querySelectorAll("[data-video-tab]").forEach(b=>b.addEventListener("click",()=>setVideoTab(b.dataset.videoTab)));
ve("OverlayCanvas").addEventListener("pointerdown",e=>{const p=veCanvasPoint(e),t=ve("EditorPlayer").currentTime;if(videoMode==="crop"&&ve("Crop").value==="free"){const c=videoFreeCrop,edge=0.035;videoCropDrag={start:p,original:{...c},mode:Math.abs(p.x-c.x)<edge?"left":Math.abs(p.x-(c.x+c.w))<edge?"right":Math.abs(p.y-c.y)<edge?"top":Math.abs(p.y-(c.y+c.h))<edge?"bottom":"move"};ve("OverlayCanvas").setPointerCapture(e.pointerId);return;}if(videoMode==="draw"){const bounds=veBounds("Draw");videoStroke={color:ve("BrushColor").value,width:Number(ve("BrushSize").value),points:[p],start:bounds.start,end:bounds.end};videoStrokes.push(videoStroke);ve("OverlayCanvas").setPointerCapture(e.pointerId);drawVideoOverlay();}else if(videoMode==="image"&&videoOverlayImage){videoOverlayDragging=true;videoOverlayImage.x=p.x;videoOverlayImage.y=p.y;ve("OverlayCanvas").setPointerCapture(e.pointerId);drawVideoOverlay();}});
ve("OverlayCanvas").addEventListener("pointermove",e=>{const p=veCanvasPoint(e);if(videoCropDrag){const d=videoCropDrag,dx=p.x-d.start.x,dy=p.y-d.start.y,c={...d.original},min=.08;if(d.mode==="move"){c.x=Math.max(0,Math.min(1-c.w,c.x+dx));c.y=Math.max(0,Math.min(1-c.h,c.y+dy));}else if(d.mode==="left"){const right=c.x+c.w;c.x=Math.max(0,Math.min(right-min,c.x+dx));c.w=right-c.x;}else if(d.mode==="right"){c.w=Math.max(min,Math.min(1-c.x,c.w+dx));}else if(d.mode==="top"){const bottom=c.y+c.h;c.y=Math.max(0,Math.min(bottom-min,c.y+dy));c.h=bottom-c.y;}else if(d.mode==="bottom"){c.h=Math.max(min,Math.min(1-c.y,c.h+dy));}videoFreeCrop=c;drawVideoOverlay();return;}if(videoStroke){videoStroke.points.push(p);drawVideoOverlay();}else if(videoOverlayDragging&&videoOverlayImage){videoOverlayImage.x=p.x;videoOverlayImage.y=p.y;drawVideoOverlay();}});
["pointerup","pointercancel"].forEach(n=>ve("OverlayCanvas").addEventListener(n,()=>{videoStroke=null;videoOverlayDragging=false;videoCropDrag=null;}));
ve("AddText").addEventListener("click",()=>{const text=ve("TextValue").value.trim();if(!text)return;const b=veBounds("Text"),v=ve("EditorPlayer");videoTexts.push({text,color:ve("TextColor").value,size:Number(ve("TextSize").value),x:.5,y:.5,start:b.start,end:b.end});ve("TextValue").value="";drawVideoOverlay();});
ve("OverlayFile").addEventListener("change",e=>{const file=e.target.files[0];if(!file)return;if(videoOverlayUrl)URL.revokeObjectURL(videoOverlayUrl);videoOverlayUrl=URL.createObjectURL(file);const img=new Image();img.onload=()=>{videoOverlayImage={image:img,x:videoOverlayPos.x,y:videoOverlayPos.y,size:Number(ve("OverlaySize").value),...veBounds("Image")};setVideoTab("image");drawVideoOverlay();};img.src=videoOverlayUrl;});
ve("OverlaySize").addEventListener("input",()=>{if(videoOverlayImage)videoOverlayImage.size=Number(ve("OverlaySize").value);drawVideoOverlay();});
["Draw","Text","Image"].forEach(prefix=>[prefix+"All",prefix+"In",prefix+"Out"].forEach(id=>{const node=ve(id);if(node)node.addEventListener("change",()=>{if(prefix==="Image"&&videoOverlayImage)Object.assign(videoOverlayImage,veBounds("Image"));drawVideoOverlay();});}));
ve("Crop").addEventListener("change",()=>{setVideoTab("crop");});ve("OverlayPick").addEventListener("click",()=>ve("OverlayFile").click());
function findPendingMedia(type){return pendingChatFiles.findIndex(x=>x.file.type.startsWith(type));}
function switchToQueuedEditor(type){
 const index=findPendingMedia(type);
 if(index<0){toast(type==="video"?"В очереди нет видео":"В очереди нет фото");return;}
 if(type==="video"){
   const open=()=>{$("photoEditor").classList.remove("show");$("photoEditor").setAttribute("aria-hidden","true");photoEditorDrawing=false;openVideoEditor(index);};
   if(photoEditorImage)saveCurrentPhotoEdit(open);else open();
   return;
 }
 if(videoRecorder&&videoRecorder.state!=="inactive"){toast("Дождись завершения экспорта видео");return;}
 if(videoEditIndex>=0&&videoMode!=="crop"||videoEditIndex>=0&&ve("Crop").value!=="original"){
   if(!confirm("Переключиться на фото? Несохранённые изменения видео будут потеряны."))return;
 }
 closeVideoEditor();openPhotoEditor(index);
}
$("photoSwitchVideo").addEventListener("click",()=>switchToQueuedEditor("video"));
$("videoSwitchPhoto").addEventListener("click",()=>switchToQueuedEditor("image"));
ve("EditorSave").addEventListener("click",exportEditedVideo);
["EditorClose","EditorCancel"].forEach(id=>ve(id).addEventListener("click",closeVideoEditor));
window.addEventListener("resize",()=>{if(ve("Editor").classList.contains("show"))resizeVideoOverlay();});

async function uploadChatMedia(file, messageText) {
  const c = currentChat();
  if (!c || !canWrite(c)) return false;
  const check = await validateMediaFile(file, false);
  if (check) { toast(check); return false; }
  const path = c.id + "/" + me.id + "/" + crypto.randomUUID() + "__" + safeMediaFilename(file.name);
  toast("Загружаю файл…");
  let up;
  try {
    up = await sb.storage.from("chat-media").upload(path, file, { contentType: file.type, upsert: false });
  } catch (error) {
    toast("Ошибка загрузки фото: " + (error.message || "проверьте соединение"));
    return false;
  }
  if (up.error) { toast("Не удалось загрузить: " + up.error.message); return false; }
  const row = { chat_id: c.id, text: messageText || null, media_path: path, media_type: file._videoNote ? "video_note" : file.type.startsWith("video/") ? "video" : "image", media_mime: file.type, media_size: file.size };
  if (replyTo) row.reply_to = replyTo.id;
  const { data, error } = await sb.from("messages").insert(row).select().single();
  if (error) {
    await sb.storage.from("chat-media").remove([path]);
    toast("Не удалось отправить: " + error.message); return false;
  }
  addMessage(data, true);
  return true;
}



// ---------- Круглые видеосообщения ----------
let videoNoteStream = null, videoNoteRecorder = null, videoNoteChunks = [], videoNoteBlob = null, videoNoteTimer = null, videoNoteDiscard = false, videoNoteAutoSend = false;
function stopVideoNoteCamera() {
  clearTimeout(videoNoteTimer); videoNoteTimer = null;
  if (videoNoteRecorder && videoNoteRecorder.state !== "inactive") { try { videoNoteRecorder.stop(); } catch (e) {} }
  videoNoteRecorder = null;
  if (videoNoteStream) videoNoteStream.getTracks().forEach(track => track.stop());
  videoNoteStream = null;
  const preview = $("videoNotePreview"); if (preview) { preview.pause(); preview.srcObject = null; }
}
function closeVideoNoteRecorder() {
  videoNoteAutoSend=false; videoNoteDiscard = true; stopVideoNoteCamera(); videoNoteBlob = null; videoNoteChunks = [];
  $("videoNoteModal").hidden = true;
  $("videoNoteStart").hidden = false; $("videoNoteStart").disabled=false; $("videoNoteStart").textContent="● Записать"; $("videoNoteSend").hidden = true;
  $("videoNoteStatus").textContent = "Камера выключена";
}
async function openVideoNoteRecorder() {
  const chat = currentChat();
  if (!chat || !canWrite(chat)) { toast("В этом чате нельзя отправлять сообщения"); return; }
  videoNoteDiscard = false; videoNoteBlob = null; videoNoteChunks = [];
  $("videoNoteModal").hidden = false;
  $("videoNoteStatus").textContent = "Подключаем камеру…";
  try {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error("Запись видео не поддерживается этим браузером");
    videoNoteStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 720 } }, audio: true });
    const preview = $("videoNotePreview"); preview.srcObject = videoNoteStream; await preview.play().catch(() => {});
    $("videoNoteStatus").textContent = "Камера готова. Максимум 60 секунд.";
  } catch (e) {
    stopVideoNoteCamera(); $("videoNoteStatus").textContent = e.message || "Нет доступа к камере";
    $("videoNoteStart").hidden = true;
  }
}
$("videoNoteStart").addEventListener("click", () => {
  if (videoNoteRecorder && videoNoteRecorder.state === "recording") { const recorder=videoNoteRecorder; clearTimeout(videoNoteTimer); $("videoNoteStart").disabled=true; $("videoNoteStart").textContent="● Записать ещё"; $("videoNoteStart").hidden=false; $("videoNoteSend").hidden=true; $("videoNoteStatus").textContent="Обрабатываем кружок…"; recorder.stop(); return; }
  if (!videoNoteStream) return;
  const types = ["video/webm;codecs=vp8,opus","video/webm","video/mp4"];
  const mime = types.find(x => MediaRecorder.isTypeSupported(x));
  try { videoNoteRecorder = mime ? new MediaRecorder(videoNoteStream,{mimeType:mime}) : new MediaRecorder(videoNoteStream); }
  catch(e) { $("videoNoteStatus").textContent = "Не удалось начать запись"; return; }
  videoNoteChunks = [];
  videoNoteRecorder.addEventListener("dataavailable", e => { if(e.data?.size) videoNoteChunks.push(e.data); });
  videoNoteRecorder.addEventListener("stop", () => {
    if (videoNoteDiscard) return;
    const blob = new Blob(videoNoteChunks,{type:videoNoteRecorder?.mimeType || mime || "video/webm"});
    if(blob.size){videoNoteBlob=blob;$("videoNoteStatus").textContent="Запись готова · "+Math.max(1,Math.round(blob.size/1024))+" КБ";$("videoNoteSend").hidden=false;$("videoNoteStart").disabled=false;$("videoNoteStart").textContent="↻ Записать ещё";$("videoNoteStart").hidden=false;} if(videoNoteAutoSend&&blob.size){videoNoteAutoSend=false;const f=new File([blob],"video-note-"+Date.now()+"."+(blob.type.includes("mp4")?"mp4":"webm"),{type:blob.type||"video/webm"});f._videoNote=true;uploadChatMedia(f).then(ok=>{if(ok)closeVideoNoteRecorder();});}
    if(videoNoteStream)videoNoteStream.getTracks().forEach(t=>t.stop());
    videoNoteStream=null;$("videoNotePreview").srcObject=null;
  },{once:true});
  videoNoteRecorder.start(250); $("videoNoteStart").hidden=false; $("videoNoteStart").disabled=false; $("videoNoteSend").hidden=true; $("videoNoteStart").textContent="■ Завершить";
  $("videoNoteStatus").textContent="● Идёт запись… 0:00";
  const started=Date.now();
  const tick=()=>{if(!videoNoteRecorder||videoNoteRecorder.state==="inactive")return;const sec=Math.floor((Date.now()-started)/1000);$("videoNoteStatus").textContent="● Идёт запись… "+Math.floor(sec/60)+":"+String(sec%60).padStart(2,"0");if(sec>=60){videoNoteRecorder.stop();videoNoteRecorder=null;return;}videoNoteTimer=setTimeout(tick,500);};tick();
});
$("videoNoteSend").addEventListener("click",async()=>{
  if(!videoNoteBlob)return;
  const blob=videoNoteBlob, ext=blob.type.includes("mp4")?"mp4":"webm";
  const file=new File([blob],"video-note-"+Date.now()+"."+ext,{type:blob.type||"video/webm"});
  file._videoNote=true;
  $("videoNoteSend").disabled=true;
  try { const ok=await uploadChatMedia(file); if(ok)closeVideoNoteRecorder(); }
  finally {$("videoNoteSend").disabled=false;}
});
$("videoNoteCancel").addEventListener("click",closeVideoNoteRecorder);
$("videoNoteClose").addEventListener("click",closeVideoNoteRecorder);
$("videoNoteModal").addEventListener("click",e=>{if(e.target===$("videoNoteModal"))closeVideoNoteRecorder();});

let videoHoldTimer=null,videoHoldPointer=null,videoHoldActive=false,videoHoldReleased=false,videoHoldRecorder=null;
$("videoNoteBtn").addEventListener("pointerdown",e=>{if(e.button!==undefined&&e.button!==0)return;e.preventDefault();videoHoldPointer=e.pointerId;videoHoldActive=false;videoHoldReleased=false;videoHoldTimer=setTimeout(async()=>{videoHoldActive=true;await openVideoNoteRecorder();if(videoNoteStream){$("videoNoteStart").click();videoHoldRecorder=videoNoteRecorder;if(videoHoldReleased&&videoHoldRecorder&&videoHoldRecorder.state==="recording"){videoNoteAutoSend=true;videoHoldRecorder.stop();}}},260);});
$("videoNoteBtn").addEventListener("pointerup",e=>{if(videoHoldPointer!==e.pointerId)return;videoHoldPointer=null;clearTimeout(videoHoldTimer);if(videoHoldActive){videoHoldReleased=true;if(videoHoldRecorder&&videoHoldRecorder.state==="recording"){videoNoteAutoSend=true;videoHoldRecorder.stop();}}else openVideoNoteRecorder();});
$("videoNoteBtn").addEventListener("pointercancel",()=>{clearTimeout(videoHoldTimer);videoHoldPointer=null;if(videoHoldActive)closeVideoNoteRecorder();});
const STICKER_PACKS = ["😂","🥹","😍","😘","😎","🤩","😭","😡","🤔","🥳","🤗","😴","🤯","🙃","😇","🥰","😱","🤝","👏","🙌","🙏","💪","❤️","💔","🔥","✨","🎉","💯","🐱","🐼","🐸","🦊","🐻","🐵","🐧","🦄","🌈","🍓","🍕","☕","🌸","⭐","💖","💫","👀","💀","👻","🤖"];
const gsPanel = $("gifStickerPanel"), stickerGrid = $("stickerGrid"), gifLinkPane = $("gifLinkPane");
function closeGifStickerPanel(){gsPanel.hidden=true;}
function sendSpecialMessage(value){
 const c=currentChat(); if(!c||!canWrite(c))return;
 sb.from("messages").insert({chat_id:c.id,text:value}).select().single().then(({data,error})=>{
  if(error){toast("Не удалось отправить: "+error.message);return;}
  addMessage(data,true);closeGifStickerPanel();
 }).catch(error=>toast("Не удалось отправить: "+(error.message||error)));
}
if(stickerGrid){
 STICKER_PACKS.forEach((sticker)=>{
  const b=el("button","sticker-choice",sticker);b.type="button";b.setAttribute("aria-label","Отправить стикер "+sticker);
  b.addEventListener("click",()=>sendSpecialMessage("sticker|"+sticker));stickerGrid.append(b);
 });
}
if(gsPanel){
 $("gifStickerBtn").addEventListener("click",()=>{gsPanel.hidden=!gsPanel.hidden;});
 $("gifStickerClose").addEventListener("click",closeGifStickerPanel);
 gsPanel.querySelectorAll("[data-gs-tab]").forEach(b=>b.addEventListener("click",()=>{
  gsPanel.querySelectorAll("[data-gs-tab]").forEach(x=>x.classList.toggle("active",x===b));
  const stickers=b.dataset.gsTab==="stickers";stickerGrid.hidden=!stickers;gifLinkPane.hidden=stickers;
 }));
 $("gifSendBtn").addEventListener("click",()=>{
  const raw=$("gifUrlInput").value.trim();let url;
  try{url=new URL(raw);}catch(e){toast("Вставь корректную ссылку на GIF");return;}
  const host=url.hostname.toLowerCase();
  const allowed=["media.tenor.com","c.tenor.com","media.giphy.com","i.giphy.com","giphy.com"];
  if(url.protocol!=="https:"||!allowed.some(h=>host===h||host.endsWith("."+h))||!(/\\.gif(?:$|[?#])/i.test(url.pathname+url.search))){
   toast("Нужна прямая HTTPS-ссылка на GIF из Tenor или GIPHY");return;
  }
  sendSpecialMessage("gif|"+url.href);$("gifUrlInput").value="";
 });
}
document.addEventListener("click",e=>{if(!gsPanel.hidden&&!gsPanel.contains(e.target)&&!e.target.closest("#gifStickerBtn"))closeGifStickerPanel();});

const attachMenu=$("attachMenu"),attachBtn=$("attachBtn");
function closeAttachMenu(){if(attachMenu)attachMenu.hidden=true;}
if(attachBtn&&attachMenu){
 attachBtn.addEventListener("click",e=>{e.stopPropagation();attachMenu.hidden=!attachMenu.hidden;});
 attachMenu.addEventListener("click",e=>{const b=e.target.closest("[data-attach-action]");if(!b)return;const action=b.dataset.attachAction;closeAttachMenu();if(action==="gallery")$("chatMediaFile").click();if(action==="files")$("chatDocumentFile").click();if(action==="poll")openPollComposer();if(action==="video-note")openVideoNoteRecorder();});
 document.addEventListener("click",e=>{if(!e.target.closest(".attach-menu-wrap"))closeAttachMenu();});
}
function addPollOptionField(editor,value=""){
 const count=editor.querySelectorAll(".poll-option-input").length;
 if(count>=11){toast("Максимум 11 вариантов");return;}
 const row=el("div","poll-option-row");
 const input=el("input","poll-option-input");input.maxLength=90;input.placeholder="Вариант "+(count+1);input.value=value;
 const remove=el("button","poll-option-remove","×");remove.type="button";remove.setAttribute("aria-label","Удалить вариант");
 remove.addEventListener("click",()=>{if(editor.querySelectorAll(".poll-option-input").length<=2)return;row.remove();refreshPollOptionRows(editor);});
 row.append(input,remove);editor.append(row);refreshPollOptionRows(editor);input.focus();
}
function refreshPollOptionRows(editor){
 const rows=[...editor.querySelectorAll(".poll-option-row")];
 rows.forEach((row,index)=>{
  const input=row.querySelector(".poll-option-input");if(input)input.placeholder="Вариант "+(index+1);
  const remove=row.querySelector(".poll-option-remove");if(remove)remove.hidden=rows.length<=2;
 });
}
function makePollToggle(title,description,checked){
 const label=el("label","poll-toggle-row");
 const copy=el("span","poll-toggle-copy");copy.append(el("strong","",title),el("small","",description));
 const input=el("input","poll-toggle-input");input.type="checkbox";input.checked=checked;
 const track=el("span","poll-toggle-track");track.append(el("i",""));
 label.append(copy,input,track);return {label,input};
}
function openPollComposer(){
 const c=currentChat();if(!c||!canWrite(c)){toast("В этом чате нельзя отправлять сообщения");return;}
 const root=ensurePollScreenRoot();root.replaceChildren();root.dataset.page="create";
 const page=el("section","poll-page poll-create-page");
 page.append(pollPageHeader("Новый опрос",closePollScreen));
 const body=el("main","poll-create-body");
 body.append(el("div","poll-page-section-title","Вопрос"));
 const question=el("input","poll-question-input");question.maxLength=180;question.placeholder="Введите опрос";body.append(question);
 body.append(el("div","poll-page-section-title poll-options-title","Варианты ответов"));
 const editor=el("div","poll-options-editor");editor.id="pollOptionsEditor";
 addPollOptionField(editor);addPollOptionField(editor);body.append(editor);
 const add=el("button","poll-page-add-option","＋  Добавить вариант");add.type="button";
 add.addEventListener("click",()=>addPollOptionField(editor));body.append(add);
 body.append(el("div","poll-page-section-title poll-settings-title","Настройки опроса"));
 const showVoters=makePollToggle("Показывать участников","Участники увидят, кто за какой вариант проголосовал. Автор видит список всегда.",true);
 const multiple=makePollToggle("Несколько вариантов ответа","Разрешить выбрать больше одного варианта.",false);
 const revote=makePollToggle("Можно переголосовать","После выбора можно изменить или сбросить свой голос.",true);
 body.append(showVoters.label,multiple.label,revote.label);
 const footer=el("footer","poll-create-footer");
 const create=el("button","poll-create-submit","Создать опрос");create.type="button";
 create.addEventListener("click",async()=>{
  const text=question.value.trim();
  const options=[...editor.querySelectorAll(".poll-option-input")].map(x=>x.value.trim()).filter(Boolean);
  if(!text){toast("Введите вопрос опроса");question.focus();return;}
  if(options.length<2){toast("Добавьте минимум два варианта");return;}
  if(options.length>11){toast("Максимум 11 вариантов");return;}
  const show=showVoters.input.checked;
  const payload={v:1,question:text,options,multiple:multiple.input.checked,anonymous:!show,showVoters:show,allowRevote:revote.input.checked};
  const row={chat_id:c.id,text:"poll|"+JSON.stringify(payload)};if(replyTo)row.reply_to=replyTo.id;
  create.disabled=true;create.textContent="Создаём…";
  try{
   const {data,error}=await sb.from("messages").insert(row).select().single();
   if(error)throw error;
   addMessage(data,true);closePollScreen();
  }catch(error){toast("Не удалось создать опрос: "+(error.message||"ошибка"));}
  finally{create.disabled=false;create.textContent="Создать опрос";}
 });
 footer.append(create);body.append(footer);page.append(body);root.append(page);
 question.focus();
}

async function uploadChatDocument(file){
 const c=currentChat();if(!c||!canWrite(c))return;
 if(file.size>25*1024*1024){toast("Файл слишком большой. Максимум 25 МБ");return;}
 const path=c.id+"/"+me.id+"/"+crypto.randomUUID()+"__"+safeMediaFilename(file.name);
 toast("Загружаю файл…");
 let up;
 try{up=await sb.storage.from("chat-media").upload(path,file,{contentType:file.type||"application/octet-stream",upsert:false});}
 catch(error){toast("Ошибка загрузки файла: "+(error.message||"проверьте соединение"));return;}
 if(up.error){toast("Не удалось загрузить файл: "+up.error.message);return;}
 const row={chat_id:c.id,text:null,media_path:path,media_type:"file",media_mime:file.type||"application/octet-stream",media_size:file.size};if(replyTo)row.reply_to=replyTo.id;
 let inserted;
 try{inserted=await sb.from("messages").insert(row).select().single();}
 catch(error){await sb.storage.from("chat-media").remove([path]);toast("Не удалось отправить файл: "+(error.message||error));return;}
 const {data,error}=inserted;
 if(error){await sb.storage.from("chat-media").remove([path]);toast("Не удалось отправить файл: "+error.message);return;}addMessage(data,true);
}
$("chatDocumentFile").addEventListener("change",async()=>{
 const files=[...($("chatDocumentFile").files||[])];$("chatDocumentFile").value="";
 if(!files.length)return;
 for(const file of files)await uploadChatDocument(file);
});

async function sendMessage() {
  const c = currentChat();
  const text = input.value.trim();
  const files=pendingChatFiles.map(item=>item.file);
  if(!c||(!text&&!files.length&&!pendingChatFile)||!canWrite(c))return;
  if(files.length&&!editing){
    $("sendBtn").disabled = true;
    try {
      let first=true;
      while(pendingChatFiles.length){
        const item=pendingChatFiles[0],sent=await uploadChatMedia(item.file,first?text:"");
        if(!sent){toast("Остальные файлы остались в очереди — можно повторить отправку");return;}
        first=false;URL.revokeObjectURL(item.previewUrl);pendingChatFiles.shift();pendingChatFile=pendingChatFiles[0]?.file||null;updateQueuedVideoFormat();renderPendingChatFiles();
      }
      clearPendingChatFile();
      input.value = ""; if(richInput) richInput.innerHTML=""; autoGrow(); cancelCompose();
      $("emojiPanel").classList.remove("show");
      (richInput || input).focus(); unreadFrom = 0;
    } finally {
      $("sendBtn").disabled = false;
    }
    return;
  }
  if (editing) {
    const m = editing;
    cancelCompose(); input.value = ""; if(richInput) richInput.innerHTML=""; autoGrow();
    if (text === m.text) return;
    const edited = new Date().toISOString();
    const { error } = await sb.from("messages").update({ text: text, edited_at: edited }).eq("id", m.id);
    if (error) { toast("Не удалось изменить: " + error.message); return; }
    m.text = text; m.edited_at = edited;
    renderMessages(); renderChatList();
    return;
  }
  const row = { chat_id: c.id, text: text };
  if (replyTo) row.reply_to = replyTo.id;
  input.value = ""; if(richInput) richInput.innerHTML=""; autoGrow(); cancelCompose();
  $("emojiPanel").classList.remove("show");
  (richInput || input).focus();
  unreadFrom = 0;
  const { data, error } = await sb.from("messages").insert(row).select().single();
  if (error) {
    input.value = text; if(richInput) richInput.innerHTML=markdownToEditorHtml(text); autoGrow();
    toast(error.code === "42501" && c.type === "private" ? "Не удалось отправить: пользователь ограничил круг собеседников" : "Не отправилось: " + error.message);
    return;
  }
  addMessage(data, true);
}
$("sendBtn").addEventListener("click", sendMessage);
$("chatMediaFile").addEventListener("change", async () => {
  const files=[...($("chatMediaFile").files||[])];if(!files.length)return;
  for(const file of files){const check=await validateMediaFile(file,false);if(check){toast(check);$("chatMediaFile").value="";return;}}
  showPendingChatFiles(files);$("chatMediaFile").value="";
  renderPhotoEditorThumbnails();renderVideoEditorThumbnails();
});
input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.isComposing) {
    const chatEnterSend = getChatPrefs(currentId || "").enterSend;
    const send = chatEnterSend === undefined ? (prefs.enterSend ? !e.shiftKey : (e.ctrlKey || e.metaKey)) : (chatEnterSend ? !e.shiftKey : (e.ctrlKey || e.metaKey));
    if (send) { e.preventDefault(); sendMessage(); }
  } else if (e.key === "Escape") cancelCompose();
  else if (e.key === "ArrowUp" && !input.value) {
    const c = currentChat();
    const mine = c && [...c.messages].reverse().find((m) => m.sender_id === me.id && m.text);
    if (mine) { e.preventDefault(); startEdit(mine); }
  }
});
input.addEventListener("input", () => { autoGrow(); sendTyping(); });

function editorNodeToMarkdown(node){
 if(node.nodeType===Node.TEXT_NODE)return node.nodeValue||"";
 if(node.nodeType!==Node.ELEMENT_NODE)return "";
 const tag=node.tagName.toLowerCase(),body=Array.from(node.childNodes).map(editorNodeToMarkdown).join("");
 if(tag==="br")return "\n";
 if(["b","strong"].includes(tag))return "**"+body+"**";
 if(["i","em"].includes(tag))return "*"+body+"*";
 if(tag==="u")return "__"+body+"__";
 if(["s","strike","del"].includes(tag))return "~~"+body+"~~";
 if(tag==="a")return "["+body+"]("+(node.getAttribute("href")||"")+")";
 if(["div","p"].includes(tag))return body+"\n";
 return body;
}
function markdownToEditorHtml(value){const esc=String(value||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");return esc.replace(/\*\*(.+?)\*\*/gs,"<strong>$1</strong>").replace(/\*(.+?)\*/gs,"<em>$1</em>").replace(/__(.+?)__/gs,"<u>$1</u>").replace(/~~(.+?)~~/gs,"<s>$1</s>").replace(/\n/g,"<br>");}
function syncRichEditor(){if(!richInput)return;input.value=Array.from(richInput.childNodes).map(editorNodeToMarkdown).join("").replace(/\n$/,"").slice(0,4000);autoGrow();sendTyping();}
if(richInput){
 richInput.addEventListener("input",syncRichEditor);
 richInput.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing){const local=getChatPrefs(currentId||"").enterSend;const send=local===undefined?(prefs.enterSend?!e.shiftKey:(e.ctrlKey||e.metaKey)):(local?!e.shiftKey:(e.ctrlKey||e.metaKey));if(send){e.preventDefault();sendMessage();}}else if(e.key==="Escape")cancelCompose();else if(e.key==="ArrowUp"&&!input.value){const c=currentChat(),mine=c&&[...c.messages].reverse().find(m=>m.sender_id===me.id&&m.text);if(mine){e.preventDefault();startEdit(mine);}}});
 richInput.addEventListener("paste",e=>{e.preventDefault();document.execCommand("insertText",false,(e.clipboardData||window.clipboardData).getData("text/plain"));});
}
let composerFormatMenu=null;
function closeComposerFormatMenu(){if(composerFormatMenu){composerFormatMenu.remove();composerFormatMenu=null;}}
function selectedEditorText(){const sel=window.getSelection();return sel&&sel.rangeCount&&richInput.contains(sel.anchorNode)&&richInput.contains(sel.focusNode)?sel.toString():"";}
function showComposerFormatMenu(){
 closeComposerFormatMenu();const sel=window.getSelection();if(!selectedEditorText()||!sel.rangeCount)return;
 const rect=sel.getRangeAt(0).getBoundingClientRect(),menu=el("div","selection-format-menu");
 const cut=el("button","","Вырезать"),copy=el("button","","Скопировать"),fmt=el("button","","Форматирование ▾");[cut,copy,fmt].forEach(b=>b.type="button");
 cut.onclick=()=>{document.execCommand("cut");syncRichEditor();closeComposerFormatMenu();};
 copy.onclick=()=>{document.execCommand("copy");toast("Текст скопирован");closeComposerFormatMenu();};
 const sub=el("div","selection-format-submenu");sub.hidden=true;
 fmt.onclick=()=>{sub.hidden=!sub.hidden;menu.classList.toggle("format-open",!sub.hidden);};
 const choices=[["Жирный","bold"],["Курсив","italic"],["Моноширинный","formatCode"],["Подчёркнутый","underline"],["Зачёркнутый","strikeThrough"],["Ссылка","createLink"],["Обычный","removeFormat"]];
 choices.forEach(([label,cmd])=>{const b=el("button","",label);b.type="button";b.onclick=()=>{richInput.focus();if(cmd==="formatCode"){document.execCommand("formatBlock",false,"pre");}else if(cmd==="createLink"){const url=prompt("Введите ссылку https://");if(url&&/^https?:\/\//i.test(url))document.execCommand(cmd,false,url);}else document.execCommand(cmd,false,null);syncRichEditor();closeComposerFormatMenu();};sub.append(b);});
 menu.append(cut,copy,fmt,sub);document.body.append(menu);composerFormatMenu=menu;menu.style.left=Math.max(8,Math.min(rect.left,innerWidth-menu.offsetWidth-8))+"px";menu.style.top=Math.max(8,Math.min(rect.bottom+6,innerHeight-menu.offsetHeight-8))+"px";
}
richInput?.addEventListener("mouseup",()=>setTimeout(showComposerFormatMenu,0));
richInput?.addEventListener("keyup",e=>{if(["Shift","ArrowLeft","ArrowRight","Home","End"].includes(e.key))setTimeout(showComposerFormatMenu,0);});
document.addEventListener("mousedown",e=>{if(composerFormatMenu&&!composerFormatMenu.contains(e.target)&&e.target!==richInput)closeComposerFormatMenu();});
// ---------- Голосовые сообщения ----------
const VOICE_MIMES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
let recording = null;
let recordingStopTimer = null;
let activeAudio = null;
let activeAudioButton = null;
let pendingPostVoice = null;

function pickVoiceMime() {
  if (!window.MediaRecorder || typeof MediaRecorder.isTypeSupported !== "function") return "";
  return VOICE_MIMES.find((mime) => MediaRecorder.isTypeSupported(mime)) || "";
}

// Плеер одного голосового: ссылка на файл запрашивается при первом нажатии
function voicePlayer(path, ms) {
  const wrap = el("div", "voice");
  const btn = el("button", "voice-play", "▶");
  btn.type = "button"; btn.title = "Прослушать";
  const bar = el("button", "voice-bar", "");
  bar.type = "button"; bar.title = "Перемотать";
  const fill = el("span", "voice-fill");
  bar.append(fill);
  const time = el("span", "voice-time", fmtMs(ms || 0));
  const speed = el("button", "voice-speed", "1×");
  speed.type = "button"; speed.title = "Скорость воспроизведения";
  wrap.append(btn, bar, time, speed);
  let audio = null, rate = 1;
  const duration = Math.max(0, Number(ms) || 0);
  function updateProgress() {
    if (!audio) return;
    const total = audio.duration && isFinite(audio.duration) ? audio.duration : duration / 1000;
    fill.style.width = (total > 0 ? Math.min(100, audio.currentTime / total * 100) : 0) + "%";
    time.textContent = fmtMs(Math.round((audio.currentTime || 0) * 1000));
  }
  async function loadAudio() {
    if (audio) return true;
    btn.disabled = true;
    const { data, error } = await sb.storage.from("voice").createSignedUrl(path, 3600);
    btn.disabled = false;
    if (error || !data) { toast("Не удалось открыть голосовое: " + (error ? error.message : "нет ссылки")); return false; }
    audio = new Audio(data.signedUrl);
    audio.preload = "metadata";
    audio.addEventListener("timeupdate", updateProgress);
    audio.addEventListener("ended", () => {
      btn.textContent = "▶"; fill.style.width = "0%"; time.textContent = fmtMs(duration);
      if (activeAudio === audio) activeAudio = null;
      if (activeAudioButton === btn) activeAudioButton = null;
    });
    audio.addEventListener("error", () => { toast("Не получилось проиграть запись"); btn.textContent = "▶"; });
    return true;
  }
  btn.addEventListener("click", async () => {
    if (!await loadAudio()) return;
    if (audio.paused) {
      if (activeAudio && activeAudio !== audio) {
        activeAudio.pause();
        if (activeAudioButton) activeAudioButton.textContent = "▶";
      }
      try { await audio.play(); } catch (err) { toast("Браузер не дал включить звук"); return; }
      activeAudio = audio; activeAudioButton = btn; btn.textContent = "⏸";
    } else {
      audio.pause(); btn.textContent = "▶";
      if (activeAudio === audio) activeAudio = null;
      if (activeAudioButton === btn) activeAudioButton = null;
    }
  });
  bar.addEventListener("click", async e => {
    if (!await loadAudio()) return;
    const rect = bar.getBoundingClientRect();
    if (rect.width && audio.duration && isFinite(audio.duration)) {
      audio.currentTime = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * audio.duration;
      updateProgress();
    }
  });
  speed.addEventListener("click", () => {
    rate = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    speed.textContent = rate + "×";
    if (audio) audio.playbackRate = rate;
  });
  return wrap;
}

function updateRecTime() {
  if (!recording) return;
  $("recTime").textContent = fmtMs(Date.now() - recording.startedAt);
}

async function startRecording(context) {
  if (recording) return;
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function" || !window.MediaRecorder) {
    toast("Этот браузер не умеет записывать звук");
    return;
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    toast("Браузер не дал доступ к микрофону: " + (err.message || err));
    return;
  }
  const mime = pickVoiceMime();
  let recorder;
  try {
    recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
  } catch (err) {
    stream.getTracks().forEach((track) => track.stop());
    toast("Не удалось начать запись");
    return;
  }
  recording = {
    recorder: recorder, stream: stream, chunks: [], startedAt: Date.now(),
    context: context, mime: recorder.mimeType || mime || "audio/webm", timer: null,
  };
  // Keep the recording session in the listener closure. stopRecording() clears
  // the global recording flag before MediaRecorder emits its final dataavailable
  // event; checking that global here used to discard the final audio chunk.
  const recordingSession = recording;
  recorder.addEventListener("dataavailable", (event) => {
    if (event.data && event.data.size > 0) recordingSession.chunks.push(event.data);
  });
  recorder.start(250);
  $("recBar").classList.add("show");
  $("micBtn").classList.add("recording");
  $("postMic").classList.add("recording");
  $("recTime").textContent = "0:00";
  recording.timer = setInterval(updateRecTime, 250);
  recordingStopTimer = setTimeout(() => { if (recording) stopRecording(true); }, 180000);
}

let pendingVoicePreview=null;
async function stopRecording(send) {
  if (!recording) return;
  const current = recording;
  recording = null;
  clearInterval(current.timer);
  clearTimeout(recordingStopTimer);
  $("recBar").classList.remove("show");
  $("micBtn").classList.remove("recording");
  $("postMic").classList.remove("recording");
  const ms = Date.now() - current.startedAt;
  const stopped = new Promise((resolve) => current.recorder.addEventListener("stop", resolve, { once: true }));
  try { current.recorder.stop(); } catch (err) { /* уже остановлен */ }
  await Promise.race([stopped, new Promise((resolve) => setTimeout(resolve, 2000))]);
  current.stream.getTracks().forEach((track) => track.stop());
  if (!send && send !== "preview") return;
  if (ms < 350) { toast("Слишком короткая запись"); return; }
  const blob = new Blob(current.chunks, { type: current.mime });
  if (send === "preview" && current.context === "chat") { pendingVoicePreview={blob,ms}; const a=$("voicePreviewAudio"); a.src=URL.createObjectURL(blob); a.hidden=false; $("voicePreviewStatus").textContent="Запись готова"; $("voicePreviewStart").hidden=true; $("voicePreviewStop").hidden=true; $("voicePreviewSend").hidden=false; a.play().catch(()=>{}); return; }
  if (current.context === "post") {
    pendingPostVoice = { blob: blob, ms: ms };
    const name = $("postMediaName");
    if (name) name.textContent = (name.textContent ? name.textContent + " · " : "") + "Голосовая запись готова";
    toast("Голосовая запись добавлена к публикации. Нажмите «Опубликовать».");
    return;
  }
  await sendVoiceBlob(blob, ms, current.context);
}

async function sendVoiceBlob(blob, ms, context) {
  const type = blob.type || "audio/webm";
  const ext = type.indexOf("mp4") !== -1 ? "m4a" : type.indexOf("ogg") !== -1 ? "ogg" : "webm";
  const name = typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : String(Date.now()) + Math.random().toString(16).slice(2);
  const path = me.id + "/" + name + "." + ext;
  let upload;
  try {
    upload = await sb.storage.from("voice").upload(path, blob, { contentType: type, upsert: false });
  } catch (error) {
    toast("Не удалось загрузить запись: " + (error.message || error));
    return;
  }
  if (upload.error) { toast("Не удалось загрузить запись: " + upload.error.message); return; }

  if (context === "post") {
    try {
      const { data: status, error: statusError } = await sb.rpc("get_app_status");
      if (statusError) throw statusError;
      window.appStatus = status || window.appStatus;
      updateFeedComposer();
      if (!window.appStatus.can_post) throw new Error("Публикация сейчас запрещена для этого аккаунта.");
      const { error } = await sb.from("posts").insert({ voice_path: path, voice_ms: ms });
      if (error) throw error;
      await loadFeed();
    } catch (error) {
      await sb.storage.from("voice").remove([path]);
      toast("Голосовой пост не опубликован: " + (error.message || error));
    }
    return;
  }

  const c = currentChat();
  if (!c) return;
  const row = { chat_id: c.id, voice_path: path, voice_ms: ms };
  if (replyTo) row.reply_to = replyTo.id;
  cancelCompose();
  const { data, error } = await sb.from("messages").insert(row).select().single();
  if (error) { toast("Не отправилось: " + error.message); return; }
  addMessage(data, true);
}

let micHoldTimer=null,micPointer=null,micHoldActive=false,micStarted=false,micHoldReleased=false;
function resetVoicePreview(){const a=$("voicePreviewAudio");a.pause();if(a.src.startsWith("blob:"))URL.revokeObjectURL(a.src);a.removeAttribute("src");a.hidden=true;pendingVoicePreview=null;$("voicePreviewStatus").textContent="Нажмите «Записать», чтобы начать";$("voicePreviewStart").hidden=false;$("voicePreviewStop").hidden=true;$("voicePreviewSend").hidden=true;$("voicePreviewModal").hidden=true;}
$("micBtn").addEventListener("pointerdown",e=>{if(e.button!==undefined&&e.button!==0)return;e.preventDefault();micPointer=e.pointerId;micHoldActive=false;micStarted=false;micHoldReleased=false;micHoldTimer=setTimeout(async()=>{micHoldActive=true;await startRecording("chat");micStarted=!!recording;if(micHoldReleased&&recording)await stopRecording(true);},220);});
$("micBtn").addEventListener("pointerup",async e=>{if(micPointer!==e.pointerId)return;micPointer=null;clearTimeout(micHoldTimer);if(micHoldActive){micHoldReleased=true;if(micStarted&&recording)await stopRecording(true);}else{resetVoicePreview();$("voicePreviewModal").hidden=false;}});
$("micBtn").addEventListener("pointercancel",async()=>{clearTimeout(micHoldTimer);micPointer=null;if(recording)await stopRecording(false);});
$("voicePreviewStart").addEventListener("click",async()=>{resetVoicePreview();$("voicePreviewModal").hidden=false;$("voicePreviewStart").hidden=true;$("voicePreviewStop").hidden=false;$("voicePreviewStatus").textContent="Идёт запись…";await startRecording("chat");if(!recording){$("voicePreviewStart").hidden=false;$("voicePreviewStop").hidden=true;}});
$("voicePreviewStop").addEventListener("click",async()=>{if(recording)await stopRecording("preview");});
$("voicePreviewCancel").addEventListener("click",async()=>{if(recording)await stopRecording(false);resetVoicePreview();});
$("voicePreviewSend").addEventListener("click",async()=>{if(!pendingVoicePreview)return;const p=pendingVoicePreview;resetVoicePreview();await sendVoiceBlob(p.blob,p.ms,"chat");});
$("postMic").addEventListener("click", () => { if (recording) stopRecording(true); else startRecording("post"); });
$("recCancel").addEventListener("click", () => stopRecording(false));
$("recSend").addEventListener("click", () => stopRecording(true));

// ---------- Новые сообщения ----------
function addMessage(m, own) {
  const c = chats.find((x) => x.id === m.chat_id);
  if (!c) { scheduleReload(); return; }
  if (c.messages.some((x) => x.id === m.id)) return;
  const wasBottom = isAtBottom();
  c.messages.push(m);
  c.messages.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  if (typingState[c.id] && typingState[c.id].user === m.sender_id) delete typingState[c.id];
  if (!own && m.sender_id !== me.id) c.unread = (c.unread || 0) + 1;
  sortChats();
  if (c.id === currentId) { renderMessages({ scroll: own || wasBottom ? "bottom" : undefined }); markRead(); renderHeader(); }
  renderChatList(); updateTitle();
  if (!own && m.sender_id !== me.id) notifyIncoming(c, m);
}
function removeMessage(id) {
  chats.forEach((c) => { c.messages = c.messages.filter((m) => m.id !== id); });
  renderMessages(); renderChatList(); updateTitle();
}

let audioCtx = null;
function playSound() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    [880, 1320].forEach((f, i) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.frequency.value = f; o.type = "sine";
      const t = audioCtx.currentTime + i * 0.09;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.15, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.connect(g).connect(audioCtx.destination); o.start(t); o.stop(t + 0.18);
    });
  } catch (e) {}
}
async function notifyIncoming(c, m) {
  if (c.muted) return;
  const visible = !document.hidden && c.id === currentId;
  if (visible) return;
  if (prefs.sound) playSound();
  if (document.hidden && prefs.notifMsgs && "Notification" in window && Notification.permission === "granted") {
    const title = c.type === "private" ? nameOf(m.sender_id) : chatTitle(c);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) reg.showNotification(title, { body: m.text, icon: "icon.svg", tag: c.id, data: { chat: c.id } });
      else new Notification(title, { body: m.text, icon: "icon.svg", tag: c.id });
    } catch (e) {}
  }
}

// ---------- «печатает...» ----------
function syncTypingChannels() {
  const want = new Set(chats.filter((c) => c.type === "private").slice(0, 80).map((c) => c.id));
  Object.keys(typingChannels).forEach((id) => { if (!want.has(id)) { sb.removeChannel(typingChannels[id]); delete typingChannels[id]; } });
  want.forEach((id) => {
    if (typingChannels[id]) return;
    typingChannels[id] = sb.channel("typing:" + id, { config: { broadcast: { self: false } } })
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        if (!payload || payload.user === me.id) return;
        typingState[id] = { user: payload.user, until: Date.now() + 5000 };
        renderChatList(); renderHeader();
        setTimeout(() => { renderChatList(); renderHeader(); }, 5100);
      }).subscribe();
  });
}
function sendTyping() {
  const c = currentChat();
  if (!c || editing || !typingChannels[c.id] || Date.now() - lastTypingSent < 3000 || !input.value) return;
  lastTypingSent = Date.now();
  typingChannels[c.id].send({ type: "broadcast", event: "typing", payload: { user: me.id } });
}

// ---------- Действия с чатом ----------
async function setChatFlag(c, field, value) {
  const col = { pinned: "pinned", archived: "archived", muted: "muted" }[field];
  c[field] = value;
  sortChats(); renderAll();
  const { error } = await sb.from("chat_members").update({ [col]: value }).eq("chat_id", c.id).eq("user_id", me.id);
  if (error) { toast("Не получилось: " + error.message); scheduleReload(); return; }
  if (field === "archived") toast(value ? "Чат перемещён в архив" : "Чат возвращён из архива");
  if (field === "muted") toast(value ? "Уведомления выключены" : "Уведомления включены");
}
async function removeChatStorageFolder(bucket,prefix){
  const storage=sb.storage.from(bucket),files=[];
  async function walk(folder,depth){
    if(depth>5)throw new Error("Слишком глубокая структура файлов");
    const {data,error}=await storage.list(folder,{limit:1000});
    if(error)throw error;
    for(const item of data||[]){
      const path=folder?folder+"/"+item.name:item.name;
      if(item.id===null||item.metadata===null)await walk(path,depth+1);
      else files.push(path);
    }
  }
  await walk(prefix,0);
  for(let i=0;i<files.length;i+=100) {
    const {error}=await storage.remove(files.slice(i,i+100));
    if(error)throw error;
  }
}
async function deleteChatForEveryone(c){
  const label=c.type==="channel"?"канал":"группу";
  if(!confirm("Удалить "+label+" «"+chatTitle(c)+"» полностью для всех участников? Все сообщения и реакции будут удалены без возможности восстановления."))return;
  try{
    await removeChatStorageFolder("chat-media",c.id);
    await removeChatStorageFolder("avatars","chats/"+c.id);
    await removeChatStorageFolder("avatars",c.id);
  }catch(storageError){toast("Не удалось очистить файлы канала/группы: "+storageError.message);return;}
  const {error}=await sb.rpc("delete_chat_for_everyone",{p_chat_id:c.id});
  if(error){toast("Не удалось удалить "+label+": "+error.message);return;}
  const id=c.id;chats=chats.filter(x=>x.id!==id);if(currentId===id)closeChat();else renderAll();
  closeInfo();toast((label==="канал"?"Канал":"Группа")+" удалён(а) для всех");
}
async function leaveChat(c){
  const label=c.type==="channel"?"канал":"группу";
  const report=await mrAskLeaveReport(c,label);
  if(report===null)return;
  if(report){
    const {error:reportError}=await sb.rpc("report_chat",{p_chat_id:c.id,p_reason:report.reason,p_details:report.details||""});
    if(reportError){toast("Не удалось отправить жалобу: "+reportError.message);return;}
    toast("Жалоба отправлена");
  }
  const {error}=await sb.rpc("leave_chat",{p_chat_id:c.id});
  if(error){toast("Не удалось выйти: "+error.message);return;}
  chats=chats.filter(x=>x.id!==c.id);if(currentId===c.id)closeChat();else renderAll();
  closeInfo();toast("Вы вышли из "+label);
}
function mrAskLeaveReport(c,label){
 return new Promise(resolve=>{
  const overlay=el("div","mr-report-overlay"),panel=el("section","mr-report-panel");
  panel.append(el("h3","","Выйти из "+label+" «"+chatTitle(c)+"»?"),el("p","","Вы можете просто выйти или отправить жалобу перед выходом."));
  const footer=el("div","mr-report-footer");
  const cancel=el("button","link-btn","Отмена"),no=el("button","save-btn","Выйти"),yes=el("button","save-btn","Выйти и пожаловаться");
  cancel.type=no.type=yes.type="button";
  const finish=value=>{overlay.remove();resolve(value);};
  cancel.addEventListener("click",()=>finish(null));
  no.addEventListener("click",()=>finish(false));
  yes.addEventListener("click",()=>{
   panel.innerHTML="";
   panel.append(el("h3","","Пожаловаться на "+(c.type==="channel"?"канал":"группу")),el("p","","Выберите причину. После отправки вы выйдете из чата."));
   const reasons=[["spam","Спам"],["scam","Мошенничество"],["violence","Насилие или угрозы"],["adult","Неприемлемый контент"],["copyright","Нарушение авторских прав"],["other","Другое"]];
   const group=el("div","mr-report-reasons");let selected="";
   reasons.forEach(([value,text])=>{const b=el("button","tg-item",text);b.type="button";b.addEventListener("click",()=>{selected=value;group.querySelectorAll("button").forEach(x=>x.classList.toggle("active",x===b));send.disabled=false;});group.append(b);});
   const detail=el("textarea","");detail.placeholder="Комментарий (необязательно)";detail.maxLength=500;
   const actions=el("div","mr-report-footer"),back=el("button","link-btn","Назад"),send=el("button","save-btn","Отправить жалобу и выйти");
   back.type=send.type="button";send.disabled=true;
   back.addEventListener("click",()=>{panel.innerHTML="";panel.append(el("h3","","Выйти из "+label+" «"+chatTitle(c)+"»?"),el("p","","Вы можете просто выйти или отправить жалобу перед выходом."));const f=el("div","mr-report-footer"),n=el("button","save-btn","Выйти"),y=el("button","save-btn","Выйти и пожаловаться"),x=el("button","link-btn","Отмена");[n,y,x].forEach(b=>b.type="button");n.addEventListener("click",()=>finish(false));x.addEventListener("click",()=>finish(null));y.addEventListener("click",()=>{overlay.remove();mrAskLeaveReport(c,label).then(resolve);});f.append(x,n,y);panel.append(f);});
   send.addEventListener("click",()=>finish({reason:selected,details:detail.value.trim()}));
   actions.append(back,send);panel.append(group,detail,actions);
  });
  footer.append(cancel,no,yes);panel.append(footer);overlay.append(panel);
  overlay.addEventListener("click",event=>{if(event.target===overlay)finish(null);});
  document.body.append(overlay);
 });
}
async function clearChat(c, removeFromList) {
  if (isSystemChat(c) || c.type === "saved") { toast("Этот чат нельзя удалить или очистить"); return; }
  const text = removeFromList ? "Удалить чат «" + chatTitle(c) + "»? Он исчезнет только у вас и вернётся, если придёт новое сообщение."
    : "Очистить историю чата у себя?";
  if (!confirm(text)) return;
  const now = new Date().toISOString();
  const { error } = await sb.from("chat_members").update({ cleared_at: now, last_read_at: now, pinned: false, archived: false })
    .eq("chat_id", c.id).eq("user_id", me.id);
  if (error) { toast("Не получилось: " + error.message); return; }
  c.clearedAt = new Date(now).getTime(); c.lastRead = c.clearedAt; c.messages = []; c.pinned = false; c.archived = false;
  c.unread = 0; c.hasMore = false;
  if (removeFromList && c.id === currentId) closeChat(); else renderAll();
}
const readEpoch = Object.create(null);
async function markChatRead(c) {
  if (!c || !me) return false;
  readEpoch[c.id] = (readEpoch[c.id] || 0) + 1;
  const epoch = readEpoch[c.id];
  c.unread = 0;
  renderChatList(); updateTitle(); updateToBottom();
  try {
    // Read the latest message from the server rather than relying on the
    // locally cached 30-message page, which may be stale during refreshes.
    const { data: latest, error: latestError } = await sb.from("messages")
      .select("created_at")
      .eq("chat_id", c.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (latestError) throw latestError;
    if (!latest) return false;

    const currentRead = Number.isFinite(c.lastRead) ? c.lastRead : 0;
    const targetRead = Math.max(currentRead, new Date(latest.created_at).getTime());
    const { data, error } = await sb.from("chat_members")
      .update({ last_read_at: new Date(targetRead).toISOString() })
      .eq("chat_id", c.id)
      .eq("user_id", me.id)
      .select("last_read_at")
      .maybeSingle();
    if (error) throw error;
    if (!data || !data.last_read_at) throw new Error("Статус прочтения не сохранился на сервере");

    if ((readEpoch[c.id] || 0) !== epoch) return true;
    c.lastRead = new Date(data.last_read_at).getTime();
    c.unread = 0;
    renderChatList(); updateTitle(); updateToBottom();
    return true;
  } catch (error) {
    console.error("Could not save read state:", error);
    if ((readEpoch[c.id] || 0) === epoch) {
      c.unread = Math.max(c.unread || 0, 1);
      renderChatList(); updateTitle(); updateToBottom();
    }
    toast("Не удалось отметить прочитанным: " + (error.message || "ошибка сервера"));
    return false;
  }
}
async function setBlocked(uid, value) {
  if (value && !confirm("Заблокировать " + nameOf(uid) + "? Вы не сможете писать друг другу.")) return;
  const res = value ? await sb.from("user_blocks").insert({ blocked: uid })
    : await sb.from("user_blocks").delete().eq("blocker", me.id).eq("blocked", uid);
  if (res.error && res.error.code !== "23505") { toast("Не получилось: " + res.error.message); return; }
  if (value) blocked.add(uid); else blocked.delete(uid);
  toast(value ? "Пользователь заблокирован" : "Пользователь разблокирован");
  renderAll(); renderBlocked();
}

// ---------- Контекстные меню ----------
let menuShownAt = 0;
function showCtx(x, y, items) {
  ctxMenu.innerHTML = "";
  items.filter(Boolean).forEach((it) => {
    const b = el("button", it.danger ? "danger" : "");
    b.innerHTML = it.icon || "";
    b.append(document.createTextNode(it.label));
    b.addEventListener("click", () => { closeMenus(); it.action(); });
    ctxMenu.append(b);
  });
  ctxMenu.style.display = "block";
  ctxMenu.style.left = Math.max(8, Math.min(x, window.innerWidth - ctxMenu.offsetWidth - 8)) + "px";
  ctxMenu.style.top = Math.max(8, Math.min(y, window.innerHeight - ctxMenu.offsetHeight - 8)) + "px";
  menuShownAt = Date.now();
}
function closeMenus() { ctxMenu.style.display = "none"; mainMenu.classList.remove("open"); }
async function toggleMessageReaction(m,emoji){
  const c=currentChat();if(!c||!m)return;
  const mine=(c.reactions||[]).find(r=>r.message_id===m.id&&r.user_id===me.id);
  const nextEmoji=mine&&mine.emoji===emoji?null:emoji;
  if(nextEmoji!==null){
    const allowed=Array.isArray(c.allowedReactions)?c.allowedReactions:[];
    if(!c.reactionsEnabled||!allowed.includes(nextEmoji)){toast("Эта реакция не разрешена администратором");return;}
  }
  const {error}=await sb.rpc("set_message_reaction",{p_message_id:m.id,p_emoji:nextEmoji});
  if(error){toast("Не удалось поставить реакцию: "+error.message);return;}
  const ids=c.messages.map(x=>x.id);
  if(!ids.length){c.reactions=[];renderMessages();return;}
  const q=await sb.from("message_reactions").select("message_id,user_id,emoji").in("message_id",ids);
  if(q.error){toast("Реакция сохранена, но не удалось обновить список");return;}
  c.reactions=q.data||[];renderMessages();
}

async function deleteMessage(message){
 const c=currentChat();if(!c||!message)return;
 if(!confirm("Удалить это сообщение у всех участников чата?"))return;
 const {data:deleted,error}=await sb.from("messages").delete().eq("id",message.id).select("id").maybeSingle();
 if(error){toast("Не удалось удалить сообщение: "+error.message);return;}
 if(!deleted){toast("Сообщение не удалено: нет прав или оно уже удалено");return;}
 if(message.media_path)await sb.storage.from("chat-media").remove([message.media_path]).catch(()=>{});
 if(message.voice_path)await sb.storage.from("chat-voice").remove([message.voice_path]).catch(()=>{});
 pollVoteCache.delete(message.id);
 removeMessage(message.id);toast("Сообщение удалено");
}

function messageMenu(x,y,id){
  const c=currentChat(),m=c&&c.messages.find(k=>k.id===id);if(!m)return;
  const mine=m.sender_id===me.id;
  const staff=!!(window.appStatus&&(window.appStatus.is_owner||window.appStatus.is_admin_role||window.appStatus.is_moderator))||["owner","admin"].includes(c.role);
  showCtx(x,y,[
    canWrite(c)&&{label:"Ответить",icon:ICONS.reply,action:()=>startReply(m)},
    {label:"Копировать текст",icon:ICONS.copy,action:()=>copyText(m.text||"","Текст скопирован")},
    mine&&canWrite(c)&&m.text&&{label:"Изменить",icon:ICONS.edit,action:()=>startEdit(m)},
    (mine||staff)&&{label:mine?"Удалить у всех":"Удалить сообщение (модерация)",icon:ICONS.trash,danger:true,action:()=>deleteMessage(m)}
  ]);
  const allowed=Array.isArray(c.allowedReactions)?c.allowedReactions:[];
  if(c.reactionsEnabled&&allowed.length){
    const bar=el("div","message-reaction-toolbar");
    allowed.slice(0,5).forEach(emoji=>{
      const b=el("button","message-reaction-choice",emoji);b.type="button";
      b.addEventListener("click",()=>{closeMenus();toggleMessageReaction(m,emoji);});bar.append(b);
    });
    if(allowed.length>5){
      const more=el("button","message-reaction-more","➜");more.type="button";more.title="Все разрешённые реакции";
      more.addEventListener("click",e=>{
        e.stopPropagation();let picker=bar.querySelector(".message-emoji-picker");
        if(picker){picker.remove();return;}
        picker=el("div","message-emoji-picker");
        allowed.slice(5).forEach(emoji=>{const b=el("button","",emoji);b.type="button";b.addEventListener("click",()=>{closeMenus();toggleMessageReaction(m,emoji);});picker.append(b);});
        bar.append(picker);
      });
      bar.append(more);
    }
    ctxMenu.prepend(bar);
    ctxMenu.style.left=Math.max(8,Math.min(x,window.innerWidth-ctxMenu.offsetWidth-8))+"px";
    ctxMenu.style.top=Math.max(8,Math.min(y,window.innerHeight-ctxMenu.offsetHeight-8))+"px";
  }
}

function chatMenuFor(x, y, c) {
  showCtx(x, y, [
    { label: c.pinned ? "Открепить" : "Закрепить", icon: ICONS.pinI, action: () => setChatFlag(c, "pinned", !c.pinned) },
    { label: c.archived ? "Вернуть из архива" : "В архив", icon: ICONS.archI, action: () => setChatFlag(c, "archived", !c.archived) },
    { label: c.muted ? "Включить уведомления" : "Выключить уведомления", icon: c.muted ? ICONS.bell : ICONS.bellOff, action: () => setChatFlag(c, "muted", !c.muted) },
    unreadCount(c) > 0 && { label: "Отметить как прочитанное", icon: ICONS.read, action: () => markChatRead(c) },
    !isSystemChat(c) && c.type !== "saved" && { label: "Удалить чат", icon: ICONS.trash, danger: true, action: () => clearChat(c, true) }
  ]);
}
function onLongPress(container, selector, callback) {
  let timer = null;
  container.addEventListener("touchstart", (e) => {
    const t = e.target.closest(selector); if (!t) return;
    const p = e.touches[0];
    timer = setTimeout(() => callback(t, p.clientX, p.clientY), 500);
  }, { passive: true });
  ["touchend", "touchmove", "touchcancel"].forEach((ev) => container.addEventListener(ev, () => clearTimeout(timer), { passive: true }));
}
messagesBox.addEventListener("click", (e) => {
  const node=e.target.closest(".message");if(!node||e.target.closest("a,button")||window.getSelection()?.toString())return;
  messageMenu(Math.min(e.clientX,window.innerWidth-250),Math.max(8,e.clientY-54),node.dataset.id);
});
messagesBox.addEventListener("contextmenu", (e) => {
  const m = e.target.closest(".message"); if (!m || e.target.closest("a")) return;
  e.preventDefault(); messageMenu(e.clientX, e.clientY, m.dataset.id);
});
messagesBox.addEventListener("dblclick", (e) => {
  const m = e.target.closest(".message"); const c = currentChat();
  if (!m || !c || !canWrite(c)) return;
  const msg = c.messages.find((k) => k.id === m.dataset.id);
  if (msg) { window.getSelection().removeAllRanges(); startReply(msg); }
});
onLongPress(messagesBox, ".message", (t, x, y) => messageMenu(x, y, t.dataset.id));
[chatList, archiveList].forEach((list) => {
  list.addEventListener("contextmenu", (e) => {
    const item = e.target.closest(".chat-item[data-id]"); if (!item) return;
    e.preventDefault(); chatMenuFor(e.clientX, e.clientY, chats.find((c) => c.id === item.dataset.id));
  });
  onLongPress(list, ".chat-item[data-id]", (t, x, y) => chatMenuFor(x, y, chats.find((c) => c.id === t.dataset.id)));
});
document.addEventListener("click", (e) => {
  if (Date.now() - menuShownAt < 400) return;
  if (!ctxMenu.contains(e.target)) ctxMenu.style.display = "none";
  if (!mainMenu.contains(e.target) && !e.target.closest("#menuBtn")) mainMenu.classList.remove("open");
  if (!emojiPanel.contains(e.target) && !e.target.closest("#emojiBtn")) emojiPanel.classList.remove("show");
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (ctxMenu.style.display === "block" || mainMenu.classList.contains("open")) closeMenus();
  else if ($("photoViewer").classList.contains("open")) $("photoViewer").classList.remove("open");
  else if (document.activeElement === input && (replyTo || editing)) return;
  else if (infoPanel.classList.contains("open")) closeInfo();
  else if (currentId && document.activeElement !== search) closeChat();
});

// ---------- Назад на телефоне ----------
$("backBtn").addEventListener("click", (e) => { e.stopPropagation(); closeChat(); });
let startX = 0, startY = 0;
$("chatPane").addEventListener("touchstart", (e) => { startX = e.touches[0].clientX; startY = e.touches[0].clientY; }, { passive: true });
$("chatPane").addEventListener("touchend", (e) => {
  const dx = e.changedTouches[0].clientX - startX, dy = e.changedTouches[0].clientY - startY;
  if (window.innerWidth <= 768 && startX < 60 && dx > 90 && Math.abs(dy) < 60) closeChat();
});

// ---------- Реальное время ----------
function onMessageChange(payload) {
  if (payload.eventType === "INSERT") addMessage(payload.new, false);
  else if (payload.eventType === "UPDATE") {
    chats.forEach((c) => c.messages.forEach((m) => { if (m.id === payload.new.id) { m.text = payload.new.text; m.edited_at = payload.new.edited_at; } }));
    renderMessages(); renderChatList();
  } else if (payload.eventType === "DELETE") removeMessage(payload.old.id);
}
function subscribeRealtime() {
  unsubscribeRealtime();
  channel = sb.channel("messageroom")
    .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, onMessageChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "chat_members" }, scheduleReload)
    .on("postgres_changes", { event: "*", schema: "public", table: "posts" }, scheduleFeedReload)
    .on("postgres_changes", { event: "*", schema: "public", table: "post_reactions" }, scheduleFeedReload)
    .on("postgres_changes", { event: "*", schema: "public", table: "post_comments" }, scheduleFeedReload)
    .subscribe();
}
function unsubscribeRealtime() {
  if (channel) { sb.removeChannel(channel); channel = null; }
}
function unsubscribeTyping() {
  Object.values(typingChannels).forEach((ch) => sb.removeChannel(ch));
  typingChannels = {}; typingState = {};
}

// ---------- Запуск и остановка (вызываются из auth.js) ----------
async function startApp(user) {
  me = { id: user.id, email: user.email };
  searchResults = []; search.value = ""; presence = {};
  await loadBlocked();
  await loadAll();
  if (!chats.some(c => c.type === "saved")) { const saved = await sb.rpc("get_or_create_saved_chat"); if (!saved.error) await loadAll(); else console.warn("Saved chat initialization:", saved.error); }
  const inviteSender = new URLSearchParams(location.search).get("startchat");
  if (inviteSender && inviteSender !== me.id) {
    const { data: invitedChat, error: inviteError } = await sb.rpc("start_private_chat", { other_user: inviteSender });
    if (!inviteError && invitedChat) { await loadAll(); openChat(invitedChat); }
    else toast("Не удалось открыть чат по приглашению.");
    history.replaceState({}, "", location.pathname + location.hash);
  }
  if (typeof window.refreshMyModerationStatus === "function") window.refreshMyModerationStatus();
  subscribeRealtime();
  const admin = !!window.appStatus.is_admin;
  const ticketsSection = $("mySupportTicketsSection");
  if (ticketsSection) ticketsSection.style.display = (window.appStatus.is_owner || window.appStatus.is_admin_role || window.appStatus.is_moderator) ? "none" : "none";
  $("adminOpen").style.display = admin ? "flex" : "none";
  $("creatorOpen").style.display = window.appStatus.is_owner ? "flex" : "none";
  $("mmAdmin").style.display = admin ? "flex" : "none";
  $("railAdmin").style.display = admin ? "flex" : "none";
  $("settingsServiceNoticesBtn").style.display = window.appStatus.is_owner ? "flex" : "none";
  $("railJournal").style.display = (window.appStatus.is_owner || window.appStatus.is_admin_role || window.appStatus.is_moderator) ? "flex" : "none";
  $("railStaff").style.display = (window.appStatus.is_owner || window.appStatus.is_admin_role || window.appStatus.is_moderator) ? "flex" : "none";
  $("railSupport").style.display = (window.appStatus.is_owner || window.appStatus.is_admin_role || window.appStatus.is_moderator) ? "flex" : "none";
  $("mmSupport").style.display = "flex";
  updateTitle();
  relinkPushSub();
  touchPresence(); refreshPresence();
  clearInterval(presenceTimer);
  presenceTimer = setInterval(() => { touchPresence(); refreshPresence(); renderChatList(); }, 60000);
}

/* MessageRoom extras: drafts, scheduled messages, global message search, session controls. */
const MR_DRAFT_KEY="mr_drafts_v1";
const MR_SCHEDULE_KEY="mr_scheduled_v1";
let mrScheduleTimer=null,mrSearchTimer=null;
function mrReadStore(key,fallback){try{return JSON.parse(localStorage.getItem(key)||"null")||fallback;}catch(_){return fallback;}}
function mrWriteStore(key,value){try{localStorage.setItem(key,JSON.stringify(value));}catch(e){console.warn("Local storage unavailable",e);}}
function mrDrafts(){return mrReadStore(MR_DRAFT_KEY,{});}
function mrSaveDraft(){if(!me||!currentId)return;const drafts=mrDrafts(),value=(richInput?input.value:input.value)||"";if(value.trim())drafts[me.id+":"+currentId]=value;else delete drafts[me.id+":"+currentId];mrWriteStore(MR_DRAFT_KEY,drafts);}
function mrRestoreDraft(chatId){if(!me||!chatId)return;const value=mrDrafts()[me.id+":"+chatId]||"";input.value=value;if(richInput)richInput.innerHTML=markdownToEditorHtml(value);autoGrow();}
function mrScheduled(){return mrReadStore(MR_SCHEDULE_KEY,[]);}
function mrSaveScheduled(rows){mrWriteStore(MR_SCHEDULE_KEY,rows);}
function mrCloseModal(id){const modal=$(id);if(modal){modal.classList.remove("open");modal.setAttribute("aria-hidden","true");}}
function mrOpenModal(id){const modal=$(id);if(modal){modal.classList.add("open");modal.setAttribute("aria-hidden","false");}}
document.querySelectorAll("[data-extra-close]").forEach(b=>b.addEventListener("click",()=>mrCloseModal(b.dataset.extraClose)));
document.querySelectorAll(".mr-extra-modal").forEach(m=>m.addEventListener("click",e=>{if(e.target===m)mrCloseModal(m.id);}));
if(input)input.addEventListener("input",mrSaveDraft);
if(richInput)richInput.addEventListener("input",()=>{setTimeout(mrSaveDraft,0);});
const mrOriginalOpenChat=openChat;
openChat=function(id){if(currentId&&currentId!==id)mrSaveDraft();mrOriginalOpenChat(id);mrRestoreDraft(id);};
const mrOriginalCloseChat=closeChat;
closeChat=function(){mrSaveDraft();mrOriginalCloseChat();};
const mrOriginalSendMessage=sendMessage;
sendMessage=async function(){await mrOriginalSendMessage();if(!input.value.trim()&&currentId&&me){const d=mrDrafts();delete d[me.id+":"+currentId];mrWriteStore(MR_DRAFT_KEY,d);}};
$("sendBtn").addEventListener("click",event=>{
 if(mrSendHoldFired){event.preventDefault();event.stopImmediatePropagation();mrSendHoldFired=false;return;}
 event.stopImmediatePropagation();sendMessage();
},true);
let mrSearchChatId=null;
const mrSearchOpen=$("messageSearchOpen");
if(mrSearchOpen)mrSearchOpen.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();const c=currentChat();if(c)mrOpenProfileSearch(c);});
async function mrRunMessageSearch(){
 const q=$("messageSearchQuery").value.trim(),box=$("messageSearchResults");if(!q||!me)return;
 box.innerHTML='<div class="mr-extra-hint">Ищем…</div>';
 try{
  const ids=mrSearchChatId?[mrSearchChatId]:chats.filter(c=>!c.archived).map(c=>c.id);if(!ids.length){box.textContent="Нет доступных чатов";return;}
  const term=q.replace(/[%,()\\\\]/g," ").trim();if(!term){box.textContent="Введите текст для поиска";return;}
  const {data,error}=await sb.from("messages").select("id,chat_id,sender_id,text,created_at,media_path,media_type,voice_path").in("chat_id",ids).or("text.ilike.%"+term+"%,media_path.ilike.%"+term+"%").order("created_at",{ascending:false}).limit(60);
  if(error)throw error;box.innerHTML="";
  (data||[]).forEach(m=>{const c=chats.find(x=>x.id===m.chat_id);if(!c)return;const b=el("button","mr-extra-result");const title=el("strong","",chatTitle(c));const body=el("span","",m.text|| (m.media_path?"📎 Файл":m.voice_path?"🎤 Голосовое сообщение":"Вложение"));const date=el("small","",new Date(m.created_at).toLocaleString("ru-RU"));b.append(title,body,date);b.addEventListener("click",()=>{mrCloseModal("messageSearchModal");openChat(c.id);});box.append(b);});
  if(!data?.length)box.textContent="Ничего не найдено";
 }catch(e){box.textContent="Ошибка поиска: "+(e.message||"попробуйте ещё раз");}
}
$("messageSearchQuery").addEventListener("input",()=>{clearTimeout(mrSearchTimer);mrSearchTimer=setTimeout(mrRunMessageSearch,300);});
let mrScheduleSelected=new Date(),mrScheduleMonth=new Date();
function mrLocalDateTime(date,time){
 const [hh,mm]=String(time||"12:00").split(":").map(Number);
 const local=new Date(date.getFullYear(),date.getMonth(),date.getDate(),hh||0,mm||0,0,0);
 const pad=n=>String(n).padStart(2,"0");
 return local.getFullYear()+"-"+pad(local.getMonth()+1)+"-"+pad(local.getDate())+"T"+pad(local.getHours())+":"+pad(local.getMinutes());
}
function mrUpdateScheduleValue(){
 $("scheduleMessageAt").value=mrLocalDateTime(mrScheduleSelected,$("scheduleMessageTime").value);
 $("scheduleDateSummary").textContent=mrScheduleSelected.toLocaleDateString("ru-RU",{weekday:"long",day:"numeric",month:"long",year:"numeric"})+" · "+$("scheduleMessageTime").value;
}
function mrRenderScheduleCalendar(){
 const grid=$("scheduleCalendarGrid"),label=$("scheduleMonthLabel");if(!grid||!label)return;
 const year=mrScheduleMonth.getFullYear(),month=mrScheduleMonth.getMonth();
 label.textContent=mrScheduleMonth.toLocaleDateString("ru-RU",{month:"long",year:"numeric"});grid.innerHTML="";
 const offset=(new Date(year,month,1).getDay()+6)%7,days=new Date(year,month+1,0).getDate(),today=new Date();today.setHours(0,0,0,0);
 for(let i=0;i<offset;i++)grid.append(el("span","schedule-calendar-empty",""));
 for(let day=1;day<=days;day++){
  const date=new Date(year,month,day),button=el("button","schedule-calendar-day",String(day));button.type="button";
  button.classList.toggle("selected",date.toDateString()===mrScheduleSelected.toDateString());
  button.classList.toggle("today",date.toDateString()===today.toDateString());button.disabled=date<today;
  button.addEventListener("click",()=>{mrScheduleSelected=date;mrScheduleMonth=new Date(year,month,1);mrRenderScheduleCalendar();mrUpdateScheduleValue();});
  grid.append(button);
 }
}
$("schedulePrevMonth").addEventListener("click",()=>{
 const today=new Date(),previous=new Date(mrScheduleMonth.getFullYear(),mrScheduleMonth.getMonth()-1,1);
 if(previous.getFullYear()<today.getFullYear()||(previous.getFullYear()===today.getFullYear()&&previous.getMonth()<today.getMonth()))return;
 mrScheduleMonth=previous;mrRenderScheduleCalendar();
});
$("scheduleNextMonth").addEventListener("click",()=>{mrScheduleMonth=new Date(mrScheduleMonth.getFullYear(),mrScheduleMonth.getMonth()+1,1);mrRenderScheduleCalendar();});
$("scheduleMessageTime").addEventListener("change",mrUpdateScheduleValue);
function mrOpenScheduleMenu(){
 const c=currentChat();if(!c||!canWrite(c)){toast("Сначала откройте чат, где можно отправлять сообщения");return;}
 if(!input.value.trim()){toast("Сначала напишите сообщение");(richInput||input).focus();return;}
 mrScheduleSelected=new Date(Date.now()+5*60000);mrScheduleSelected.setSeconds(0,0);
 mrScheduleMonth=new Date(mrScheduleSelected.getFullYear(),mrScheduleSelected.getMonth(),1);
 $("scheduleMessageTime").value=String(mrScheduleSelected.getHours()).padStart(2,"0")+":"+String(mrScheduleSelected.getMinutes()).padStart(2,"0");
 mrRenderScheduleCalendar();mrUpdateScheduleValue();
 $("scheduleMessagePreview").textContent=input.value.trim().slice(0,500);
 mrOpenModal("scheduleMessageModal");
}
let mrSendHoldTimer=null,mrSendHoldFired=false,mrSendPointer=null;
const mrSendButton=$("sendBtn");
mrSendButton.addEventListener("pointerdown",e=>{
 if(e.button!==undefined&&e.button!==0)return;
 mrSendHoldFired=false;mrSendPointer=e.pointerId;
 mrSendHoldTimer=setTimeout(()=>{mrSendHoldFired=true;mrOpenScheduleMenu();},550);
});
["pointerup","pointercancel","pointerleave"].forEach(type=>mrSendButton.addEventListener(type,e=>{
 if(mrSendPointer!==null&&e.pointerId!==undefined&&e.pointerId!==mrSendPointer)return;
 clearTimeout(mrSendHoldTimer);mrSendPointer=null;
}));
mrSendButton.addEventListener("contextmenu",e=>{e.preventDefault();mrSendHoldFired=true;mrOpenScheduleMenu();});

$("scheduleMessageConfirm").addEventListener("click",()=>{
 const c=currentChat(),textValue=input.value.trim(),when=new Date($("scheduleMessageAt").value);
 if(!c||!textValue||!Number.isFinite(when.getTime())||when.getTime()<Date.now()+30000){toast("Выберите время хотя бы через 30 секунд");return;}
 const rows=mrScheduled();rows.push({id:crypto.randomUUID(),user_id:me.id,chat_id:c.id,text:textValue,send_at:when.toISOString()});mrSaveScheduled(rows);
 input.value="";if(richInput)richInput.innerHTML="";autoGrow();mrSaveDraft();mrCloseModal("scheduleMessageModal");toast("Сообщение запланировано");mrProcessScheduled();
});
let accountPhonePollTimer=null;
mrBindPhoneMask($("setPhone"));
$("savePhone").addEventListener("click",async()=>{
 const parsed=mrNormalizePhone($("setPhone").value);
 if(!parsed.valid){note("phoneMsg","Введите все 10 цифр номера после +7.",true);return;}
 const button=$("savePhone");button.disabled=true;clearTimeout(accountPhonePollTimer);
 try{
  const {data,error}=await sb.functions.invoke("phone-verification",{body:{action:"start",phone:parsed.normalized}});
  if(error||data?.error)throw new Error(data?.error||error?.message||"Не удалось начать проверку");
  if(data?.verified){
   const state=await sb.functions.invoke("phone-verification",{body:{action:"state"}});
   $("setCurrentPhone").textContent=state.data?.phone||parsed.normalized;
   $("setPhone").value=mrNormalizePhone(state.data?.phone||parsed.normalized).formatted;
   note("phoneMsg","Этот номер уже подтверждён.",false);return;
  }
  note("phoneMsg","Позвоните на номер "+data.callTo+". Подтверждаем номер…",false);
  const deadline=Date.now()+Math.max(30,Number(data.expiresIn)||120)*1000;
  const poll=async()=>{
   try{
    const status=await sb.functions.invoke("phone-verification",{body:{action:"status",id:data.id}});
    if(status.error||status.data?.error)throw new Error(status.data?.error||status.error.message);
    if(status.data?.status==="CONFIRMED"){
     const state=await sb.functions.invoke("phone-verification",{body:{action:"state"}});
     $("setCurrentPhone").textContent=state.data?.phone||parsed.normalized;
     $("setPhone").value=mrNormalizePhone(state.data?.phone||parsed.normalized).formatted;
     note("phoneMsg","Номер телефона успешно подтверждён и сохранён.",false);button.disabled=false;return;
    }
    if(status.data?.status==="EXPIRED"||Date.now()>=deadline){note("phoneMsg","Время проверки истекло. Нажмите кнопку, чтобы попробовать снова.",true);button.disabled=false;return;}
    accountPhonePollTimer=setTimeout(poll,2000);
   }catch(e){note("phoneMsg",e.message||"Не удалось проверить звонок.",true);button.disabled=false;}
  };
  accountPhonePollTimer=setTimeout(poll,2000);
 }catch(e){note("phoneMsg",e.message||"Не удалось начать проверку.",true);button.disabled=false;}
});
$("requestDeleteAccountBtn").addEventListener("click",async()=>{
 const button=$("requestDeleteAccountBtn");button.disabled=true;
 try{const {error}=await sb.rpc("request_account_deletion");if(error)throw error;note("deleteAccountMsg","Запрос создан и ожидает рассмотрения администратором. Повторная заявка не создаётся.",false);}
 catch(e){note("deleteAccountMsg","Не удалось создать запрос: "+(e.message||"ошибка"),true);}
 finally{button.disabled=false;}
});
async function mrProcessScheduled(){
 if(!me)return;let rows=mrScheduled(),changed=false;
 const due=rows.filter(r=>r.user_id===me.id&&Date.parse(r.send_at)<=Date.now());
 for(const row of due){
  try{const {data,error}=await sb.from("messages").insert({chat_id:row.chat_id,text:row.text}).select().single();if(error)throw error;if(currentId===row.chat_id)addMessage(data,true);rows=rows.filter(x=>x.id!==row.id);changed=true;}
  catch(e){row.last_error=e.message;row.send_at=new Date(Date.now()+60000).toISOString();changed=true;toast("Отложенное сообщение не отправлено: "+e.message);}
 }
 if(changed)mrSaveScheduled(rows);
}
function mrShowSessionInfo(){
 const elInfo=$("currentSessionInfo");if(!elInfo)return;
 const ua=navigator.userAgent||"Браузер",device=/Android/i.test(ua)?"Android":/iPhone|iPad/i.test(ua)?"iPhone/iPad":/Windows/i.test(ua)?"Windows":/Mac OS/i.test(ua)?"macOS":/Linux/i.test(ua)?"Linux":"Это устройство";
 const browser=/Edg\//.test(ua)?"Microsoft Edge":/Firefox\//.test(ua)?"Firefox":/Chrome\//.test(ua)?"Chrome":/Safari\//.test(ua)?"Safari":"Браузер";
 elInfo.textContent=device+" · "+browser+" · текущий сеанс";
}
$("signOutOtherSessions")?.addEventListener("click",async()=>{
 const status=$("sessionsStatus");if(!confirm("Завершить все остальные сеансы MessageRoom? На других устройствах потребуется войти снова."))return;
 status.textContent="Завершаем…";
 const {error}=await sb.auth.signOut({scope:"others"});
 status.textContent=error?"Не удалось завершить сеансы: "+error.message:"Все остальные сеансы завершены. Текущий сеанс сохранён.";
});
const mrOriginalStartApp=startApp;
startApp=async function(user){await mrOriginalStartApp(user);mrShowSessionInfo();await mrProcessScheduled();clearInterval(mrScheduleTimer);mrScheduleTimer=setInterval(mrProcessScheduled,15000);};
const mrOriginalStopApp=stopApp;
stopApp=function(){clearInterval(mrScheduleTimer);mrOriginalStopApp();};

function stopApp() {
  if (recording) stopRecording(false);
  unsubscribeRealtime();
  unsubscribeTyping();
  clearInterval(presenceTimer);
  me = null; profiles = {}; chats = []; currentId = null; searchResults = []; presence = {}; blocked = new Set();
  $("railServiceNotices").style.display = "none";
  $("settingsServiceNoticesBtn").style.display = "none";
  search.value = ""; chatList.innerHTML = ""; archiveList.innerHTML = ""; messagesBox.innerHTML = "";
  app.classList.remove("in-chat", "has-chat", "feed-mode");
  $("railFeed").classList.remove("active");
  closeInfo(); cancelCompose();
  screenStack = ["scrChats"]; showScreen("scrChats");
  document.title = "MessageRoom";
}

// ===================== Левая колонка: экраны и меню =====================
function showScreen(id) {
  app.classList.remove("feed-mode");
  const feed=$("feedScreen"); if(feed) feed.style.removeProperty("display");
  $("railFeed").classList.remove("active");
  // Only one left-column tab can be visible at a time.
  document.querySelectorAll("#left > .screen").forEach((s) => {
    s.classList.remove("active");
    s.hidden = s.id !== id;
  });
  const selectedScreen=$(id);
  if(selectedScreen){selectedScreen.hidden=false;selectedScreen.classList.add("active");}
  document.querySelectorAll("#left .screen").forEach(s => { if (s.parentElement !== $("left")) s.classList.remove("active"); });
  const railId = id === "scrChats" || id === "scrContacts" || id === "scrArchive" ? id : "scrSettings";
  document.querySelectorAll(".rail-btn[data-rail]").forEach((b) => b.classList.toggle("active", b.dataset.rail === railId));
  if (id === "scrContacts") renderContacts(contactRows);
  if (id === "scrSettings") fillSettingsView();
  if (id === "scrAccount") fillAccount();
  if (id === "scrPrivacy") fillPrivacy();
  if (id === "scrBlocked") renderBlocked();
  if (id === "scrNotif") fillNotif();
  if (id === "scrAppearance") fillAppearance();
}
function go(id) { closeMenus(); if (["scrChats","scrContacts","scrArchive","scrSettings"].includes(id)) screenStack = [id]; else screenStack.push(id); showScreen(id); }
function back() { if (screenStack.length > 1) screenStack.pop(); showScreen(screenStack[screenStack.length - 1]); }
document.querySelectorAll("[data-back]").forEach((b) => b.addEventListener("click", back));
document.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => go(b.dataset.go)));

// ---------- Пошаговое создание групп и каналов ----------
let createChatKind="group";
let createChatSelected=new Map();
let createChatSearchTimer=null;
let createChatAvatarFile=null;
let createChatAvatarPreviewUrl=null;
const createOverlay=$("chatCreateOverlay");
const createPanes=["createChooser","createByEmail","createGroupPeople","createGroupDetails","createChannelDetails","createChannelSuccess"];
function showCreatePane(id){createPanes.forEach(pid=>$(pid).hidden=pid!==id);createOverlay.classList.add("open");createOverlay.setAttribute("aria-hidden","false");}
function openCreateChooser(){createChatSelected.clear();createChatAvatarFile=null;showCreatePane("createChooser");syncCreateNameButtons();renderCreateChatSelected();renderCreateChatPeople([]);}
function closeCreateChat(){createOverlay.classList.remove("open");createOverlay.setAttribute("aria-hidden","true");if(createChatAvatarPreviewUrl){URL.revokeObjectURL(createChatAvatarPreviewUrl);createChatAvatarPreviewUrl=null;}createChatAvatarFile=null;}
function resetCreateChat(kind){createChatKind=kind;createChatSelected.clear();createChatAvatarFile=null;$(createChatKind==="group"?"chatCreateGroupName":"chatCreateChannelName").value="";$("chatCreateDescription").value="";$("chatCreateUsername").value="";$("chatCreateMemberSearch").value="";$("chatCreateMessage").textContent="";$("channelCreateMessage").textContent="";$("channelVisibilityMessage").textContent="";$("channelDescriptionCount").textContent="0 / 1000";$(createChatKind==="group"?"chatCreateGroupAvatar":"chatCreateChannelAvatar").value="";$(createChatKind==="group"?"chatCreateGroupAvatarPreview":"chatCreateChannelAvatarPreview").textContent="＋";renderCreateChatSelected();renderCreateChatPeople([]);syncCreateNameButtons();}
function renderCreateChatSelected(){const box=$("chatCreateSelected");box.innerHTML="";createChatSelected.forEach(p=>{const b=el("button","chat-create-chip",p.display_name+" ×");b.type="button";b.addEventListener("click",()=>{createChatSelected.delete(p.id);renderCreateChatSelected();});box.append(b);});}
function renderCreateChatPeople(list){const box=$("chatCreatePeople");box.innerHTML="";if(!list.length){box.append(el("div","list-note","Введите имя или @username, чтобы найти людей"));return;}list.forEach(p=>{const b=el("button","chat-create-person");b.type="button";b.append(makeAvatar(p,"small"));const info=el("span","chat-create-person-info");info.append(el("strong","",p.display_name||"Пользователь"),el("small","",p.username?"@"+p.username:""));b.append(info,createChoiceMark(createChatSelected.has(p.id)));b.addEventListener("click",()=>{if(createChatSelected.has(p.id))createChatSelected.delete(p.id);else createChatSelected.set(p.id,p);renderCreateChatSelected();renderCreateChatPeople(list);});box.append(b);});}
function createChoiceMark(selected){return el("span","chat-create-person-check",selected?"✓":"＋");}
function createAvatarPreview(file){createChatAvatarFile=file;if(createChatAvatarPreviewUrl)URL.revokeObjectURL(createChatAvatarPreviewUrl);createChatAvatarPreviewUrl=file?URL.createObjectURL(file):null;const preview=$(createChatKind==="group"?"chatCreateGroupAvatarPreview":"chatCreateChannelAvatarPreview");preview.innerHTML="";if(createChatAvatarPreviewUrl){const img=document.createElement("img");img.src=createChatAvatarPreviewUrl;preview.append(img);}else preview.textContent="＋";}
$("createChatVisible").addEventListener("click",openCreateChooser);
$("chooseCreateGroup").addEventListener("click",async()=>{resetCreateChat("group");showCreatePane("createGroupPeople");const {data,error}=await sb.from("profiles").select("id,display_name,username,avatar_url,deleted_at,is_official,verified_until").is("deleted_at",null).neq("id",me.id).order("display_name").limit(100);if(!error&&data)renderCreateChatPeople(data);});
$("chooseCreateChannel").addEventListener("click",()=>{resetCreateChat("channel");showCreatePane("createChannelDetails");});
$("chooseAddByEmail").addEventListener("click",()=>{$("addByEmailInput").value="";$("addByEmailMessage").textContent="";$("addByEmailNext").disabled=true;showCreatePane("createByEmail");setTimeout(()=>$("addByEmailInput").focus(),50);});
$("chooseAddByPhone").addEventListener("click",()=>{$("addByPhoneInput").value="+7";$("addByPhoneMessage").textContent="";$("addByPhoneNext").disabled=true;showCreatePane("createByPhone");setTimeout(()=>$("addByPhoneInput").focus(),50);});
const addPhoneInput=$("addByPhoneInput"),addPhoneNext=$("addByPhoneNext");
mrBindPhoneMask(addPhoneInput);
addPhoneInput.addEventListener("input",()=>{addPhoneNext.disabled=!mrNormalizePhone(addPhoneInput.value).valid;$("addByPhoneMessage").textContent="";});
addPhoneNext.addEventListener("click",async()=>{
 const parsed=mrNormalizePhone(addPhoneInput.value);
 if(!parsed.valid){$("addByPhoneMessage").textContent="Введите все 10 цифр номера после +7.";return;}
 addPhoneNext.disabled=true;addPhoneNext.textContent="Поиск…";$("addByPhoneMessage").textContent="";
 try{
  const {data,error}=await sb.functions.invoke("phone-verification",{body:{action:"lookup",phone:parsed.normalized}});
  if(error||data?.error)throw new Error(data?.error||error?.message||"Ошибка поиска");
  if(!data?.found){$("addByPhoneMessage").textContent="Пользователь с таким номером не найден или скрыл номер в настройках приватности.";return;}
  if(!data.canChat){$("addByPhoneMessage").textContent=data.message||"Пользователь не принимает новые чаты от вашего аккаунта.";return;}
  closeCreateChat();await loadAll();openChat(data.chatId);
 }catch(e){$("addByPhoneMessage").textContent=e.message||"Не удалось выполнить поиск по номеру.";}
 finally{addPhoneNext.disabled=!mrNormalizePhone(addPhoneInput.value).valid;addPhoneNext.textContent="Найти";}
});

const addEmailInput=$("addByEmailInput"),addEmailNext=$("addByEmailNext");
addEmailInput.addEventListener("input",()=>{const v=addEmailInput.value.trim();addEmailNext.disabled=!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);$("addByEmailMessage").textContent="";});
addEmailNext.addEventListener("click",async()=>{const email=addEmailInput.value.trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))return;addEmailNext.disabled=true;addEmailNext.textContent="Поиск…";$("addByEmailMessage").textContent="";try{const {data,error}=await sb.rpc("start_private_chat_by_email",{p_email:email});if(error)throw error;if(!data){$("addByEmailMessage").textContent="Пользователь не найден";return;}closeCreateChat();await loadAll();openChat(data);}catch(e){$("addByEmailMessage").textContent=(e.message||"").includes("dm_not_allowed")?"Пользователь запретил новые личные сообщения":"Не удалось открыть чат. Попробуйте позже.";}finally{addEmailNext.disabled=!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(addEmailInput.value.trim());addEmailNext.textContent="Далее";}});

$("chatCreateClose").addEventListener("click",closeCreateChat);
document.querySelectorAll("[data-create-close]").forEach(b=>b.addEventListener("click",closeCreateChat));
document.querySelectorAll("[data-create-back]").forEach(b=>b.addEventListener("click",()=>{const target=b.dataset.createBack;showCreatePane(target==="people"?"createGroupPeople":target==="channel"?"createChannelDetails":target==="chooser"?"createChooser":"createChooser");}));
createOverlay.addEventListener("click",e=>{if(e.target===createOverlay)closeCreateChat();});
$("chatCreateMemberSearch").addEventListener("input",()=>{clearTimeout(createChatSearchTimer);const q=$("chatCreateMemberSearch").value.trim().replace(/^@/,"");if(q.length<2){renderCreateChatPeople([]);return;}createChatSearchTimer=setTimeout(async()=>{const {data,error}=await sb.from("profiles").select("id,display_name,username,avatar_url,deleted_at,is_official,verified_until").is("deleted_at",null).or("username.ilike.*"+q+"*,display_name.ilike.*"+q+"*").neq("id",me.id).limit(30);if(error){$("chatCreatePeople").textContent="Не удалось загрузить пользователей";return;}renderCreateChatPeople(data||[]);},250);});
$("groupPeopleNext").addEventListener("click",()=>{showCreatePane("createGroupDetails");$(createChatKind==="group"?"chatCreateGroupName":"chatCreateChannelName").focus();});
const groupNameInput=$("chatCreateGroupName"),channelNameInput=$("chatCreateChannelName");
function syncCreateNameButtons(){ $("groupCreateSubmit").disabled=!groupNameInput.value.trim(); $("channelDetailsNext").disabled=!channelNameInput.value.trim(); }
groupNameInput.addEventListener("input",syncCreateNameButtons);
channelNameInput.addEventListener("input",syncCreateNameButtons);
$("chatCreateDescription").addEventListener("input",()=>$("channelDescriptionCount").textContent=$("chatCreateDescription").value.length+" / 1000");
$(createChatKind==="group"?"chatCreateGroupAvatar":"chatCreateChannelAvatar").addEventListener("change",e=>{const file=e.target.files&&e.target.files[0];if(!file)return;if(!file.type.startsWith("image/")||file.size>5*1024*1024){toast("Выбери изображение до 5 МБ");e.target.value="";return;}createAvatarPreview(file);});
async function uploadCreatedChatAvatar(chatId){if(!createChatAvatarFile)return null;const ext=(createChatAvatarFile.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";const path="chats/"+chatId+"/"+Date.now()+"."+ext;const {error}=await sb.storage.from("avatars").upload(path,createChatAvatarFile,{upsert:true,contentType:createChatAvatarFile.type});if(error)throw error;const {data}=sb.storage.from("avatars").getPublicUrl(path);const upd=await sb.from("chats").update({photo_path:data.publicUrl}).eq("id",chatId);if(upd.error)throw upd.error;return data.publicUrl;}
async function submitCreatedChat(kind,visibility){const title=$(createChatKind==="group"?"chatCreateGroupName":"chatCreateChannelName").value.trim();const description=kind==="channel"?$("chatCreateDescription").value.trim():"";const username=$("chatCreateUsername").value.trim().toLowerCase();const msg=$(kind==="group"?"chatCreateMessage":"channelVisibilityMessage");if(!title){msg.textContent="Сначала укажи название.";return;}if(kind==="channel"&&visibility==="public"&&!/^[a-z0-9_]{5,32}$/.test(username)){msg.textContent="Для публичного канала нужен юзернейм: 5–32 символа, латиница, цифры и _.";return;}const button=$(kind==="group"?"groupCreateSubmit":"channelFinish");button.disabled=true;button.textContent="Создаём…";msg.textContent="";try{const {data,error}=await sb.rpc("create_group_or_channel",{p_kind:kind,p_title:title,p_description:description,p_member_ids:kind==="group"?[...createChatSelected.keys()]:[],p_visibility:visibility,p_username:visibility==="public"?username:null,p_join_approval:false,p_history_visible:true});if(error)throw error;await uploadCreatedChatAvatar(data);closeCreateChat();await loadAll();openChat(data);toast(kind==="group"?"Группа создана":"Канал создан");}catch(error){const map={username_taken:"Этот юзернейм уже занят.",member_not_found:"Один из участников не найден.",group_needs_members:"Не удалось создать группу.",invalid_public_username:"Проверь юзернейм канала.",description_too_long:"Описание не должно превышать 1000 символов."};msg.textContent=map[error.message]||("Не удалось создать: "+(error.message||"ошибка"));}finally{button.disabled=false;button.textContent=kind==="group"?"Далее":"Продолжить";}}
$("groupCreateSubmit").addEventListener("click",()=>submitCreatedChat("group","private"));
$("channelDetailsNext").addEventListener("click",()=>{if(!$(createChatKind==="group"?"chatCreateGroupName":"chatCreateChannelName").value.trim())return;showCreatePane("createChannelSuccess");});
$("channelFinish").addEventListener("click",()=>submitCreatedChat("channel",document.querySelector('input[name="channelVisibility"]:checked').value));


$("menuBtn").addEventListener("click", (e) => {
  e.stopPropagation();
  const r = e.currentTarget.getBoundingClientRect();
  mainMenu.style.left = r.left + "px"; mainMenu.style.top = (r.bottom + 6) + "px";
  $("mmNight").checked = prefs.theme === "dark";
  mainMenu.classList.toggle("open");
});
$("mmArchive").addEventListener("click", () => go("scrArchive"));
$("mmSettings").addEventListener("click", () => go("scrSettings"));
$("mmAdmin").addEventListener("click", () => { closeMenus(); $("adminOpen").click(); });
$("mmNight").addEventListener("change", (e) => setTheme(e.target.checked ? "dark" : "light"));
document.querySelectorAll(".rail-btn[data-rail]").forEach((b) => b.addEventListener("click", () => {
  closeMenus();
  app.classList.remove("feed-mode");
  $("railFeed").classList.remove("active");
  screenStack = [b.dataset.rail];
  showScreen(b.dataset.rail);
  if (window.innerWidth <= 768 && currentId) closeChat();
}));
const railMeButton=$("railMe");if(railMeButton)railMeButton.remove();
$("railTheme").addEventListener("click", () => setTheme(prefs.theme === "dark" ? "light" : "dark"));
$("railAdmin").addEventListener("click", () => $("adminOpen").click());


// ---------- Настройки: главная ----------
function myProfile() { return (me && profiles[me.id]) || {}; }
function fillSettingsView() {
  const p = myProfile();
  setAvatar($("setAvatarView"), Object.assign({ id: me.id }, p));
  $("setNameView").textContent = p.display_name || "";
  $("setEmailView").textContent = me.email || "";
  $("setHandleView").textContent = p.username ? "@" + p.username : "";
  $("setBioView").textContent = p.bio || "";
  $("setBioRow").style.display = p.bio ? "flex" : "none";
  $("setStatusView").textContent = p.status || "";
  $("setStatusView").style.display = p.status ? "" : "none";
}

// ---------- Мой аккаунт ----------
const setName = $("setName"), setHandle = $("setHandle"), setBio = $("setBio");
function note(id, text, isError) { const n = $(id); n.textContent = text; n.className = "settings-msg" + (isError ? " error" : "") + (n.classList.contains("center") ? " center" : ""); }
async function fillAccount() {
  const p = myProfile();
  setAvatar($("setAvatarEdit"), Object.assign({ id: me.id }, p));
  $("avatarRemove").style.display = p.avatar_url ? "inline" : "none";
  $("acctNameView").textContent = p.display_name || "";
  $("acctStatusView").textContent = p.status || "без статуса";
  $("acctEmailView").textContent = me.email || "";
  setName.value = p.display_name || "";
  setHandle.value = p.username || "";
  setBio.value = p.bio || "";
  $("setStatus").value = p.status || "";
  $("bioCount").textContent = String(200 - setBio.value.length);
  note("setMsg", ""); note("extraMsg", ""); note("emailMsg", ""); note("passMsg", ""); note("phoneMsg", ""); note("deleteAccountMsg", "");
  $("setCurrentPass").value = ""; $("setPass").value = ""; $("setPass2").value = ""; $("setNewEmail").value = "";
  $("setCity").value = ""; $("setBirthday").value = ""; $("setLinkSite").value = "";
  $("setShowExtra").checked = p.show_extra !== false;
  const { data: phoneState, error: phoneStateError } = await sb.functions.invoke("phone-verification", { body: { action: "state" } });
  if (!phoneStateError) {
    $("setCurrentPhone").textContent = phoneState?.verified ? phoneState.phone : "Не подтверждён";
    $("setPhone").value = phoneState?.verified && phoneState.phone ? mrNormalizePhone(phoneState.phone).formatted : "+7";
  }
  // Город, дата рождения и ссылки приходят отдельной функцией (с учётом приватности)
  const { data } = await sb.rpc("get_profile_extra", { ids: [me.id] });
  const extra = data && data[0];
  if (extra) {
    $("setCity").value = extra.city || "";
    $("setBirthday").value = extra.birthday || "";
    const links = extra.links || {};
    $("setLinkSite").value = links.site || "";
    
  }
}
setBio.addEventListener("input", () => { $("bioCount").textContent = String(200 - setBio.value.length); });
$("saveProfile").addEventListener("click", async () => {
  const name = setName.value.trim(), handle = setHandle.value.trim().replace(/^@/, ""), bio = setBio.value.trim();
  const status = $("setStatus").value.trim();
  if (!name) { note("setMsg", "Введите имя", true); return; }
  if (!HANDLE_RULE.test(handle)) { note("setMsg", HANDLE_HELP, true); return; }
  const { error } = await sb.from("profiles")
    .update({ display_name: name, username: handle, bio: bio || null, status: status || null })
    .eq("id", me.id);
  if (error) { note("setMsg", error.code === "23505" ? "Этот юзернейм уже занят" : "Не сохранилось: " + error.message, true); return; }
  Object.assign(profiles[me.id], { display_name: name, username: handle, bio: bio || null, status: status || null });
  $("acctNameView").textContent = name;
  $("acctStatusView").textContent = status || "без статуса";
  note("setMsg", "Сохранено");
  renderAll();
});
$("saveExtra").addEventListener("click", async () => {
  const city = $("setCity").value.trim();
  const birthday = $("setBirthday").value || null;
  const site = $("setLinkSite").value.trim();
  if (site && !/^https?:\/\/.+/i.test(site)) { note("extraMsg", "Сайт должен начинаться с http:// или https://", true); return; }
  const links = {};
  if (site) links.site = site;
  const { error } = await sb.from("profiles")
    .update({ city: city || null, birthday: birthday, links: links, show_extra: $("setShowExtra").checked })
    .eq("id", me.id);
  if (error) { note("extraMsg", "Не сохранилось: " + error.message, true); return; }
  profiles[me.id].city = city || null;
  profiles[me.id].show_extra = $("setShowExtra").checked;
  note("extraMsg", "Сохранено");
});
$("saveEmail").addEventListener("click", async () => {
  const email = $("setNewEmail").value.trim();
  if (!email) { note("emailMsg", "Введите новую почту", true); return; }
  $("saveEmail").disabled = true;
  const { error } = await sb.auth.updateUser(
    { email: email },
    { emailRedirectTo: location.origin + location.pathname },
  );
  $("saveEmail").disabled = false;
  if (error) { note("emailMsg", "Не получилось: " + translateError(error.message), true); return; }
  $("setNewEmail").value = "";
  note("emailMsg", "Письмо для подтверждения отправлено на " + email + ". Адрес сменится после перехода по ссылке.", false);
});
$("savePass").addEventListener("click", async () => {
  const currentPassword=$("setCurrentPass").value,pass=$("setPass").value,pass2=$("setPass2").value;
  if(!currentPassword){note("passMsg","Введите текущий пароль",true);return;}
  if(pass.length<6){note("passMsg","Новый пароль должен быть не короче 6 символов",true);return;}
  if(pass!==pass2){note("passMsg","Новые пароли не совпадают",true);return;}
  $("savePass").disabled=true;
  try{
    const verified=await sb.auth.signInWithPassword({email:me.email,password:currentPassword});
    if(verified.error){note("passMsg","Текущий пароль указан неверно",true);return;}
    const changed=await sb.auth.updateUser({password:pass});
    if(changed.error)throw changed.error;
    $("setCurrentPass").value="";$("setPass").value="";$("setPass2").value="";
    note("passMsg","Пароль успешно изменён");
  }catch(e){note("passMsg","Не удалось сменить пароль: "+translateError(e.message||"Ошибка"),true);}
  finally{$("savePass").disabled=false;}
});

// Фото профиля: обрезаем до квадрата 512×512 и загружаем в хранилище
const avatarFile = $("avatarFile");
$("avatarPick").addEventListener("click", () => avatarFile.click());
$("setAvatarEdit").addEventListener("click", () => avatarFile.click());
function squareJpeg(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(img.width, img.height), size = Math.min(512, s);
      const cv = document.createElement("canvas"); cv.width = cv.height = size;
      cv.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(img.src);
      cv.toBlob((b) => (b ? resolve(b) : reject(new Error("не удалось обработать фото"))), "image/jpeg", 0.88);
    };
    img.onerror = () => reject(new Error("это не картинка"));
    img.src = URL.createObjectURL(file);
  });
}
avatarFile.addEventListener("change", async () => {
  const file = avatarFile.files[0]; avatarFile.value = "";
  if (!file) return;
  note("setMsg", "Загружаем фото...");
  try {
    const blob = await squareJpeg(file);
    const path = me.id + "/avatar.jpg";
    const up = await sb.storage.from("avatars").upload(path, blob, { upsert: true, contentType: "image/jpeg" });
    if (up.error) throw up.error;
    const url = sb.storage.from("avatars").getPublicUrl(path).data.publicUrl + "?v=" + Date.now();
    const { error } = await sb.from("profiles").update({ avatar_url: url }).eq("id", me.id);
    if (error) throw error;
    profiles[me.id].avatar_url = url;
    fillAccount(); note("setMsg", "Фото обновлено"); renderAll();
  } catch (e) { note("setMsg", "Не получилось: " + (e.message || e), true); }
});
$("avatarRemove").addEventListener("click", async () => {
  if (!confirm("Удалить фото профиля?")) return;
  await sb.storage.from("avatars").remove([me.id + "/avatar.jpg"]);
  const { error } = await sb.from("profiles").update({ avatar_url: null }).eq("id", me.id);
  if (error) { note("setMsg", "Не получилось: " + error.message, true); return; }
  profiles[me.id].avatar_url = null;
  fillAccount(); renderAll();
});

// ---------- Конфиденциальность ----------
function fillPrivacy() {
  const p = myProfile();
  document.querySelectorAll('[name="lsPriv"]').forEach((r) => { r.checked = r.value === (p.last_seen_privacy || "everyone"); });
  document.querySelectorAll('[name="dmPriv"]').forEach((r) => { r.checked = r.value === (p.allow_dm || "everyone"); });
  document.querySelectorAll('[name="phonePriv"]').forEach((r) => { r.checked = r.value === (p.phone_privacy || "nobody"); });
  $("blockedCount").textContent = blocked.size ? String(blocked.size) : "";
  note("privMsg", "");
}
[["lsPriv", "last_seen_privacy"], ["dmPriv", "allow_dm"], ["phonePriv", "phone_privacy"]].forEach(([name, col]) => {
  document.querySelectorAll('[name="' + name + '"]').forEach((r) => r.addEventListener("change", async () => {
    const { data, error } = await sb.from("profiles").update({ [col]: r.value }).eq("id", me.id).select("id, " + col).maybeSingle();
    if (error || !data) { note("privMsg", "Не сохранилось: " + (error?.message || "профиль не обновлён"), true); fillPrivacy(); return; }
    profiles[me.id][col] = data[col];
    note("privMsg", "Сохранено");
    if (col === "last_seen_privacy") refreshPresence();
  }));
});
async function renderBlocked() {
  const list = $("blockedList");
  if (!list || !me) return;
  await loadProfiles([...blocked].filter((id) => !profiles[id]));
  list.innerHTML = "";
  if (!blocked.size) { list.append(el("div", "list-note", "Список пуст. Заблокировать человека можно в его профиле.")); return; }
  blocked.forEach((uid) => {
    const p = profiles[uid] || { id: uid, display_name: "Пользователь", username: "" };
    const item = el("div", "chat-item");
    item.append(makeAvatar(p, ""));
    const info = el("div", "chat-info");
    info.append(el("div", "chat-name", p.display_name), el("div", "chat-last", p.username ? "@" + p.username : ""));
    const b = el("button", "link-btn", "Разблокировать");
    b.addEventListener("click", () => setBlocked(uid, false));
    item.append(info, b);
    list.append(item);
  });
}

// ---------- Уведомления ----------
function fillNotif() {
  $("notifMsgs").checked = prefs.notifMsgs; $("notifSound").checked = prefs.sound;
  if (typeof refreshPushUi === "function") refreshPushUi();
}
$("notifMsgs").addEventListener("change", async (e) => {
  prefs.notifMsgs = e.target.checked; savePrefs();
  if (prefs.notifMsgs && "Notification" in window && Notification.permission === "default") await Notification.requestPermission();
});
$("notifSound").addEventListener("change", (e) => { prefs.sound = e.target.checked; savePrefs(); if (prefs.sound) playSound(); });

// ---------- Оформление ----------
const themeBtns = document.querySelectorAll(".theme-btn");
function setTheme(theme) {
  prefs.theme = theme; savePrefs();
  document.documentElement.dataset.theme = theme;
  themeBtns.forEach((b) => b.classList.toggle("active", b.dataset.theme === theme));
  try { localStorage.removeItem("theme"); } catch (e) {}
}
themeBtns.forEach((b) => b.addEventListener("click", () => setTheme(b.dataset.theme)));
function applyScale(v) {
  prefs.scale = v;
  document.documentElement.style.setProperty("--msg-scale", v / 100);
  $("scaleLabel").textContent = "Размер текста сообщений: " + v + "%";
  $("setScale").value = v;
}
$("setScale").addEventListener("input", () => { applyScale(Number($("setScale").value)); savePrefs(); try { localStorage.removeItem("scale"); } catch (e) {} });
function fillAppearance() {
  $("enterSend").checked = prefs.enterSend;
  const box = $("wallpapers"); box.innerHTML = "";
  WALLPAPERS.forEach((w, i) => {
    const b = el("button", "wp" + (i === prefs.wallpaper ? " active" : ""));
    b.dataset.wall = w; b.title = "Фон " + (i + 1);
    b.addEventListener("click", () => { prefs.wallpaper = i; savePrefs(); fillAppearance(); renderMessages(); });
    box.append(b);
  });
}
$("enterSend").addEventListener("change", (e) => { prefs.enterSend = e.target.checked; savePrefs(); });
setTheme(prefs.theme);
applyScale(prefs.scale);

// ===================== Профиль собеседника =====================
function openInfo() {
  infoPanel.classList.add("open");
  app.classList.add("info-open", "profile-fullscreen");
  refreshInfo();
  const c = currentChat();
  const target = c && c.type === "private" ? otherUserId(c) : null;
  if (target && target !== me.id) {
    sb.rpc("record_profile_visit", { profile_id: target }).then(({ error }) => {
      if (error) console.warn("Profile visit was not recorded:", error);
    });
  }
}
function closeInfo() { infoPanel.classList.remove("open"); app.classList.remove("info-open", "profile-fullscreen"); }
function infoRow(icon, main, sub, onClick) {
  const r = el(onClick ? "button" : "div", "tg-row" + (onClick ? " click" : ""));
  r.append(svgEl(icon, "ii plain"));
  const t = el("div"); t.append(el("div", "row-main", main), el("div", "tg-sub", sub)); r.append(t);
  if (onClick) r.addEventListener("click", onClick);
  return r;
}
function infoAction(icon, label, action, danger) {
  const b = el("button", "tg-item" + (danger ? " danger" : ""));
  b.append(svgEl(icon, "ii plain")); b.append(document.createTextNode(label));
  b.addEventListener("click", action);
  return b;
}
function fmtBirthday(iso) {
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
}

// Город, дата рождения и ссылки: отдельный запрос, учитывает настройку приватности
async function fillInfoExtra(p, rows) {
  const chatId = currentId;
  const { data } = await sb.rpc("get_profile_extra", { ids: [p.id] });
  const extra = data && data[0];
  if (!extra || currentId !== chatId) return;
  if (extra.city) rows.append(infoRow(ICONS.info, extra.city, "Город"));
  if (extra.birthday) rows.append(infoRow(ICONS.info, fmtBirthday(extra.birthday), "Дата рождения"));
  if (extra.phone) rows.append(infoRow(ICONS.info, extra.phone, "Телефон", () => copyText(extra.phone, "Номер телефона скопирован")));
  const links = extra.links || {};
  if (links.site) rows.append(infoRow(ICONS.at, links.site, "Сайт", () => copyText(links.site, "Ссылка скопирована")));
}

const CHAT_REACTION_CHOICES = ["❤️","👍","👎","🔥","🎉","😁","😢","😡","🥰","🤔","👏","💯","⚡","👀","🙏","💔"];
function openChatSettings(c) {
  const old = document.querySelector(".chat-settings-overlay"); if (old) old.remove();
  const overlay = el("div","chat-settings-overlay");
  const dialog = el("section","chat-settings-dialog");
  dialog.innerHTML = '<div class="chat-settings-top"><div><span class="chat-settings-kicker">УПРАВЛЕНИЕ</span><h2>Настройки '+(c.type==="channel"?"канала":"чата")+'</h2></div><button type="button" class="chat-settings-close" id="csClose" aria-label="Закрыть">×</button></div>'+
    '<label>Название</label><input id="csTitle" maxlength="80">'+
    '<label>Описание</label><textarea id="csDescription" maxlength="1000"></textarea>'+
    '<label>' +(c.type==="channel"?"Тип канала":"Тип чата") + '</label><select id="csVisibility"><option value="private">Приватный</option><option value="public">Публичный</option></select>'+
    (c.type==="channel"?'<label>Юзернейм (смена раз в 14 дней)</label><input id="csUsername" maxlength="32" placeholder="username">':"")+
    '<label class="setting-check"><input id="csApproval" type="checkbox"> Принимать '+(c.type==="channel"?"подписчиков":"участников")+' только по заявке</label>'+
    '<label class="setting-check"><input id="csHistory" type="checkbox"> Показывать историю новым '+(c.type==="channel"?"подписчикам":"участникам")+'</label>'+
    '<label>Медленный режим</label><select id="csSlow"><option value="0">Выключен</option><option value="5">5 секунд</option><option value="10">10 секунд</option><option value="15">15 секунд</option><option value="30">30 секунд</option><option value="60">1 минута</option><option value="300">5 минут</option></select>'+
    '<label class="setting-check"><input id="csMedia" type="checkbox"> Разрешить отправку медиа</label>'+
    '<label class="setting-check"><input id="csReactionsEnabled" type="checkbox"> Разрешить реакции</label>'+
    '<div class="cs-section-title">Сообщения и контент</div>'+
    '<label class="setting-check"><input id="csPolls" type="checkbox"> Разрешить опросы</label>'+
    '<label class="setting-check"><input id="csLinks" type="checkbox"> Разрешить ссылки</label>'+
    '<label class="setting-check"><input id="csProtect" type="checkbox"> Защитить контент от копирования и пересылки</label>'+
    '<label class="setting-check" id="csSignWrap"><input id="csSign" type="checkbox"> Подписывать публикации названием канала</label>'+
    '<label class="setting-check"><input id="csHideMembers" type="checkbox"> Скрывать список '+(c.type==="channel"?"подписчиков":"участников")+'</label>'+
    '<div class="cs-section-title">Реакции</div>'+
    '<label>Разрешённые эмодзи реакций</label><div class="reaction-grid" id="csReactions"></div>'+
    '<div class="cs-section-title">Личные настройки на этом устройстве</div>'+
    '<label class="setting-check"><input id="csHidePreview" type="checkbox"> Скрывать текст сообщений в списке чатов</label>'+
    '<label class="setting-check"><input id="csCompact" type="checkbox"> Компактный вид сообщений</label>'+
    '<label class="setting-check"><input id="csEnterSend" type="checkbox"> Enter отправляет сообщение (Shift+Enter — новая строка)</label>'+
    '<div class="chat-settings-note">Эти параметры видны только вам и не меняют настройки остальных участников.</div>'+
    '<div class="chat-settings-error" id="csError"></div><div class="chat-settings-actions"><button type="button" id="csCancel">Отмена</button><button type="button" class="primary" id="csSave">Сохранить</button></div>';
  overlay.append(dialog); document.body.append(overlay);
  const $c=id=>dialog.querySelector("#"+id);
  $c("csTitle").value=c.title||""; $c("csDescription").value=c.description||"";
  $c("csVisibility").value=c.visibility||"private"; if($c("csUsername"))$c("csUsername").value=c.username||"";
  $c("csApproval").checked=!!c.joinApproval; $c("csHistory").checked=c.historyVisible!==false;
  $c("csSlow").value=String(c.slowModeSeconds||0); $c("csMedia").checked=c.canSendMedia!==false;
  $c("csReactionsEnabled").checked=c.reactionsEnabled!==false;
  const localSettings=getChatPrefs(c.id);
  $c("csHidePreview").checked=!!localSettings.hidePreview;
  $c("csCompact").checked=!!localSettings.compact;
  $c("csEnterSend").checked=localSettings.enterSend===undefined?!!prefs.enterSend:!!localSettings.enterSend;
  $c("csPolls").checked=c.allowPolls!==false;$c("csLinks").checked=c.allowLinks!==false;$c("csProtect").checked=!!c.protectContent;$c("csSign").checked=!!c.signMessages;$c("csHideMembers").checked=!!c.hideMemberList;$c("csSignWrap").hidden=c.type!=="channel";
  CHAT_REACTION_CHOICES.forEach(emoji=>{const label=el("label");const cb=el("input");cb.type="checkbox";cb.value=emoji;cb.checked=(c.allowedReactions||[]).includes(emoji);label.append(cb,document.createTextNode(emoji));$c("csReactions").append(label);});
  $c("csVisibility").addEventListener("change",()=>{if($c("csUsername"))$c("csUsername").placeholder=$c("csVisibility").value==="public"?"Обязательно, 5–32 символа":"Необязательно";});
  $c("csCancel").onclick=()=>overlay.remove();
  $c("csClose").onclick=()=>overlay.remove();
  overlay.addEventListener("click",e=>{if(e.target===overlay)overlay.remove();});
  $c("csSave").onclick=async()=>{
    const button=$c("csSave"),username=c.type==="channel"?($c("csUsername")?.value.trim().toLowerCase()||""):null;
    button.disabled=true;button.textContent="Сохраняем…";$c("csError").textContent="";
    try{
      saveChatPrefs(c.id,{hidePreview:$c("csHidePreview").checked,compact:$c("csCompact").checked,enterSend:$c("csEnterSend").checked});
      const {error}=await sb.rpc("update_chat_settings",{p_chat_id:c.id,p_title:$c("csTitle").value.trim(),p_description:$c("csDescription").value,p_username:username,p_visibility:$c("csVisibility").value,p_join_approval:$c("csApproval").checked,p_history_visible:$c("csHistory").checked,p_slow_mode_seconds:Number($c("csSlow").value),p_reactions_enabled:$c("csReactionsEnabled").checked,p_can_send_media:$c("csMedia").checked,p_allowed_reactions:[...$c("csReactions").querySelectorAll("input:checked")].map(x=>x.value),p_allow_polls:$c("csPolls").checked,p_allow_links:$c("csLinks").checked,p_protect_content:$c("csProtect").checked,p_sign_messages:$c("csSign").checked,p_hide_member_list:$c("csHideMembers").checked});
      if(error)throw error;
      overlay.remove();await loadAll();if(currentId===c.id)refreshInfo();toast("Настройки сохранены");
    }catch(error){const m={username_cooldown:"Юзернейм можно менять раз в 14 дней.",username_taken:"Этот юзернейм уже занят.",invalid_public_username:"Публичный юзернейм: 5–32 символа, латиница, цифры и _.",not_allowed:"Недостаточно прав для изменения настроек."};$c("csError").textContent=m[error.message]||error.message||"Не удалось сохранить";button.disabled=false;button.textContent="Сохранить";}
  };
}

function refreshInfo() {
  currentContentTab = currentContentTab || "all";
  if (!infoPanel.classList.contains("open")) return;
  const c = currentChat();
  if (!c) { closeInfo(); return; }
  const p = c.type === "private" ? profiles[otherUserId(c)] : null;
  const infoTitle = infoPanel.querySelector(".info-title");
  if (infoTitle) infoTitle.textContent = c.type === "private" ? "Профиль" : c.type === "channel" ? "Канал" : c.type === "group" ? "Группа" : "Информация";
  const av = $("infoAvatar");
  setAvatar(av, c);
  av.onclick = () => { if (p && p.avatar_url) { $("photoViewerImg").src = p.avatar_url; $("photoViewer").classList.add("open"); } };
  const canEditChatPhoto=["group","channel"].includes(c.type)&&["owner","admin"].includes(c.role);
  if(canEditChatPhoto){
    av.classList.add("profile-avatar-editable");
    const edit=el("button","profile-avatar-edit","✎");edit.type="button";edit.title="Изменить фото";
    edit.addEventListener("click",e=>{e.stopPropagation();const picker=el("input");picker.type="file";picker.accept="image/*";picker.onchange=async()=>{const file=picker.files&&picker.files[0];if(!file)return;if(!file.type.startsWith("image/")||file.size>5*1024*1024){toast("Выберите изображение до 5 МБ");return;}edit.disabled=true;try{const ext=(file.name.match(/\.([a-z0-9]{2,5})$/i)||[])[1]||"jpg";const path=c.id+"/profile-"+Date.now()+"."+ext;const up=await sb.storage.from("avatars").upload(path,file,{contentType:file.type,upsert:true});if(up.error)throw up.error;const pub=sb.storage.from("avatars").getPublicUrl(path);const upd=await sb.from("chats").update({photo_path:pub.data.publicUrl}).eq("id",c.id);if(upd.error)throw upd.error;c.photo_path=pub.data.publicUrl;refreshInfo();renderChatList();toast("Фото обновлено");}catch(err){toast("Не удалось изменить фото: "+(err.message||"ошибка"));}finally{edit.disabled=false;}};picker.click();});
    av.append(edit);
  }
  $("infoName").innerHTML = ""; $("infoName").append(el("span", "", chatTitle(c)));
  if (isSystemChat(c) && !c.isOfficial) $("infoName").append(svgEl(ICONS.verified, "vbadge"));
  const profileVerified=verifiedChannelBadge(c);if(profileVerified)$("infoName").append(profileVerified);
  const st = chatStatus(c);
  $("infoStatus").textContent = st.text; $("infoStatus").className = "pc-status" + (st.online ? " online" : "");

  const rows = $("infoRows"); rows.innerHTML = "";
  if (p && p.deleted_at) {
    rows.append(infoRow(ICONS.info, "Этот аккаунт удалён из MessageRoom. Его старые сообщения и упоминания больше не связаны с активным профилем.", "Пользователь удалён"));
  } else if (p) {
    if (p.status) rows.append(infoRow(ICONS.info, p.status, "Статус"));
    rows.append(infoRow(ICONS.at, "@" + p.username, "Имя пользователя", () => copyText("@" + p.username, "Имя пользователя скопировано")));
    if (p.bio) rows.append(infoRow(ICONS.info, p.bio, "О себе"));
    fillInfoExtra(p, rows);
  } else if (c.type === "private") {
    rows.append(infoRow(ICONS.info, "Этот аккаунт удалён или больше недоступен.", "Пользователь удалён"));
  } else if (["group","channel"].includes(c.type)) {
    if (c.description) rows.append(infoRow(ICONS.info,c.description,"Описание"));
  } else if (isSystemChat(c)) {
    rows.append(infoRow(ICONS.info, c.type === "notice" ? "Персональные сообщения от администрации и модерации. Ответить или удалить этот чат нельзя." : "Официальные новости и уведомления MessageRoom. Писать в этот чат может только администратор.", "Описание"));
  }
  const quick=$("profileQuickActions");if(quick){quick.innerHTML="";
    const addQuick=(label,fn)=>{const b=el("button","profile-quick-btn",label);b.type="button";b.addEventListener("click",fn);quick.append(b);};
    const openMore=()=>{
      const existing=quick.querySelector(".profile-more-menu");if(existing){existing.remove();return;}
      const menu=el("div","profile-more-menu");
      const addItem=(label,fn,danger=false)=>{const b=el("button","tg-item"+(danger?" danger":""),label);b.type="button";b.addEventListener("click",()=>{menu.remove();fn();});menu.append(b);};
      if(c.type==="private"){
        addItem("Поделиться контактом",()=>copyText(location.origin+location.pathname+"?startchat="+encodeURIComponent(otherUserId(c)),"Ссылка на чат скопирована"));
        addItem("Добавить в папку",()=>mrPickFolderForChat(c));
        addItem("Найти",()=>mrOpenProfileSearch(c));
        addItem("Стереть переписку",()=>clearChat(c,false),true);
        addItem(blocked.has(otherUserId(c))?"Разблокировать":"Заблокировать",()=>setBlocked(otherUserId(c),!blocked.has(otherUserId(c))),true);
        addItem("Удалить чат",()=>clearChat(c,true),true);
      }else if(c.type==="group"){
        addItem("Добавить в папку",()=>mrPickFolderForChat(c));
        addItem("Найти",()=>mrOpenProfileSearch(c));
        addItem("Стереть переписку",()=>clearChat(c,false),true);
        addItem("Выйти и пожаловаться",()=>leaveChat(c),true);
      }else if(c.type==="channel"){
        addItem("Добавить в папку",()=>mrPickFolderForChat(c));
        addItem("Найти",()=>mrOpenProfileSearch(c));
        if(c.role==="owner"&&!c.isVerified)addItem("Подать заявку на подтверждение",()=>openChannelVerificationRequest(c));
        if(c.role==="owner"&&c.isVerified)addItem("Канал подтверждён в MessageRoom",()=>toast("Этот канал уже подтверждён в MessageRoom"));
        addItem("Выйти и пожаловаться",()=>leaveChat(c),true);
      }
      const close=el("button","link-btn","Закрыть");close.type="button";close.addEventListener("click",()=>menu.remove());menu.append(close);
      quick.append(menu);
    };
    if(c.type==="private"){
      addQuick("Чат",()=>closeInfo());
      addQuick("Звонок",()=>{$("callAudioButton")?.click();});
      addQuick("Видео",()=>{$("callVideoButton")?.click();});
      addQuick("Звук",()=>setChatFlag(c,"muted",!c.muted));
      addQuick("Ещё",openMore);
    }else if(["group","channel"].includes(c.type)){
      addQuick("Ещё",openMore);
    }
  }
  const profileTabs = $("chatContentTabs");
  if (profileTabs) {
    const commonTab=$("profileCommonTab");if(commonTab)commonTab.hidden=c.type!=="private";
    profileTabs.style.display = "flex";
    const memberLabel=$("profileMembersTab"); if(memberLabel) memberLabel.textContent=c.type==="channel"?"Подписчики":"Участники";
    const membersTab=$("profileMembersTab");if(membersTab)membersTab.hidden=!["group","channel"].includes(c.type);
    const memberTab = $("profileMembersTab");
    if (memberTab) memberTab.textContent = c.type === "channel" ? "Подписчики" : "Участники";
    if(currentContentTab==="all" || (currentContentTab==="common" && c.type!=="private") || (currentContentTab==="members" && !["group","channel"].includes(c.type))) currentContentTab="media";
    profileTabs.querySelectorAll("[data-content-tab]").forEach(b => b.classList.toggle("active", b.dataset.contentTab === currentContentTab));
  }
  showProfileContentTab(c, currentContentTab);
  const tg = el("label", "tg-item toggle");
  tg.append(svgEl(ICONS.bell, "ii plain"), document.createTextNode("Уведомления"));
  const cb = el("input"); cb.type = "checkbox"; cb.checked = !c.muted;
  cb.addEventListener("change", () => setChatFlag(c, "muted", !cb.checked));
  tg.append(cb, el("i", "switch"));
  rows.append(tg);

  const acts = $("infoActions"); acts.innerHTML = "";
  if (["group","channel"].includes(c.type) && ["owner","admin"].includes(c.role)) acts.append(infoAction(ICONS.info,"Настройки "+(c.type==="channel"?"канала":"группы"),()=>openChatSettings(c)));
  if(["group","channel"].includes(c.type)&&c.role==="owner"){
    acts.append(infoAction(ICONS.trash,"Удалить "+(c.type==="channel"?"канал":"группу")+" для всех",()=>deleteChatForEveryone(c),true));
  }
  if (["group","channel"].includes(c.type)) acts.append(infoAction(ICONS.info,c.type==="channel"?"Подписчики":"Участники",()=>{currentContentTab="members";const tabs=$("chatContentTabs");if(tabs){tabs.querySelectorAll("[data-content-tab]").forEach(b=>b.classList.toggle("active",b.dataset.contentTab==="members"));}showProfileContentTab(c,"members");}));
  // Действия управления перепиской находятся в меню «Ещё», как в MAX.
  // В этой области оставляем только информацию и специальные настройки чата.
  if (p) {
    const closeFriendButton = infoAction(ICONS.info, "Близкие друзья…", async () => {
      closeFriendButton.disabled = true;
      const { data: existing, error: lookupError } = await sb.from("close_friends")
        .select("friend_id").eq("friend_id", p.id).maybeSingle();
      if (lookupError) {
        toast("Не удалось проверить список близких друзей");
        closeFriendButton.disabled = false;
        return;
      }
      if (existing) {
        const { error } = await sb.from("close_friends").delete().eq("friend_id", p.id);
        if (error) toast("Не удалось удалить пользователя из близких друзей");
        else toast("Пользователь удалён из близких друзей");
      } else {
        const { error } = await sb.from("close_friends").insert({ owner_id: me.id, friend_id: p.id });
        if (error) toast("Не удалось добавить пользователя в близкие друзья");
        else toast("Пользователь добавлен в близкие друзья");
      }
      closeFriendButton.disabled = false;
      refreshInfo();
    });
    closeFriendButton.dataset.closeFriend = "1";
    acts.append(closeFriendButton);
    sb.from("close_friends").select("friend_id").eq("friend_id", p.id).maybeSingle().then(({ data, error }) => {
      if (!error && closeFriendButton.isConnected) {
        closeFriendButton.lastChild.textContent = data ? "Убрать из близких друзей" : "Добавить в близкие друзья";
      }
    });
  }
}

async function showChatMembers(c) {
 const rows=$("infoRows");rows.innerHTML='<div class="info-row">Загружаем список…</div>';
 const {data,error}=await sb.rpc("get_chat_member_profiles",{p_chat_id:c.id});
 if(error){rows.innerHTML="";rows.append(el("div","info-row","Не удалось загрузить список"));toast(error.message||"Ошибка загрузки");return;}
 rows.innerHTML="";rows.append(el("div","settings-title",(c.type==="channel"?"Подписчики":"Участники")+" · "+(data||[]).length));
 (data||[]).forEach(member=>{const row=el("div","chat-member-row");const avatar=makeAvatar({id:member.user_id,display_name:member.display_name||"Пользователь",avatar_url:member.avatar_url});const meta=el("div","chat-member-meta");meta.append(el("strong","",member.display_name||"Пользователь"));if(member.username)meta.append(el("small","","@"+member.username));row.append(avatar,meta,el("span","chat-member-role",({owner:"Владелец",admin:"Администратор",member:c.type==="channel"?"Подписчик":"Участник"})[member.role]||"Участник"));rows.append(row);});
}
async function showCommonChats(c){
 const rows=$("infoRows");if(!rows)return;rows.innerHTML='<div class="info-row">Загружаем общие группы…</div>';
 const other=otherUserId(c);if(!other){rows.textContent="Нет общих чатов";return;}
 try{const {data:mine,error}=await sb.from("chat_members").select("chat_id").eq("user_id",me.id);if(error)throw error;
 const ids=(mine||[]).map(x=>x.chat_id).filter(id=>id!==c.id);if(!ids.length){rows.textContent="Общих групп пока нет";return;}
 const {data:theirs,error:e2}=await sb.from("chat_members").select("chat_id").eq("user_id",other).in("chat_id",ids);if(e2)throw e2;
 const common=chats.filter(x=>(theirs||[]).some(t=>t.chat_id===x.id)&&["group","channel"].includes(x.type));rows.innerHTML="";
 if(!common.length){rows.textContent="Общих групп пока нет";return;}
 common.forEach(x=>{const b=el("button","chat-member-row profile-content-item");b.type="button";b.append(makeAvatar(x),el("strong","",chatTitle(x)));b.addEventListener("click",()=>{closeInfo();openChat(x.id);});rows.append(b);});
 }catch(e){rows.textContent="Не удалось загрузить общие чаты";}
}
function mrPickFolderForChat(c){
 const overlay=el("div","mr-folder-picker"),panel=el("section","mr-folder-picker-panel");panel.append(el("strong","","Добавить в папку"));
 if(!customChatFolders.length)panel.append(el("p","","Папок пока нет. Создайте папку во вкладке чатов."));
 customChatFolders.forEach(f=>{const b=el("button","tg-item",f.name);b.type="button";b.addEventListener("click",()=>{if(!f.chatIds.includes(c.id))f.chatIds.push(c.id);saveCustomFolders();renderChatList();overlay.remove();toast("Добавлено в папку «"+f.name+"»");});panel.append(b);});
 const close=el("button","link-btn","Закрыть");close.type="button";close.addEventListener("click",()=>overlay.remove());panel.append(close);
 overlay.append(panel);overlay.addEventListener("click",e=>{if(e.target===overlay)overlay.remove();});document.body.append(overlay);
}
function openChatReport(c){
 const overlay=el("div","mr-report-overlay"),panel=el("section","mr-report-panel");panel.append(el("h3","","Пожаловаться на канал"),el("p","","Вы можете выбрать причину, чтобы отправить жалобу."));
 const reasons=[["spam","Спам"],["scam","Мошенничество"],["violence","Насилие"],["adult","Неприемлемый контент"],["copyright","Нарушение авторских прав"],["other","Другое"]];
 const group=el("div","mr-report-reasons");let selected="",send=el("button","save-btn","Отправить жалобу");send.type="button";send.disabled=true;
 reasons.forEach(([v,label])=>{const b=el("button","tg-item",label);b.type="button";b.addEventListener("click",()=>{selected=v;group.querySelectorAll("button").forEach(x=>x.classList.toggle("active",x===b));send.disabled=false;});group.append(b);});
 const detail=el("textarea","");detail.placeholder="Комментарий (необязательно)";detail.maxLength=500;
 const footer=el("div","mr-report-footer"),cancel=el("button","link-btn","Закрыть");cancel.type="button";cancel.addEventListener("click",()=>overlay.remove());
 send.addEventListener("click",async()=>{send.disabled=true;const {error}=await sb.rpc("report_chat",{p_chat_id:c.id,p_reason:selected,p_details:detail.value.trim()});if(error){toast("Не удалось отправить жалобу: "+error.message);send.disabled=false;return;}overlay.remove();toast("Жалоба отправлена");});
 footer.append(cancel,send);panel.append(group,detail,footer);overlay.append(panel);overlay.addEventListener("click",e=>{if(e.target===overlay)overlay.remove();});document.body.append(overlay);
}
function mrOpenProfileSearch(c){
 if(!c)return;
 // Закрываем полноэкранную карточку и показываем поиск прямо в текущей переписке.
 closeInfo();
 if(currentId!==c.id)openChat(c.id);
 let bar=$("chatInlineSearch");
 if(!bar){
  bar=el("section","chat-inline-search");bar.id="chatInlineSearch";
  const head=el("div","chat-inline-search-head");
  const field=el("input","");field.id="chatInlineSearchInput";field.type="search";field.placeholder="Поиск по сообщениям";field.autocomplete="off";
  const close=el("button","chat-inline-search-close","×");close.type="button";close.setAttribute("aria-label","Закрыть поиск");
  const results=el("div","chat-inline-search-results");results.id="chatInlineSearchResults";
  head.append(field,close);bar.append(head,results);
  close.addEventListener("click",()=>bar.remove());
  field.addEventListener("input",()=>{
   clearTimeout(mrInlineSearchTimer);
   mrInlineSearchTimer=setTimeout(()=>mrRunInlineChatSearch(c.id,field.value,results),250);
  });
  const header=$("chatHeader");
  if(header&&header.parentNode)header.parentNode.insertBefore(bar,header.nextSibling);
 }
 const field=$("chatInlineSearchInput");
 if(field){field.value="";field.focus();}
 $("chatInlineSearchResults").innerHTML='<div class="chat-inline-search-hint">Введите слово или фразу для поиска в этой переписке</div>';
}
let mrInlineSearchTimer=null;
async function mrRunInlineChatSearch(chatId,query,results){
 const q=String(query||"").trim();if(!q){results.innerHTML='<div class="chat-inline-search-hint">Введите слово или фразу для поиска</div>';return;}
 results.innerHTML='<div class="chat-inline-search-hint">Ищем сообщения…</div>';
 try{
  const term=q.replace(/[%,()\\\\]/g," ").trim();if(!term){results.textContent="Введите текст для поиска";return;}
  const {data,error}=await sb.from("messages").select("id,chat_id,sender_id,text,created_at,media_path,media_type,voice_path").eq("chat_id",chatId).or("text.ilike.%"+term+"%,media_path.ilike.%"+term+"%").order("created_at",{ascending:false}).limit(50);
  if(error)throw error;
  results.innerHTML="";
  (data||[]).forEach(m=>{
   const item=el("button","chat-inline-search-result");
   const who=el("strong","",nameOf(m.sender_id));
   const body=el("span","",m.text|| (m.media_path?"📎 Вложение":m.voice_path?"🎤 Голосовое сообщение":"Сообщение"));
   const date=el("small","",new Date(m.created_at).toLocaleString("ru-RU"));
   item.append(who,body,date);
   item.addEventListener("click",()=>{
    $("chatInlineSearch")?.remove();
    const node=messagesBox.querySelector('.message[data-id="'+CSS.escape(m.id)+'"]');
    if(node){node.scrollIntoView({behavior:"smooth",block:"center"});node.classList.add("search-result-highlight");setTimeout(()=>node.classList.remove("search-result-highlight"),1800);}
    else toast("Сообщение найдено, но оно не загружено в текущую историю");
   });
   results.append(item);
  });
  if(!data?.length)results.textContent="Ничего не найдено";
 }catch(error){results.textContent="Ошибка поиска: "+(error.message||"попробуйте ещё раз");}
}
function showProfileContentTab(c,tab){
 if(tab==="all") tab="media";
 const rows=$("infoRows");if(!rows)return;rows.innerHTML="";
 if(tab==="common"){if(c.type==="private")showCommonChats(c);return;}
 if(tab==="members"){if(["group","channel"].includes(c.type))showChatMembers(c);return;}
 const msgs=(c.messages||[]).slice().sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
 const filtered=msgs.filter(m=>tab==="all"?true:tab==="media"?!!m.media_path&&["image","video"].includes(m.media_type):tab==="files"?!!m.media_path&&!["image","video"].includes(m.media_type):tab==="voice"?!!m.voice_path:tab==="links"?/https?:/.test(m.text||""):false);
 if(!filtered.length){rows.append(el("div","info-row",({all:"Сообщений пока нет",media:"Медиа пока нет",files:"Файлов пока нет",voice:"Голосовых пока нет",links:"Ссылок пока нет"})[tab]||"Пусто"));return;}
 filtered.forEach(m=>{const row=el("div","chat-member-row profile-content-item"),content=el("div","chat-member-meta");content.append(el("small","",nameOf(m.sender_id)),el("small","",fmtTime(m.created_at)));if(m.text)content.append(el("div","",m.text));if(m.media_path)appendMediaPreview(content,m.media_path,m.media_type,"chat-media");if(m.voice_path)content.append(voicePlayer(m.voice_path,m.voice_ms));row.append(content);rows.append(row);});
}
document.addEventListener("click",e=>{const tab=e.target.closest("#chatContentTabs [data-content-tab]");if(!tab)return;const c=currentChat();if(!c)return;if(tab.dataset.contentTab==="members"&&!["group","channel"].includes(c.type))return;currentContentTab=tab.dataset.contentTab||"all";document.querySelectorAll("#chatContentTabs [data-content-tab]").forEach(b=>b.classList.toggle("active",b===tab));showProfileContentTab(c,currentContentTab);});

$("chatHeader").addEventListener("click", (e) => {
  if (e.target.closest("#backBtn")) return;
  if (e.target.closest("#headInfoBtn") && infoPanel.classList.contains("open")) { closeInfo(); return; }
  if (currentChat()) openInfo();
});
$("infoClose").addEventListener("click", closeInfo);
const photoViewer = $("photoViewer");
if (photoViewer) photoViewer.addEventListener("click", () => photoViewer.classList.remove("open"));

// Нажатие на уведомление: открыть нужный чат
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (e.data && e.data.openChat && chats.some((c) => c.id === e.data.openChat)) openChat(e.data.openChat);
  });
}

// ===================== Лента постов =====================

function isFeedOpen() { return app.classList.contains("feed-mode"); }

function scheduleFeedReload() {
  clearTimeout(feedReloadTimer);
  feedReloadTimer = setTimeout(() => { if (isFeedOpen()) loadFeed(); }, 400);
}

function enterFeed() {
  screenStack = [];
  document.querySelectorAll("#left > .screen").forEach((screen) => { screen.classList.remove("active"); screen.hidden = true; });
  app.classList.add("feed-mode");
  $("feedScreen").style.display = "flex";
  app.classList.remove("in-chat");
  document.querySelectorAll(".rail-btn[data-rail]").forEach((b) => b.classList.remove("active"));
  $("railFeed").classList.add("active");
  loadFeed();
}

function exitFeed() {
  app.classList.remove("feed-mode");
  $("feedScreen").style.removeProperty("display");
  $("railFeed").classList.remove("active");
  screenStack = ["scrChats"];
  showScreen("scrChats");
  document.querySelector('.rail-btn[data-rail="scrChats"]').classList.add("active");
}

async function loadFeed() {
  if(feedBusy){feedReloadRequested=true;return;}
  feedBusy=true;const list=$("feedList");
  if(!feedPosts.length)list.innerHTML='<div class="no-posts">Загружаем публикации всех пользователей…</div>';
  try{
    // Сначала обновляем статус, но ошибка таблицы скрытых авторов не должна
    // ломать саму ленту и сортировку.
    try { await loadStatus(); } catch (statusError) { console.warn("Feed status unavailable:", statusError); }
    updateFeedComposer();
    const {data,error}=await sb.from("posts")
      .select("id, author_id, text, created_at, edited_at, voice_path, voice_ms, media_path, media_type, media_mime, media_size, media_duration_ms")
      .order("created_at",{ascending:false}).limit(100);
    if(error)throw error;
    const {data:hiddenRows,error:hiddenError}=await sb.from("post_hidden_authors")
      .select("author_id").eq("user_id",me.id);
    if(hiddenError) {
      console.warn("Hidden authors unavailable; showing full feed:", hiddenError);
      feedHiddenAuthors = new Set();
    } else {
      feedHiddenAuthors=new Set((hiddenRows||[]).map(row=>row.author_id));
    }
    const posts=data||[],ids=posts.map(p=>p.id);let reactions=[],comments=[],views=[];
    if(ids.length){
      const [rr,cr,vr]=await Promise.all([sb.from("post_reactions").select("post_id,user_id,emoji,created_at").in("post_id",ids),sb.from("post_comments").select("post_id").in("post_id",ids),sb.from("post_views").select("post_id,user_id,viewed_at").in("post_id",ids)]);
      if(rr.error)console.warn("Feed reactions unavailable:",rr.error);else reactions=rr.data||[];
      if(cr.error)console.warn("Feed comment counts unavailable:",cr.error);else comments=cr.data||[];
      if(vr.error)console.warn("Feed view counts unavailable:",vr.error);else views=vr.data||[];
    }
    const reactionMap=new Map(),commentMap=new Map(),viewMap=new Map(),dailyViewMap=new Map();
    const cutoff=Date.now()-86400000;
    reactions.forEach(r=>{if(!reactionMap.has(r.post_id))reactionMap.set(r.post_id,[]);reactionMap.get(r.post_id).push({user_id:r.user_id,emoji:r.emoji,created_at:r.created_at});});
    comments.forEach(c=>commentMap.set(c.post_id,(commentMap.get(c.post_id)||0)+1));
    views.forEach(v=>{viewMap.set(v.post_id,(viewMap.get(v.post_id)||0)+1);if(new Date(v.viewed_at).getTime()>=cutoff)dailyViewMap.set(v.post_id,(dailyViewMap.get(v.post_id)||0)+1);});
    feedViewedByMe=new Set(views.filter(v=>v.user_id===me.id).map(v=>v.post_id));
    feedPosts=posts.map(p=>{const rs=reactionMap.get(p.id)||[];return {...p,post_reactions:rs,post_comments:[{count:commentMap.get(p.id)||0}],view_count:viewMap.get(p.id)||0,daily_view_count:dailyViewMap.get(p.id)||0,daily_like_count:rs.filter(r=>r.emoji==="❤️"&&new Date(r.created_at).getTime()>=cutoff).length};});
    const authors=[...new Set(feedPosts.map(p=>p.author_id))];if(authors.length)await loadProfiles(authors);
    updateFeedComposer();renderFeed();
  }catch(error){
    console.error("Feed load failed:",error);list.innerHTML="";
    list.append(el("div","no-posts","Не удалось загрузить ленту. Нажмите «Обновить» или попробуйте позже."));
    toast("Лента не загрузилась: "+(error?.message||"ошибка запроса"));
  }finally{feedBusy=false;if(feedReloadRequested){feedReloadRequested=false;if(isFeedOpen())setTimeout(loadFeed,0);}}
}

function updateFeedComposer() {
  const can = !!(window.appStatus && window.appStatus.can_post);
  $("feedCompose").style.display = can ? "block" : "none";
  $("feedLocked").style.display = can ? "none" : "block";
}

function fmtPostTime(iso) {
  const d = new Date(iso), now = new Date();
  if (sameDay(d, now)) return "сегодня в " + fmtTime(iso);
  if (sameDay(d, new Date(now.getTime() - 86400000))) return "вчера в " + fmtTime(iso);
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long" }) + " в " + fmtTime(iso);
}

function authorOf(id) { return profiles[id] || { id: id, display_name: "Пользователь" }; }

function reactionList(post) {
  const counts = {};
  let mine = null;
  (post.post_reactions || []).forEach((r) => {
    counts[r.emoji] = (counts[r.emoji] || 0) + 1;
    if (r.user_id === me.id) mine = r.emoji;
  });
  return { counts: counts, mine: mine };
}

function renderFeed() {
  const list = $("feedList");
  list.innerHTML = "";
  if (feedViewObserver) feedViewObserver.disconnect();
  let posts = feedPosts.slice();
  if (feedSortMode === "popular") {
    const cutoff = Date.now() - 86400000;
    posts = posts.filter(post => new Date(post.created_at).getTime() >= cutoff);
    posts.sort((a,b) => ((b.daily_like_count||0)+(b.daily_view_count||0))-((a.daily_like_count||0)+(a.daily_view_count||0)) || new Date(b.created_at)-new Date(a.created_at));
  }
  if (!posts.length) {
    list.append(el("div", "no-posts", feedSortMode === "popular" ? "За последние сутки публикаций пока нет." : "Пока постов нет. Напишите первый!"));
    return;
  }
  const shownHiddenAuthors = new Set();
  posts.forEach(post => {
    if (feedHiddenAuthors.has(post.author_id)) {
      if (shownHiddenAuthors.has(post.author_id)) return;
      shownHiddenAuthors.add(post.author_id);
      list.append(hiddenAuthorNotice(post.author_id));
      return;
    }
    const card=postCard(post); card.dataset.postId=post.id; list.append(card);
  });
  if ("IntersectionObserver" in window) {
    feedViewObserver = new IntersectionObserver(entries => entries.forEach(entry => { if(entry.isIntersecting){ const post=feedPosts.find(p=>p.id===entry.target.dataset.postId); if(post) markPostViewed(post,entry.target); feedViewObserver.unobserve(entry.target); } }), {root:$("feedBody"),threshold:0.35});
    list.querySelectorAll(".post[data-post-id]").forEach(card=>feedViewObserver.observe(card));
  } else {
    list.querySelectorAll(".post[data-post-id]").forEach(card=>{const post=feedPosts.find(p=>p.id===card.dataset.postId);if(post)markPostViewed(post,card);});
  }
  updateFeedSortButtons();
}

function hiddenAuthorNotice(authorId) {
  const notice = el("article", "post post-hidden-notice");
  const message = el("div", "post-hidden-message");
  message.append(el("strong", "", "Публикации скрыты"));
  message.append(el("span", "", "Вы поставили дизлайк. Публикации пользователя «" + (authorOf(authorId).display_name || "Пользователь") + "» больше не будут вам видны."));
  const undo = el("button", "link-btn", "Отменить");
  undo.addEventListener("click", () => unhideAuthorPosts(authorId));
  notice.append(message, undo);
  return notice;
}

async function hideAuthorPosts(authorId) {
  if (!authorId || authorId === me.id || feedHiddenAuthors.has(authorId)) return;
  const { error } = await sb.from("post_hidden_authors").insert({ user_id: me.id, author_id: authorId });
  if (error && error.code !== "23505") { toast("Не удалось скрыть публикации: " + error.message); return; }
  feedHiddenAuthors.add(authorId);
  renderFeed();
}

async function unhideAuthorPosts(authorId) {
  const { error } = await sb.from("post_hidden_authors").delete()
    .eq("user_id", me.id).eq("author_id", authorId);
  if (error) { toast("Не удалось отменить скрытие: " + error.message); return; }
  feedHiddenAuthors.delete(authorId);
  renderFeed();
}

function updateFeedSortButtons(){
  document.querySelectorAll("[data-feed-sort]").forEach(button=>{const active=button.dataset.feedSort===feedSortMode;button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));});
}

async function markPostViewed(post,card){
  if(feedViewedByMe.has(post.id))return;
  feedViewedByMe.add(post.id);
  const {error}=await sb.from("post_views").insert({post_id:post.id,user_id:me.id});
  if(error){if(error.code!=="23505"){feedViewedByMe.delete(post.id);console.warn("Could not record post view:",error);}return;}
  post.view_count=(post.view_count||0)+1;
  post.daily_view_count=(post.daily_view_count||0)+1;
  const counter=card.querySelector(".post-view-count");
  if(counter)counter.textContent="👁 "+post.view_count;
}

function postCard(post) {
  const card = el("article", "post");
  const author = authorOf(post.author_id);
  const head = el("div", "post-head");
  head.append(makeAvatar(author, ""));
  const info = el("div", "post-info");
  info.append(el("div", "post-author", author.display_name || "Пользователь"));
  info.append(el("div", "post-time", fmtPostTime(post.created_at) + (post.edited_at ? " · изменено" : "")));
  head.append(info);
  if (post.author_id === me.id || window.appStatus.is_admin || window.appStatus.is_admin_role) {
    const del = el("button", "icon-btn post-del");
    del.title = "Удалить пост";
    del.innerHTML = ICONS.trash;
    del.addEventListener("click", () => deletePost(post));
    head.append(del);
  }
  card.append(head);

  if (post.text) {
    const text = el("div", "post-text");
    appendAnimatedMessageText(text, post.text);
    card.append(text);
  }
  if (post.voice_path) card.append(voicePlayer(post.voice_path, post.voice_ms));
  if (post.media_path) appendMediaPreview(card, post.media_path, post.media_type, "post-media");

  const actions = el("div", "post-actions");
  actions.append(el("span", "post-view-count", "👁 " + (post.view_count || 0)));
  const reaction = reactionList(post);
  REACTIONS.forEach((emoji) => {
    const count = reaction.counts[emoji] || 0;
    const btn = el("button", "react" + (reaction.mine === emoji ? " on" : ""), emoji + (count ? " " + count : ""));
    btn.addEventListener("click", () => toggleReaction(post, emoji));
    actions.append(btn);
  });
  if (post.author_id !== me.id) {
    const hide = el("button", "react hide-author-btn", "👎");
    hide.type = "button";
    hide.title = "Дизлайк — скрыть все публикации этого пользователя";
    hide.setAttribute("aria-label", hide.title);
    hide.addEventListener("click", () => hideAuthorPosts(post.author_id));
    actions.append(hide);
  }
  const comments = post.post_comments && post.post_comments[0] ? post.post_comments[0].count : 0;
  const cbtn = el("button", "react comments-btn", "💬" + (comments ? " " + comments : ""));
  cbtn.addEventListener("click", () => toggleComments(post, card));
  actions.append(cbtn);
  if (post.author_id !== me.id && typeof window.openStaffAction === "function" && (window.appStatus.is_owner || window.appStatus.is_admin_role || window.appStatus.is_moderator)) {
    const staffBtn = el("button", "react staff-action-btn", window.appStatus.is_moderator ? "⚑ Предупредить" : "⚑ Ограничить");
    staffBtn.addEventListener("click", () => window.openStaffAction(post.author_id, author.username));
    actions.append(staffBtn);
  }
  if (post.author_id !== me.id && typeof window.openPostReport === "function") {
    const reportBtn = el("button", "react post-report-btn", "⚑ Пожаловаться");
    reportBtn.type = "button";
    reportBtn.addEventListener("click", () => window.openPostReport(post));
    actions.append(reportBtn);
  }
  card.append(actions);

  card.append(el("div", "post-comments"));
  return card;
}

async function toggleReaction(post, emoji) {
  const reaction = reactionList(post);
  let error = null;
  if (reaction.mine === emoji) {
    ({ error } = await sb.from("post_reactions").delete().eq("post_id", post.id).eq("user_id", me.id));
  } else if (reaction.mine) {
    ({ error } = await sb.from("post_reactions").update({ emoji: emoji }).eq("post_id", post.id).eq("user_id", me.id));
  } else {
    const res = await sb.from("post_reactions").insert({ post_id: post.id, user_id: me.id, emoji: emoji });
    if (res.error && res.error.code === "23505") {
      ({ error } = await sb.from("post_reactions").update({ emoji: emoji }).eq("post_id", post.id).eq("user_id", me.id));
    } else {
      error = res.error;
    }
  }
  if (error) { toast("Не получилось: " + error.message); return; }
  await loadFeed();
}

async function deletePost(post) {
  let result;
  if (window.appStatus.is_admin_role && !window.appStatus.is_owner) {
    const reason = prompt("Укажи, какое нарушение правил содержит публикация:");
    if (!reason || !reason.trim()) return;
    if (!confirm("Удалить публикацию за нарушение правил?")) return;
    result = await sb.rpc("staff_delete_post", { target: post.id, reason: reason.trim() });
  } else {
    if (!confirm("Удалить пост?")) return;
    result = await sb.from("posts").delete().eq("id", post.id);
  }
  if (result.error) { toast("Не удалось удалить: " + result.error.message); return; }
  await loadFeed();
}

async function toggleComments(post, card) {
  card.classList.toggle("comments-open");
  if (!card.classList.contains("comments-open")) return;
  const box = card.querySelector(".post-comments");
  box.innerHTML = "";
  const { data, error } = await sb.from("post_comments")
    .select("id, author_id, text, created_at")
    .eq("post_id", post.id).order("created_at").limit(200);
  if (error) { box.append(el("div", "list-note", "Комментарии не загрузились")); return; }
  const ids = [...new Set((data || []).map((c) => c.author_id))];
  if (ids.length) await loadProfiles(ids);
  (data || []).forEach((c) => {
    const row = el("div", "comment");
    row.append(el("b", "", authorOf(c.author_id).display_name || "Пользователь"));
    row.append(document.createTextNode(": " + c.text));
    if (c.author_id !== me.id && typeof window.openStaffAction === "function" && (window.appStatus.is_owner || window.appStatus.is_admin_role || window.appStatus.is_moderator)) {
      const staffBtn = el("button", "comment-del", window.appStatus.is_moderator ? "предупредить" : "ограничить");
      staffBtn.addEventListener("click", () => window.openStaffAction(c.author_id, authorOf(c.author_id).username));
      row.append(staffBtn);
    }
    if (c.author_id === me.id || window.appStatus.is_admin || window.appStatus.is_admin_role) {
      const del = el("button", "comment-del", "удалить");
      del.addEventListener("click", async () => {
        let result;
        if (window.appStatus.is_admin_role && !window.appStatus.is_owner) {
          const reason = prompt("Укажи, какое нарушение правил содержит комментарий:");
          if (!reason || !reason.trim()) return;
          result = await sb.rpc("staff_delete_comment", { target: c.id, reason: reason.trim() });
        } else {
          result = await sb.from("post_comments").delete().eq("id", c.id);
        }
        if (result.error) { toast("Не удалось: " + result.error.message); return; }
        await loadFeed();
      });
      row.append(del);
    }
    box.append(row);
  });
  if (!data || !data.length) box.append(el("div", "list-note", "Комментариев пока нет"));

  const inputRow = el("div", "comment-row");
  const field = el("input");
  field.placeholder = "Комментарий…";
  field.maxLength = 2000;
  const send = el("button", "link-btn", "Отправить");
  const submit = async () => {
    const text = field.value.trim();
    if (!text) return;
    send.disabled = true;
    const { error: err } = await sb.from("post_comments").insert({ post_id: post.id, text: text });
    send.disabled = false;
    if (err) { toast("Не отправилось: " + err.message); return; }
    field.value = "";
    await loadFeed();
  };
  send.addEventListener("click", submit);
  field.addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });
  inputRow.append(field, send);
  box.append(inputRow);
}

async function publishPost() {
  const field = $("postText");
  const text = field.value.trim();
  const file = $("postMediaFile").files[0] || null;
  const voice = pendingPostVoice;
  if (!text && !file && !voice) { toast("Добавьте текст, фото/видео или голосовую запись"); return; }
  const send = $("postSend");
  send.disabled = true;
  let media = null;
  let voicePath = null;
  try {
    // Обновляем серверные права перед публикацией, чтобы не опираться на старый статус.
    const { data: status, error: statusError } = await sb.rpc("get_app_status");
    if (statusError) throw new Error("Не удалось проверить разрешение на публикацию: " + statusError.message);
    window.appStatus = status || window.appStatus;
    updateFeedComposer();
    if (!window.appStatus.can_post) throw new Error("Публикация сейчас запрещена для этого аккаунта. Проверьте режим публикаций и статус аккаунта.");
    if (file) {
      const check = await validateMediaFile(file, true);
      if (check) throw new Error(check);
      const randomName = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
      const path = me.id + "/" + randomName + safeMediaExtension(file.name);
      const up = await sb.storage.from("post-media").upload(path, file, { contentType: file.type, upsert: false });
      if (up.error) throw new Error("Не удалось загрузить файл: " + up.error.message);
      media = { media_path: path, media_type: file.type.startsWith("video/") ? "video" : "image", media_mime: file.type, media_size: file.size, media_duration_ms: file._mediaDurationMs || null };
    }
    if (voice) {
      const type = voice.blob.type || "audio/webm";
      const ext = type.indexOf("mp4") !== -1 ? "m4a" : type.indexOf("ogg") !== -1 ? "ogg" : "webm";
      const randomName = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
      voicePath = me.id + "/" + randomName + "." + ext;
      const voiceUpload = await sb.storage.from("voice").upload(voicePath, voice.blob, { contentType: type, upsert: false });
      if (voiceUpload.error) throw new Error("Не удалось загрузить голосовую запись: " + voiceUpload.error.message);
    }
    const { error } = await sb.from("posts").insert({ text: text || null, ...(media || {}), ...(voicePath ? { voice_path: voicePath, voice_ms: voice.ms } : {}) });
    if (error) throw new Error("Не опубликовалось: " + error.message);
    field.value = ""; $("postMediaFile").value = ""; $("postMediaName").textContent = "";
    pendingPostVoice = null;
    updatePostCount();
    await loadFeed();
  } catch (error) {
    if (media) { try { await sb.storage.from("post-media").remove([media.media_path]); } catch (cleanupError) { console.warn("Could not clean up uploaded media:", cleanupError); } }
    if (voicePath) { try { await sb.storage.from("voice").remove([voicePath]); } catch (cleanupError) { console.warn("Could not clean up voice:", cleanupError); } }
    console.error("Post publish failed:", error);
    toast(error.message || "Не удалось опубликовать пост");
  } finally {
    send.disabled = false;
  }
}

function updatePostCount() {
  const n = $("postText").value.length;
  $("postCount").textContent = n ? n + " / 4000" : "";
}

const feedBackButton = $("feedBack");
if (feedBackButton) feedBackButton.addEventListener("click", exitFeed);
const feedRefreshButton = $("feedRefresh");
if (feedRefreshButton) feedRefreshButton.addEventListener("click", () => loadFeed());
const postTextField = $("postText");

if (postTextField) postTextField.addEventListener("input", updatePostCount);
document.querySelectorAll("[data-feed-format]").forEach(button => button.addEventListener("click", () => {
  const field = $("postText"), kind = button.dataset.feedFormat;
  const start = field.selectionStart ?? field.value.length, end = field.selectionEnd ?? start;
  const selected = field.value.slice(start, end);
  let before = "", after = "", insert = selected;
  if (kind === "bold") { before = "**"; after = "**"; }
  if (kind === "italic") { before = "*"; after = "*"; }
  if (kind === "quote") { before = "> "; after = ""; }
  if (kind === "link") {
    const url = prompt("Вставьте ссылку (https://…)");
    if (!url) return;
    let safe; try { safe = new URL(url); } catch (_) { toast("Некорректная ссылка"); return; }
    if (!["http:","https:"].includes(safe.protocol)) { toast("Разрешены только http и https"); return; }
    insert = "[" + (selected || safe.hostname) + "](" + safe.href + ")";
  }
  const replacement = before + insert + after;
  field.setRangeText(replacement, start, end, "select");
  field.focus(); updatePostCount();
}));

const postMediaInput = $("postMediaFile");
if (postMediaInput) postMediaInput.addEventListener("change", async () => { const f = postMediaInput.files[0]; if (!f) return; const err = await validateMediaFile(f, true); if (err) { toast(err); postMediaInput.value = ""; return; } const name = $("postMediaName"); if (name) name.textContent = f.name; });
const postSendButton = $("postSend");
if (postSendButton) postSendButton.addEventListener("click", publishPost);


// ===================== Аудио- и видеозвонки =====================
const callChannels = new Map();
let activeCall = null;
let callUi = null;
const CALL_STUN_SERVERS = [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun1.l.google.com:19302" }, { urls: "stun:stun.cloudflare.com:3478" }];
let callIceServersCache = null;
async function getCallIceServers() {
  if (callIceServersCache) return callIceServersCache;
  try {
    const { data, error } = await sb.functions.invoke("turn-credentials", { body: {} });
    if (error) throw error;
    if (!data || !Array.isArray(data.iceServers) || !data.iceServers.length) throw new Error("TURN credentials are missing");
    callIceServersCache = [...CALL_STUN_SERVERS, ...data.iceServers];
    return callIceServersCache;
  } catch (error) {
    console.warn("TURN credentials unavailable; using STUN only:", error);
    return CALL_STUN_SERVERS;
  }
}

function callRandomId() {
  return (crypto && crypto.randomUUID) ? crypto.randomUUID() : "call-" + Date.now() + "-" + Math.random().toString(36).slice(2);
}
function callChatName(chatId) {
  const chat = chats.find(item => item.id === chatId);
  return chat ? chatTitle(chat) : "Собеседник";
}
function initCallUI() {
  const header = $("chatHeader");
  const infoButton = $("headInfoBtn");
  if (!header || !infoButton || $("callAudioButton")) return;
  const makeHeaderButton = (id, title, symbol) => {
    const button = document.createElement("button");
    button.type = "button";
    button.id = id;
    button.className = "icon-btn call-header-btn";
    button.title = title;
    button.setAttribute("aria-label", title);
    button.innerHTML = symbol;
    button.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      startCall(id === "callVideoButton" ? "video" : "audio");
    });
    return button;
  };
  const audio = makeHeaderButton("callAudioButton", "Аудиозвонок", '<svg class="ic" viewBox="0 0 24 24"><path d="M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 11.2 19a19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 2.8a2 2 0 0 1-.6 1.8L7.2 10a16 16 0 0 0 6.8 6.8l1.7-1.8a2 2 0 0 1 1.8-.6l2.8.5a2 2 0 0 1 1.7 2Z"/></svg>');
  const video = makeHeaderButton("callVideoButton", "Видеозвонок", '<svg class="ic" viewBox="0 0 24 24"><rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3z"/></svg>');
  header.insertBefore(audio, infoButton);
  header.insertBefore(video, infoButton);

  const modal = document.createElement("div");
  modal.id = "callOverlay";
  modal.className = "call-overlay";
  modal.hidden = true;
  modal.innerHTML = `
    <section class="call-panel" role="dialog" aria-modal="true" aria-labelledby="callTitle">
      <div class="call-panel-top"><span class="call-live-dot"></span><span id="callStatus">Подключение…</span><span id="callDuration">00:00</span><button type="button" id="callClose" class="call-close" aria-label="Свернуть">−</button></div>
      <h2 id="callTitle">Звонок</h2>
      <div class="call-video-stage" id="callStage">
        <div class="call-participant remote-participant"><video id="callRemoteVideo" autoplay playsinline></video><div id="callAvatar" class="call-avatar">☎</div><span class="participant-caption">Собеседник</span></div>
        <div class="call-participant local-participant"><video id="callLocalVideo" autoplay playsinline muted></video><div id="callLocalAvatar" class="call-avatar">Я</div><span class="participant-caption">Вы</span></div>
        <audio id="callRemoteAudio" autoplay></audio>
      </div>
      <div class="call-controls" id="callControls">
        <button type="button" id="callAcceptVideo" class="call-control accept" hidden aria-label="Ответить с видео" title="Ответить с видео"><svg viewBox="0 0 24 24"><path d="M4 7h11a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><path d="m17 10 5-3v10l-5-3z"/></svg></button>
        <button type="button" id="callAcceptAudio" class="call-control accept" hidden aria-label="Ответить без видео" title="Ответить без видео"><svg viewBox="0 0 24 24"><path d="M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 11.2 19a19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 2.8a2 2 0 0 1-.6 1.8L7.2 10a16 16 0 0 0 6.8 6.8l1.7-1.8a2 2 0 0 1 1.8-.6l2.8.5a2 2 0 0 1 1.7 2Z"/></svg></button>
        <button type="button" id="callAccept" class="call-control accept" hidden aria-label="Ответить" title="Ответить"><svg viewBox="0 0 24 24"><path d="M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 11.2 19a19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 2.8a2 2 0 0 1-.6 1.8L7.2 10a16 16 0 0 0 6.8 6.8l1.7-1.8a2 2 0 0 1 1.8-.6l2.8.5a2 2 0 0 1 1.7 2Z"/></svg></button>
        <button type="button" id="callDecline" class="call-control danger" hidden aria-label="Сбросить" title="Сбросить"><svg viewBox="0 0 24 24"><path d="M3 15.5c4.8-4.2 13.2-4.2 18 0l-3 4.5-4-2v-2a9 9 0 0 0-4 0v2l-4 2z"/></svg></button>
        <button type="button" id="callHangup" class="call-control danger" hidden aria-label="Завершить звонок" title="Завершить звонок"><svg viewBox="0 0 24 24"><path d="M3 15.5c4.8-4.2 13.2-4.2 18 0l-3 4.5-4-2v-2a9 9 0 0 0-4 0v2l-4 2z"/></svg></button>
        <button type="button" id="callMic" class="call-control" hidden aria-label="Микрофон" title="Выключить микрофон"><svg viewBox="0 0 24 24"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4m-4 0h8"/></svg></button>
        <button type="button" id="callOutput" class="call-control" hidden aria-label="Звук" title="Выключить звук"><svg viewBox="0 0 24 24"><path d="M3 10v4h4l5 4V6l-5 4z"/><path d="M16 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12"/></svg></button>
        <button type="button" id="callShare" class="call-control" hidden aria-label="Демонстрация экрана" title="Демонстрация экрана"><svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="14" rx="2"/><path d="M8 21h8m-4-4v4"/></svg></button>
        <button type="button" id="callCamera" class="call-control" hidden aria-label="Камера" title="Выключить камеру"><svg viewBox="0 0 24 24"><rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3z"/></svg></button>
        <button type="button" id="callFlip" class="call-control" hidden aria-label="Переключить камеру" title="Переключить камеру"><svg viewBox="0 0 24 24"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5 9a7 7 0 0 1 12-2l3 5M4 12l3 5a7 7 0 0 0 12-2"/></svg></button>
      </div>
    </section>`;
  document.body.append(modal);
  callUi = {
    overlay: modal, status: $("callStatus"), title: $("callTitle"), avatar: $("callAvatar"),
    remoteVideo: $("callRemoteVideo"), localVideo: $("callLocalVideo"), remoteAudio: $("callRemoteAudio"),
    accept: $("callAccept"), acceptVideo: $("callAcceptVideo"), acceptAudio: $("callAcceptAudio"), decline: $("callDecline"), mic: $("callMic"), output: $("callOutput"), camera: $("callCamera"),
    flip: $("callFlip"), share: $("callShare"), hangup: $("callHangup"), duration: $("callDuration"), localAvatar: $("callLocalAvatar"), stage: $("callStage")
  };
  $("callAccept").addEventListener("click", () => acceptIncomingCall("audio"));
  $("callAcceptAudio").addEventListener("click", () => acceptIncomingCall("audio"));
  $("callAcceptVideo").addEventListener("click", () => acceptIncomingCall("video"));
  $("callDecline").addEventListener("click", () => endCall(true, "reject"));
  $("callHangup").addEventListener("click", () => endCall(true, "hangup"));
  $("callClose").addEventListener("click", () => {
    if (activeCall) { callUi.overlay.hidden = true; showCallMini(); }
    else hideCallUI();
  });
  $("callMic").addEventListener("click", toggleCallMic);
  $("callOutput").addEventListener("click", toggleCallOutput);
  $("callCamera").addEventListener("click", toggleCallCamera);
  $("callFlip").addEventListener("click", flipCallCamera);
  $("callShare").addEventListener("click", toggleCallScreenShare);
  callUi.stage.querySelectorAll(".call-participant").forEach(participant=>participant.addEventListener("click",event=>{
    if(event.target.closest(".call-focus-back")||!callUi.stage.classList.contains("video-layout"))return;
    callUi.stage.classList.add("focused");callUi.stage.dataset.focus=participant.classList.contains("local-participant")?"local":"remote";
    const back=callUi.stage.querySelector(".call-focus-back");if(back)back.hidden=false;
  }));
  const back=document.createElement("button");back.type="button";back.className="call-focus-back";back.textContent="← Назад";back.hidden=true;
  back.addEventListener("click",event=>{event.stopPropagation();callUi.stage.classList.remove("focused");delete callUi.stage.dataset.focus;back.hidden=true;});callUi.stage.append(back);
  const mini = document.createElement("button");
  mini.id = "callMini"; mini.type = "button"; mini.className = "call-mini"; mini.hidden = true;
  mini.innerHTML = '<span class="call-mini-avatar">☎</span><span class="call-mini-meta"><b id="callMiniName">Звонок</b><small id="callMiniTime">Соединение…</small></span><span class="call-mini-end" title="Сбросить">☎</span>';
  document.body.append(mini);
  let drag=null,wasDragged=false;
  mini.addEventListener("pointerdown",e=>{if(e.target.closest(".call-mini-end")||innerWidth<769)return;const r=mini.getBoundingClientRect();drag={x:e.clientX,y:e.clientY,left:r.left,top:r.top,id:e.pointerId};wasDragged=false;mini.setPointerCapture(e.pointerId);});
  mini.addEventListener("pointermove",e=>{if(!drag||drag.id!==e.pointerId)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>5)wasDragged=true;if(!wasDragged)return;mini.style.left=Math.max(8,Math.min(innerWidth-mini.offsetWidth-8,drag.left+dx))+"px";mini.style.top=Math.max(8,Math.min(innerHeight-mini.offsetHeight-8,drag.top+dy))+"px";mini.style.right="auto";mini.style.bottom="auto";});
  mini.addEventListener("pointerup",()=>{drag=null;setTimeout(()=>{wasDragged=false;},0);});
  mini.addEventListener("click", event => {
    if(wasDragged){wasDragged=false;event.preventDefault();return;}
    if (event.target.closest(".call-mini-end")) endCall(true, "hangup");
    else { callUi.overlay.hidden = false; mini.hidden = true; }
  });
}
function showCallUI(status, incoming) {
  if (!callUi) initCallUI();
  if (!callUi) return;
  callUi.overlay.hidden = false;
  const mini = $("callMini"); if (mini) mini.hidden = true;
  callUi.status.textContent = status;
  callUi.title.textContent = activeCall ? callChatName(activeCall.chatId) : "Звонок";
  const callChat = activeCall && chats.find(item => item.id === activeCall.chatId);
  if (callChat) { setAvatar(callUi.avatar, callChat); callUi.avatar.classList.add("call-avatar"); }
  const miniName = $("callMiniName"); if (miniName) miniName.textContent = callUi.title.textContent;
  const videoCall = !!(activeCall && (activeCall.acceptedKind || activeCall.kind) === "video");
  const incomingVideo = !!(incoming && activeCall && activeCall.kind === "video");
  callUi.stage.classList.toggle("video-layout", videoCall);
  const hasLocalVideo = !!(activeCall && activeCall.localStream && activeCall.localStream.getVideoTracks().length);
  callUi.remoteVideo.style.display = videoCall ? "block" : "none";
  callUi.localVideo.style.display = videoCall && (hasLocalVideo || !!(activeCall&&activeCall.screenStream)) ? "block" : "none";
  callUi.remoteAudio.style.display = "block";
  callUi.avatar.style.display = videoCall ? "none" : "grid";
  callUi.localAvatar.style.display = videoCall && !hasLocalVideo ? "grid" : "none";
  callUi.accept.hidden = !incoming || incomingVideo;
  callUi.acceptVideo.hidden = !incomingVideo;
  callUi.acceptAudio.hidden = !incomingVideo;
  callUi.decline.hidden = !incoming;
  callUi.mic.hidden = incoming || !activeCall || !activeCall.localStream;
  callUi.output.hidden = incoming || !activeCall || !activeCall.localStream;
  callUi.camera.hidden = incoming || !activeCall || !activeCall.localStream;
  callUi.flip.hidden = incoming || !videoCall || !activeCall || !activeCall.localStream;
  callUi.hangup.hidden = incoming;
  callUi.share.hidden = incoming || !activeCall || !activeCall.localStream;
}
function showCallMini() {
  const mini = $("callMini"); if (!mini || !activeCall) return;
  $("callMiniName").textContent = callChatName(activeCall.chatId);
  const chat = chats.find(item => item.id === activeCall.chatId);
  const avatarSlot = mini.querySelector(".call-mini-avatar");
  if (chat && avatarSlot) { const avatar = makeAvatar(chat,""); avatarSlot.innerHTML = avatar.innerHTML; avatarSlot.className = avatar.className + " call-mini-avatar"; }
  mini.hidden = false;
}
function hideCallUI() {
  if (!callUi) return;
  callUi.overlay.hidden = true;
  const mini = $("callMini"); if (mini) mini.hidden = true;
  callUi.remoteVideo.srcObject = null;
  callUi.localVideo.srcObject = null;
  callUi.remoteAudio.srcObject = null;
}
function setCallStatus(value) {
  if (callUi) callUi.status.textContent = value;
  const miniTime = $("callMiniTime"); if (miniTime) miniTime.textContent = value;
}
let callAudioContext = null;
function unlockCallAudio() {
  try {
    const AudioContextClass=window.AudioContext||window.webkitAudioContext;
    if(!AudioContextClass)return;
    if(!callAudioContext)callAudioContext=new AudioContextClass();
    if(callAudioContext.state==="suspended")callAudioContext.resume().catch(()=>{});
  }catch(_){}
}
document.addEventListener("pointerdown",unlockCallAudio,{passive:true});
document.addEventListener("touchstart",unlockCallAudio,{passive:true});
document.addEventListener("keydown",unlockCallAudio);
function playCallSound(kind) {
  let context = null, timer = null, stopped = false;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return () => {};
    context = callAudioContext || (callAudioContext = new AudioContextClass());
    if(context.state==="suspended")context.resume().catch(()=>{});
    const play = () => {
      if (stopped) return;
      const incoming = kind === "incoming";
      const outgoing = kind === "outgoing";
      const melody = incoming ? [784,988,1175,988,784] : outgoing ? [523,659,784,659,523] : kind === "connecting" ? [659,784,988] : kind === "answer" ? [880,1175] : [494,370];
      let offset = 0;
      melody.forEach((frequency,index) => {
        const oscillator = context.createOscillator(), gain = context.createGain();
        oscillator.type = "triangle"; oscillator.frequency.value = frequency;
        const start = context.currentTime + offset;
        const duration = (incoming || outgoing) ? 0.18 : 0.13;
        gain.gain.setValueAtTime(0.0001,start);
        gain.gain.exponentialRampToValueAtTime(0.035,start+0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001,start+duration);
        oscillator.connect(gain); gain.connect(context.destination);
        oscillator.start(start); oscillator.stop(start+duration+0.02);
        offset += incoming || outgoing ? 0.22 : 0.16;
      });
    };
    play();
    if (kind === "incoming" || kind === "outgoing") timer = setInterval(play,kind === "incoming" ? 1450 : 2100);
  } catch (_) {}
  return () => { stopped=true; if(timer)clearInterval(timer); };
}
function startCallClock(call) {
  clearInterval(call.clockTimer);
  const update = () => {
    if (activeCall !== call || !call.connectedAt) return;
    const seconds = Math.floor((Date.now()-call.connectedAt)/1000);
    const value = String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");
    if(callUi)callUi.duration.textContent=value;
    const miniTime=$("callMiniTime"); if(miniTime)miniTime.textContent=value;
  };
  update(); call.clockTimer=setInterval(update,1000);
}
async function logCallMessage(call) {
  if (!call || call.role !== "caller") return;
  const seconds=call.connectedAt?Math.max(0,Math.floor((Date.now()-call.connectedAt)/1000)):0;
  const time=new Date().toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"});
  const kind=call.kind==="video"?"видеозвонок":"аудиозвонок";
  const detail='calllog|'+(call.connectedAt?'completed':'cancelled')+'|'+(call.kind==='video'?'video':'audio')+'|'+String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
  try {
    const {data,error}=await sb.from('messages').insert({chat_id:call.chatId,text:detail}).select().single();
    if(!error&&data)addMessage(data,true); else if(error)console.warn("Call history:",error.message);
  } catch(error){console.warn("Call history:",error);}
}
async function stopCallScreenShare(call){
  if(!call||!call.screenStream)return;
  const camera=call.localStream&&call.localStream.getVideoTracks()[0];
  const sender=call.peer.getSenders().find(item=>item.track&&item.track.kind==="video");
  if(sender)await sender.replaceTrack(camera||null);
  call.screenStream.getTracks().forEach(track=>track.stop());call.screenStream=null;
  callUi.localVideo.srcObject=call.localStream;
  if(camera)camera.enabled=true;
  callUi.camera.classList.remove("is-off");callUi.camera.title="Выключить камеру";
  callUi.share.classList.remove("is-off");callUi.share.title="Демонстрация экрана";
}
async function toggleCallScreenShare() {
  const call=activeCall;
  if(!call||!call.peer||!navigator.mediaDevices||!navigator.mediaDevices.getDisplayMedia){toast("Демонстрация экрана недоступна в этом браузере или на этом устройстве");return;}
  try {
    if(call.screenStream){await stopCallScreenShare(call);return;}
    const stream=await navigator.mediaDevices.getDisplayMedia({video:true});
    const camera=call.localStream&&call.localStream.getVideoTracks()[0];if(camera)camera.enabled=false;
    const track=stream.getVideoTracks()[0];
    let sender=call.peer.getSenders().find(item=>item.track&&item.track.kind==="video");
    if(!sender){sender=call.peer.addTrack(track,stream);const offer=await call.peer.createOffer();await call.peer.setLocalDescription(offer);await sendCallSignal(call,"renegotiate",{description:call.peer.localDescription.toJSON()});}
    else await sender.replaceTrack(track);
    call.screenStream=stream;callUi.localVideo.srcObject=stream;call.acceptedKind="video";callUi.camera.classList.add("is-off");callUi.camera.title="Камера выключена во время демонстрации";callUi.share.classList.add("is-off");callUi.share.title="Остановить демонстрацию";showCallUI("Демонстрация экрана",false);
    track.addEventListener("ended",()=>{if(activeCall===call&&call.screenStream)toggleCallScreenShare();},{once:true});
  } catch(error){if(error.name!=="NotAllowedError")toast("Не удалось начать демонстрацию экрана");}
}
async function ensureCallChannel(chatId) {
  if (callChannels.has(chatId)) return callChannels.get(chatId).ready;
  const entry = { channel: null, ready: null };
  const topic = "call:" + chatId;
  await sb.realtime.setAuth();
  entry.channel = sb.channel(topic, { config: { private: true } });
  entry.channel.on("broadcast", { event: "signal" }, ({ payload }) => {
    if (payload && payload.to === me?.id) handleCallSignal(chatId, payload).catch(error => {
      console.error("Call signal error:", error);
      toast("Ошибка обработки звонка");
    });
  });
  entry.ready = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Не удалось подключиться к каналу звонка")), 12000);
    entry.channel.subscribe(status => {
      if (status === "SUBSCRIBED") { clearTimeout(timeout); resolve(entry.channel); }
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        clearTimeout(timeout);
        reject(new Error("Канал звонка недоступен: " + status));
      }
    });
  });
  callChannels.set(chatId, entry);
  try { await entry.ready; return entry.channel; }
  catch (error) { callChannels.delete(chatId); try { await sb.removeChannel(entry.channel); } catch (_) {} throw error; }
}
async function syncCallChannels() {
  if (!me) return;
  const allowed = new Set(chats.filter(chat => chat.type === "private").map(chat => chat.id));
  for (const [chatId, entry] of callChannels) {
    if (!allowed.has(chatId)) {
      callChannels.delete(chatId);
      sb.removeChannel(entry.channel).catch(() => {});
    }
  }
  for (const chatId of allowed) ensureCallChannel(chatId).catch(error => console.warn("Call channel unavailable:", error.message));
}
async function sendCallSignal(call, type, extra) {
  const entry = callChannels.get(call.chatId);
  if (!entry) throw new Error("Канал звонка не подключён");
  await entry.ready;
  const result = await entry.channel.send({
    type: "broadcast", event: "signal",
    payload: Object.assign({ type, callId: call.id, from: me.id, to: call.remoteId }, extra || {})
  });
  if (result !== "ok") throw new Error("Не удалось отправить сигнал звонка");
}
async function acquireCallMedia(kind, facingMode) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error("Браузер не поддерживает звонки. Откройте сайт по HTTPS.");
  }
  return navigator.mediaDevices.getUserMedia({
    audio: true,
    video: kind === "video" ? { facingMode: facingMode || "user", width: { ideal: 1280 }, height: { ideal: 720 } } : false
  });
}
function updateCallSpeakingUI(call){
  const stage=callUi&&callUi.stage;if(!stage)return;
  stage.querySelector(".remote-participant")?.classList.toggle("speaking",!!call.remoteSpeaking);
  stage.querySelector(".local-participant")?.classList.toggle("speaking",!!call.localSpeaking);
}
function watchLocalSpeech(call,track){
  try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;const ctx=callAudioContext||new AC(),src=ctx.createMediaStreamSource(new MediaStream([track])),an=ctx.createAnalyser();an.fftSize=512;src.connect(an);const data=new Uint8Array(an.fftSize);
    const poll=()=>{if(activeCall!==call||track.readyState==="ended")return;an.getByteTimeDomainData(data);let energy=0;for(let i=0;i<data.length;i++){const v=(data[i]-128)/128;energy+=v*v;}call.localSpeaking=Math.sqrt(energy/data.length)>0.035;updateCallSpeakingUI(call);call.localSpeechFrame=requestAnimationFrame(poll);};poll();call.localSpeechContext=ctx;
  }catch(_){}
}
function watchRemoteSpeech(call,track) {
  try {
    const AudioContextClass=window.AudioContext||window.webkitAudioContext;if(!AudioContextClass)return;
    const context=new AudioContextClass(),source=context.createMediaStreamSource(new MediaStream([track])),analyser=context.createAnalyser();
    analyser.fftSize=512;source.connect(analyser);const data=new Uint8Array(analyser.fftSize);
    const poll=()=>{
      if(activeCall!==call||track.readyState==="ended"){context.close().catch(()=>{});return;}
      analyser.getByteTimeDomainData(data);let energy=0;
      for(let i=0;i<data.length;i++){const value=(data[i]-128)/128;energy+=value*value;}
      call.remoteSpeaking=Math.sqrt(energy/data.length)>0.035;
      if(callUi)callUi.overlay.querySelector(".call-panel").classList.toggle("speaking",call.remoteSpeaking);
      updateCallSpeakingUI(call);
      const mini=$("callMini"); if(mini)mini.classList.toggle("speaking",call.remoteSpeaking);
      call.speechFrame=requestAnimationFrame(poll);
    };
    poll();call.speechContext=context;
  }catch(_){}
}
async function createCallPeer(call) {
  const iceServers = await getCallIceServers();
  if (activeCall !== call) return null;
  const pc = new RTCPeerConnection({ iceServers });
  call.peer = pc;
  call.remoteStream = new MediaStream();
  pc.onicecandidate = event => {
    if (event.candidate && activeCall === call) {
      const candidate = event.candidate.toJSON();
      if (call.role === "caller" && !call.offerSent) {
        call.queuedCandidates = call.queuedCandidates || [];
        call.queuedCandidates.push(candidate);
      } else sendCallSignal(call, "candidate", { candidate }).catch(error => console.warn("ICE send failed:", error));
    }
  };
  pc.ontrack = event => {
    if (event.track && event.track.kind === "audio") watchRemoteSpeech(call,event.track);
    const tracks = event.streams && event.streams[0] ? event.streams[0].getTracks() : [event.track];
    tracks.forEach(track => {
      if (!call.remoteStream.getTracks().some(existing => existing.id === track.id)) call.remoteStream.addTrack(track);
    });
    if (callUi) {
      if (call.remoteStream.getVideoTracks().length) {
        callUi.remoteVideo.srcObject = call.remoteStream;
        callUi.remoteVideo.muted = true;
      }
      callUi.remoteAudio.srcObject = call.remoteStream;
    }
  };
  pc.onconnectionstatechange = () => {
    if(activeCall!==call)return;
    if(pc.connectionState==="connected"){
      clearTimeout(call.disconnectTimer);clearTimeout(call.connectionTimer);
      if(call.connectTone){call.connectTone();call.connectTone=null;}
      if(!call.connectedAt){call.connectedAt=Date.now();startCallClock(call);if(call.stopTone){call.stopTone();call.stopTone=null;}playCallSound("answer");}
      setCallStatus("На связи");
    }else if(pc.connectionState==="connecting")setCallStatus("Соединение…");
    else if(pc.connectionState==="disconnected"){
      setCallStatus("Восстанавливаем связь…");
      call.disconnectTimer=setTimeout(()=>{if(activeCall===call&&pc.connectionState==="disconnected")endCall(false);},12000);
    }else if(pc.connectionState==="failed"){clearTimeout(call.connectionTimer);toast("Не удалось установить соединение. Возможно, требуется TURN-сервер.");endCall(false);}
  };
  pc.oniceconnectionstatechange = () => {
    if(activeCall!==call)return;
    if(pc.iceConnectionState==="failed"){
      clearTimeout(call.connectionTimer);toast("Не удалось установить связь между устройствами. Возможно, нужен TURN-сервер.");endCall(false);
    }
  };
  call.localStream.getTracks().forEach(track => pc.addTrack(track, call.localStream));
  const localAudio=call.localStream.getAudioTracks()[0];if(localAudio)watchLocalSpeech(call,localAudio);
  return pc;
}
async function startCall(kind) {
  const chat = currentChat();
  if (!chat || chat.type !== "private" || isBlockedChat(chat)) return;
  if (activeCall) { toast("Сначала завершите текущий звонок"); return; }
  const remoteId = otherUserId(chat);
  activeCall = { id: callRandomId(), chatId: chat.id, remoteId, kind, role: "caller", localStream: null, remoteStream: null, peer: null, pendingCandidates: [], facingMode: "user" };
  const call = activeCall;
  showCallUI("Подготовка звонка…", false);
  call.stopTone=playCallSound("outgoing");
  try {
    await ensureCallChannel(chat.id);
    call.localStream = await acquireCallMedia(kind, "user");
    if (activeCall !== call) { call.localStream.getTracks().forEach(track => track.stop()); return; }
    if (kind === "video") callUi.localVideo.srcObject = call.localStream;
    await createCallPeer(call);
    if (!call.peer || activeCall !== call) return;
    const offer = await call.peer.createOffer();
    await call.peer.setLocalDescription(offer);
    await sendCallSignal(call, "offer", { description: call.peer.localDescription.toJSON(), kind });
    call.offerSent = true;
    for (const candidate of (call.queuedCandidates || [])) await sendCallSignal(call, "candidate", { candidate });
    call.queuedCandidates = [];
    if (activeCall !== call) return;
    setCallStatus("Вызов…");
    const callId = call.id;
    call.timeout = setTimeout(() => { if (activeCall && activeCall.id === callId && !call.connectedAt) { toast("Нет ответа"); endCall(true, "hangup"); } }, 60000);
    call.connectionTimer = setTimeout(() => { if(activeCall===call&&!call.connectedAt){toast("Не удалось установить соединение. Попробуйте позвонить ещё раз.");endCall(true,"hangup");}},45000);
    showCallUI("Вызов…", false);
  } catch (error) {
    console.error("Could not start call:", error);
    toast(error.message || "Не удалось начать звонок");
    if (activeCall === call) endCall(false);
    else if (call.localStream) call.localStream.getTracks().forEach(track => track.stop());
  }
}
async function handleCallSignal(chatId, signal) {
  if (!signal || signal.from === me?.id) return;
  if (signal.type === "offer") {
    if (activeCall) {
      if (activeCall.id === signal.callId && activeCall.chatId === chatId && activeCall.remoteId === signal.from) return;
      const busy = { id: signal.callId, chatId, remoteId: signal.from };
      try { await sendCallSignal(busy, "reject", { reason: "busy" }); } catch (_) {}
      return;
    }
    const chat = chats.find(item => item.id === chatId);
    if (!chat || chat.type !== "private") return;
    activeCall = { id: signal.callId, chatId, remoteId: signal.from, kind: signal.kind === "video" ? "video" : "audio", role: "callee", offer: signal.description, localStream: null, remoteStream: null, peer: null, pendingCandidates: [], facingMode: "user" };
    showCallUI("Входящий " + (activeCall.kind === "video" ? "видеозвонок" : "аудиозвонок"), true);
    activeCall.stopTone=playCallSound("incoming");
    return;
  }
  const call = activeCall;
  if (!call || call.id !== signal.callId || call.chatId !== chatId || call.remoteId !== signal.from) return;
  if (signal.type === "answer" && call.role === "caller" && call.peer) {
    clearTimeout(call.timeout);
    if(call.stopTone){call.stopTone();call.stopTone=null;}
    if(call.connectTone){call.connectTone();call.connectTone=null;}
    call.connectTone=playCallSound("connecting");
    call.connectionTimer=setTimeout(()=>{if(activeCall===call&&!call.connectedAt){toast("Не удалось подключиться. Проверьте интернет или сеть собеседника.");endCall(true,"hangup");}},30000);
    await call.peer.setRemoteDescription(new RTCSessionDescription(signal.description));
    call.acceptedKind = signal.kind === "video" ? "video" : "audio";
    await flushCallCandidates(call);
    showCallUI("Соединение…", false);
    setCallStatus("Соединение…");
  } else if (signal.type === "renegotiate" && call.peer) {
    await call.peer.setRemoteDescription(new RTCSessionDescription(signal.description));
    const answer = await call.peer.createAnswer();
    await call.peer.setLocalDescription(answer);
    await sendCallSignal(call, "renegotiate-answer", { description: call.peer.localDescription.toJSON(), kind: "video" });
    call.acceptedKind = "video";
    showCallUI("На связи", false);
  } else if (signal.type === "renegotiate-answer" && call.peer) {
    await call.peer.setRemoteDescription(new RTCSessionDescription(signal.description));
    call.acceptedKind = "video";
    showCallUI("На связи", false);
  } else if (signal.type === "candidate") {
    const candidate = new RTCIceCandidate(signal.candidate);
    if (call.peer && call.peer.remoteDescription) await call.peer.addIceCandidate(candidate);
    else call.pendingCandidates.push(candidate);
  } else if (signal.type === "reject") {
    toast(signal.reason === "busy" ? "Собеседник сейчас занят" : "Звонок отклонён");
    endCall(false, "reject");
  } else if (signal.type === "hangup") {
    setCallStatus("Звонок завершён");
    endCall(false);
  }
}
async function flushCallCandidates(call) {
  if (!call.peer || !call.peer.remoteDescription) return;
  const pending = call.pendingCandidates.splice(0);
  for (const candidate of pending) await call.peer.addIceCandidate(candidate);
}
async function acceptIncomingCall(answerKind) {
  const call = activeCall;
  if (!call || call.role !== "callee") return;
  answerKind = answerKind || "audio";
  callUi.accept.disabled = true;
  if(call.stopTone){call.stopTone();call.stopTone=null;}
  try {
    call.acceptedKind = answerKind;
    call.localStream = await acquireCallMedia(answerKind, "user");
    if (activeCall !== call) { call.localStream.getTracks().forEach(track => track.stop()); return; }
    if (answerKind === "video") callUi.localVideo.srcObject = call.localStream;
    await createCallPeer(call);
    if (!call.peer || activeCall !== call) return;
    await call.peer.setRemoteDescription(new RTCSessionDescription(call.offer));
    if (answerKind === "audio") call.peer.getTransceivers().filter(item => item.receiver && item.receiver.track && item.receiver.track.kind === "video").forEach(item => { item.direction = "inactive"; });
    await flushCallCandidates(call);
    const answer = await call.peer.createAnswer();
    await call.peer.setLocalDescription(answer);
    await sendCallSignal(call, "answer", { description: call.peer.localDescription.toJSON(), kind: answerKind });
    call.connectionTimer=setTimeout(()=>{if(activeCall===call&&!call.connectedAt){toast("Не удалось установить соединение. Попробуйте ещё раз.");endCall(true,"hangup");}},30000);
    call.connectTone=playCallSound("connecting");
    if (activeCall === call) showCallUI("Соединение…", false);
  } catch (error) {
    console.error("Could not accept call:", error);
    toast(error.message || "Не удалось принять звонок");
    endCall(true, "reject");
  } finally {
    if (callUi) callUi.accept.disabled = false;
  }
}
async function endCall(notify, signalType) {
  const call = activeCall;
  if (!call) { hideCallUI(); return; }
  activeCall = null;
  clearTimeout(call.timeout);clearTimeout(call.disconnectTimer);clearTimeout(call.connectionTimer);clearInterval(call.clockTimer);
  if(call.connectTone){call.connectTone();call.connectTone=null;}
  if(call.stopTone){call.stopTone();call.stopTone=null;}
  if(call.speechFrame)cancelAnimationFrame(call.speechFrame);
  if(call.speechContext)call.speechContext.close().catch(()=>{});
  if(call.role==="caller" && (call.connectedAt || signalType==="hangup" || signalType==="reject")) await logCallMessage(call);
  playCallSound("hangup");
  if (notify && signalType) {
    try { await sendCallSignal(call, signalType); } catch (error) { console.warn("Could not notify call peer:", error); }
  }
  if (call.peer) {
    call.peer.ontrack = null;
    call.peer.onicecandidate = null;
    call.peer.close();
  }
  if(call.screenStream)call.screenStream.getTracks().forEach(track=>track.stop());
  if (call.localStream) call.localStream.getTracks().forEach(track => track.stop());
  if (call.remoteStream) call.remoteStream.getTracks().forEach(track => track.stop());
  hideCallUI();
}
function toggleCallMic() {
  if (!activeCall || !activeCall.localStream) return;
  const track = activeCall.localStream.getAudioTracks()[0];
  if (!track) return;
  track.enabled = !track.enabled;
  callUi.mic.classList.toggle("is-off", !track.enabled);
  callUi.mic.title = track.enabled ? "Выключить микрофон" : "Включить микрофон";
}
function toggleCallOutput() {
  if (!callUi || !activeCall) return;
  const muted = !callUi.remoteAudio.muted;
  callUi.remoteAudio.muted = muted;
  callUi.output.classList.toggle("is-off", muted);
  callUi.output.title = muted ? "Включить звук" : "Выключить звук";
}
async function toggleCallCamera() {
  const call = activeCall;
  if (!call || !call.localStream) return;
  if(call.screenStream){await stopCallScreenShare(call);return;}
  let track = call.localStream.getVideoTracks()[0];
  if (!track) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: call.facingMode || "user" }, audio: false });
      track = stream.getVideoTracks()[0];
      call.localStream.addTrack(track);
      call.peer.addTrack(track, call.localStream);
      callUi.localVideo.srcObject = call.localStream;
      const offer = await call.peer.createOffer();
      await call.peer.setLocalDescription(offer);
      await sendCallSignal(call, "renegotiate", { description: call.peer.localDescription.toJSON() });
      call.acceptedKind = "video";
      showCallUI("Подключаем видео…", false);
    } catch (error) {
      toast("Не удалось включить камеру");
      return;
    }
  } else {
    track.enabled = !track.enabled;
    callUi.camera.classList.toggle("is-off", !track.enabled);
    callUi.camera.title = track.enabled ? "Выключить камеру" : "Включить камеру";
  }
}
async function flipCallCamera() {
  const call = activeCall;
  if (!call || !call.localStream) return;
  try {
    const nextMode = call.facingMode === "user" ? "environment" : "user";
    let stream;
    try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{exact:nextMode}},audio:false});}
    catch(_){stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:nextMode},audio:false});}
    const nextTrack = stream.getVideoTracks()[0];
    const sender = call.peer.getSenders().find(item => item.track && item.track.kind === "video");
    if (sender) await sender.replaceTrack(nextTrack);
    const oldTrack = call.localStream.getVideoTracks()[0];
    if (oldTrack) { call.localStream.removeTrack(oldTrack); oldTrack.stop(); }
    call.localStream.addTrack(nextTrack);
    call.facingMode = nextMode;
    callUi.localVideo.srcObject = call.localStream;
  } catch (error) {
    toast("Не удалось переключить камеру");
  }
}

initCallUI();
