// MessageRoom: staff moderation and support center
(() => {
  const $id = (id) => document.getElementById(id);
  const staffOverlay = $id("staffToolsOverlay");
  const supportOverlay = $id("supportOverlay");
  let targetUserId = null;
  let targetUsername = "";
  let userTicketId = null;
  let currentUserTicket = null;
  let staffTicketId = null;
  let supportChannel = null;
  let supportCategory = "complaint";
  let supportTicketCache = [];
  let staffTicketCache = [];
  let supportProfiles = {};
  let staffAssignees = [];

  const isOwner = () => !!window.appStatus?.is_owner;
  const isAdmin = () => !!window.appStatus?.is_admin_role;
  const isModerator = () => !!window.appStatus?.is_moderator;
  const isSupportStaff = () => isOwner() || isAdmin() || isModerator();
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

  function showMsg(id, text, error=false) {
    const node = $id(id);
    if (!node) return;
    node.textContent = text;
    node.className = "settings-msg" + (error ? " error" : "");
  }

  function refreshStaffToolVisibility() {
    $id("warningControls").style.display = (isOwner() || isModerator()) ? "block" : "none";
    $id("restrictionControls").style.display = (isOwner() || isAdmin()) ? "block" : "none";
    $id("staffToolsTitle").textContent = isModerator() ? "Предупреждение" : "Временное ограничение";
  }

  function openStaffAction(userId=null, username="") {
    if (!(isOwner() || isAdmin() || isModerator())) return;
    targetUserId = userId || null;
    targetUsername = username || "";
    $id("staffTargetSearch").value = username ? "@" + username : "";
    $id("staffTargetSearch").disabled = !!userId;
    $id("staffTargetInfo").textContent = userId ? "Выбран пользователь @" + (username || "пользователь") : "Введи точный юзернейм пользователя.";
    $id("warningReason").value = "Спам или навязчивая реклама";
    $id("warningCustom").value = "";
    $id("warningCustom").style.display = "none";
    $id("restrictionPreset").value = "24";$id("restrictionHours").value = "24";$id("restrictionCustomHoursWrap").hidden=true;
    if($id("restrictedUsersPanel")){$id("restrictedUsersPanel").hidden=true;$id("restrictionIssuePanel").hidden=false;$id("restrictionIssueTab").classList.add("active");$id("restrictedUsersTab").classList.remove("active");}
    $id("restrictionReason").value = "";
    refreshStaffToolVisibility();
    staffOverlay.classList.add("open");
  }
  window.openStaffAction = openStaffAction;

  $id("staffTargetSearch").addEventListener("change", async () => {
    const username = $id("staffTargetSearch").value.trim().replace(/^@/,"");
    if (!username) { targetUserId=null; showMsg("staffTargetInfo","Введи точный юзернейм.",true); return; }
    const {data,error}=await sb.from("profiles").select("id,username,display_name").eq("username",username).maybeSingle();
    if(error || !data) { targetUserId=null; showMsg("staffTargetInfo","Пользователь не найден.",true); return; }
    targetUserId=data.id; targetUsername=data.username;
    showMsg("staffTargetInfo","Выбран: "+(data.display_name||"Пользователь")+" · @"+data.username);
  });
  $id("restrictionPreset").addEventListener("change",()=>{const custom=$id("restrictionPreset").value==="custom";$id("restrictionCustomHoursWrap").hidden=!custom;if(!custom)$id("restrictionHours").value=$id("restrictionPreset").value;});

  $id("warningReason").addEventListener("change", () => {
    $id("warningCustom").style.display = $id("warningReason").value === "custom" ? "block" : "none";
  });
  $id("issueWarning").addEventListener("click", async () => {
    if (!targetUserId) { showMsg("staffTargetInfo","Сначала выбери пользователя.",true); return; }
    const selected=$id("warningReason").value;
    const reason=selected==="custom" ? $id("warningCustom").value.trim() : selected;
    if(!reason) { showMsg("staffTargetInfo","Укажи причину предупреждения.",true); return; }
    const btn=$id("issueWarning");btn.disabled=true;
    const {error}=await sb.rpc("staff_issue_warning",{target:targetUserId,warning_reason:reason});
    btn.disabled=false;
    if(error){showMsg("staffTargetInfo","Не удалось выдать предупреждение: "+(error.message==="warning_limit_reached"?"За эту причину уже выдано три предупреждения.":error.message),true);return;}
    staffOverlay.classList.remove("open");toast("Предупреждение выдано");
  });
  $id("sendPersonalNotice").addEventListener("click", async () => {
    if (!targetUserId) { showMsg("staffTargetInfo","Сначала выбери пользователя.",true); return; }
    const message = $id("personalNoticeText").value.trim();
    if (!message) { showMsg("personalNoticeMsg","Напиши текст уведомления.",true); return; }
    const btn = $id("sendPersonalNotice"); btn.disabled = true;
    const { error } = await sb.rpc("staff_send_user_notice", { target: targetUserId, message_text: message });
    btn.disabled = false;
    if (error) { showMsg("personalNoticeMsg","Не удалось отправить: "+error.message,true); return; }
    $id("personalNoticeText").value = "";
    showMsg("personalNoticeMsg","Персональное уведомление отправлено.");
    toast("Сообщение отправлено пользователю");
  });
  $id("issueRestriction").addEventListener("click", async () => {
    if (!targetUserId) { showMsg("staffTargetInfo","Сначала выбери пользователя.",true); return; }
    const preset=$id("restrictionPreset").value;
    const hours=preset==="custom"?Number($id("restrictionHours").value):Number(preset);
    const reason=$id("restrictionReason").value.trim();
    if(!Number.isInteger(hours)||hours<1||hours>1000){showMsg("staffTargetInfo","Срок должен быть от 1 до 1000 часов.",true);return;}
    if(!reason){showMsg("staffTargetInfo","Укажи причину ограничения.",true);return;}
    const btn=$id("issueRestriction");btn.disabled=true;
    const {error}=await sb.rpc("admin_set_restriction",{
      target:targetUserId,kind:$id("restrictionType").value,duration_hours:hours,restriction_reason:reason
    });
    btn.disabled=false;
    if(error){showMsg("staffTargetInfo","Не удалось применить ограничение: "+error.message,true);return;}
    staffOverlay.classList.remove("open");toast("Ограничение применено");
  });
  async function loadRestrictedUsers(){
    const status=$id("restrictedUsersStatus"),list=$id("restrictedUsersList"),detail=$id("restrictedUserDetail");
    status.textContent="Загружаем ограниченных пользователей…";list.innerHTML="";detail.hidden=true;
    const {data,error}=await sb.rpc("owner_list_restricted_users");
    if(error){status.textContent="Не удалось загрузить список: "+error.message;return;}
    const people=Array.isArray(data)?data:[];
    status.textContent=people.length?"Пользователей с активными ограничениями: "+people.length:"Сейчас ограниченных пользователей нет.";
    people.forEach(person=>{
      const row=el("button","admin-user-row");
      row.type="button";
      row.append(el("div","chat-name",(person.display_name||"Пользователь")+" · @"+(person.username||"—")));
      row.append(el("div","chat-last",(person.banned?"Заблокирован":"Активных ограничений: "+person.active_restrictions)+" · Предупреждений: "+person.warnings));
      row.append(el("div","chat-last",person.last_reason||"Причина не указана"));
      row.addEventListener("click",()=>loadRestrictedUserDetail(person.user_id));
      list.append(row);
    });
  }
  async function loadRestrictedUserDetail(userId){
    const detail=$id("restrictedUserDetail");detail.hidden=false;detail.textContent="Загружаем подробную информацию…";
    const {data,error}=await sb.rpc("owner_get_restricted_user_detail",{p_user_id:userId});
    if(error){detail.textContent="Не удалось загрузить данные: "+error.message;return;}
    const p=data.profile||{};detail.innerHTML="";
    detail.append(el("h3","",((p.display_name||"Пользователь")+" · @"+(p.username||"—"))));
    detail.append(el("p","","Статус: "+(p.banned?"заблокирован":"ограничения действуют/история")));
    detail.append(el("p","","Регистрация: "+(p.created_at?new Date(p.created_at).toLocaleString("ru-RU"):"нет данных")));
    detail.append(el("p","","Последний вход: "+(p.last_sign_in_at?new Date(p.last_sign_in_at).toLocaleString("ru-RU"):"нет данных")));
    detail.append(el("p","","Жалобы на публикации автора: "+data.post_reports+" · Жалобы на чаты, где он участник: "+data.chat_reports));
    detail.append(el("p","settings-msg","Повторные жалобы отображаются для проверки и сами по себе не приводят к автоматической блокировке."));
    if(p.banned){
      const unblock=el("button","save-btn","Снять блокировку мессенджера");
      unblock.type="button";
      unblock.addEventListener("click",async()=>{
        if(!confirm("Снять блокировку с @"+p.username+"?"))return;
        unblock.disabled=true;
        const {error}=await sb.rpc("admin_set_banned",{target:userId,value:false});
        if(error){unblock.disabled=false;toast("Не удалось снять блокировку: "+error.message);return;}
        toast("Блокировка снята");loadRestrictedUsers();loadRestrictedUserDetail(userId);
      });
      detail.append(unblock);
    }
    detail.append(el("h4","","История ограничений"));
    (data.restrictions||[]).forEach(r=>{
      const line=el("div","restricted-user-history",({posts:"Публикации",comments:"Комментарии",media:"Медиа",chats:"Все чаты"}[r.type]||r.type)+" · "+r.reason+" · "+new Date(r.created_at).toLocaleString("ru-RU")+" — "+new Date(r.expires_at).toLocaleString("ru-RU")+(r.active?" · активно · осталось "+Math.max(0,Math.ceil((new Date(r.expires_at).getTime()-Date.now())/3600000))+" ч.":r.revoked_at?" · снято":" · истекло"));
      if(r.active && (window.appStatus?.is_owner || r.created_by===me.id)){
        const revoke=el("button","link-btn danger","Снять ограничение");revoke.type="button";
        revoke.addEventListener("click",async()=>{if(!confirm("Снять это ограничение?"))return;revoke.disabled=true;const {error}=await sb.rpc("admin_revoke_restriction",{target_restriction:r.id});if(error){revoke.disabled=false;toast("Не удалось снять: "+error.message);return;}toast("Ограничение снято");loadRestrictedUsers();loadRestrictedUserDetail(userId);});
        line.append(revoke);
      }
      detail.append(line);
    });
    detail.append(el("h4","","Предупреждения"));
    (data.warnings||[]).forEach(w=>detail.append(el("p","",w.reason+" · "+new Date(w.created_at).toLocaleString("ru-RU"))));

    const {data:history,error:historyError}=await sb.rpc("owner_get_user_moderation_history",{p_user_id:userId});
    if(historyError){detail.append(el("p","settings-msg error","Не удалось загрузить журнал и историю апелляций: "+historyError.message));return;}
    detail.append(el("h4","","Журнал модерации"));
    const actionNames={warning_issued:"Выдано предупреждение",restriction_issued:"Выдано ограничение",restriction_revoked:"Ограничение снято",restriction_expired:"Срок ограничения истёк",user_banned:"Аккаунт заблокирован",user_unbanned:"Блокировка снята"};
    const actions=history?.actions||[];
    if(!actions.length)detail.append(el("p","","Записей пока нет."));
    actions.forEach(a=>{
      const details=a.details||{};
      const text=(actionNames[a.action]||a.action)+" · "+(a.actor_name||"Система")+(a.actor_username?" (@"+a.actor_username+")":"")+" · "+new Date(a.created_at).toLocaleString("ru-RU")+(details.reason?" · "+details.reason:"")+(details.type?" · "+({posts:"Публикации",comments:"Комментарии",media:"Медиа",chats:"Все чаты"}[details.type]||details.type):"");
      detail.append(el("div","restricted-user-history",text));
    });

    detail.append(el("h4","","История апелляций"));
    const appeals=history?.appeals||[];
    if(!appeals.length)detail.append(el("p","","Пользователь ещё не подавал апелляций."));
    appeals.forEach(appeal=>{
      const row=el("div","restricted-user-history");
      row.append(el("p","",appeal.subject+" · "+(appeal.status==="closed"?"Закрыта":"Открыта")+" · "+new Date(appeal.created_at).toLocaleString("ru-RU")));
      row.append(el("p","",appeal.description||""));
      const open=el("button","link-btn","Открыть в Центре обращений");
      open.type="button";
      open.addEventListener("click",()=>{
        staffOverlay.classList.remove("open");
        supportOverlay.classList.add("open");
        supportStaffView();
        supportCategory="appeal";
        loadStaffTickets();
        openStaffTicket({id:appeal.id,category:"appeal",subject:appeal.subject,status:appeal.status,assigned_to:null,updated_at:appeal.updated_at||appeal.created_at});
      });
      row.append(open);detail.append(row);
    });
  }
  $id("restrictionIssueTab").addEventListener("click",()=>{$id("restrictionIssuePanel").hidden=false;$id("restrictedUsersPanel").hidden=true;$id("restrictionIssueTab").classList.add("active");$id("restrictedUsersTab").classList.remove("active");});
  $id("restrictedUsersTab").addEventListener("click",()=>{$id("restrictionIssuePanel").hidden=true;$id("restrictedUsersPanel").hidden=false;$id("restrictionIssueTab").classList.remove("active");$id("restrictedUsersTab").classList.add("active");loadRestrictedUsers();});
  $id("staffToolsClose").addEventListener("click",()=>staffOverlay.classList.remove("open"));
  staffOverlay.addEventListener("click",e=>{if(e.target===staffOverlay)staffOverlay.classList.remove("open");});
  $id("railStaff").addEventListener("click",()=>openStaffAction());

  function categoryLabel(cat) {
    return ({complaint:"Жалобы",appeal:"Апелляция",question:"Вопрос",bug:"Ошибка",other:"Другое"})[cat]||cat;
  }
  function ticketStatus(status){return status==="closed"?"Закрыто":"Открыто";}
  function supportHomeView(){
    $id("supportTitle").textContent="Центр поддержки";
    $id("supportUserView").style.display="block";
    $id("supportStaffView").style.display="none";
    $id("supportHome").style.display="block";
    $id("supportUserChat").style.display="none";
    $id("supportCategory").value="";updateSupportCategoryFields();
    document.querySelectorAll("[data-support-category]").forEach(b=>b.classList.remove("active"));
    loadMyTickets();
  }
  let supportSubnav=null;
  let profileVerificationPanel=null;
  let profileVerificationFilter="pending";
  let supportRoot="center";
  function ensureSupportSubnav(){
    if(supportSubnav)return supportSubnav;
    supportSubnav=document.createElement("div");
    supportSubnav.id="supportSubnav";
    supportSubnav.className="support-category-tabs support-subnav";
    $id("supportCategoryTabs").after(supportSubnav);
    return supportSubnav;
  }
  function hideSupportQueues(){
    const layout=document.querySelector("#supportStaffView .support-staff-layout");
    if(layout)layout.style.display="none";
    [$id("reportQueueOverlay"),chatReportPanel,channelVerificationPanel,profileVerificationPanel].forEach(panel=>{if(panel)panel.style.display="none";});
  }
  function activateSupportPanel(panel){
    hideSupportQueues();
    if(panel)panel.style.display="block";
  }
  function supportStaffView(){
    $id("supportTitle").textContent="Центр обращений";
    $id("supportUserView").style.display="none";
    $id("supportStaffView").style.display="block";
    const primary=$id("supportCategoryTabs"),sub=ensureSupportSubnav();
    primary.innerHTML="";
    const roots=[["center","Центр обращений"],["chats","Чаты"],["verification","Подтверждение"]];
    roots.forEach(([key,label])=>{
      const b=document.createElement("button");b.type="button";b.textContent=label;b.dataset.root=key;
      b.addEventListener("click",()=>showSupportRoot(key));primary.append(b);
    });
    showSupportRoot("center");
    if(isOwner())loadStaffAssignees();
  }
  function showSupportRoot(root){
    supportRoot=root;
    const primary=$id("supportCategoryTabs"),sub=ensureSupportSubnav();
    primary.querySelectorAll("[data-root]").forEach(b=>b.classList.toggle("active",b.dataset.root===root));
    sub.innerHTML="";
    const layout=document.querySelector("#supportStaffView .support-staff-layout");
    hideSupportQueues();
    if(layout)layout.style.removeProperty("display");
    const addSub=(label,action,active=false)=>{
      const b=document.createElement("button");b.type="button";b.textContent=label;
      if(active)b.classList.add("active");
      b.addEventListener("click",()=>{
        sub.querySelectorAll("button").forEach(x=>x.classList.toggle("active",x===b));
        action();
      });
      sub.append(b);return b;
    };
    const cats=(isOwner()||isModerator())?["complaint","appeal","question","bug","other"]:["question","bug","other"];
    if(root==="center"){
      cats.forEach((cat,i)=>addSub(categoryLabel(cat),()=>{
        hideSupportQueues();if(layout)layout.style.removeProperty("display");
        supportCategory=cat;loadStaffTickets();
      },i===0));
      supportCategory=cats[0];loadStaffTickets();
      return;
    }
    if(root==="chats"){
      const groupsButton=addSub("Группы",()=>openChatReports("group"),true);groupsButton.dataset.chatReportType="group";
      const feed=$id("supportFeedReportsBtn");
      if(feed){
        feed.textContent="Лента";feed.style.display=(isOwner()||isModerator())?"inline-flex":"none";feed.classList.remove("active");
        sub.append(feed);feed.addEventListener("click",()=>{sub.querySelectorAll("button").forEach(x=>x.classList.toggle("active",x===feed));});
      }
      const channelsButton=addSub("Каналы",()=>openChatReports("channel"));channelsButton.dataset.chatReportType="channel";
      openChatReports("group");
      return;
    }
    if(root==="verification" && isOwner()){
      const accountsButton=addSub("Заявки на галочку",()=>openProfileVerificationQueue(),true);accountsButton.dataset.verificationSection="accounts";
      const verificationChannelsButton=addSub("Каналы",()=>openChannelVerificationQueue());verificationChannelsButton.dataset.verificationSection="channels";
      openProfileVerificationQueue();
      return;
    }
  }
  function ensureProfileVerificationPanel(){
    if(profileVerificationPanel)return profileVerificationPanel;
    profileVerificationPanel=document.createElement("section");
    profileVerificationPanel.className="report-queue-inline";
    profileVerificationPanel.style.display="none";
    profileVerificationPanel.innerHTML='<div class="settings-head"><h3>Заявки на подтверждение аккаунтов</h3></div><div class="report-filters"><button type="button" class="report-filter active" data-profile-verification-filter="pending">Новые</button><button type="button" class="report-filter" data-profile-verification-filter="all">Все</button></div><div class="report-queue-list" id="profileVerificationQueueList">Загрузка…</div>';
    (channelVerificationPanel||chatReportPanel||document.querySelector("#supportStaffView .support-staff-layout"))?.after(profileVerificationPanel);
    profileVerificationPanel.querySelectorAll("[data-profile-verification-filter]").forEach(button=>button.addEventListener("click",()=>{
      profileVerificationFilter=button.dataset.profileVerificationFilter;
      profileVerificationPanel.querySelectorAll("[data-profile-verification-filter]").forEach(x=>x.classList.toggle("active",x===button));
      loadProfileVerificationRequests();
    }));
    return profileVerificationPanel;
  }
  async function loadProfileVerificationRequests(){
    if(!isOwner())return;
    const panel=ensureProfileVerificationPanel(),list=panel.querySelector("#profileVerificationQueueList");
    list.textContent="Загружаем заявки…";
    const {data,error}=await sb.rpc("owner_list_profile_verification_requests");
    list.innerHTML="";
    if(error){list.textContent="Не удалось загрузить заявки: "+error.message;return;}
    const rows=(data||[]).filter(r=>profileVerificationFilter==="all"||r.status==="pending");
    if(!rows.length){list.textContent="Заявок пока нет.";return;}
    rows.forEach(req=>{
      const card=document.createElement("article");card.className="report-card";
      const head=document.createElement("div");head.className="report-card-head";
      const title=document.createElement("strong");title.textContent="Заявка на галочку · @"+(req.username||"пользователь");head.append(title);
      const state=document.createElement("span");state.className="report-priority";state.textContent=req.status==="pending"?"НОВАЯ":req.status==="approved"?"ОДОБРЕНА":"ОТКЛОНЕНА";head.append(state);card.append(head);
      const meta=document.createElement("div");meta.className="report-card-meta";meta.textContent=(req.display_name||"Пользователь")+" · "+new Date(req.created_at).toLocaleString("ru-RU");card.append(meta);
      const reason=document.createElement("div");reason.className="report-card-reason";reason.textContent=req.reason;card.append(reason);
      if(req.admin_reply){const reply=document.createElement("div");reply.className="report-card-details";reply.textContent="Ответ: "+req.admin_reply;card.append(reply);}
      if(req.verified_until){const until=document.createElement("div");until.className="report-card-details";until.textContent="Действует до: "+new Date(req.verified_until).toLocaleString("ru-RU");card.append(until);}
      if(req.status==="pending"){
        const actions=document.createElement("div");actions.className="report-card-actions";
        const approve=document.createElement("button");approve.type="button";approve.textContent="Одобрить на 90 дней";
        const reject=document.createElement("button");reject.type="button";reject.textContent="Отклонить";
        const reply=document.createElement("input");reply.type="text";reply.maxLength=1500;reply.placeholder="Комментарий заявителю (необязательно)";reply.className="profile-verification-admin-reply";
        async function review(status){
          if(status==="approved"&&!confirm("Одобрить заявку и выдать галочку на 90 дней?"))return;
          approve.disabled=reject.disabled=true;
          const {error}=await sb.rpc("owner_review_profile_verification_request",{p_request_id:req.request_id,p_status:status,p_reply:reply.value.trim()});
          if(error){approve.disabled=reject.disabled=false;toast("Не удалось обработать заявку: "+error.message);return;}
          toast(status==="approved"?"Заявка одобрена на 90 дней":"Заявка отклонена; ответ отправлен в обращение");
          loadProfileVerificationRequests();
        }
        approve.addEventListener("click",()=>review("approved"));reject.addEventListener("click",()=>review("rejected"));
        actions.append(reply,approve,reject);card.append(actions);
      }
      list.append(card);
    });
  }
  function openProfileVerificationQueue(){
    if(!isOwner())return;
    const panel=ensureProfileVerificationPanel();
    activateSupportPanel(panel);
    loadProfileVerificationRequests();
  }
  function openSupportUser(){
    if(!me)return;
    if(typeof closeMenus==="function")closeMenus();
    supportOverlay.classList.add("open");
    supportHomeView();
    subscribeSupport();
  }
  function openSupportStaff(){
    if(!isSupportStaff())return;
    if(typeof closeMenus==="function")closeMenus();
    supportOverlay.classList.add("open");
    supportStaffView();
    $id("supportFeedReportsBtn").style.display = (window.appStatus.is_owner || window.appStatus.is_moderator) ? "block" : "none";
    subscribeSupport();
  }
  window.openSupportUser = openSupportUser;
  $id("mmSupport").addEventListener("click",openSupportUser);
  $id("settingsSupportBtn")?.addEventListener("click",openSupportUser);
  $id("railSupport").addEventListener("click",openSupportStaff);
  $id("supportClose").addEventListener("click",closeSupport);
  supportOverlay.addEventListener("click",e=>{if(e.target===supportOverlay)closeSupport();});
  function closeSupport(){
    supportOverlay.classList.remove("open");
    if(supportChannel){sb.removeChannel(supportChannel);supportChannel=null;}
    userTicketId=null;staffTicketId=null;currentUserTicket=null;
  }
  function subscribeSupport(){
    if(supportChannel)return;
    supportChannel=sb.channel("support-center-"+me.id)
      .on("postgres_changes",{event:"*",schema:"public",table:"support_tickets"},()=>{
        if($id("supportOverlay").classList.contains("open")){
          if($id("supportStaffView").style.display!=="none")loadStaffTickets();
          else if($id("supportUserChat").style.display==="none")loadMyTickets();
        }
      })
      .on("postgres_changes",{event:"*",schema:"public",table:"support_messages"},payload=>{
        const ticketId=payload.new?.ticket_id||payload.old?.ticket_id;
        if(ticketId && (ticketId===userTicketId||ticketId===staffTicketId)) {
          if(userTicketId)loadTicketMessages(userTicketId,"supportUserMessages");
          if(staffTicketId)loadTicketMessages(staffTicketId,"supportStaffMessages",true);
        }
      }).subscribe();
  }

  const catFields={
    complaint:{subject:"Юзернейм нарушителя",subjectHint:"@username",desc:"Опиши нарушение, где оно произошло и приложи доказательства"},
    appeal:{subject:"Какое наказание обжалуешь",subjectHint:"Например: запрет комментариев",desc:"Почему считаешь наказание ошибочным?"},
    question:{subject:"Тема вопроса",subjectHint:"Кратко сформулируй вопрос",desc:"Подробно опиши, что хочешь узнать"},
    bug:{subject:"Где произошла ошибка",subjectHint:"Например: лента публикаций",desc:"Что ожидалось и что произошло?"},
    other:{subject:"Тема обращения",subjectHint:"Краткая тема",desc:"Опиши, с чем нужна помощь"}
  };
  function updateSupportCategoryFields(){
    const f=catFields[$id("supportCategory").value];
    if(!f){$id("supportFields").style.display="none";return;}
    $id("supportFields").style.display="block";
    $id("supportSubjectLabel").textContent=f.subject;
    $id("supportSubject").placeholder=f.subjectHint;
    if ($id("supportCategory").value === "complaint" && !$id("supportSubject").value.trim()) $id("supportSubject").value = "@";
    $id("supportDescriptionLabel").textContent=f.desc;
  }
  $id("supportSubject").addEventListener("input", () => {
    if ($id("supportCategory").value !== "complaint") return;
    const field = $id("supportSubject");
    if (!field.value.startsWith("@")) field.value = "@" + field.value.replace(/^@+/, "");
  });
  $id("supportCategory").addEventListener("change",()=>{
    updateSupportCategoryFields();
    document.querySelectorAll("[data-support-category]").forEach(b=>b.classList.toggle("active",b.dataset.supportCategory===$id("supportCategory").value));
  });
  document.querySelectorAll("[data-support-category]").forEach(button=>button.addEventListener("click",()=>{
    $id("supportCategory").value=button.dataset.supportCategory;
    updateSupportCategoryFields();
    document.querySelectorAll("[data-support-category]").forEach(b=>b.classList.toggle("active",b===button));
  }));
  updateSupportCategoryFields();

  const initialSupportFile = $id("supportInitialFile");
  if (initialSupportFile) initialSupportFile.addEventListener("change", () => {
    const name = $id("supportInitialFileName");
    if (name) name.textContent = initialSupportFile.files?.[0]?.name || "Файл не выбран";
  });
  $id("supportCreate").addEventListener("click",async()=>{
    const category=$id("supportCategory").value;
    if(!category){showMsg("supportCreateMsg","Сначала выбери категорию обращения.",true);return;}
    let subject=$id("supportSubject").value.trim();
    const description=$id("supportDescription").value.trim();
    if(category==="complaint"){
      const username=subject.replace(/^@+/,"").trim().toLowerCase();
      if(!username){showMsg("supportCreateMsg","Укажи юзернейм пользователя после @.",true);return;}
      const {data:target,error:lookupError}=await sb.from("profiles").select("id,username").ilike("username",username).maybeSingle();
      if(lookupError || !target){showMsg("supportCreateMsg","Пользователь @"+username+" не найден. Проверь юзернейм.",true);return;}
      subject="@"+target.username;
    }
    if(!subject||!description){showMsg("supportCreateMsg","Заполни тему и описание.",true);return;}
    const btn=$id("supportCreate");btn.disabled=true;showMsg("supportCreateMsg","Создаём обращение…");
    const {data,error}=await sb.rpc("support_create_ticket",{ticket_category:category,ticket_subject:subject,ticket_description:description});
    if(error){btn.disabled=false;showMsg("supportCreateMsg","Ошибка: "+error.message,true);return;}
    const file=$id("supportInitialFile")?.files?.[0]||null;
    $id("supportSubject").value="";$id("supportDescription").value="";$id("supportInitialFile").value="";
    if(file){
      if(file.size>15*1024*1024){toast("Обращение создано, но файл больше 15 МБ");}
      else {
        const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-90);
        const path=data+"/"+me.id+"/"+Date.now()+"_"+safeName;
        const {error:upErr}=await sb.storage.from("support-attachments").upload(path,file,{upsert:false});
        if(upErr)toast("Обращение создано, файл не загрузился: "+upErr.message);
        else {const {error:msgErr}=await sb.rpc("support_send_message",{ticket:data,message_body:"",internal_note:false,file_path:path,file_name:file.name,file_type:file.type});if(msgErr)toast("Файл загружен, но не прикреплён: "+msgErr.message);}
      }
    }
    btn.disabled=false;
    userTicketId=data;currentUserTicket={id:data,category,subject,status:"open"};
    $id("supportHome").style.display="none";$id("supportUserChat").style.display="block";
    renderUserTicketHeader();
    await loadTicketMessages(data,"supportUserMessages");
    toast("Обращение отправлено");
  });
  $id("supportUserBack").addEventListener("click",()=>{
    userTicketId=null;currentUserTicket=null;$id("supportHome").style.display="block";$id("supportUserChat").style.display="none";loadMyTickets();
  });
  async function loadMyTickets(){
    const list=$id("mySupportTickets");list.innerHTML="Загрузка…";
    const {data,error}=await sb.from("support_tickets").select("id,category,subject,status,updated_at").order("updated_at",{ascending:false}).limit(50);
    list.innerHTML="";
    if(error){list.textContent="Не удалось загрузить обращения: "+error.message;return;}
    if(!data?.length){list.textContent="Обращений пока нет.";return;}
    data.forEach(t=>{
      const b=document.createElement("button");b.className="support-ticket";
      const strong=document.createElement("strong");strong.textContent=categoryLabel(t.category)+" · "+t.subject;
      const small=document.createElement("small");small.textContent=ticketStatus(t.status)+" · "+new Date(t.updated_at).toLocaleString("ru-RU");
      b.append(strong,small);b.addEventListener("click",()=>openUserTicket(t));list.append(b);
    });
  }
  function renderUserTicketHeader(){
    const title=$id("supportUserTicketTitle");title.innerHTML="";
    const text=document.createElement("span");text.textContent=categoryLabel(currentUserTicket.category)+" · "+currentUserTicket.subject+" · "+ticketStatus(currentUserTicket.status);title.append(text);
    if(currentUserTicket.status==="closed"){
      const reopen=document.createElement("button");reopen.className="link-btn";reopen.textContent="Вернуть в работу";
      reopen.addEventListener("click",async()=>{const {error}=await sb.rpc("support_reopen_ticket",{ticket:currentUserTicket.id});if(error){toast("Ошибка: "+error.message);return;}currentUserTicket.status="open";renderUserTicketHeader();$id("supportUserSend").disabled=false;toast("Обращение снова открыто");});title.append(reopen);
    }
    $id("supportUserSend").disabled=currentUserTicket.status==="closed";
  }
  async function openUserTicket(ticket){
    userTicketId=ticket.id;currentUserTicket=ticket;$id("supportHome").style.display="none";$id("supportUserChat").style.display="block";
    renderUserTicketHeader();
    await loadTicketMessages(ticket.id,"supportUserMessages");
  }

  async function uploadSupportFile(ticketId,file,textareaId,fileInputId){
    if(file.size>15*1024*1024){toast("Файл больше 15 МБ");return false;}
    const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-90);
    const path=ticketId+"/"+me.id+"/"+Date.now()+"_"+safeName;
    const {error:uploadError}=await sb.storage.from("support-attachments").upload(path,file,{upsert:false});
    if(uploadError){toast("Не удалось загрузить файл: "+uploadError.message);return false;}
    const body=$id(textareaId).value.trim();
    const {error}=await sb.rpc("support_send_message",{
      ticket:ticketId,message_body:body,internal_note:false,file_path:path,file_name:file.name,file_type:file.type
    });
    if(error){toast("Файл загружен, но сообщение не отправлено: "+error.message);return false;}
    $id(textareaId).value="";$id(fileInputId).value="";
    return true;
  }

  async function loadTicketMessages(ticketId,containerId,staff=false){
    const box=$id(containerId);box.innerHTML="Загрузка…";
    const {data,error}=await sb.from("support_messages").select("id,sender_id,body,is_internal,created_at,attachment_path,attachment_name")
      .eq("ticket_id",ticketId).order("created_at",{ascending:true}).limit(200);
    box.innerHTML="";
    if(error){box.textContent="Не удалось загрузить переписку: "+error.message;return;}
    const ids=[...new Set((data||[]).map(m=>m.sender_id).filter(Boolean))];
    if(ids.length){
      const {data:people}=await sb.from("profiles").select("id,display_name,username").in("id",ids);
      (people||[]).forEach(p=>supportProfiles[p.id]=p);
    }
    for(const m of data||[]){
      const node=document.createElement("div");
      node.className="support-message"+(m.sender_id===me.id?" mine":"")+(m.is_internal?" internal":"");
      const who=m.is_internal?"Внутренняя заметка":(m.sender_id===me.id?"Вы":(supportProfiles[m.sender_id]?.display_name||"Сотрудник"));
      const body=document.createElement("div");body.textContent=(m.is_internal?"[ВНУТРЕННЕЕ] ":"")+m.body;
      node.append(body);
      if(m.attachment_path){
        const {data:signed}=await sb.storage.from("support-attachments").createSignedUrl(m.attachment_path,3600);
        if(signed?.signedUrl){const a=document.createElement("a");a.href=signed.signedUrl;a.target="_blank";a.rel="noopener";a.textContent=m.attachment_name||"Открыть вложение";node.append(a);}
      }
      const small=document.createElement("small");small.textContent=who+" · "+new Date(m.created_at).toLocaleString("ru-RU");node.append(small);
      box.append(node);
    }
    box.scrollTop=box.scrollHeight;
  }

  async function sendSupportMessage(ticketId,textareaId,fileInputId,internal=false){
    const body=$id(textareaId).value.trim(),file=$id(fileInputId).files[0]||null;
    if(!body&&!file)return;
    const btn=internal?$id("supportStaffSend"):$id("supportUserSend");btn.disabled=true;
    if(file){
      if(file.size>15*1024*1024){toast("Файл больше 15 МБ");btn.disabled=false;return;}
      const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-90);
      const path=ticketId+"/"+me.id+"/"+Date.now()+"_"+safeName;
      const {error:upErr}=await sb.storage.from("support-attachments").upload(path,file,{upsert:false});
      if(upErr){toast("Не удалось загрузить файл: "+upErr.message);btn.disabled=false;return;}
      const {error}=await sb.rpc("support_send_message",{
        ticket:ticketId,message_body:body,internal_note:internal,file_path:path,file_name:file.name,file_type:file.type
      });
      if(error)toast("Ошибка: "+error.message);
    }else{
      const {error}=await sb.rpc("support_send_message",{ticket:ticketId,message_body:body,internal_note:internal});
      if(error)toast("Ошибка: "+error.message);
    }
    if(!internal){$id(textareaId).value="";$id(fileInputId).value="";}
    else {$id(textareaId).value="";$id("supportInternal").checked=false;}
    btn.disabled=false;
    const staffMode=$id("supportStaffView").style.display!=="none";
    await loadTicketMessages(ticketId,staffMode?"supportStaffMessages":"supportUserMessages",staffMode);
  }
  $id("supportUserSend").addEventListener("click",()=>userTicketId&&sendSupportMessage(userTicketId,"supportUserReply","supportUserFile",false));
  $id("supportStaffSend").addEventListener("click",()=>staffTicketId&&sendSupportMessage(staffTicketId,"supportStaffReply","supportStaffFile",$id("supportInternal").checked));

  let chatReportType="channel";
  let chatReportPanel=null;
  let channelVerificationPanel=null;
  let channelVerificationFilter="pending";
  function ensureChatReportPanel(){
    if(chatReportPanel)return chatReportPanel;
    chatReportPanel=document.createElement("section");
    chatReportPanel.className="report-queue-inline";
    chatReportPanel.style.display="none";
    chatReportPanel.innerHTML='<div class="settings-head"><h3 id="chatReportsHeading">Жалобы на каналы</h3></div><div class="report-filters"><button type="button" class="report-filter active" data-chat-report-filter="pending">Новые</button><button type="button" class="report-filter" data-chat-report-filter="all">Все</button></div><div id="chatReportsList" class="report-queue-list">Загрузка…</div>';
    document.querySelector("#supportStaffView .support-staff-layout")?.after(chatReportPanel);
    chatReportPanel.querySelectorAll("[data-chat-report-filter]").forEach(button=>button.addEventListener("click",()=>{
      chatReportPanel.querySelectorAll("[data-chat-report-filter]").forEach(x=>x.classList.toggle("active",x===button));
      loadChatReports(button.dataset.chatReportFilter);
    }));
    return chatReportPanel;
  }
  async function loadChatReports(filter="pending"){
    if(!isSupportStaff())return;
    const panel=ensureChatReportPanel(),list=panel.querySelector("#chatReportsList");
    panel.querySelector("#chatReportsHeading").textContent=chatReportType==="channel"?"Жалобы на каналы":"Жалобы на группы";
    list.textContent="Загружаем жалобы…";
    let query=sb.from("chat_reports").select("id,chat_id,reporter_id,reason,details,status,created_at,chats(id,type,title,username)").eq("chats.type",chatReportType).order("created_at",{ascending:false}).limit(150);
    if(filter==="pending")query=query.eq("status","pending");
    const {data,error}=await query;
    list.innerHTML="";
    if(error){list.textContent="Не удалось загрузить жалобы: "+error.message;return;}
    if(!data?.length){list.textContent="Жалоб пока нет.";return;}
    const ids=[...new Set(data.map(row=>row.reporter_id).filter(Boolean))];
    const peopleResult=ids.length?await sb.from("profiles").select("id,display_name,username").in("id",ids):{data:[]};
    const byId={};(peopleResult.data||[]).forEach(p=>byId[p.id]=p);
    const labels={spam:"Спам",scam:"Мошенничество",violence:"Насилие или угрозы",adult:"Неприемлемый контент",copyright:"Нарушение авторских прав",other:"Другое"};
    data.forEach(report=>{
      const chat=report.chats||{},who=byId[report.reporter_id],card=document.createElement("article");
      card.className="report-card";
      const head=document.createElement("div");head.className="report-card-head";
      const title=document.createElement("strong");title.textContent=chat.title||chat.username||(chatReportType==="channel"?"Канал":"Группа");head.append(title);
      const state=document.createElement("span");state.className="report-priority";state.textContent=report.status==="pending"?"НОВАЯ":report.status==="reviewed"?"РАССМОТРЕНА":report.status==="actioned"?"ПРИНЯТЫ МЕРЫ":"ОТКЛОНЕНА";head.append(state);card.append(head);
      const meta=document.createElement("div");meta.className="report-card-meta";meta.textContent="От: "+(who?(who.username?"@"+who.username:who.display_name):"пользователь")+" · "+new Date(report.created_at).toLocaleString("ru-RU");card.append(meta);
      const reason=document.createElement("div");reason.className="report-card-reason";reason.textContent="Причина: "+(labels[report.reason]||report.reason);card.append(reason);
      if(report.details){const details=document.createElement("div");details.className="report-card-details";details.textContent="Комментарий: "+report.details;card.append(details);}
      const actions=document.createElement("div");actions.className="report-card-actions";
      [["reviewed","Рассмотрена"],["actioned","Приняты меры"],["rejected","Отклонить"],["pending","Вернуть в новые"]].forEach(([status,label])=>{
        if(report.status===status)return;
        const button=document.createElement("button");button.textContent=label;
        button.addEventListener("click",async()=>{
          button.disabled=true;
          const result=await sb.rpc("staff_update_chat_report",{p_report_id:report.id,p_status:status});
          if(result.error){button.disabled=false;toast("Не удалось обновить жалобу: "+result.error.message);return;}
          loadChatReports(filter);
        });actions.append(button);
      });
      card.append(actions);list.append(card);
    });
  }
  function openChatReports(type){
    if(!isSupportStaff())return;
    chatReportType=type;
    const panel=ensureChatReportPanel(),feedQueue=$id("reportQueueOverlay");
    if(feedQueue)feedQueue.style.display="none";
    activateSupportPanel(panel);
    ensureSupportSubnav().querySelectorAll("[data-chat-report-type]").forEach(button=>button.classList.toggle("active",button.dataset.chatReportType===type));
    loadChatReports();
  }
  function ensureChannelVerificationPanel(){
    if(channelVerificationPanel)return channelVerificationPanel;
    channelVerificationPanel=document.createElement("section");channelVerificationPanel.className="report-queue-inline";channelVerificationPanel.style.display="none";
    channelVerificationPanel.innerHTML='<div class="settings-head"><h3>Заявки на подтверждение каналов</h3></div><div class="report-filters"><button type="button" class="report-filter active" data-verification-filter="pending">Новые</button><button type="button" class="report-filter" data-verification-filter="all">Все</button></div><div class="report-queue-list" id="channelVerificationList">Загрузка…</div>';
    (chatReportPanel||document.querySelector("#supportStaffView .support-staff-layout"))?.after(channelVerificationPanel);
    channelVerificationPanel.querySelectorAll("[data-verification-filter]").forEach(button=>button.addEventListener("click",()=>{channelVerificationFilter=button.dataset.verificationFilter;channelVerificationPanel.querySelectorAll("[data-verification-filter]").forEach(x=>x.classList.toggle("active",x===button));loadChannelVerificationRequests();}));
    return channelVerificationPanel;
  }
  async function loadChannelVerificationRequests(){
    if(!isOwner())return;
    const panel=ensureChannelVerificationPanel(),list=panel.querySelector("#channelVerificationList");list.textContent="Загружаем заявки…";
    const {data,error}=await sb.rpc("owner_list_channel_verification_requests",{p_status:channelVerificationFilter});list.innerHTML="";if(error){list.textContent="Не удалось загрузить заявки: "+error.message;return;}
    if(!data?.length){list.textContent="Заявок пока нет.";return;}
    data.forEach(request=>{
      const chat={title:request.channel_title,username:request.channel_username},who={display_name:request.applicant_name,username:request.applicant_username},card=document.createElement("article");card.className="report-card channel-verification-card";
      const head=document.createElement("div");head.className="report-card-head";const title=document.createElement("strong");title.textContent=chat.title||"Канал";head.append(title);
      const state=document.createElement("span");state.className="report-priority";state.textContent=request.status==="pending"?"НОВАЯ":request.status==="approved"?"ОДОБРЕНА":"ОТКЛОНЕНА";head.append(state);card.append(head);
      const meta=document.createElement("div");meta.className="report-card-meta";meta.textContent="Заявитель: "+(who?(who.username?"@"+who.username:who.display_name):"пользователь")+" · "+new Date(request.created_at).toLocaleString("ru-RU");card.append(meta);
      const org=document.createElement("div");org.className="report-card-reason";org.textContent=request.organization_name?"Подтверждение от организации: "+request.organization_name:"Обычная заявка на подтверждение канала";card.append(org);
      if(request.website_url){const link=document.createElement("a");link.href=request.website_url;link.target="_blank";link.rel="noopener noreferrer";link.textContent="Официальный сайт: "+request.website_url;link.className="channel-verification-link";card.append(link);}
      if(request.social_links){const socials=document.createElement("div");socials.className="report-card-details";socials.textContent="Другие страницы: "+request.social_links;card.append(socials);}
      if(request.details){const details=document.createElement("div");details.className="report-card-details";details.textContent="Пояснение: "+request.details;card.append(details);}
      if(request.admin_note){const note=document.createElement("div");note.className="report-card-details";note.textContent="Комментарий администрации: "+request.admin_note;card.append(note);}
      if(request.status==="pending"){const actions=document.createElement("div");actions.className="report-card-actions";
        [["approved","Одобрить"],["rejected","Отклонить"]].forEach(([status,label])=>{const button=document.createElement("button");button.textContent=label;button.addEventListener("click",async()=>{const note=window.prompt(status==="approved"?"Комментарий к одобрению (необязательно)":"Причина отказа (необязательно)","")||"";button.disabled=true;const result=await sb.rpc("review_channel_verification_request",{p_request_id:request.id,p_status:status,p_admin_note:note});if(result.error){button.disabled=false;toast("Не удалось обработать заявку: "+result.error.message);return;}toast(status==="approved"?"Канал подтверждён":"Заявка отклонена");loadChannelVerificationRequests();});actions.append(button);});card.append(actions);}
      list.append(card);
    });
  }
  function openChannelVerificationQueue(){
    if(!isOwner())return;
    const panel=ensureChannelVerificationPanel(),feedQueue=$id("reportQueueOverlay");
    if(feedQueue)feedQueue.style.display="none";activateSupportPanel(panel);
    ensureSupportSubnav().querySelectorAll("[data-verification-section]").forEach(button=>button.classList.toggle("active",button.dataset.verificationSection==="channels"));
    loadChannelVerificationRequests();
  }
  async function loadStaffTickets(){
    const list=$id("supportStaffTickets");list.innerHTML="Загрузка…";
    let q=sb.from("support_tickets").select("id,user_id,category,subject,description,status,assigned_to,created_at,updated_at").eq("category",supportCategory).order("updated_at",{ascending:false}).limit(100);
    const {data,error}=await q;
    list.innerHTML="";
    if(error){list.textContent="Ошибка загрузки: "+error.message;return;}
    staffTicketCache=data||[];
    if(!staffTicketCache.length){list.textContent="Обращений в этой категории нет.";return;}
    const ids=[...new Set(staffTicketCache.map(t=>t.user_id))];
    const {data:people}=await sb.from("profiles").select("id,display_name,username").in("id",ids);
    (people||[]).forEach(p=>supportProfiles[p.id]=p);
    staffTicketCache.forEach(t=>{
      const b=document.createElement("button");b.className="support-ticket"+(t.id===staffTicketId?" active":"");
      const who=supportProfiles[t.user_id];
      const strong=document.createElement("strong");strong.textContent=t.subject;
      if(t.category==="complaint"){
        strong.classList.add("support-complaint-user");
        strong.title="Открыть профиль пользователя";
        strong.addEventListener("click",e=>{
          e.stopPropagation();
          const username=String(t.subject||"").replace(/^@+/,"").trim();
          if(username) openSupportReportedUser(username);
        });
      }
      const small=document.createElement("small");
      if(who){
        small.append(document.createTextNode("Отправитель: "));
        const sender=document.createElement("span");
        sender.className="support-sender-link";sender.textContent="@"+who.username;
        sender.title="Открыть профиль отправителя";
        sender.addEventListener("click",e=>{e.stopPropagation();openSupportReportedUser(who.username);});
        small.append(sender);
      }else small.textContent="Отправитель: Пользователь";
      small.append(document.createTextNode(" · "+ticketStatus(t.status)+" · "+new Date(t.updated_at).toLocaleString("ru-RU")));
      b.append(strong,small);b.addEventListener("click",()=>openStaffTicket(t));list.append(b);
    });
  }
  async function openSupportReportedUser(username){
    const {data,error}=await sb.from("profiles").select("id,username").ilike("username",username).maybeSingle();
    if(error||!data){toast("Пользователь не найден");return;}
    if(typeof startChatWith==="function"){
      await startChatWith(data.id);
      if(typeof openInfo==="function")openInfo();
    }
  }
  async function openStaffTicket(ticket){
    staffTicketId=ticket.id;
    $id("supportStaffSend").disabled=ticket.status==="closed"&&!isOwner();
    $id("supportStaffTicketTitle").textContent=categoryLabel(ticket.category)+" · "+ticket.subject+" · "+ticketStatus(ticket.status);
    await loadTicketMessages(ticket.id,"supportStaffMessages",true);
    renderSupportOwnerActions(ticket);
    loadStaffTickets();
  }
  function renderSupportOwnerActions(ticket){
    const box=$id("supportOwnerActions");box.innerHTML="";
    if(isOwner()){
      const close=document.createElement("button");close.textContent=ticket.status==="closed"?"Обращение закрыто":"Закрыть обращение";
      close.disabled=ticket.status==="closed";
      close.addEventListener("click",async()=>{
        const {error}=await sb.rpc("support_set_ticket_status",{ticket:ticket.id,new_status:"closed"});
        if(error){toast("Ошибка: "+error.message);return;}await openStaffTicket({...ticket,status:"closed"});loadStaffTickets();
      });box.append(close);
      const assign=document.createElement("select");
      const none=document.createElement("option");none.value="";none.textContent="Без ответственного";assign.append(none);
      staffAssignees.forEach(u=>{const o=document.createElement("option");o.value=u.id;o.textContent=(u.role==="admin"?"Администратор":u.role==="moderator"?"Модератор":"Владелец")+" · @"+u.username;assign.append(o);});
      assign.value=ticket.assigned_to||"";
      assign.addEventListener("change",async()=>{
        const {error}=await sb.rpc("support_assign_ticket",{ticket:ticket.id,staff_user:assign.value||null});
        if(error)toast("Не удалось назначить: "+error.message);else toast("Ответственный обновлён");
      });box.append(assign);
    }
    if(ticket.status==="closed" && (isOwner()||isAdmin())){
      const reopen=document.createElement("button");reopen.textContent="Вернуть в работу";
      reopen.addEventListener("click",async()=>{const {error}=await sb.rpc("support_reopen_ticket",{ticket:ticket.id});if(error)toast("Ошибка: "+error.message);else{toast("Обращение открыто");await openStaffTicket({...ticket,status:"open"});loadStaffTickets();}});
      box.append(reopen);
    }
  }
  async function loadStaffAssignees(){
    const {data,error}=await sb.rpc("owner_search_users",{q:""});
    if(error)return;
    staffAssignees=(data||[]).filter(u=>["owner","admin","moderator"].includes(u.role));
  }

  $id("supportCategory").addEventListener("change",updateSupportCategoryFields);
  updateSupportCategoryFields();
  if(window.appStatus?.is_owner || window.appStatus?.is_admin_role || window.appStatus?.is_moderator)refreshStaffToolVisibility();
  if(me)loadMyModerationStatus();
})();
