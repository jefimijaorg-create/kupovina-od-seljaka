/* NARUVI OS — МОДУЛ 1: ТРЕБОВАЊЕ, VIBER И ПОТВРДА ГАЗДИНСТВА · v1.0.0 */
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const qty=row=>Math.max(0,Number(row.naruceno_pakovanja)||Number(row.broj_pakovanja)||0);
const sent=row=>Boolean(row.viber_poslato_at)||(row.naruceno===true&&row.viber_status==='sent');
const confirmed=row=>Math.max(0,Number(row.potvrdjeno_pakovanja)||0);
const rejected=row=>Math.max(0,Number(row.odbijeno_pakovanja)||0);
const fmt=value=>Number(value||0).toLocaleString('sr-RS',{maximumFractionDigits:2});
export async function mountActiveTourModule1({root,core,tourId,onBack,onPrepare,onViber,onConfirm}){
 if(!root||!core?.client||!tourId)throw Error('Недостаје ADMIN контекст или ID активне туре.');
 const db=core.client,events=new AbortController();let disposed=false;
 const load=async()=>{
  const tr=await db.from('ture').select('id,naziv,status').eq('id',tourId).maybeSingle();
  if(tr.error)throw tr.error;if(!tr.data||tr.data.status!=='processing')throw Error('Модул је доступан само за активну туру у обради.');
  const r=await db.from('tura_nabavka_dodele').select('id,gazdinstvo_id,product_id,variant_id,broj_pakovanja,naruceno,naruceno_pakovanja,potvrdjeno_pakovanja,odbijeno_pakovanja,viber_status,viber_poslato_at').eq('tura_id',tourId);
  if(r.error)throw r.error;
  const rows=r.data||[],valid=rows.filter(x=>x.gazdinstvo_id!=null&&qty(x)>0),unsent=valid.filter(x=>!sent(x)),sentRows=valid.filter(sent),waiting=sentRows.filter(x=>confirmed(x)+rejected(x)<qty(x)),confirmedRows=sentRows.filter(x=>confirmed(x)>0);
  return {tour:tr.data,unsent,sentRows,waiting,confirmedRows,farms:new Set(valid.map(x=>String(x.gazdinstvo_id))).size};
 };
 const render=data=>{
  if(disposed)return;
  root.innerHTML='<section class="nd-atm1"><header class="nd-atm1-head"><button type="button" data-atm1-back>← Назад</button><div><small>АКТИВНА ТУРА · МОДУЛ 1</small><h1>Требовање, Viber и потврда газдинства</h1><p>Од припреме требовања до одговора газдинства.</p></div><button type="button" data-atm1-refresh>Освежи</button></header><div class="nd-atm1-summary"><span><strong>'+data.farms+'</strong> газдинстава у требовању</span><span><strong>'+data.unsent.length+'</strong> требовања чека слање</span><span><strong>'+data.waiting.length+'</strong> чека одговор</span></div><div class="nd-atm1-steps"><button type="button" data-atm1-action="prepare"><span class="nd-atm1-stepnum">1</span><span><b>Припреми требовање</b><small>Изабери газдинство, паковања и количине</small></span><strong>'+data.unsent.length+'</strong><i>›</i></button><button type="button" data-atm1-action="viber"><span class="nd-atm1-stepnum">2</span><span><b>Viber — слање и потврда слања</b><small>Поруке које чекају слање и евиденција послатих</small></span><strong>'+data.unsent.length+' / '+data.sentRows.length+'</strong><i>›</i></button><button type="button" data-atm1-action="confirm"><span class="nd-atm1-stepnum">3</span><span><b>Одговор газдинства</b><small>Потврђена, одбијена и роба која чека одговор</small></span><strong>'+data.waiting.length+' / '+data.confirmedRows.length+'</strong><i>›</i></button></div><p class="nd-atm1-note">Количине и евиденција остају у постојећој бази активне туре. Овај екран је улаз у рад, не нова евиденција.</p></section>';
  root.querySelector('[data-atm1-back]')?.addEventListener('click',()=>onBack?.(),{signal:events.signal});
  root.querySelector('[data-atm1-refresh]')?.addEventListener('click',async e=>{e.currentTarget.disabled=true;try{render(await load())}catch(err){showError(err)}},{signal:events.signal});
  root.querySelectorAll('[data-atm1-action]').forEach(b=>b.addEventListener('click',()=>{const actions={prepare:onPrepare,viber:onViber,confirm:onConfirm};actions[b.dataset.atm1Action]?.()},{signal:events.signal}));
 };
 const showError=error=>{root.innerHTML='<section class="nd-atm1"><button type="button" data-atm1-back>← Назад</button><h1>Модул није учитан</h1><p>'+esc(error.message||error)+'</p><button type="button" data-atm1-refresh>Покушај поново</button></section>';root.querySelector('[data-atm1-back]')?.addEventListener('click',()=>onBack?.(),{signal:events.signal});root.querySelector('[data-atm1-refresh]')?.addEventListener('click',async()=>{try{render(await load())}catch(e){showError(e)}},{signal:events.signal})};
 try{render(await load())}catch(error){showError(error)}
 return {destroy(){disposed=true;events.abort();root.replaceChildren()},async refresh(){render(await load())}};
}
