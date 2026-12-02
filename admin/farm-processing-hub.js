/* NARUVI OS — Оперативни центар активне туре · v1.1.0 */
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=value=>Number.isFinite(Number(value))?Number(value):0;
const ok=(result,label)=>{if(result.error)throw new Error(label+': '+result.error.message);return result.data||[]};
export async function mountFarmProcessingHub({root,core,tourId,onExit,onOpenTrebuovanje,onOpenConfirmation,onOpenViber,onOpenOrders,onOpenPickup,onOpenDelivery,onOpenReport,onOpenHistory}){
 if(!root||!core?.client||!tourId)throw Error('Недостаје ADMIN контекст или ID туре.');
 const db=core.client,selected=String(tourId);
 let disposed=false,diagnostics=null;
 const tourResult=await db.from('ture').select('id,naziv,datum,status').eq('id',selected).maybeSingle();
 if(tourResult.error)throw tourResult.error;
 if(!tourResult.data||tourResult.data.status!=='processing')throw Error('Оперативни центар је доступан само за туру у статусу „У обради“.');
 const tour=tourResult.data;
 async function analyze(){
  const items=ok(await db.from('stavke_porudzbine').select('id,porudzbina_id,product_id,variant_id,package_count,broj_pakovanja,package_size,package_unit,total_quantity,quantity_unit,kolicina,jedinica,gazdinstvo_id,dodijeljeno_gazdinstvo_id').eq('tura_id',selected),'Ставке туре');
  const ids=items.map(x=>x.id),products=[...new Set(items.map(x=>x.product_id).filter(Boolean))],variants=[...new Set(items.map(x=>x.variant_id).filter(Boolean))];
  const [itemAlloc,requests,variantRows,offers]=await Promise.all([
   ids.length?db.from('tura_stavke_raspodela').select('id,stavka_porudzbine_id,gazdinstvo_id,broj_pakovanja').in('stavka_porudzbine_id',ids):{data:[],error:null},
   db.from('tura_nabavka_dodele').select('id,tura_id,product_id,variant_id,gazdinstvo_id,broj_pakovanja,naruceno,naruceno_pakovanja,potvrdjeno_pakovanja,odbijeno_pakovanja,preuzeto_pakovanja,viber_status,viber_poslato_at,potvrdjeno_at,isporuceno_pakovanja').eq('tura_id',selected),
   variants.length?db.from('product_variants').select('id,product_id,name,package_value,package_unit,unit,is_active').in('id',variants):{data:[],error:null},
   products.length?db.from('product_offers').select('id,product_id,variant_id,gazdinstvo_id,available_quantity,is_active').in('product_id',products).eq('is_active',true):{data:[],error:null}
  ]);
  const alloc=ok(itemAlloc,'Расподела ставки'),rows=ok(requests,'Требовања'),vRows=ok(variantRows,'Амбалажа'),offerRows=ok(offers,'Залихе');
  const byItem=new Map();alloc.forEach(a=>{const k=String(a.stavka_porudzbine_id);if(!byItem.has(k))byItem.set(k,[]);byItem.get(k).push(a)});
  const variantById=new Map(vRows.map(v=>[String(v.id),v]));
  const enriched=items.map(item=>{const v=variantById.get(String(item.variant_id)),a=byItem.get(String(item.id))||[],packages=item.package_count??item.broj_pakovanja,packageSize=item.package_size??v?.package_value,packageUnit=item.package_unit??v?.package_unit??v?.unit,validPackage=Number.isInteger(num(packages))&&num(packages)>0&&num(packageSize)>0&&Boolean(String(packageUnit||'').trim());return {...item,v,alloc:a,allocated:a.reduce((s,x)=>s+num(x.broj_pakovanja),0),packages:num(packages),validPackage}});
  const groupKey=x=>String(x.product_id)+'::'+String(x.variant_id??'none');
  const demandByGroup=new Map();enriched.forEach(x=>{const k=groupKey(x);demandByGroup.set(k,(demandByGroup.get(k)||0)+x.packages)});
  const allocatedByGroup=new Map();rows.forEach(x=>{const k=groupKey(x);allocatedByGroup.set(k,(allocatedByGroup.get(k)||0)+(num(x.naruceno_pakovanja)||num(x.broj_pakovanja)))});
  const farmAssignedGroups=new Set(rows.filter(x=>x.gazdinstvo_id!==null&&x.gazdinstvo_id!==undefined).map(groupKey));
  const issues={
   packaging:enriched.filter(x=>!x.variant_id||!x.validPackage||x.v?.is_active===false),
   farms:enriched.filter(x=>!x.alloc.length&&!x.gazdinstvo_id&&!x.dodijeljeno_gazdinstvo_id&&!farmAssignedGroups.has(groupKey(x))),
   over:[...new Map(enriched.filter(x=>x.allocated>x.packages).concat([...demandByGroup].filter(([k,d])=>(allocatedByGroup.get(k)||0)>d).map(([k])=>enriched.find(x=>groupKey(x)===k)).filter(Boolean)).map(x=>[String(x.id),x])).values()],
   unallocated:[...demandByGroup].filter(([k,d])=>d>(allocatedByGroup.get(k)||0)).map(([k])=>enriched.find(x=>groupKey(x)===k)).filter(Boolean),
   draft:rows.filter(x=>!x.viber_poslato_at&&!(x.naruceno===true&&x.viber_status==='sent')&&num(x.naruceno_pakovanja??x.broj_pakovanja)>0),
   waiting:rows.filter(x=>(Boolean(x.viber_poslato_at)||(x.naruceno===true&&x.viber_status==='sent'))&&num(x.potvrdjeno_pakovanja)<num(x.naruceno_pakovanja??x.broj_pakovanja)-num(x.odbijeno_pakovanja)),
   pickup:rows.filter(x=>num(x.potvrdjeno_pakovanja)>num(x.preuzeto_pakovanja)),
   picked:rows.filter(x=>num(x.preuzeto_pakovanja)>0),
   unknown:offerRows.filter(x=>x.available_quantity===null),
   inventory:offerRows
  };
  return {items:enriched,rows,issues,offers:offerRows};
 }
 function button(action,label,disabled=false,productId=null,variantId=null,itemId=null){return '<button type="button" class="nd-fph-action" data-fph-action="'+action+'"'+(productId?' data-fph-product="'+esc(productId)+'"':'')+(variantId?' data-fph-variant="'+esc(variantId)+'"':'')+(itemId?' data-fph-item="'+esc(itemId)+'"':'')+(disabled?' disabled':'')+'>'+label+' →</button>'}
 function render(data){
  if(disposed)return;diagnostics=data;
  const i=data.issues,groups=[
   ['integrity','ПОДАЦИ КОЈИ ТРАЖЕ ИСПРАВКУ',i.packaging.length+i.over.length,'Амбалажа, варијанта или збир додела није исправан','trebuovanje','Исправи податке',i.packaging.concat(i.over)],
   ['farm','СТАВКЕ БЕЗ ГАЗДИНСТВА',i.farms.length,'Ставке немају везану расподелу по газдинствима','trebuovanje','Додели газдинство',i.farms],
   ['draft','ТРЕБОВАЊЕ ЗА СЛАЊЕ',i.draft.length,'Сачувани захтеви који још нису евидентирани као послати','trebuovanje','Отвори требовање',i.draft.map(r=>data.items.find(x=>String(x.product_id)===String(r.product_id)&&String(x.variant_id)===String(r.variant_id))).filter(Boolean)],
   ['confirm','ЧЕКА ПОТВРДУ',i.waiting.length,'Послато газдинствима, а још није у потпуности потврђено','confirmation','Потврди робу',i.waiting.map(r=>data.items.find(x=>String(x.product_id)===String(r.product_id)&&String(x.variant_id)===String(r.variant_id))).filter(Boolean)],
   ['pickup','ЧЕКА ПРЕУЗИМАЊЕ',i.pickup.length,'Потврђена количина која још није преузета','pickup','Евидентирај преузимање',i.pickup.map(r=>data.items.find(x=>String(x.product_id)===String(r.product_id)&&String(x.variant_id)===String(r.variant_id))).filter(Boolean)],
   ['picked','ПРЕУЗЕТО',i.picked.length,'Доделе са евидентираним преузимањем','pickup','Преглед преузимања',i.picked.map(r=>data.items.find(x=>String(x.product_id)===String(r.product_id)&&String(x.variant_id)===String(r.variant_id))).filter(Boolean)],
   ['stock','ЗАЛИХА НИЈЕ ПОЗНАТА',i.unknown.length,'Активне понуде са available_quantity = NULL','trebuovanje','Провери залиху',i.unknown.map(o=>data.items.find(x=>String(x.product_id)===String(o.product_id)&&String(x.variant_id)===String(o.variant_id))).filter(Boolean)],
   ['free','РАСПОДЕЛА НИЈЕ ПОТПУНА',i.unallocated.length,'Ставке код којих још има паковања без расподеле','trebuovanje','Настави расподелу',i.unallocated]
  ];
  root.innerHTML='<section class="nd-farm-processing-hub nd-fph-diagnostics"><header class="nd-fph-head"><div><small>ОПЕРАТИВНИ ЦЕНТАР · ТУРА #'+esc(tour.id)+'</small><h1>'+esc(tour.naziv||'Активна тура')+'</h1><p>'+esc(tour.datum||'Датум није наведен')+' · У ОБРАДИ · '+data.items.length+' ставки</p></div><button type="button" data-fph-exit>← Све туре</button></header><div class="nd-fph-summary"><strong>Стање активне туре</strong><span>Бројеви су учитани из базе за ову туру. Отвори проблем и настави у постојећем модулу.</span><button type="button" data-fph-refresh>↻ Освежи анализу</button></div><div class="nd-fph-diagnostic-grid">'+groups.map(([key,title,count,desc,action,label,affected])=>'<article class="nd-fph-diagnostic" data-kind="'+key+'"><div class="nd-fph-diagnostic-top"><strong>'+title+'</strong><b class="'+(count?'is-warning':'is-clear')+'">'+count+'</b></div><p>'+desc+'</p>'+button(action,label,count===0)+(affected?.length?'<div class="nd-fph-affected">'+affected.slice(0,3).map(x=>'<div class="nd-fph-affected-row"><span>Ставка #'+esc(x.id)+' · поруџбина #'+esc(x.porudzbina_id||'—')+'</span>'+button(action,'Отвори',false,x.product_id,x.variant_id,x.id)+'</div>').join('')+(affected.length>3?'<small>И још '+(affected.length-3)+' записа…</small>':'')+'</div>':'')+'</article>').join('')+'</div><section class="nd-fph-next"><h2>Брз приступ модулу</h2><div class="nd-fph-shortcuts">'+button('orders','Поруџбине')+button('viber','Viber слање')+button('delivery','Испорука')+button('report','Извештај')+button('history','Историја')+'</div></section><p class="nd-fph-footnote">Овај екран не мења податке. Свака исправка се чува у одговарајућем постојећем модулу.</p></section>';
  root.querySelector('[data-fph-exit]')?.addEventListener('click',()=>onExit?.());
  root.querySelector('[data-fph-refresh]')?.addEventListener('click',()=>refresh());
  root.querySelectorAll('[data-fph-action]').forEach(b=>b.addEventListener('click',()=>{const actions={trebuovanje:onOpenTrebuovanje,confirmation:onOpenConfirmation,pickup:onOpenPickup,orders:onOpenOrders,viber:onOpenViber,delivery:onOpenDelivery,report:onOpenReport,history:onOpenHistory};actions[b.dataset.fphAction]?.(b.dataset.fphProduct||null,b.dataset.fphVariant||null,b.dataset.fphItem||null)}));
 }
 async function refresh(){root.innerHTML='<div class="nd-loading">Проверавам базу активне туре…</div>';try{render(await analyze())}catch(error){root.innerHTML='<section class="nd-proc-error"><strong>Дијагностика није учитана</strong><p>'+esc(error.message||error)+'</p><button type="button" data-fph-refresh>Покушај поново</button></section>';root.querySelector('[data-fph-refresh]')?.addEventListener('click',refresh)}}
 await refresh();
 return {destroy(){disposed=true;root.replaceChildren()},refresh};
}