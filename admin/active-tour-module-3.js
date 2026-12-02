/* NARUVI OS — САМОСТАЛНИ МОДУЛ 3 · ПУНКТ / САТНИЦА / СПИСАК ДОСТАВЕ · v1.0.1
   Користи постојеће тura_punktovi, поруџбине и ставке; нема нове евиденције.
*/
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const val=v=>String(v??'').trim(),num=v=>Number.isFinite(Number(v))?Number(v):0;
export async function mountActiveTourModule3({root,core,tourId,onBack}){
 if(!root||!core?.client||!tourId)throw Error('Недостаје ADMIN контекст активне туре.');
 const db=core.client,tid=String(tourId),t=await db.from('ture').select('id,naziv,datum,status').eq('id',tid).maybeSingle();
 if(t.error)throw t.error;if(!t.data||t.data.status!=='processing')throw Error('Списак доставе ради само у активној тури „У обради“.');
 let disposed=false,screen='points',chosen=null,points=[],orders=[],customers=new Map(),tourPoints=new Map();
 const rows=(r,label)=>{if(r.error)throw Error(label+': '+r.error.message);return r.data||[]};
 async function load(){
  const [tp,ps,ls]=await Promise.all([db.from('tura_punktovi').select('tura_id,punkt_id,redosled,aktivan,vreme').eq('tura_id',tid).eq('aktivan',true),db.from('punktovi').select('id,name,city,address,sort_order,vreme,aktivan').order('sort_order'),db.from('stavke_porudzbine').select('id,porudzbina_id,proizvod,broj_pakovanja,velicina_pakovanja,variant_name,kolicina,jedinica,package_count,package_size,package_unit,total_quantity,quantity_unit').eq('tura_id',tid)]);
  const route=rows(tp,'Пунктови туре'),pall=rows(ps,'Пунктови'),lines=rows(ls,'Ставке');const ids=[...new Set(lines.map(x=>x.porudzbina_id).filter(Boolean).map(String))];
  const os=ids.length?rows(await db.from('porudzbine').select('id,kupac_id,status,telefon,adresa_dostave,napomena,punkt_id,dostavljac,dostava_obradjena').in('id',ids),'Поруџбине'):[];
  const cids=[...new Set(os.map(x=>x.kupac_id).filter(Boolean).map(String))],cs=cids.length?rows(await db.from('kupci').select('id,ime_prezime,telefon,lokacija,napomena').in('id',cids),'Купци'):[];
  customers=new Map(cs.map(x=>[String(x.id),x]));tourPoints=new Map(route.map(x=>[String(x.punkt_id),x]));
  const idsPoint=new Set(route.map(x=>String(x.punkt_id)));os.forEach(o=>{if(o.punkt_id!=null)idsPoint.add(String(o.punkt_id))});
  points=[...idsPoint].map(id=>pall.find(p=>String(p.id)===id)).filter(Boolean).map(p=>({...p,route:tourPoints.get(String(p.id))||null})).sort((a,b)=>num(a.route?.redosled??a.sort_order)-num(b.route?.redosled??b.sort_order)||val(a.name).localeCompare(val(b.name),'sr'));
  orders=os.map(o=>({...o,customer:customers.get(String(o.kupac_id))||null,items:lines.filter(x=>String(x.porudzbina_id)===String(o.id))}));
 }
 const pName=p=>val(p.name)||'Пункт #'+p.id,pointOrders=id=>orders.filter(o=>String(o.punkt_id)===String(id)).sort((a,b)=>val(a.customer?.ime_prezime).localeCompare(val(b.customer?.ime_prezime),'sr'));
 const item=x=>'<li><strong>'+esc(x.proizvod||'Производ')+'</strong><small>'+esc(x.variant_name||x.velicina_pakovanja||'')+(x.package_count||x.broj_pakovanja?' · '+esc(x.package_count??x.broj_pakovanja)+' пак.':'')+(x.package_size?' · '+esc(x.package_size)+' '+esc(x.package_unit||x.jedinica):'')+(x.total_quantity||x.kolicina?' · '+esc(x.total_quantity??x.kolicina)+' '+esc(x.quantity_unit||x.jedinica):'')+'</small></li>';
 const customer=(o,i)=>{const c=o.customer||{},name=val(c.ime_prezime)||'Купац #'+o.kupac_id,phone=val(o.telefon)||val(c.telefon),address=val(o.adresa_dostave)||val(c.lokacija)||'Адреса није уписана';return '<article class="nd-delivery3-customer"><header><b>'+String(i+1).padStart(2,'0')+'</b><div><strong>'+esc(name)+'</strong><small>'+esc(phone)+'</small></div></header><p>'+esc(address)+'</p>'+(val(o.napomena)||val(c.napomena)?'<p class="nd-delivery3-note">'+esc(val(o.napomena)||val(c.napomena))+'</p>':'')+'<ul>'+o.items.map(item).join('')+'</ul></article>'};
 function back(){screen='points';chosen=null;draw()}
 function draw(){
  if(disposed)return;
  if(screen==='points'){
   root.innerHTML='<section class="nd-delivery3"><header class="nd-delivery3-head"><button data-d3-exit>← Оперативни центар</button><div><small>АКТИВНА ТУРА #'+esc(tid)+'</small><h1>СПИСАК ДОСТАВЕ</h1><p>Изабери пункт — сатница се задаје за пункт у овој тури.</p></div><button data-d3-refresh>↻</button></header><div class="nd-delivery3-summary"><strong>'+points.length+'</strong><span>пунктова</span><strong>'+orders.length+'</strong><span>поруџбина</span></div><div class="nd-delivery3-points">'+(points.map(p=>{const count=pointOrders(p.id).length,time=val(p.route?.vreme)||val(p.vreme)||'Сатница није постављена';return '<button class="nd-delivery3-point" data-d3-point="'+esc(p.id)+'"><span><strong>'+esc(pName(p))+'</strong><b>'+count+'</b></span><small>'+esc([p.city,p.address].filter(Boolean).join(' · '))+'</small><em>'+esc(time)+'　›</em></button>'}).join('')||'<p>Нема пунктова са поруџбинама у овој тури.</p>')+'</div><button class="nd-delivery3-orphan" data-d3-orphan>Купци без пункта · '+orders.filter(o=>o.punkt_id==null).length+' ›</button></section>';
   root.querySelector('[data-d3-exit]').onclick=()=>onBack?.();root.querySelector('[data-d3-refresh]').onclick=refresh;root.querySelectorAll('[data-d3-point]').forEach(b=>b.onclick=()=>{chosen=points.find(p=>String(p.id)===b.dataset.d3Point);screen='point';draw()});root.querySelector('[data-d3-orphan]').onclick=()=>{chosen=null;screen='orphan';draw()};return;
  }
  const list=screen==='orphan'?orders.filter(o=>o.punkt_id==null):pointOrders(chosen.id),title=screen==='orphan'?'БЕЗ ПУНКТА':pName(chosen);
  root.innerHTML='<section class="nd-delivery3"><header class="nd-delivery3-head"><button data-d3-back>← Назад</button><div><small>'+ (screen==='orphan'?'НЕРАСПОРЕЂЕНИ КУПЦИ':'ПУНКТ · '+esc(chosen.id))+'</small><h1>'+esc(title)+'</h1><p>'+list.length+' купаца</p></div></header>'+(screen==='point'?'<div class="nd-delivery3-time"><label for="d3-time">САТНИЦА ПУНКТА</label><input id="d3-time" type="time" value="'+esc(val(chosen.route?.vreme)||val(chosen.vreme))+'"><button data-d3-save>Сачувај сатницу</button><small>Чува се само за овај пункт и ову туру.</small></div>':'')+'<div class="nd-delivery3-customer-list">'+list.map(customer).join('')+'</div><button class="nd-delivery3-print" data-d3-print>Избаци списак · Штампа / PDF</button></section>';
  root.querySelector('[data-d3-back]').onclick=back;root.querySelector('[data-d3-print]').onclick=()=>window.print();root.querySelector('[data-d3-save]')?.addEventListener('click',saveTime);
 }
 async function saveTime(){
  const time=root.querySelector('#d3-time')?.value||null,p=chosen,route=p.route;let r;
  if(route)r=await db.from('tura_punktovi').update({vreme:time}).eq('tura_id',tid).eq('punkt_id',p.id);
  else r=await db.from('tura_punktovi').insert({tura_id:tid,punkt_id:p.id,redosled:points.length+1,aktivan:true,vreme:time});
  if(r.error){alert('Сатница није сачувана: '+r.error.message);return}
  p.route={...(route||{}),tura_id:tid,punkt_id:p.id,redosled:route?.redosled??points.length+1,aktivan:true,vreme:time};draw();
 }
 async function refresh(){root.innerHTML='<div class="nd-loading">Учитавам пунктове и купце активне туре…</div>';try{await load();if(chosen)chosen=points.find(p=>String(p.id)===String(chosen.id))||chosen;draw()}catch(e){root.innerHTML='<section class="nd-proc-error"><strong>Списак доставе није учитан</strong><p>'+esc(e.message||e)+'</p><button data-d3-refresh>Покушај поново</button></section>';root.querySelector('[data-d3-refresh]').onclick=refresh}}
 await refresh();return {destroy(){disposed=true;root.replaceChildren()},refresh};
}
