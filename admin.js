// ===================== Админ-панель (доступна только администратору) =====================
// Права проверяются в базе данных: даже если открыть панель вручную, чужой аккаунт получит ошибку.
const adminOverlay = document.getElementById("adminOverlay");
const adminStats = document.getElementById("adminStats");
const adminSearch = document.getElementById("adminSearch");
const adminUsers = document.getElementById("adminUsers");
const roleUsers = document.getElementById("roleUsers");
const bcSubject = document.getElementById("bcSubject");
const bcText = document.getElementById("bcText");
const bcChat = document.getElementById("bcChat");
const bcPush = document.getElementById("bcPush");
const bcEmail = document.getElementById("bcEmail");
const bcMsg = document.getElementById("bcMsg");
const bcSend = document.getElementById("bcSend");
const mtOn = document.getElementById("mtOn");
const mtText = document.getElementById("mtText");
const mtMsg = document.getElementById("mtMsg");
const postPolicy = document.getElementById("postPolicy");
const postPolicySave = document.getElementById("postPolicySave");
const postPolicyMsg = document.getElementById("postPolicyMsg");
let adminSearchTimer = null;

function adminNote(box, text, isError) {
  box.textContent = text;
  box.className = "settings-msg" + (isError ? " error" : "");
}


async function loadStaffRoles() {
  if (!window.appStatus.is_owner || !roleUsers) return;
  const { data, error } = await sb.rpc("owner_search_users", { q: "" });
  roleUsers.innerHTML = "";
  if (error) { roleUsers.append(el("div", "list-note", "Ошибка: " + error.message)); return; }
  const staff = (data || []).filter((u) => ["owner", "admin", "moderator"].includes(u.role));
  if (!staff.length) { roleUsers.append(el("div", "list-note", "Сотрудников пока нет")); return; }
  const roleLabels = { owner: "Владелец", admin: "Администратор", moderator: "Модератор" };
  staff.sort((a, b) => ["owner", "admin", "moderator"].indexOf(a.role) - ["owner", "admin", "moderator"].indexOf(b.role));
  staff.forEach((u) => {
    const row = el("div", "role-user-row");
    const info = el("div", "role-user-info");
    info.append(el("strong", "", u.display_name || "Пользователь"));
    info.append(el("small", "", "@" + u.username));
    row.append(info, el("strong", "", roleLabels[u.role]));
    roleUsers.append(row);
  });
}

async function loadAdminStats() {
  const { data, error } = await sb.rpc("admin_stats");
  if (error) { adminStats.textContent = "Ошибка: " + error.message; return; }
  adminStats.textContent = "Пользователей: " + data.users + " · заблокировано: " + data.banned
    + " · сообщений: " + data.messages + " · push-подписок: " + data.push;
}

function userRow(u) {
  const row = el("div", "admin-user" + (u.banned ? " banned" : ""));
  row.append(el("div", "avatar", initial(u.display_name)));
  const info = el("div", "chat-info");
  info.append(
    el("div", "chat-name", u.display_name + (u.banned ? " (заблокирован)" : "")),
    el("div", "chat-last", "@" + u.username + " · " + (u.email || "")),
    el("div", "chat-last", "Регистрация: " + new Date(u.created_at).toLocaleDateString("ru-RU")
      + (u.last_sign_in_at ? " · вход: " + new Date(u.last_sign_in_at).toLocaleDateString("ru-RU") : ""))
  );
  row.append(info);
  info.style.cursor = "pointer"; info.title = "Открыть подробную информацию";
  info.addEventListener("click", () => openAdminUserProfile(u.id));
  if (u.id !== me.id) {
    const deleteBtn = el("button", "admin-ban danger", "Удалить аккаунт");
    deleteBtn.addEventListener("click", async () => {
      if (!confirm("Полностью удалить аккаунт @" + u.username + "? Все данные пользователя будут удалены. Это нельзя отменить.")) return;
      deleteBtn.disabled = true;
      const { data, error } = await sb.functions.invoke("delete-account", { body: { targetUserId: u.id } });
      if (error || !data?.success) {
        alert("Не удалось удалить аккаунт: " + (data?.error || error?.message || "неизвестная ошибка"));
        deleteBtn.disabled = false;
        return;
      }
      if (data.storageWarnings?.length) alert("Аккаунт удалён, но некоторые файлы не удалось очистить: " + data.storageWarnings.join("; "));
      await searchAdminUsers();
      await loadAdminStats();
      await loadStaffRoles();
    });
    row.append(deleteBtn);
    const btn = el("button", "admin-ban" + (u.banned ? "" : " danger"), u.banned ? "Разблокировать" : "Заблокировать");
    btn.addEventListener("click", async () => {
      if (!u.banned && !confirm("Заблокировать " + u.display_name + "?")) return;
      btn.disabled = true;
      const { error } = await sb.rpc("admin_set_banned", { target: u.id, value: !u.banned });
      if (error) { alert("Ошибка: " + error.message); btn.disabled = false; return; }
      searchAdminUsers();
      loadAdminStats();
    });
    row.append(btn);
  }
  return row;
}

async function searchAdminUsers() {
  const q = adminSearch.value.trim().replace(/^@/, "");
  const { data, error } = await sb.rpc("admin_search_users", { q: q });
  adminUsers.innerHTML = "";
  if (error) { adminUsers.append(el("div", "list-note", "Ошибка: " + error.message)); return; }
  if (!data.length) { adminUsers.append(el("div", "list-note", "Никого не найдено")); return; }
  data.forEach((u) => adminUsers.append(userRow(u)));
}
adminSearch.addEventListener("input", () => {
  clearTimeout(adminSearchTimer);
  adminSearchTimer = setTimeout(searchAdminUsers, 300);
});

bcSend.addEventListener("click", async () => {
  const text = bcText.value.trim();
  if (!text) { adminNote(bcMsg, "Введите текст", true); return; }
  if (!bcChat.checked && !bcPush.checked && !bcEmail.checked) { adminNote(bcMsg, "Выберите, куда отправить", true); return; }
  if (!confirm("Отправить рассылку всем пользователям?")) return;
  bcSend.disabled = true;
  adminNote(bcMsg, "Отправляем...", false);
  try {
    if (bcChat.checked && !bcPush.checked && !bcEmail.checked) {
      const { error } = await sb.from("messages").insert({ chat_id: window.appStatus.system_chat_id, text: text });
      if (error) throw error;
      adminNote(bcMsg, "Отправлено в чат MessageRoom", false);
    } else {
      const { data, error } = await sb.functions.invoke("admin-broadcast", {
        body: { text: text, subject: bcSubject.value.trim(), chat: bcChat.checked, push: bcPush.checked, email: bcEmail.checked }
      });
      if (error) throw error;
      const parts = [];
      if (data.chat) parts.push("Чат: " + data.chat);
      if (data.push) parts.push("Push: " + data.push);
      if (data.email) parts.push("Почта: " + data.email);
      adminNote(bcMsg, parts.join(". "), false);
    }
    bcText.value = "";
  } catch (e) {
    adminNote(bcMsg, "Ошибка: " + (e.message || e), true);
  } finally {
    bcSend.disabled = false;
  }
});

document.getElementById("mtSave").addEventListener("click", async () => {
  const { error } = await sb.rpc("admin_set_maintenance", { enabled: mtOn.checked, msg: mtText.value });
  if (error) { adminNote(mtMsg, "Ошибка: " + error.message, true); return; }
  await loadStatus();
  adminNote(mtMsg, mtOn.checked ? "Техперерыв включён: сайт видите только вы" : "Сайт открыт для всех", false);
});

document.getElementById("adminOpen").addEventListener("click", async () => {
  if (!window.appStatus.is_admin) return;
  adminOverlay.classList.add("open");
  adminNote(bcMsg, "", false);
  adminNote(mtMsg, "", false);
  adminNote(postPolicyMsg, "", false);
  const st = await loadStatus();
  mtOn.checked = st.maintenance;
  mtText.value = st.maintenance_text;
  postPolicy.value = st.posting_policy || "everyone";
  loadAdminStats();
  searchAdminUsers();
  loadStaffRoles();
  selectAdminTab("users");
  loadDeletionRequests();
});
document.getElementById("adminClose").addEventListener("click", () => adminOverlay.classList.remove("open"));

const adminDeletionRequests=document.getElementById("adminDeletionRequests");
const adminDeletionDetail=document.getElementById("adminDeletionDetail");
const adminDeletionUserData=document.getElementById("adminDeletionUserData");
const adminDeletionBadge=document.getElementById("adminDeletionBadge");
let selectedDeletionRequest=null;
let deletionRows=[];
function selectAdminTab(tab){
  document.querySelectorAll("[data-admin-tab]").forEach(button=>button.classList.toggle("active",button.dataset.adminTab===tab));
  document.querySelectorAll("[data-admin-panel]").forEach(panel=>{panel.hidden=panel.dataset.adminPanel!==tab;});
  if(tab==="deletion")loadDeletionRequests();
  if(tab==="donations")loadDonationAlertsInbox();
}
document.querySelectorAll("[data-admin-tab]").forEach(button=>button.addEventListener("click",()=>selectAdminTab(button.dataset.adminTab)));
async function loadDeletionRequests(){
  if(!adminDeletionRequests||!window.appStatus?.is_admin)return;
  adminDeletionRequests.textContent="Загружаем заявки…";
  const {data,error}=await sb.rpc("admin_list_account_deletion_requests");
  if(error){adminDeletionRequests.textContent="Не удалось загрузить заявки: "+error.message;return;}
  deletionRows=data||[];
  const pending=deletionRows.filter(row=>row.status==="pending").length;
  adminDeletionBadge.textContent=pending?String(pending):"";
  adminDeletionRequests.innerHTML="";
  if(!deletionRows.length){adminDeletionRequests.append(el("div","list-note","Заявок пока нет."));adminDeletionDetail.hidden=true;return;}
  deletionRows.forEach(request=>{
    const row=el("button","admin-deletion-row");
    row.type="button";
    const title=el("strong","",request.username?"@"+request.username:"Пользователь");
    const meta=el("small","",(request.email||"Без почты")+" · "+new Date(request.created_at).toLocaleString("ru-RU"));
    const status=el("span","admin-deletion-status",request.status==="pending"?"Ожидает":request.status==="approved"?"Удалён":"Отклонён");
    row.append(title,meta,status);
    row.classList.toggle("pending",request.status==="pending");
    row.addEventListener("click",()=>showDeletionRequest(request));
    adminDeletionRequests.append(row);
  });
  if(selectedDeletionRequest){
    const updated=deletionRows.find(x=>x.request_id===selectedDeletionRequest.request_id);
    if(updated)showDeletionRequest(updated);
    else adminDeletionDetail.hidden=true;
  }else adminDeletionDetail.hidden=true;
}
function showDeletionRequest(request){
  selectedDeletionRequest=request;
  adminDeletionDetail.hidden=false;
  adminDeletionUserData.innerHTML="";
  const addField=(label,value)=>{
    const line=el("div","admin-deletion-field");
    line.append(el("span","",label));
    line.append(el("strong","",value||"Не указано"));
    adminDeletionUserData.append(line);
  };
  const nickname=el("div","admin-deletion-field");
  nickname.append(el("span","","Ник"));
  const nickButton=el("button","admin-profile-link",request.username?"@"+request.username:"Профиль недоступен");
  nickButton.type="button";
  nickButton.disabled=!request.user_id;
  if(request.user_id)nickButton.addEventListener("click",()=>openAdminUserProfile(request.user_id));
  nickname.append(nickButton);adminDeletionUserData.append(nickname);
  addField("Почта",request.email);
  addField("Номер телефона",request.phone);
  addField("Статус",request.status==="pending"?"Ожидает рассмотрения":request.status==="approved"?"Удалён":"Отклонён");
  addField("Создано",new Date(request.created_at).toLocaleString("ru-RU"));
  const pending=request.status==="pending";
  document.getElementById("adminDeletionReject").disabled=!pending;
  document.getElementById("adminDeletionApprove").disabled=!pending;
}
async function updateDeletionStatus(status){
  const request=selectedDeletionRequest;
  if(!request||request.status!=="pending")return;
  if(status==="approved"&&!window.appStatus?.is_owner){
    alert("Подтвердить удаление аккаунта может только владелец MessageRoom. Отклонить заявку может администратор.");
    return;
  }
  if(status==="approved"){
    if(!request.user_id){
      const {error}=await sb.rpc("admin_set_account_deletion_request_status",{p_request_id:request.request_id,p_status:"approved"});
      if(error){alert("Не удалось обновить заявку: "+error.message);return;}
      selectedDeletionRequest=null;await loadDeletionRequests();return;
    }
    if(!confirm("Удалить аккаунт @"+(request.username||"пользователя")+"? Это действие необратимо."))return;
    const {data,error}=await sb.functions.invoke("delete-account",{body:{targetUserId:request.user_id}});
    if(error||!data?.success){alert("Не удалось удалить аккаунт: "+(data?.error||error?.message||"неизвестная ошибка"));return;}
    const {error:statusError}=await sb.rpc("admin_set_account_deletion_request_status",{p_request_id:request.request_id,p_status:"approved"});
    if(statusError){alert("Аккаунт удалён, но статус заявки не обновился: "+statusError.message);return;}
  }else{
    const {error}=await sb.rpc("admin_set_account_deletion_request_status",{p_request_id:request.request_id,p_status:"rejected"});
    if(error){alert("Не удалось отклонить запрос: "+error.message);return;}
  }
  selectedDeletionRequest=null;
  await loadDeletionRequests();await loadAdminStats();await searchAdminUsers();
}
document.getElementById("adminDeletionReject").addEventListener("click",()=>updateDeletionStatus("rejected"));
document.getElementById("adminDeletionApprove").addEventListener("click",()=>updateDeletionStatus("approved"));
async function openAdminUserProfile(userId){
  let modal=document.getElementById("adminProfileModal");
  if(!modal){
    modal=document.createElement("div");modal.id="adminProfileModal";modal.className="overlay admin-profile-overlay";
    modal.innerHTML='<section class="settings admin-profile-card"><div class="settings-head"><h2 id="adminProfileHeading">Профиль пользователя</h2><button type="button" class="icon-btn" id="adminProfileClose" aria-label="Закрыть">×</button></div><div id="adminProfileContent"></div></section>';
    document.body.append(modal);
    modal.addEventListener("click",event=>{if(event.target===modal)modal.classList.remove("open");});
    modal.querySelector("#adminProfileClose").addEventListener("click",()=>modal.classList.remove("open"));
  }
  const content=modal.querySelector("#adminProfileContent"),heading=modal.querySelector("#adminProfileHeading");
  heading.textContent="Профиль пользователя";content.textContent="Загружаем подробную информацию…";modal.classList.add("open");
  const {data,error}=await sb.rpc("admin_user_detail",{p_user_id:userId});
  if(error||!data?.length){content.textContent="Не удалось загрузить профиль: "+(error?.message||"пользователь не найден");return;}
  const user=data[0];content.innerHTML="";
  content.append(el("div","admin-profile-avatar",user.display_name?.slice(0,1)||"M"),el("h3","",user.display_name||"Пользователь"),el("p","admin-profile-handle",user.username?"@"+user.username:"Ник не указан"));
  const fields=el("div","admin-profile-fields");
  const addField=(label,value)=>{const line=el("div","admin-deletion-field");line.append(el("span","",label),el("strong","",value||"Не указано"));fields.append(line);};
  addField("Почта",user.email);addField("Номер телефона",user.phone);
  addField("Последний заход",user.last_sign_in_at?new Date(user.last_sign_in_at).toLocaleString("ru-RU"):"Нет данных");
  addField("Регистрация",user.created_at?new Date(user.created_at).toLocaleString("ru-RU"):"Не указано");
  addField("Статус",user.banned?"Заблокирован":"Активен");addField("О себе",user.bio);
  if(user.status)addField("Статус профиля",user.status);
  content.append(fields);
  const chatsButton=el("button","save-btn admin-profile-chats","Чаты пользователя");chatsButton.type="button";
  chatsButton.addEventListener("click",()=>loadAdminUserChats(userId,user.display_name||user.username||"Пользователь",content,heading));content.append(chatsButton);
}
async function loadAdminUserChats(userId,userLabel,content,heading){
  heading.textContent="Чаты пользователя";content.innerHTML="";
  const back=el("button","create-cancel admin-profile-back","← Назад к профилю");back.type="button";back.addEventListener("click",()=>openAdminUserProfile(userId));
  content.append(back,el("p","admin-profile-subtitle","Переписки: "+userLabel));
  const list=el("div","admin-user-chat-list","Загружаем список чатов…");content.append(list);
  const {data,error}=await sb.rpc("admin_user_chats",{p_user_id:userId});
  if(error){list.textContent="Не удалось загрузить чаты: "+error.message;return;}
  list.innerHTML="";if(!data?.length){list.textContent="У пользователя пока нет чатов.";return;}
  data.forEach(chat=>{
    const people=(chat.participants||[]).map(p=>p.display_name||(p.username?"@"+p.username:"Пользователь"));
    const title=chat.chat_type==="private"?(people[0]||"Личный чат"):(chat.title||(chat.chat_type==="channel"?"Канал":"Группа"));
    const row=el("button","admin-user-chat-row");row.type="button";
    row.append(el("strong","",title),el("small","",chat.chat_type==="private"?"Личный чат":(chat.chat_type==="channel"?"Канал":"Группа")+" · "+(people.join(", ")||"Без участников")),el("small","",chat.last_message_at?"Последнее сообщение: "+new Date(chat.last_message_at).toLocaleString("ru-RU"):"Сообщений пока нет"));
    row.addEventListener("click",()=>loadAdminChatMessages(chat,userId,userLabel,content,heading));list.append(row);
  });
}
async function loadAdminChatMessages(chat,userId,userLabel,content,heading){
  const people=(chat.participants||[]).map(p=>p.display_name||p.username||"Пользователь");
  heading.textContent="Переписка";content.innerHTML="";
  const back=el("button","create-cancel admin-profile-back","← К списку чатов");back.type="button";back.addEventListener("click",()=>loadAdminUserChats(userId,userLabel,content,heading));
  const title=chat.chat_type==="private"?(people[0]||"Личный чат"):(chat.title||"Группа");
  content.append(back,el("h3","admin-conversation-title",title));
  const list=el("div","admin-conversation-messages","Загружаем сообщения…");content.append(list);
  const {data,error}=await sb.rpc("admin_chat_messages",{p_chat_id:chat.chat_id,p_limit:1000});
  if(error){list.textContent="Не удалось загрузить переписку: "+error.message;return;}
  list.innerHTML="";if(!data?.length){list.textContent="В этой переписке пока нет сообщений.";return;}
  data.forEach(message=>{
    const item=el("article","admin-conversation-message");
    item.append(el("div","admin-conversation-meta",(message.sender_name||"Пользователь")+(message.sender_username?" · @"+message.sender_username:"")+" · "+new Date(message.created_at).toLocaleString("ru-RU")));
    if(message.message_text)item.append(el("div","admin-conversation-text",message.message_text));
    if(message.media_path||message.voice_path)item.append(el("small","admin-conversation-attachment",message.voice_path?"Голосовое сообщение":"Вложение"+(message.media_type?" · "+message.media_type:"")));
    if(message.edited_at)item.append(el("small","admin-conversation-edited","Изменено"));list.append(item);
  });
  list.scrollTop=list.scrollHeight;
}


// ---------- Лента: кто может публиковать посты ----------
postPolicySave.addEventListener("click", async () => {
  const value = postPolicy.value;
  const { error } = await sb.rpc("admin_set_posting_policy", { value: value });
  if (error) { adminNote(postPolicyMsg, "Ошибка: " + error.message, true); return; }
  await loadStatus();
  adminNote(postPolicyMsg, value === "everyone" ? "Писать посты могут все пользователи"
    : value === "admin" ? "Писать посты может только администратор"
    : "Лента закрыта для публикации: только чтение", false);
});


// Личная панель создателя — видна только владельцу.
(() => {
  const overlay=document.getElementById("creatorOverlay"),open=document.getElementById("creatorOpen"),close=document.getElementById("creatorClose");
  if(!overlay||!open||!close)return;
  open.addEventListener("click",()=>{if(window.appStatus?.is_owner)overlay.classList.add("open");});
  close.addEventListener("click",()=>overlay.classList.remove("open"));
  overlay.addEventListener("click",e=>{if(e.target===overlay)overlay.classList.remove("open");});
  overlay.querySelectorAll("[data-creator-action]").forEach(button=>button.addEventListener("click",()=>{
    if(!window.appStatus?.is_owner)return;
    const action=button.dataset.creatorAction;overlay.classList.remove("open");
    if(action==="admin")document.getElementById("adminOpen")?.click();
    if(action==="restriction")document.getElementById("railStaff")?.click();
    if(action==="support")document.getElementById("railSupport")?.click();
    if(action==="journal")document.getElementById("railJournal")?.click();
  }));
})();


// ---------- DonationAlerts: список добровольной поддержки ----------
const daRefresh = document.getElementById("daRefresh");
const daStatus = document.getElementById("daStatus");
const daDonations = document.getElementById("daDonations");
async function loadDonationAlertsInbox() {
  if (!daDonations || !window.appStatus?.is_admin) return;
  daRefresh.disabled = true;
  daStatus.textContent = "Загружаем донаты…";
  daDonations.textContent = "";
  try {
    const { data, error } = await sb.functions.invoke("donationalerts-admin", { body: { action: "list" } });
    if (error || data?.error) throw new Error(data?.error || error?.message || "Неизвестная ошибка");
    const rows = data?.donations || [];
    daDonations.innerHTML = "";
    if (!rows.length) daDonations.append(el("div", "list-note", "Донатов пока нет."));
    rows.forEach(donation => {
      const row = el("article", "admin-deletion-row");
      row.append(
        el("strong", "", (donation.donor_name || "Аноним") + " · " + Number(donation.amount || 0).toLocaleString("ru-RU") + " " + (donation.currency || "")),
        el("small", "", (donation.donated_at ? new Date(donation.donated_at).toLocaleString("ru-RU") : "Дата не указана") + " · ID " + donation.donation_id),
        el("div", "admin-conversation-text", donation.message || "Без сообщения")
      );
      if (donation.reviewed_at) {
        row.append(el("span", "admin-deletion-status", "Просмотрено · " + new Date(donation.reviewed_at).toLocaleString("ru-RU")));
      } else {
        const actions = el("div", "admin-deletion-actions");
        const reviewed = el("button", "save-btn secondary", "Отметить просмотренным");
        reviewed.type = "button";
        reviewed.addEventListener("click", async () => {
          reviewed.disabled = true;
          const { data: result, error: reviewError } = await sb.functions.invoke("donationalerts-admin", { body: { action: "review", donationId: donation.donation_id } });
          if (reviewError || result?.error) {
            adminNote(daStatus, "Не удалось отметить: " + (result?.error || reviewError?.message || "ошибка"), true);
            reviewed.disabled = false;
            return;
          }
          await loadDonationAlertsInbox();
        });
        actions.append(reviewed);
        row.append(actions);
      }
      daDonations.append(row);
    });
    daStatus.textContent = "Загружено донатов: " + rows.length + ".";
    daStatus.className = "settings-msg";
  } catch (error) {
    daStatus.textContent = "Ошибка: " + (error.message || error);
    daStatus.className = "settings-msg error";
    daDonations.textContent = "Не удалось получить данные DonationAlerts.";
  } finally {
    daRefresh.disabled = false;
  }
}
if (daRefresh) daRefresh.addEventListener("click", loadDonationAlertsInbox);
