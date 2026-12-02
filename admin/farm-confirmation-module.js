/* NARUVI OS — Самостални приказ и интеракција „ЧЕКА ПОТВРДУ“ · Version 1.0.1 */
export function renderFarmConfirmationModule({moduleNav,waitingRows,farmFilter,farms,fName,pName,vName,req,conf,rejected,pending,esc,fmt}){
 const farmOptions=farms.filter(f=>f.is_active!==false).map(f=>'<option value="'+esc(f.id)+'" '+(String(farmFilter)===String(f.id)?'selected':'')+'>'+esc(f.name)+'</option>').join('');
 const grouped=new Map();
 waitingRows.forEach(x=>{const groupKey=String(x.gazdinstvo_id)+'::'+String(x.product_id);if(!grouped.has(groupKey))grouped.set(groupKey,{farm:x.gazdinstvo_id,product:x.product_id,rows:[]});grouped.get(groupKey).rows.push(x)});
 const totalPending=waitingRows.reduce((n,x)=>n+pending(x),0);
 const rowsHtml=[...grouped.values()].map(group=>'<section class="ndp-fc-group"><header class="ndp-fc-group-head"><b>'+esc(fName(group.farm))+'</b><span>'+esc(pName(group.product))+'</span></header><div class="ndp-fc-rows">'+group.rows.map(x=>{
  const left=pending(x),initialConfirmed=(conf(x)===0&&rejected(x)===0)?left:0;
  return '<article class="ndp-fc-row" data-confirm-form="'+x.id+'" data-confirm-pending="'+left+'"><div class="ndp-fc-item"><b>'+esc(vName(x.variant_id))+'</b><small>Послато '+fmt(req(x))+' · Потврђено '+fmt(conf(x))+' · Одбијено '+fmt(rejected(x))+' пак.</small></div><div class="ndp-fc-waiting"><strong>'+fmt(left)+'</strong><small>ЧЕКА · ПАК.</small></div><div class="ndp-fc-field"><label>Потврди<input type="number" min="0" max="'+left+'" step="1" inputmode="numeric" value="'+initialConfirmed+'" data-confirm-input="'+x.id+'"></label></div><div class="ndp-fc-field"><label>Одбиј<input type="number" min="0" max="'+left+'" step="1" inputmode="numeric" value="'+(left-initialConfirmed)+'" data-reject-input="'+x.id+'"></label></div><div class="ndp-fc-actions"><button type="button" class="ndp-btn ndp-fc-save" data-confirm-save="'+x.id+'" '+(left<=0?'disabled':'')+'>САЧУВАЈ ОДГОВОР</button></div></article>';
 }).join('')+'</div></section>').join('');
 return '<section class="ndp-confirm-only-view ndp-fc-module">'+moduleNav+'<header class="ndp-fc-heading"><div><small>ОДГОВОР ГАЗДИНСТВА</small><h2>ЧЕКА ПОТВРДУ</h2></div><strong>'+waitingRows.length+' <small>редова</small><span> · '+fmt(totalPending)+' пак. на чекању</span></strong></header><label class="ndp-fc-filter">Филтер газдинства<select class="ndp-farm-filter" data-farm-filter><option value="all" '+(farmFilter==='all'?'selected':'')+'>Сва газдинства</option>'+farmOptions+'</select></label><div class="ndp-fc-list">'+(rowsHtml||'<div class="ndp-empty">Нема послатих захтева који чекају одговор.</div>')+'</div></section>';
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
export function bindFarmConfirmationModule({root,signal,onFilterChange,onAction}){
 root.querySelectorAll('[data-confirm-form]').forEach(syncConfirmationForm);
 root.addEventListener('change',e=>{const select=e.target.closest('[data-farm-filter]');if(!select)return;e.stopImmediatePropagation();onFilterChange?.(select.value)},{signal});
 root.addEventListener('input',e=>{const field=e.target.closest('[data-confirm-input],[data-reject-input]');if(!field)return;e.stopImmediatePropagation();syncConfirmationForm(field.closest('[data-confirm-form]'),field)},{signal});
 root.addEventListener('click',async e=>{const button=e.target.closest('[data-confirm-save]');if(!button)return;e.preventDefault();e.stopImmediatePropagation();if(button.disabled)return;const id=String(button.dataset.confirmSave),form=button.closest('[data-confirm-form]');button.disabled=true;try{await onAction?.(id,'save',{confirmed:form?.querySelector('[data-confirm-input]')?.value,rejected:form?.querySelector('[data-reject-input]')?.value})}catch(error){alert(error?.message||String(error))}finally{if(button.isConnected)button.disabled=false}},{signal});
}
