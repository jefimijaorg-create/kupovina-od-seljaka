/* NARUVI OS · Потврда Viber слања у оквиру модула 1 · 1.0.3
   Један екран: газдинства која чекају потврду да је Viber порука послата.
   Потврда се чува на постојећим редовима требовања.
*/
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=x=>Math.max(0,Number(x)||0);
const fmt=x=>num(x).toLocaleString('sr-RS',{maximumFractionDigits:2});
export async function mountViberSendingModule({root,core,tourId,onBack}){
 if(!root||!core?.client||!tourId)throw Error('Недостаје ADMIN база или ID активне туре.');
 const db=core.client;let rows=[],products=[],variants=[],farms=[],tour=null,disposed=false,busyFarm=null,events=new AbortController();
 const sent=a=>Boolean(a.viber_poslato_at)||(a.naruceno===true&&a.viber_status==='sent');
 const qty=a=>num(a.naruceno_pakovanja)||num(a.broj_pakovanja);
 const productName=id=>products.find(x=>String(x.id)===String(id))?.name||'Производ';
 const variantName=id=>{const v=variants.find(x=>String(x.id)===String(id));return v?.name||v?.size_label||[v?.package_value,v?.package_unit].filter(Boolean).join(' ')||'Амбалажа'};
 const farmName=id=>farms.find(x=>String(x.id)===String(id))?.name||('Газдинство #'+id);
 const load=async()=>{
  const tr=await db.from('ture').select('id,naziv,status').eq('id',tourId).maybeSingle();
  if(tr.error)throw tr.error;if(!tr.data)throw Error('Тура није пронађена.');
  if(tr.data.status!=='processing')throw Error('Модул ради само са туром у статусу „У обради“.');tour=tr.data;
  const [rr,pp,vv,ff]=await Promise.all([
   db.from('tura_nabavka_dodele').select('id,tura_id,product_id,variant_id,gazdinstvo_id,broj_pakovanja,naruceno,naruceno_pakovanja,potvrdjeno_pakovanja,odbijeno_pakovanja,preuzeto_pakovanja,viber_status,viber_poslato_at,updated_at').eq('tura_id',tourId).order('id'),
   db.from('products').select('id,name').order('name'),
   db.from('product_variants').select('id,product_id,name,size_label,package_value,package_unit,unit').order('product_id'),
   db.from('gazdinstva').select('id,name,phone,is_active').order('name')
  ]);
  for(const [r,label] of [[rr,'Требовања'],[pp,'Производи'],[vv,'Амбалажа'],[ff,'Газдинства']])if(r.error)throw Error(label+': '+r.error.message);
  rows=rr.data||[];products=pp.data||[];variants=vv.data||[];farms=ff.data||[];
 };
 const render=()=>{
  if(disposed)return;
  const waiting=rows.filter(a=>qty(a)>0&&a.gazdinstvo_id!=null&&!sent(a));
  const byFarm=new Map();for(const row of waiting){const id=String(row.gazdinstvo_id);if(!byFarm.has(id))byFarm.set(id,[]);byFarm.get(id).push(row)}
  root.innerHTML='<section class="nd-viber-send-module" aria-label="Чека потврду да је Viber послат"><header class="nd-viber-send-head"><div><span class="nd-viber-send-eyebrow">МОДУЛ 1 · ТУРА #'+esc(tourId)+'</span><h1>Чека потврду да је Viber послат</h1><p>'+esc(tour?.naziv||'Активна тура')+'</p></div><div class="nd-viber-send-head-actions"><button type="button" data-vsm-refresh>Освежи</button><button type="button" data-vsm-back>← Назад</button></div></header><div class="nd-viber-send-metrics"><article><small>ГАЗДИНСТВА</small><strong>'+byFarm.size+'</strong><span>чекају потврду</span></article><article><small>ТРЕБОВАЊА</small><strong>'+waiting.length+'</strong><span>ставки за евиденцију</span></article></div><div class="nd-viber-send-list" data-vsm-list></div><p class="nd-viber-send-note">Када стварно пошаљеш поруку преко Viber-а, отвори газдинство и једном потврди слање.</p></section>';
  const list=root.querySelector('[data-vsm-list]');
  if(!waiting.length){const empty=document.createElement('div');empty.className='nd-viber-send-empty';empty.textContent='Сва газдинства су евидентирана. Нема чекања на потврду Viber слања.';list.appendChild(empty);return}
  for(const [id,items] of byFarm){
   const card=document.createElement('article');card.className='nd-viber-send-farm';
   const header=document.createElement('header');
   const toggle=document.createElement('button');toggle.type='button';toggle.className='nd-viber-send-farm-toggle';toggle.setAttribute('aria-expanded','false');
   const copy=document.createElement('div'),name=document.createElement('strong');name.textContent=farmName(id);const meta=document.createElement('span');meta.textContent=items.length+' ставки · '+fmt(items.reduce((n,a)=>n+qty(a),0))+' пак.';
   const arrow=document.createElement('span');arrow.className='nd-viber-send-farm-arrow';arrow.textContent='›';copy.append(name,meta);toggle.append(copy,arrow);
   const resend=document.createElement('button');resend.type='button';resend.className='nd-viber-send-resend';resend.dataset.vsmResendFarm=id;resend.textContent='↻ Поново пошаљи Viber';
   const confirm=document.createElement('button');confirm.type='button';confirm.className='nd-viber-send-confirm';confirm.dataset.vsmConfirmFarm=id;confirm.disabled=String(id)===String(busyFarm);confirm.textContent=String(id)===String(busyFarm)?'ЧУВАМ…':'Евидентирај Viber слање';
   const actions=document.createElement('div');actions.className='nd-viber-send-farm-actions';actions.append(resend,confirm);header.append(toggle,actions);card.appendChild(header);
   const details=document.createElement('div');details.className='nd-viber-send-lines';details.hidden=true;
   const phone=farms.find(f=>String(f.id)===id)?.phone;if(phone){const contact=document.createElement('small');contact.className='nd-viber-send-contact';contact.textContent='Viber контакт: '+phone;details.appendChild(contact)}
   for(const row of items){const line=document.createElement('div');line.className='nd-viber-send-row';const info=document.createElement('div'),title=document.createElement('strong'),detail=document.createElement('span');title.textContent=productName(row.product_id)+' · '+variantName(row.variant_id);detail.textContent='Количина: '+fmt(qty(row))+' пак.';info.append(title,detail);line.appendChild(info);details.appendChild(line)}
   toggle.addEventListener('click',()=>{const open=toggle.getAttribute('aria-expanded')==='true';toggle.setAttribute('aria-expanded',String(!open));details.hidden=open;card.classList.toggle('is-expanded',!open)});
   card.appendChild(details);list.appendChild(card);
  }
 };
 const showError=error=>{const feedback=root.querySelector('.nd-viber-send-error')||document.createElement('p');feedback.className='nd-viber-send-error';feedback.textContent=error?.message||String(error);root.querySelector('.nd-viber-send-module')?.prepend(feedback)};
 root.addEventListener('click',async event=>{
  const button=event.target.closest('button');if(!button||!root.contains(button))return;
  if(button.hasAttribute('data-vsm-back')){onBack?.();return}
  if(button.hasAttribute('data-vsm-refresh')){button.disabled=true;try{await load();render()}catch(error){showError(error)}finally{button.disabled=false}return}
  if(button.dataset.vsmResendFarm){
   const farmId=String(button.dataset.vsmResendFarm),f=farms.find(x=>String(x.id)===farmId),phone=String(f?.phone||'').replace(/[^0-9+]/g,'');
   const items=rows.filter(a=>String(a.gazdinstvo_id)===farmId&&qty(a)>0&&!sent(a));
   if(!items.length){showError(Error('Нема непослатих ставки требовања за ово газдинство.'));return}
   if(!phone){showError(Error('Газдинство нема Viber телефон.'));return}
   const message='ТРЕБОВАЊЕ · ТУРА '+tourId+'\\n'+farmName(farmId)+'\\n\\n'+items.map(a=>productName(a.product_id)+' · '+variantName(a.variant_id)+': '+fmt(qty(a))+' пак.').join('\\n')+'\\n\\nМолим потврду количина.';
   const opened=window.open('viber://chat?number='+encodeURIComponent(phone),'_blank');
   try{await navigator.clipboard.writeText(message);alert('ИСТО ТРЕБОВАЊЕ је копирано за '+farmName(farmId)+'. У Viber-у налепи и пошаљи поруку. Статус остаје на чекању док не евидентираш стварно слање.')}
   catch(error){prompt('Копирај исто требовање и пошаљи преко Viber-а:',message)}
   return;
  }
  if(button.dataset.vsmConfirmFarm){
   const farmId=button.dataset.vsmConfirmFarm,items=rows.filter(a=>String(a.gazdinstvo_id)===String(farmId)&&qty(a)>0&&!sent(a));
   if(!items.length){await load();render();return}
   if(tour?.status!=='processing'){showError(Error('Тура више није у обради. Освежи модул.'));return}
   if(!confirm('Потврђујеш да је Viber порука за '+farmName(farmId)+' стварно послата?\n\n'+items.map(a=>productName(a.product_id)+' · '+variantName(a.variant_id)+': '+fmt(qty(a))+' пак.').join('\n')))return;
   busyFarm=String(farmId);render();
   try{
    const timestamp=new Date().toISOString(),ids=items.map(a=>a.id);
    const result=await db.from('tura_nabavka_dodele').update({naruceno:true,viber_status:'sent',viber_poslato_at:timestamp,updated_at:timestamp}).eq('tura_id',tourId).in('id',ids).select('id,viber_status,viber_poslato_at');
    if(result.error)throw result.error;
    const saved=result.data||[];if(saved.length!==ids.length||saved.some(a=>a.viber_status!=='sent'||!a.viber_poslato_at))throw Error('База није потврдила слање за све ставке. Освежи и провери статус.');
    await load();render();
   }catch(error){showError(error);try{await load();render()}catch(refreshError){showError(refreshError)}}finally{busyFarm=null;render()}
  }
 },{signal:events.signal});
 try{await load();render()}catch(error){root.innerHTML='<section class="nd-viber-send-module"><header class="nd-viber-send-head"><div><h1>Чека потврду да је Viber послат</h1></div><button type="button" data-vsm-back>← Назад</button></header><p class="nd-viber-send-error">'+esc(error.message||String(error))+'</p><button type="button" data-vsm-refresh>Покушај поново</button></section>'}
 return {destroy(){disposed=true;events.abort();root.replaceChildren()},async refresh(){await load();render()}};
}
