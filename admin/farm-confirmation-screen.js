/* NARUVI OS — Самостални оперативни модул „ЧЕКА ПОТВРДУ“ · Version 1.1.4 */
import { renderFarmConfirmationModule, bindFarmConfirmationModule } from './farm-confirmation-module.js?v=1.1.4';

const q=value=>Math.max(0,Number(value)||0);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=value=>q(value).toLocaleString('sr-RS',{maximumFractionDigits:2});
const requested=row=>q(row.naruceno_pakovanja)||q(row.broj_pakovanja);
const confirmed=row=>Math.min(requested(row),q(row.potvrdjeno_pakovanja));
const rejected=row=>Math.min(Math.max(0,requested(row)-confirmed(row)),q(row.odbijeno_pakovanja));
const pending=row=>sent(row)?Math.max(0,requested(row)-confirmed(row)-rejected(row)):0;
const sent=row=>Boolean(row.viber_poslato_at)||(row.naruceno===true&&row.viber_status==='sent');

export async function mountFarmConfirmationScreen({root,core,tourId,onBack}){
 if(!root||!core?.client||!tourId)throw Error('Недостаје ADMIN база или ID активне туре.');
 const db=core.client,events=new AbortController();
 let disposed=false,bound=false,filter='all',selectedId=null,selectedCustomers=null,rows=[],farms=[],products=[],variants=[],customerOrders=new Map(),tour=null;
 const assertProcessing=async()=>{
  const result=await db.from('ture').select('id,status').eq('id',tourId).maybeSingle();
  if(result.error)throw result.error;
  if(!result.data||result.data.status!=='processing')throw Error('Потврда газдинстава је доступна само у активној тури у статусу „У обради“.');
  tour=result.data;
 };
 const load=async()=>{
  await assertProcessing();
  const [allocationResult,farmResult,productResult,variantResult,itemResult]=await Promise.all([
   db.from('tura_nabavka_dodele').select('id,tura_id,product_id,variant_id,gazdinstvo_id,broj_pakovanja,naruceno,naruceno_pakovanja,potvrdjeno_pakovanja,odbijeno_pakovanja,preuzeto_pakovanja,viber_status,viber_poslato_at,potvrdjeno_at,updated_at').eq('tura_id',tourId),
   db.from('gazdinstva').select('id,name,phone,is_active').order('name'),
   db.from('products').select('id,name'),
   db.from('product_variants').select('id,product_id,name,size_label,package_value,package_unit,unit'),
   db.from('stavke_porudzbine').select('id,porudzbina_id,product_id,variant_id,package_count').eq('tura_id',tourId)
  ]);
  for(const [result,label] of [[allocationResult,'Захтеви набавке'],[farmResult,'Газдинства'],[productResult,'Производи'],[variantResult,'Амбалажа'],[itemResult,'Ставке поруџбина']])if(result.error)throw Error(label+': '+result.error.message);
  rows=allocationResult.data||[];farms=farmResult.data||[];products=productResult.data||[];variants=variantResult.data||[];
  const items=itemResult.data||[],orderIds=[...new Set(items.map(x=>x.porudzbina_id).filter(x=>x!=null))];
  const ordersResult=orderIds.length?await db.from('porudzbine').select('id,kupac_id').in('id',orderIds):{data:[],error:null};if(ordersResult.error)throw Error('Поруџбине: '+ordersResult.error.message);
  const orders=ordersResult.data||[],customerIds=[...new Set(orders.map(x=>x.kupac_id).filter(x=>x!=null))];
  const customersResult=customerIds.length?await db.from('kupci').select('id,ime_prezime').in('id',customerIds):{data:[],error:null};if(customersResult.error)throw Error('Купци: '+customersResult.error.message);
  const customerById=new Map((customersResult.data||[]).map(x=>[String(x.id),x.ime_prezime||'Купац'])),orderById=new Map(orders.map(x=>[String(x.id),x]));
  customerOrders=new Map();
  items.forEach(item=>{const customerId=orderById.get(String(item.porudzbina_id))?.kupac_id;if(customerId==null||item.product_id==null||item.variant_id==null)return;const key=String(item.product_id)+'::'+String(item.variant_id),cid=String(customerId);if(!customerOrders.has(key))customerOrders.set(key,new Map());const map=customerOrders.get(key),entry=map.get(cid)||{name:customerById.get(cid)||'Купац',packages:0};entry.packages+=Math.max(0,Number(item.package_count)||0);map.set(cid,entry)});
 };
 const fName=id=>farms.find(x=>String(x.id)===String(id))?.name||'Газдинство #'+id;
 const pName=id=>products.find(x=>String(x.id)===String(id))?.name||'Производ';
 const vName=id=>{const x=variants.find(v=>String(v.id)===String(id));return x?.name||x?.size_label||[x?.package_value,x?.package_unit].filter(Boolean).join(' ')||'Амбалажа'};
 const customersFor=(product,variant)=>[...(customerOrders.get(String(product)+'::'+String(variant))||new Map()).values()].sort((a,b)=>a.name.localeCompare(b.name,'sr'));
 const render=()=>{
  if(disposed)return;
  const waiting=rows.filter(row=>sent(row)&&pending(row)>0&&(filter==='all'||String(row.gazdinstvo_id)===String(filter)));
  const nav='<nav class="ndp-proc-module-nav" aria-label="Оперативни модули"><button type="button" data-confirm-back>← Набавка</button><button type="button" data-confirm-refresh>Освежи</button></nav>';
  root.innerHTML=renderFarmConfirmationModule({moduleNav:nav,waitingRows:waiting,farmFilter:filter,selectedId,selectedCustomers,farms,fName,pName,vName,req:requested,conf:confirmed,rejected,pending,customersFor,esc,fmt});
  if(!bound){bound=true;bindFarmConfirmationModule({root,signal:events.signal,onFilterChange:value=>{filter=value;selectedId=null;selectedCustomers=null;render()},onOpen:id=>{selectedId=id;selectedCustomers=null;render()},onListBack:()=>{selectedId=null;selectedCustomers=null;render()},onCustomers:(product,variant)=>{selectedId=null;selectedCustomers={product,variant};render()},onCustomersBack:()=>{selectedCustomers=null;selectedId=null;render()},onResend:async farmId=>{const target=rows.filter(row=>sent(row)&&pending(row)>0&&String(row.gazdinstvo_id)===String(farmId));if(!target.length){alert('Нема количине која чека потврду за поновно слање. Освежи екран.');return;}const phone=String(farms.find(f=>String(f.id)===String(farmId))?.phone||'').replace(/[^0-9+]/g,'');const grouped=new Map();target.forEach(row=>{const k=String(row.product_id);if(!grouped.has(k))grouped.set(k,{name:pName(row.product_id),rows:[]});grouped.get(k).rows.push(row)});const message=['NARUVI — ponovljeno trebovanje',fName(farmId),'Molimo potvrdite količinu koju možete da dostavite:','',...[...grouped.values()].flatMap(product=>[product.name,...product.rows.map(row=>'  '+vName(row.variant_id)+' — '+fmt(pending(row))+' pak.'),''])].join('\n');try{await navigator.clipboard.writeText(message);if(phone)window.location.href='viber://chat?number='+encodeURIComponent(phone);else window.location.href='viber://forward?text='+encodeURIComponent(message);alert('Порука је копирана. У Viber-у је налепи и пошаљи.');}catch(error){const result=prompt('Копирај поруку и пошаљи је преко Viber-а:',message);if(phone)window.location.href='viber://chat?number='+encodeURIComponent(phone);else if(result!==null)window.location.href='viber://forward?text='+encodeURIComponent(message);}},onAction:async(id,action,values)=>{
   if(action!=='save')throw Error('Непозната акција потврде.');
   await assertProcessing();
   const latest=await db.from('tura_nabavka_dodele').select('id,tura_id,naruceno_pakovanja,broj_pakovanja,potvrdjeno_pakovanja,odbijeno_pakovanja,naruceno,viber_status,viber_poslato_at').eq('id',id).eq('tura_id',tourId).maybeSingle();
   if(latest.error)throw latest.error;if(!latest.data)throw Error('Захтев газдинства није пронађен у активној тури.');
   const row=latest.data;if(!sent(row))throw Error('Захтев није евидентиран као послат.');
   const waiting=pending(row),addConfirmed=Number(values.confirmed),addRejected=Number(values.rejected);
   if(!Number.isInteger(addConfirmed)||addConfirmed<0||addConfirmed>waiting||!Number.isInteger(addRejected)||addRejected<0||addRejected>waiting||addConfirmed+addRejected!==waiting)throw Error('Потврда и одбијање морају бити цели бројеви и заједно покрити количину на чекању ('+waiting+' пак.).');
   const newConfirmed=confirmed(row)+addConfirmed,newRejected=rejected(row)+addRejected;
   const patch={broj_pakovanja:newConfirmed,naruceno_pakovanja:requested(row),potvrdjeno_pakovanja:newConfirmed,odbijeno_pakovanja:newRejected,naruceno:true,potvrdjeno_at:new Date().toISOString(),updated_at:new Date().toISOString()};
   const saved=await db.from('tura_nabavka_dodele').update(patch).eq('id',id).eq('tura_id',tourId).select('id,potvrdjeno_pakovanja,odbijeno_pakovanja,broj_pakovanja').maybeSingle();
   if(saved.error)throw saved.error;if(!saved.data||Number(saved.data.potvrdjeno_pakovanja)!==newConfirmed||Number(saved.data.odbijeno_pakovanja)!==newRejected||Number(saved.data.broj_pakovanja)!==newConfirmed)throw Error('База није потврдила одговор газдинства.');
   await load();selectedId=null;render();
  }});}
  root.querySelector('[data-confirm-back]')?.addEventListener('click',()=>onBack?.(),{signal:events.signal});
  root.querySelector('[data-confirm-refresh]')?.addEventListener('click',async()=>{try{await load();render()}catch(error){root.innerHTML='<section class="ndp-empty">'+esc(error.message||error)+'</section>'}},{signal:events.signal});
 };
 root.innerHTML='<section class="ndp-empty">Учитавам потврде газдинстава…</section>';
 try{await load();render()}catch(error){root.innerHTML='<section class="ndp-empty"><b>Потврде нису учитане</b><p>'+esc(error.message||error)+'</p><button type="button" data-confirm-retry>Покушај поново</button></section>';root.querySelector('[data-confirm-retry]')?.addEventListener('click',async()=>{try{await load();render()}catch(e){root.textContent=e.message||String(e)}},{signal:events.signal})}
 return {destroy(){disposed=true;events.abort();root.replaceChildren()},async refresh(){await load();render()}};
}
