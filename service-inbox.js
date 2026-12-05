// Owner inbox for service-notice conversations and profile-verification applications.
(() => {
  const overlay=document.getElementById("serviceNoticesOverlay");
  const windowEl=overlay?.querySelector(".service-notices-window");
  const header=windowEl?.querySelector(".settings-head");
  if(!overlay||!windowEl||!header)return;
  const nav=document.createElement("div");nav.className="mr-service-nav";
  const content=document.createElement("div");content.className="mr-service-inbox";
  const tabs=[
    ["broadcast","Рассылка"],["chats","Чаты"],["applications","Заявки на галочку"]
  ];
  const buttons={};
  tabs.forEach(([key,label])=>{const b=document.createElement("button");b.type="button";b.className="mr-service-tab";b.textContent=label;b.addEventListener("click",()=>show(key));buttons[key]=b;nav.append(b);});
  header.after(nav);windowEl.append(content);
  const composer=[...windowEl.querySelectorAll(".settings-section")];
  function show(key){
    if(!window.appStatus?.is_owner)return;
    Object.entries(buttons).forEach(([k,b])=>b.classList.toggle("active",k===key));
    composer.forEach(x=>x.hidden=key!=="broadcast");
    content.hidden=key==="broadcast";
    if(key==="chats")loadChats();
    if(key==="applications")loadApplications();
  }
  function node(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
  async function loadChats(){
    content.replaceChildren();
    const toolbar=node("div","mr-service-toolbar");
    const label=node("label","mr-service-toggle","Общее");
    const all=document.createElement("input");all.type="checkbox";all.checked=false;label.append(all);
    toolbar.append(label,node("span","hint","Выключено — только чаты с персональными уведомлениями. Включено — все чаты."));
    content.append(toolbar);
    const layout=node("div","mr-service-chat-layout"),list=node("div","mr-service-chat-list"),detail=node("div","mr-service-chat-detail","Выберите пользователя.");
    layout.append(list,detail);content.append(layout);
    let rows=[];
    async function refresh(){
      list.textContent="Загружаем чаты…";
      const {data,error}=await sb.rpc("owner_list_service_notice_chats",{p_include_all:all.checked});
      if(error){list.textContent="Ошибка: "+error.message;return;}
      rows=data||[];list.replaceChildren();
      if(!rows.length){list.append(node("div","list-note","Подходящих чатов пока нет."));return;}
      rows.forEach(row=>{
        const b=node("button","mr-service-chat-row");
        b.append(node("strong","",row.display_name||"Пользователь"),node("small","", "@"+(row.username||"без_ника")));
        b.append(node("span","",row.last_message||"Нет сообщений"));
        if(row.last_message_at)b.append(node("time","",new Date(row.last_message_at).toLocaleString("ru-RU")));
        b.addEventListener("click",()=>openThread(row,detail));
        list.append(b);
      });
    }
    all.addEventListener("change",refresh);
    await refresh();
  }
  async function openThread(row,detail){
    detail.replaceChildren(node("h3","",row.display_name+" · @"+row.username));
    const history=node("div","mr-service-thread","Загружаем сообщения…");detail.append(history);
    const {data,error}=await sb.rpc("owner_get_service_notice_thread",{p_user_id:row.user_id});
    history.replaceChildren();
    if(error){history.textContent="Ошибка: "+error.message;return;}
    (data||[]).slice().reverse().forEach(m=>{
      const bubble=node("div","mr-service-bubble");
      bubble.append(node("small","",m.sender_id===me.id?"Вы · ":"Служебные уведомления · "+new Date(m.created_at).toLocaleString("ru-RU")));
      bubble.append(node("div","",m.message_text||""));
      history.append(bubble);
    });
    if(!(data||[]).length)history.append(node("div","list-note","История пока пустая."));
    const input=node("textarea","");input.rows=3;input.maxLength=4000;input.placeholder="Ответить от имени служебных уведомлений…";
    const send=node("button","save-btn","Отправить ответ");send.type="button";
    const status=node("div","settings-msg","");
    send.addEventListener("click",async()=>{
      const text=input.value.trim();if(!text){status.textContent="Введите текст ответа.";return;}
      send.disabled=true;status.textContent="Отправляем…";
      const {error}=await sb.rpc("owner_reply_service_notice",{p_user_id:row.user_id,p_message:text});
      send.disabled=false;
      if(error){status.textContent="Не удалось отправить: "+error.message;return;}
      input.value="";status.textContent="Ответ отправлен в служебные уведомления.";
      await openThread(row,detail);
    });
    detail.append(input,send,status);
  }
  async function loadApplications(){
    content.replaceChildren(node("div","list-note","Загружаем заявки…"));
    const {data,error}=await sb.rpc("owner_list_profile_verification_requests");
    content.replaceChildren();
    if(error){content.textContent="Не удалось загрузить заявки: "+error.message;return;}
    if(!(data||[]).length){content.append(node("div","list-note","Заявок пока нет."));return;}
    const list=node("div","mr-service-app-list"),detail=node("div","mr-service-app-detail","Выберите заявку.");
    const layout=node("div","mr-service-app-layout");layout.append(list,detail);content.append(layout);
    data.forEach(req=>{
      const b=node("button","mr-service-app-row");
      b.append(node("strong","", "@"+(req.username||"пользователь")),node("small","",req.status==="pending"?"Ожидает":req.status==="approved"?"Одобрена":"Отклонена"),node("span","",new Date(req.created_at).toLocaleString("ru-RU")));
      b.addEventListener("click",()=>{
        detail.replaceChildren(node("h3","", "Заявка от @"+(req.username||"пользователя")),node("p","",req.reason));
        if(req.verified_until)detail.append(node("p","", "Галочка действует до "+new Date(req.verified_until).toLocaleString("ru-RU")));
        const reply=node("textarea","");reply.rows=3;reply.maxLength=1500;reply.placeholder="Комментарий или дополнительный ответ заявителю (необязательно)";
        reply.value=req.admin_reply||"";detail.append(reply);
        const status=node("div","settings-msg","");
        if(req.status==="pending"){
          const actions=node("div","mr-verification-actions");
          const reject=node("button","save-btn secondary","Отклонить"),approve=node("button","save-btn","Одобрить на 90 дней");
          reject.type=approve.type="button";
          async function review(result){
            if(result==="approved"&&!confirm("Одобрить заявку и выдать галочку на 90 дней?"))return;
            reject.disabled=approve.disabled=true;status.textContent="Сохраняем решение…";
            const {error}=await sb.rpc("owner_review_profile_verification_request",{p_request_id:req.request_id,p_status:result,p_reply:reply.value.trim()});
            if(error){status.textContent="Ошибка: "+error.message;reject.disabled=approve.disabled=false;return;}
            status.textContent=result==="approved"?"Заявка одобрена. Пользователю отправлено поздравление.":"Заявка отклонена. Пользователю отправлен ответ.";
            await loadApplications();
          }
          reject.addEventListener("click",()=>review("rejected"));approve.addEventListener("click",()=>review("approved"));actions.append(reject,approve);detail.append(actions);
        }else{
          const send=node("button","save-btn secondary","Отправить отдельный ответ");send.type="button";
          send.addEventListener("click",async()=>{
            if(!reply.value.trim()){status.textContent="Введите текст ответа.";return;}
            send.disabled=true;const {error}=await sb.rpc("owner_reply_service_notice",{p_user_id:req.applicant_id,p_message:reply.value.trim()});send.disabled=false;
            status.textContent=error?"Ошибка: "+error.message:"Ответ отправлен заявителю.";
          });detail.append(send);
        }
        detail.append(status);
      });
      list.append(b);
    });
  }
  const originalOpen=document.getElementById("settingsServiceNoticesBtn");
  originalOpen?.addEventListener("click",()=>show("broadcast"));
  document.getElementById("chatList")?.addEventListener("click",e=>{if(e.target.closest(".service-notice-shortcut"))show("broadcast");});
  buttons.broadcast.click();
})();
