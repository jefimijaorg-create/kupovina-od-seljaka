/* NARUVI OS — Оперативни центар активне туре · v1.3.0 */
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=value=>Number.isFinite(Number(value))?Number(value):0;
const ok=(result,label)=>{if(result.error)throw new Error(label+': '+result.error.message);return result.data||[]};
export async function mountFarmProcessingHub({root,core,tourId,onExit,onOpenModule1,onOpenTrebuovanje,onOpenConfirmation,onOpenViber,onOpenOrders,onOpenPickup,onOpenDelivery,onOpenReport,onOpenHistory}){
 if(!root||!core?.client||!tourId)throw Error('Недостаје ADMIN контекст или ID туре.');
 const db=core.client,selected=String(tourId);
 let disposed=false,diagnostics=null;
 const tourResult=await db.from('ture').select('id,naziv,datum,status').eq('id',selected).maybeSingle();
 if(tourResult.error)throw tourResult.error;
 if(!tourResult.data||tourResult.data.status!=='processing')throw Error('Оперативни центар је доступан само за туру у статусу „У обради“.');
 const tour=tourResult.data;
 async function analyze(){
  const items=ok(await db.from('stavke_porudzbine').select('id,porudzbina_id,product_id,variant_id,proizvod,variant_name,package_count,broj_pakovanja,package_size,package_unit,total_quantity,quantity_unit,kolicina,jedinica,gazdinstvo_id,dodijeljeno_gazdinstvo_id').eq('tura_id',selected),'Ставке туре');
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
  const confirmed=rows.filter(x=>num(x.potvrdjeno_pakovanja)>0);
  return {items:enriched,rows,issues,offers:offerRows,confirmed};
 }
 function button(action,label,disabled=false,productId=null,variantId=null,itemId=null){return '<button type="button" class="nd-fph-action" data-fph-action="'+action+'"'+(productId?' data-fph-product="'+esc(productId)+'"':'')+(variantId?' data-fph-variant="'+esc(variantId)+'"':'')+(itemId?' data-fph-item="'+esc(itemId)+'"':'')+(disabled?' disabled':'')+'>'+label+' →</button>'}
 function render(data){
  if(disposed)return;diagnostics=data;
  const i=data.issues,integrity=[...new Map(i.packaging.concat(i.over).map(x=>[String(x.id),x])).values()],groups=[
   ['module1','1. ТРЕБОВАЊЕ, VIBER И ПОТВРДА ГАЗДИНСТВА',i.draft.length+i.waiting.length+data.confirmed.length,'Припрема требовања, евиденција слања и одговор газдинства','module1','Отвори модул 1',[]],
   ['module2','2. ПРЕУЗИМАЊЕ РОБЕ',i.pickup.length+i.picked.length,'Потврђена роба и стварно преузете количине','pickup','Отвори преузимање',i.pickup.concat(i.picked).map(r=>data.items.find(x=>String(x.product_id)===String(r.product_id)&&String(x.variant_id)===String(r.variant_id))).filter(Boolean)],
   ['module3','3. ВИШКОВИ И ПОСЕБНИ ИЗУЗЕЦИ',integrity.length+i.farms.length+i.unknown.length,'Недостаци, прекорачења и непознате залихе','diagnostics','Отвори провере',integrity.concat(i.farms,i.unknown)],
   ['request','ТРЕБОВАЊА ЗА ПРИПРЕМУ',i.unallocated.length,'Паковања која треба припремити за газдинство','trebovanje','Отвори требовање',i.unallocated],
   ['viber','VIBER — СЛАЊЕ ТРЕБОВАЊА',i.draft.length+i.waiting.length,'Провери шта чека слање и шта је већ послато','viber','Отвори Viber слање',i.draft.concat(i.waiting).map(r=>data.items.find(x=>String(x.product_id)===String(r.product_id)&&String(x.variant_id)===String(r.variant_id))).filter(Boolean)],
   ['confirmed','ПОТВРЂЕНА РОБА ГАЗДИНСТВА',data.confirmed.length,'Преглед производа и паковања која су потврђена','confirmation','Отвори потврде',data.confirmed.map(r=>data.items.find(x=>String(x.product_id)===String(r.product_id)&&String(x.variant_id)===String(r.variant_id))).filter(Boolean)],
   ['integrity','ПРОВЕРИ ПОРУЏБИНЕ',integrity.length,'Подаци поруџбина које треба исправити','trebovanje','Провери поруџбине',integrity],
   ['farm','ПОРУЏБИНЕ БЕЗ ГАЗДИНСТВА',i.farms.length,'Поруџбине још нису повезане са газдинством','trebovanje','Провери доделу',i.farms],
   ['pickup','РОБА ЧЕКА ПРЕУЗИМАЊЕ',i.pickup.length,'Потврђену робу још треба преузети','pickup','Преузми робу',i.pickup.map(r=>data.items.find(x=>String(x.product_id)===String(r.product_id)&&String(x.variant_id)===String(r.variant_id))).filter(Boolean)],
   ['picked','ПРЕУЗЕТА РОБА',i.picked.length,'Преглед робе коју смо већ преузели','pickup','Преглед преузете робе',i.picked.map(r=>data.items.find(x=>String(x.product_id)===String(r.product_id)&&String(x.variant_id)===String(r.variant_id))).filter(Boolean)],
   ['stock','ЗАЛИХА НИЈЕ УПИСАНА',i.unknown.length,'Провери и упиши расположиву количину','trebovanje','Провери залиху',i.unknown.map(o=>data.items.find(x=>String(x.product_id)===String(o.product_id)&&String(x.variant_id)===String(o.variant_id))).filter(Boolean)],
   ['free','ПАКОВАЊА ЧЕКАЈУ РАСПОДЕЛУ',i.unallocated.length,'Распореди паковања газдинствима','trebovanje','Распореди паковања',i.unallocated]
  ];
  let level={group:null,order:null};
  const head='';
  const bind=()=>{root.querySelector('[data-fph-exit]')?.addEventListener('click',()=>onExit?.());root.querySelector('[data-fph-refresh]')?.addEventListener('click',()=>refresh());root.querySelectorAll('[data-fph-action]').forEach(b=>b.addEventListener('click',()=>{const actions={trebovanje:onOpenTrebuovanje,confirmation:onOpenConfirmation,pickup:onOpenPickup,diagnostics:onOpenTrebuovanje,orders:onOpenOrders,viber:onOpenViber,delivery:onOpenDelivery,report:onOpenReport,history:onOpenHistory};actions[b.dataset.fphAction]?.(b.dataset.fphProduct||null,b.dataset.fphVariant||null,b.dataset.fphItem||null)}));root.querySelectorAll('[data-fph-module]').forEach(b=>b.addEventListener('click',()=>{const n=Number(b.dataset.fphModule);if(n===0){onOpenModule1?.();return}if(n===1){onOpenPickup?.();return}level.group=2;level.order=null;draw()}));};
  const draw=()=>{
   let content='';
   if(level.group===null){
    content='<section class="nd-fph-mobile-home"><div class="nd-fph-mobile-toolbar"><strong>РАД У АКТИВНОЈ ТУРИ</strong><button type="button" data-fph-refresh>↻ Освежи</button></div><div class="nd-fph-module-cards">'+groups.slice(0,3).map((g,n)=>'<button type="button" class="nd-fph-module-card" data-fph-module="'+n+'"><span class="nd-fph-module-number">'+(n+1)+'</span><span class="nd-fph-mobile-group-copy"><strong>'+g[1]+'</strong><small>'+g[3]+'</small></span><b class="'+(g[2]?'is-warning':'is-clear')+'">'+g[2]+'</b><span class="nd-fph-mobile-chevron">›</span></button>').join('')+'</div><details class="nd-fph-mobile-more"><summary>Остале евиденције и пречице</summary><div class="nd-fph-mobile-groups">'+groups.slice(3).map((g,n)=>'<button type="button" class="nd-fph-mobile-group" data-fph-group="'+(n+3)+'"><span class="nd-fph-mobile-group-copy"><strong>'+g[1]+'</strong><small>'+g[3]+'</small></span><b class="'+(g[2]?'is-warning':'is-clear')+'">'+g[2]+'</b><span class="nd-fph-mobile-chevron">›</span></button>').join('')+'</div><div class="nd-fph-shortcuts">'+button('orders','Поруџбине')+button('delivery','Испорука')+button('report','Извештај')+button('history','Историја')+'</div></details></section>';
   }else{
    const g=groups[level.group],affected=g[6]||[],orders=new Map();
    affected.forEach(x=>{const id=String(x.porudzbina_id||'без-броја');if(!orders.has(id))orders.set(id,[]);orders.get(id).push(x)});
    const back='<button type="button" class="nd-fph-mobile-back" data-fph-back>← Назад</button>';
    if(level.order===null){
     content='<section class="nd-fph-mobile-level">'+back+'<header class="nd-fph-mobile-level-head"><small>ГРУПА ПРОБЛЕМА</small><h2>'+g[1]+'</h2><p>'+g[2]+' записа · '+g[3]+'</p></header><div class="nd-fph-mobile-records">'+(orders.size?[...orders].map(([id,rows])=>'<button type="button" class="nd-fph-mobile-order" data-fph-order="'+esc(id)+'"><span><strong>Поруџбина #'+esc(id)+'</strong><small>'+rows.length+' ставки за преглед</small></span><b>›</b></button>').join(''):'<div class="nd-fph-mobile-empty">Нема записа у овој групи.</div>')+'</div></section>';
    }else{
     const rows=orders.get(level.order)||[];
     content='<section class="nd-fph-mobile-level">'+back+'<header class="nd-fph-mobile-level-head"><small>'+g[1]+'</small><h2>Поруџбина #'+esc(level.order)+'</h2><p>'+rows.length+' ставки</p></header><div class="nd-fph-mobile-items">'+rows.map(x=>'<article class="nd-fph-mobile-item"><div><strong>Ставка #'+esc(x.id)+'</strong><small>'+esc(x.proizvod||x.product?.name||'Назив производа није доступан')+' · '+esc(x.variant_name||x.v?.name||x.v?.size_label||'Варијанта није изабрана')+' · '+esc(x.packages??'—')+' пак.</small></div>'+button(g[4],g[5],false,x.product_id,x.variant_id,x.id)+'</article>').join('')+'</div></section>';
    }
   }
   root.innerHTML='<section class="nd-farm-processing-hub nd-fph-diagnostics">'+content+'<p class="nd-fph-footnote">Дијагностика не мења податке. Исправка се врши у постојећем модулу.</p></section>';
   bind();
   root.querySelectorAll('[data-fph-group]').forEach(b=>b.addEventListener('click',()=>{level.group=Number(b.dataset.fphGroup);level.order=null;draw()}));
   root.querySelector('[data-fph-back]')?.addEventListener('click',()=>{if(level.order!==null)level.order=null;else level.group=null;draw()});
   root.querySelectorAll('[data-fph-order]').forEach(b=>b.addEventListener('click',()=>{level.order=b.dataset.fphOrder;draw()}));
  };
  draw();
 }
 async function refresh(){root.innerHTML='<div class="nd-loading">Проверавам базу активне туре…</div>';try{render(await analyze())}catch(error){root.innerHTML='<section class="nd-proc-error"><strong>Дијагностика није учитана</strong><p>'+esc(error.message||error)+'</p><button type="button" data-fph-refresh>Покушај поново</button></section>';root.querySelector('[data-fph-refresh]')?.addEventListener('click',refresh)}}
 await refresh();
 return {destroy(){disposed=true;root.replaceChildren()},refresh};
}