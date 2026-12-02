/* NARUVI OS — Каскадни екран потврде газдинства · Version 1.1.1 */
export function renderFarmConfirmationModule({moduleNav,waitingRows,selectedId,farmFilter,farms,fName,pName,vName,req,conf,rejected,pending,esc,fmt}){
 const farmOptions=farms.filter(f=>f.is_active!==false).map(f=>'<option value="'+esc(f.id)+'" '+(String(farmFilter)===String(f.id)?'selected':'')+'>'+esc(f.name)+'</option>').join('');
 const selected=selectedId==null?null:waitingRows.find(x=>String(x.id)===String(selectedId));
 const totalPending=waitingRows.reduce((n,x)=>n+pending(x),0),groups=new Map();
 waitingRows.forEach(row=>{const key=String(row.gazdinstvo_id)+'::'+String(row.product_id);if(!groups.has(key))groups.set(key,{farm:row.gazdinstvo_id,product:row.product_id,rows:[]});groups.get(key).rows.push(row)});
 const cards=[...groups.values()].map(group=>'<section class="ndp-fc-group"><header class="ndp-fc-group-head"><b>'+esc(fName(group.farm))+'</b><span>'+esc(pName(group.product))+'</span><button type="button" class="ndp-fc-resend" data-confirm-resend-farm="'+esc(group.farm)+'" data-confirm-resend-product="'+esc(group.product)+'">↻ Поново пошаљи Viber</button></header><div class="ndp-fc-cascade-list">'+group.rows.map(row=>'<button type="button" class="ndp-fc-choice" data-confirm-open="'+esc(row.id)+'"><span class="ndp-fc-choice-copy"><b>'+esc(vName(row.variant_id))+'</b><small>Послато '+fmt(req(row))+' · Потврђено '+fmt(conf(row))+' · Одбијено '+fmt(rejected(row))+'</small></span><span class="ndp-fc-choice-count"><strong>'+fmt(pending(row))+'</strong><small>ЧЕКА · ПАК.</small></span><span class="ndp-fc-choice-arrow">›</span></button>').join('')+'</div></section>').join('');
 let detail='';
 if(selected){
  const left=pending(selected),init=(conf(selected)===0&&rejected(selected)===0)?left:0;
  detail='<div class="ndp-fc-detail"><button type="button" class="ndp-fc-detail-back" data-confirm-list-back>← Назад на амбалажу</button><article class="ndp-fc-row ndp-fc-single" data-confirm-form="'+esc(selected.id)+'" data-confirm-pending="'+left+'"><div class="ndp-fc-item"><b>'+esc(fName(selected.gazdinstvo_id))+' · '+esc(pName(selected.product_id))+'</b><small>'+esc(vName(selected.variant_id))+' · Послато '+fmt(req(selected))+' пак.</small></div><div class="ndp-fc-waiting"><strong>'+fmt(left)+'</strong><small>ЧЕКА · ПАК.</small></div><div class="ndp-fc-field"><label>Потврди<input type="number" min="0" max="'+left+'" step="1" inputmode="numeric" value="'+init+'" data-confirm-input="'+esc(selected.id)+'"></label></div><div class="ndp-fc-field"><label>Одбиј<input type="number" min="0" max="'+left+'" step="1" inputmode="numeric" value="'+(left-init)+'" data-reject-input="'+esc(selected.id)+'"></label></div><div class="ndp-fc-actions"><button type="button" class="ndp-btn ndp-fc-save" data-confirm-save="'+esc(selected.id)+'" '+(left<=0?'disabled':'')+'>САЧУВАЈ ОДГОВОР</button></div></article></div>';
 }
 return '<section class="ndp-confirm-only-view ndp-fc-module">'+moduleNav+'<header class="ndp-fc-heading"><div><small>ОДГОВОР ГАЗДИНСТВА</small><h2>ЧЕКА ПОТВРДУ</h2></div><strong>'+waitingRows.length+' <small>амбалажа</small><span> · '+fmt(totalPending)+' пак. на чекању</span></strong></header><label class="ndp-fc-filter">Филтер газдинства<select class="ndp-farm-filter" data-farm-filter><option value="all" '+(farmFilter==='all'?'selected':'')+'>Сва газдинства</option>'+farmOptions+'</select></label><div class="ndp-fc-list">'+(selected?detail:(cards||'<div class="ndp-empty">Нема послатих захтева који чекају одговор.</div>'))+'</div></section>';
}
function syncConfirmationForm(form,changedField=null){
 const confirmed=form.querySelector('[data-confirm-input]'),rejected=form.querySelector('[data-reject-input]'),save=form.querySelector('[data-confirm-save]');
 if(!confirmed||!rejected)return;
 const pending=Math.max(0,Number(form.dataset.confirmPending)||0);
 let a=Math.max(0,Math.min(pending,Math.floor(Number(confirmed.value)||0))),b=Math.max(0,Math.min(pending,Math.floor(Number(rejected.value)||0)));
 if(changedField===rejected){a=pending-b;}else{b=pending-a;}
 confirmed.value=String(a);rejected.value=String(b);confirmed.max=String(pending);rejected.max=String(pending);
 if(save)save.disabled=pending<=0||a+b!==pending;
}
export function bindFarmConfirmationModule({root,signal,onFilterChange,onOpen,onListBack,onAction}){
 root.addEventListener('click',e=>{const resend=e.target.closest('[data-confirm-resend-farm]');if(resend){e.preventDefault();onResend?.(resend.dataset.confirmResendFarm,resend.dataset.confirmResendProduct);return}const open=e.target.closest('[data-confirm-open]');if(open){e.preventDefault();onOpen?.(open.dataset.confirmOpen);return}const back=e.target.closest('[data-confirm-list-back]');if(back){e.preventDefault();onListBack?.();return}},{signal});
 root.querySelectorAll('[data-confirm-form]').forEach(syncConfirmationForm);
 root.addEventListener('change',e=>{const select=e.target.closest('[data-farm-filter]');if(!select)return;e.stopImmediatePropagation();onFilterChange?.(select.value)},{signal});
 root.addEventListener('input',e=>{const field=e.target.closest('[data-confirm-input],[data-reject-input]');if(!field)return;e.stopImmediatePropagation();syncConfirmationForm(field.closest('[data-confirm-form]'),field)},{signal});
 root.addEventListener('click',async e=>{const button=e.target.closest('[data-confirm-save]');if(!button)return;e.preventDefault();e.stopImmediatePropagation();if(button.disabled)return;const id=String(button.dataset.confirmSave),form=button.closest('[data-confirm-form]');button.disabled=true;try{await onAction?.(id,'save',{confirmed:form?.querySelector('[data-confirm-input]')?.value,rejected:form?.querySelector('[data-reject-input]')?.value})}catch(error){alert(error?.message||String(error))}finally{if(button.isConnected)button.disabled=false}},{signal});
}
