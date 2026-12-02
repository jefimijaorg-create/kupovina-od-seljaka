/* NARUVI OS — МОДУЛ 1 · СЛАЊЕ ГАЗДИНСТВУ · v1.2.1
   Два јасна корака: за слање и чека потврду да је Viber послат.
   Користи постојеће евиденције; не дуплира пословне уписе.
*/
import { mountFarmTrebuovanjeScreen } from './farm-trebuovanje-screen.js?v=1.2.3';
import { mountViberSendingModule } from './viber-sending-module.js?v=1.0.3';
import { mountFarmConfirmationScreen } from './farm-confirmation-screen.js?v=1.1.3';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export async function mountActiveTourModule1({root,core,tourId,onBack}){
 if(!root||!core?.client||!tourId)throw Error('Недостаје ADMIN контекст активне туре.');
 const db=core.client,selected=String(tourId);
 const check=await db.from('ture').select('id,status').eq('id',selected).maybeSingle();
 if(check.error)throw check.error;
 if(!check.data||check.data.status!=='processing')throw Error('Модул ради само са активном туром у статусу „У обради“.');
 let disposed=false,child=null,active='home',requestToken=0;
 const closeChild=()=>{if(child){try{child.destroy?.()}catch(error){console.warn('[NARUVI модул 1] затварање корака:',error)}child=null}};
 const homeCards=[
  {id:'request',title:'За слање',desc:'Наручени производи и требовање газдинству. Слање се обавља у истом кораку.'},
  {id:'viber',title:'Чека потврду да је Viber послат',desc:'Само газдинства којима треба потврдити да је порука послата.'}
 ];
 async function renderHome(){
  if(disposed)return;active='home';const token=++requestToken;closeChild();
  let waitingCount=0,loadError='';
  try{
   const result=await db.from('tura_nabavka_dodele').select('gazdinstvo_id,broj_pakovanja,naruceno_pakovanja,naruceno,viber_status,viber_poslato_at').eq('tura_id',selected);
   if(result.error)throw result.error;
   waitingCount=(result.data||[]).filter(row=>{
    const amount=Math.max(0,Number(row.naruceno_pakovanja)||0)||Math.max(0,Number(row.broj_pakovanja)||0);
    const sent=Boolean(row.viber_poslato_at)||(row.naruceno===true&&row.viber_status==='sent');
    return amount>0&&row.gazdinstvo_id!=null&&!sent;
   }).length;
  }catch(error){loadError=error?.message||String(error)}
  if(disposed||token!==requestToken)return;
  const cards=[
   {id:'request',title:'За слање',desc:'Наручени производи и требовање газдинству. Слање се обавља у истом кораку.'}
  ];
  if(waitingCount>0)cards.push({id:'viber',title:'Чека Viber',desc:'Потврди стварно послате Viber поруке.',count:waitingCount});
  root.innerHTML='<section class="nd-atm1"><header class="nd-atm1-home-head"><div><small>МОДУЛ 1 · АКТИВНА ТУРА</small><h1>Слање газдинству</h1><p>Изабери шта сада радиш.</p></div><button type="button" data-atm1-exit>← Оператива</button></header><div class="nd-atm1-step-list">'+cards.map((card,i)=>'<button type="button" class="nd-atm1-step '+(card.id==='viber'?'nd-atm1-step-viber':'')+'" data-atm1-step="'+card.id+'"><span class="nd-atm1-step-number">'+(card.id==='viber'?'●':i+1)+'</span><span class="nd-atm1-step-copy"><b>'+esc(card.title)+'</b><small>'+esc(card.desc)+'</small></span>'+(card.count?'<span class="nd-atm1-viber-count">'+card.count+'</span>':'')+'<span class="nd-atm1-step-arrow" aria-hidden="true">›</span></button>').join('')+'</div>'+(loadError?'<p class="nd-atm1-error">Не могу да проверим Viber чекање: '+esc(loadError)+'</p>':'')+'</section>';
  root.querySelector('[data-atm1-exit]')?.addEventListener('click',()=>onBack?.());
  root.querySelectorAll('[data-atm1-step]').forEach(button=>button.addEventListener('click',()=>openStep(button.dataset.atm1Step,token)));
 }
 async function openStep(step,homeToken){
  if(disposed||homeToken!==requestToken)return;active=step;closeChild();
  const card=homeCards.find(x=>x.id===step)||(step==='confirm'?{id:'confirm',title:'Потврда газдинства',desc:'Одвојена евиденција одговора газдинства.'}:null);if(!card)return;
  const token=++requestToken;
  root.innerHTML='<section class="nd-atm1 nd-atm1-workspace"><header class="nd-atm1-stage-head"><button type="button" data-atm1-home>← Назад</button><div><small>МОДУЛ 1 · КОРАК '+(step==='viber'?2:1)+'</small><h1>'+esc(card.title)+'</h1><p>'+esc(card.desc)+'</p></div></header><div class="nd-atm1-stage-content" data-atm1-content><p class="nd-atm1-loading">Отварам корак…</p></div></section>';
  root.querySelector('[data-atm1-home]')?.addEventListener('click',renderHome);
  const content=root.querySelector('[data-atm1-content]');
  try{
   if(step==='request'){
    child=await mountFarmTrebuovanjeScreen({root:content,core,tourId:selected,onBack:renderHome,onOpenViberEvidence:()=>openStep('viber',token),onOpenConfirmation:()=>openStep('confirm',token)});
   }else if(step==='viber'){
    child=await mountViberSendingModule({root:content,core,tourId:selected,onBack:renderHome});
   }else if(step==='confirm'){
    child=await mountFarmConfirmationScreen({root:content,core,tourId:selected,onBack:renderHome});
   }
   if(disposed||token!==requestToken){child?.destroy?.();child=null}
  }catch(error){
   if(token!==requestToken||disposed)return;
   content.innerHTML='<section class="nd-atm1-error"><b>Корак није отворен</b><p>'+esc(error.message||String(error))+'</p><button type="button" data-atm1-retry>Покушај поново</button></section>';
   content.querySelector('[data-atm1-retry]')?.addEventListener('click',()=>openStep(step,token));
  }
 }
 renderHome();
 return {destroy(){disposed=true;requestToken++;closeChild();root.replaceChildren()},refresh(){if(active==='home')return;return child?.refresh?.()}};
}
