/* NARUVI OS · Самостални модул евиденције Viber слања · 1.0.0 */
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=x=>Math.max(0,Number(x)||0);
const fmt=x=>num(x).toLocaleString('sr-RS',{maximumFractionDigits:2});
export async function mountViberSendingModule({root,core,tourId,onBack}){
 if(!root||!core?.client||!tourId)throw Error('Недостаје ADMIN база или ID активне туре.');
 const db=core.client;let rows=[],products=[],variants=[],farms=[],tour=null,filter='unsent',disposed=false,busyId=null;
 const sent=a=>Boolean(a.viber_poslato_at)||(a.naruceno===true&&a.viber_status==='sent');
 const qty=a=>num(a.naruceno_pakovanja)||num(a.broj_pakovanja);
 const productName=id=>products.find(x=>String(x.id)===String(id))?.name||'Производ';
 const variantName=id=>{const v=variants.find(x=>String(x.id)===String(id));return v?.name||v?.size_label||[v?.package_value,v?.package_unit].filter(Boolean).join(' ')||'Амбалажа'};
 const farmName=id=>farms.find(x=>String(x.id)===String(id))?.name||('Газдинство #'+id);
 const load=async()=>{
  const tr=await db.from('ture').select('id,naziv,status').eq('id',tourId).maybeSingle();
  if(tr.error)throw tr.error;if(!tr.data)throw Error('Тура није пронађена.');
  if(tr.data.status!=='processing')throw Error('Евиденција Viber слања доступна је само за туру у статусу „У обради“.');
  tour=tr.data;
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
  const relevant=rows.filter(a=>qty(a)>0&&a.gazdinstvo_id!=null);
  const unsent=relevant.filter(a=>!sent(a)),sentRows=relevant.filter(sent);
  const visible=filter==='unsent'?unsent:filter==='sent'?sentRows:relevant;
  const unsentFarmCount=new Set(unsent.map(a=>String(a.gazdinstvo_id))).size;
  root.innerHTML='<section class="nd-viber-send-module" aria-label="Евиденција Viber слања"><header class="nd-viber-send-head"><div><span class="nd-viber-send-eyebrow">NARUVI OS · ТУРА #'+esc(tourId)+'</span><h1>Евиденција Viber слања</h1><p>'+esc(tour?.naziv||'Активна тура')+' · Само требовања у обради</p></div><div class="nd-viber-send-head-actions"><button type="button" data-vsm-refresh>Освежи</button><button type="button" data-vsm-back>← Назад</button></div></header><div class="nd-viber-send-metrics"><article><small>ЧЕКА ЕВИДЕНЦИЈУ</small><strong>'+unsent.length+'</strong><span>требовања</span></article><article><small>ПАКОВАЊА ЗА СЛАЊЕ</small><strong>'+fmt(unsent.reduce((n,a)=>n+qty(a),0))+'</strong><span>паковања</span></article><article><small>ГАЗДИНСТВА</small><strong>'+unsentFarmCount+'</strong><span>чекају слање</span></article><article><small>ЕВИДЕНТИРАНО</small><strong>'+sentRows.length+'</strong><span>требовања послато</span></article></div><nav class="nd-viber-send-filters" aria-label="Филтер требовања"><button type="button" data-vsm-filter="unsent" '+(filter==='unsent'?'aria-pressed="true"':'')+'>Није послато ('+unsent.length+')</button><button type="button" data-vsm-filter="sent" '+(filter==='sent'?'aria-pressed="true"':'')+'>Послато ('+sentRows.length+')</button><button type="button" data-vsm-filter="all" '+(filter==='all'?'aria-pressed="true"':'')+'>Сва требовања ('+relevant.length+')</button></nav><div class="nd-viber-send-list" data-vsm-list></div><p class="nd-viber-send-note">Евидентирање значи да си поруку стварно послао у Viber-у. Не потврђује доступност робе и не мења количине.</p></section>';
  const list=root.querySelector('[data-vsm-list]');
  if(!visible.length){const empty=document.createElement('div');empty.className='nd-viber-send-empty';empty.textContent=filter==='unsent'?'Нема требовања која чекају евиденцију слања.':'Нема требовања у овом приказу.';list.appendChild(empty);return}
  const byFarm=new Map();for(const row of visible){const id=String(row.gazdinstvo_id);if(!byFarm.has(id))byFarm.set(id,[]);byFarm.get(id).push(row)}
  for(const [id,items] of byFarm){
   const card=document.createElement('article');card.className='nd-viber-send-farm';
   const header=document.createElement('header'),name=document.createElement('h2');name.textContent=farmName(id);const meta=document.createElement('span');meta.textContent=items.length+' требовања · '+fmt(items.reduce((n,a)=>n+qty(a),0))+' пак.';header.append(name,meta);card.appendChild(header);
   const phone=farms.find(f=>String(f.id)===id)?.phone;if(phone){const contact=document.createElement('small');contact.className='nd-viber-send-contact';contact.textContent='Viber контакт: '+phone;card.appendChild(contact)}
   const lines=document.createElement('div');lines.className='nd-viber-send-lines';
   for(const row of items){
    const line=document.createElement('div');line.className='nd-viber-send-row';
    const info=document.createElement('div'),title=document.createElement('strong'),detail=document.createElement('span'),status=document.createElement('small');
    title.textContent=productName(row.product_id)+' · '+variantName(row.variant_id);detail.textContent='Количина: '+fmt(qty(row))+' пак.';
    status.textContent=sent(row)?'ПОСЛАТО — ЧЕКА ПОТВРДУ ГАЗДИНСТВА':'ФОРМИРАНО — НИЈЕ ЕВИДЕНТИРАНО КАО ПОСЛАТО';status.className=sent(row)?'is-sent':'is-unsent';
    info.append(title,detail,status);line.appendChild(info);
    if(!sent(row)){const button=document.createElement('button');button.type='button';button.dataset.vsmMarkSent=String(row.id);button.disabled=String(row.id)===String(busyId);button.textContent=String(row.id)===String(busyId)?'ЧУВАМ…':'ЕВИДЕНТИРАЈ ПОСЛАТО';line.appendChild(button)}
    lines.appendChild(line);
   }
   card.appendChild(lines);list.appendChild(card);
  }
 };
 root.addEventListener('click',async event=>{
  const button=event.target.closest('button');if(!button||!root.contains(button))return;
  if(button.hasAttribute('data-vsm-back')){onBack?.();return}
  if(button.hasAttribute('data-vsm-refresh')){button.disabled=true;try{await load();render()}catch(e){showError(e)}finally{button.disabled=false}return}
  if(button.dataset.vsmFilter){filter=button.dataset.vsmFilter;render();return}
  if(button.dataset.vsmMarkSent){
   const row=rows.find(a=>String(a.id)===String(button.dataset.vsmMarkSent));if(!row||sent(row))return;
   if(tour?.status!=='processing'){showError(new Error('Тура више није у обради. Освежи модул.'));return}
   if(!confirm('Евидентирати да је Viber порука за '+farmName(row.gazdinstvo_id)+' стварно послата?\n\n'+productName(row.product_id)+' · '+variantName(row.variant_id)+'\n'+fmt(qty(row))+' паковања'))return;
   busyId=String(row.id);render();
   try{
    const timestamp=new Date().toISOString(),quantity=qty(row);
    const result=await db.from('tura_nabavka_dodele').update({naruceno:true,naruceno_pakovanja:quantity,viber_status:'sent',viber_poslato_at:timestamp,updated_at:timestamp}).eq('id',row.id).eq('tura_id',tourId).select('*').maybeSingle();
    if(result.error)throw result.error;if(!result.data||result.data.viber_status!=='sent'||!result.data.viber_poslato_at)throw Error('База није потврдила евиденцију слања.');
    rows=rows.map(a=>String(a.id)===String(row.id)?result.data:a);await load();render();
   }catch(error){showError(error)}finally{busyId=null;render()}
  }
 });
 function showError(error){const msg=error?.message||String(error);let feedback=root.querySelector('.nd-viber-send-error');if(!feedback){feedback=document.createElement('p');feedback.className='nd-viber-send-error';root.querySelector('.nd-viber-send-module')?.prepend(feedback)}if(feedback)feedback.textContent=msg;else alert(msg)}
 try{await load();render()}catch(error){root.innerHTML='<section class="nd-viber-send-module"><header class="nd-viber-send-head"><div><h1>Евиденција Viber слања</h1></div><button type="button" data-vsm-back>← Назад</button></header><p class="nd-viber-send-error">'+esc(error.message||String(error))+'</p><button type="button" data-vsm-refresh>Покушај поново</button></section>';root.addEventListener('click',async e=>{if(e.target.closest('[data-vsm-refresh]')){try{await load();render()}catch(err){showError(err)}}},{once:true})}
 return {destroy(){disposed=true;root.replaceChildren()},async refresh(){await load();render()}};
}
