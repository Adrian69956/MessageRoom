// Profile verification: free application, owner approval, fixed 90-day term.
(() => {
  const screen = document.querySelector("#scrSettings .screen-body");
  if (!screen || document.getElementById("profileVerificationCard")) return;
  const card = document.createElement("section");
  card.className = "form mr-profile-verification-card";
  card.id = "profileVerificationCard";
  card.innerHTML = '<div class="form-title">Подтверждение аккаунта</div><p class="hint">Подайте бесплатную заявку на подтверждение профиля. После одобрения галочка будет действовать 90 дней. Решение и переписка появятся в «Центре обращений».</p><div id="profileVerificationState" class="settings-msg">Проверяем статус…</div><textarea id="profileVerificationReason" rows="3" maxlength="1500" placeholder="Расскажите, почему ваш аккаунт стоит подтвердить (не менее 10 символов)"></textarea><div class="mr-verification-actions"><button type="button" class="save-btn secondary" id="profileVerificationCheck">Узнать срок действия</button><button type="button" class="save-btn" id="profileVerificationSubmit">Отправить заявку</button></div>';
  const profileCard = screen.querySelector(".profile-card");
  const settingsLists = [...screen.querySelectorAll(".tg-list")];
  const anchor = settingsLists[1] || profileCard;
  if (anchor?.nextSibling) screen.insertBefore(card, anchor.nextSibling); else screen.append(card);
  const state = card.querySelector("#profileVerificationState");
  const reason = card.querySelector("#profileVerificationReason");
  const submit = card.querySelector("#profileVerificationSubmit");
  const check = card.querySelector("#profileVerificationCheck");
  let currentRequest = null;
  const message = (text, error=false) => { state.textContent=text; state.className="settings-msg"+(error?" error":""); };
  const popup = (title, body) => {
    const overlay=document.createElement("div");overlay.className="mr-verification-overlay";
    const panel=document.createElement("section");panel.className="mr-verification-panel";
    const h=document.createElement("h3");h.textContent=title;
    const p=document.createElement("p");p.textContent=body;
    const ok=document.createElement("button");ok.type="button";ok.className="save-btn";ok.textContent="Отлично";
    ok.addEventListener("click",()=>overlay.remove());panel.append(h,p,ok);overlay.append(panel);document.body.append(overlay);
  };
  async function refresh(){
    if(!me?.id)return;
    const {data,error}=await sb.rpc("get_my_profile_verification_status");
    if(error||!data){message("Не удалось загрузить статус: "+(error?.message||"нет ответа сервера"),true);return;}
    currentRequest=data.request||null;
    const until=data.verified_until?new Date(data.verified_until):null;
    if(until && until>new Date()){
      message("Галочка активна до "+until.toLocaleString("ru-RU")+".");
      submit.disabled=true;reason.disabled=true;
    }else if(currentRequest?.status==="pending"){
      message("Заявка отправлена и ожидает рассмотрения.");
      submit.disabled=true;
    }else if(currentRequest?.status==="rejected"){
      message("Последняя заявка отклонена."+ (currentRequest.admin_reply?" Комментарий: "+currentRequest.admin_reply:"")+" Вы можете подать новую заявку.");
      submit.disabled=false;reason.disabled=false;
    }else{
      message("Заявки пока нет. Отправка бесплатная.");
      submit.disabled=false;reason.disabled=false;
    }
    if(currentRequest?.status==="approved" && until && until>new Date()){
      const key="mr-verified-congrats-"+currentRequest.id;
      if(!sessionStorage.getItem(key)){
        sessionStorage.setItem(key,"1");
        popup("Поздравляем!","Ваша заявка одобрена. Галочка MessageRoom активна 90 дней.");
      }
    }
  }
  submit.addEventListener("click",async()=>{
    const value=reason.value.trim();
    if(value.length<10){message("Опишите причину подробнее (минимум 10 символов).",true);return;}
    submit.disabled=true;message("Отправляем заявку…");
    const {error}=await sb.rpc("submit_profile_verification_request",{p_reason:value});
    if(error){message(({verification_pending:"У вас уже есть заявка на рассмотрении.",already_verified:"У вас уже есть действующая галочка.",invalid_reason:"Напишите не менее 10 символов."})[error.message]||"Не удалось отправить: "+error.message,true);submit.disabled=false;return;}
    reason.value="";await refresh();popup("Заявка отправлена","Мы рассмотрим её. Заявка появится в «Центре обращений».");
  });
  check.addEventListener("click",async()=>{
    check.disabled=true;
    const {data,error}=await sb.rpc("check_my_profile_verification");
    check.disabled=false;
    if(error){message("Не удалось проверить срок: "+error.message,true);return;}
    message(data||"Статус проверен.");
    if(typeof toast==="function")toast(data||"Статус проверен");
  });
  function markOfficialNames(){
    if(!me?.id||!profiles?.[me.id])return;
    const p=profiles[me.id];
    ["acctNameView","setNameView"].forEach(id=>{
      const target=document.getElementById(id);if(!target)return;
      if(p.is_official&&!target.querySelector(".mr-official-badge")&&typeof officialAccountBadge==="function")target.append(officialAccountBadge());
      const badge=typeof profileVerificationBadge==="function"?profileVerificationBadge(p):null;
      if(badge&&!target.querySelector(".mr-profile-verified-badge"))target.append(badge);
    });
  }
  const enforcementCard=document.createElement("section");
  enforcementCard.className="form mr-profile-verification-card";
  enforcementCard.id="myEnforcementCard";
  enforcementCard.innerHTML='<div class="form-title">Статус ограничений</div><div id="myEnforcementState" class="settings-msg">Проверяем статус…</div><div id="myBanAppealBox" hidden><textarea id="myBanAppealText" rows="4" maxlength="3000" placeholder="Опишите, почему блокировку нужно пересмотреть (20–3000 символов)"></textarea><button type="button" class="save-btn" id="myBanAppealSend">Подать апелляцию блокировки</button></div>';
  card.after(enforcementCard);
  const enforcementState=enforcementCard.querySelector("#myEnforcementState");
  const appealBox=enforcementCard.querySelector("#myBanAppealBox");
  async function refreshEnforcement(){
    if(!me?.id)return;
    const {data,error}=await sb.rpc("get_my_enforcement_status");
    if(error){enforcementState.textContent="Не удалось загрузить статус ограничений: "+error.message;return;}
    window.__mrChatRestricted=!!data?.banned||(data?.restrictions||[]).some(item=>item.type==="chats");
    if(typeof renderAll==="function")renderAll();
    if(data?.banned){
      enforcementState.textContent="Ваш доступ к мессенджеру заблокирован после третьего предупреждения за одну и ту же причину. Подайте апелляцию ниже.";
      appealBox.hidden=false;
    }else{
      const items=data?.restrictions||[];
      enforcementState.textContent=items.length?items.map(item=>({posts:"Запрет публикаций",comments:"Запрет комментариев",media:"Запрет загрузки медиа",chats:"Запрет отправки сообщений во всех чатах"}[item.type]||item.type)+" · "+item.reason+" · до "+new Date(item.expires_at).toLocaleString("ru-RU")).join("\n"):"Активных ограничений нет.";
      appealBox.hidden=true;
    }
  }
  enforcementCard.querySelector("#myBanAppealSend").addEventListener("click",async()=>{
    const field=enforcementCard.querySelector("#myBanAppealText"),button=enforcementCard.querySelector("#myBanAppealSend"),value=field.value.trim();
    if(value.length<20){enforcementState.textContent="Напишите не менее 20 символов.";return;}
    button.disabled=true;const {error}=await sb.rpc("submit_messenger_ban_appeal",{p_text:value});button.disabled=false;
    if(error){enforcementState.textContent="Не удалось отправить апелляцию: "+error.message;return;}
    field.value="";enforcementState.textContent="Апелляция отправлена. Ответ администрации появится в Центре обращений.";
  });
  refreshEnforcement();
  const observer=new MutationObserver(markOfficialNames);
  observer.observe(screen,{childList:true,subtree:true,characterData:true});
  document.addEventListener("click",(event)=>{markOfficialNames();if(event.target.closest('[data-rail="scrSettings"]')){refresh();refreshEnforcement();}});
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&document.getElementById("scrSettings")?.classList.contains("active")){refresh();refreshEnforcement();}});
  refresh();markOfficialNames();
})();
