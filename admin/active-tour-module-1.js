/* NARUVI OS — МОДУЛ 1 · СЛАЊЕ ГАЗДИНСТВУ И ПОТВРДА · v1.2.0
   Самосталан мобилни ток. Користи постојеће модуле и евиденције без дуплирања уписа.
*/
import { mountFarmTrebuovanjeScreen } from './farm-trebuovanje-screen.js?v=1.2.1';
import { mountViberSendingModule } from './viber-sending-module.js';
import { mountFarmConfirmationScreen } from './farm-confirmation-screen.js';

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
  {id:'request',title:'Слање газдинству',desc:'На једном месту припреми требовање, сачувај га и пошаљи газдинству преко Viber-а.'},
  {id:'confirm',title:'Потврда газдинства',desc:'Погледај шта је газдинство потврдило или одбило.'}
 ];
 function renderHome(){
  if(disposed)return;active='home';const token=++requestToken;closeChild();
  root.innerHTML='<section class="nd-atm1"><header class="nd-atm1-home-head"><div><small>МОДУЛ 1 · АКТИВНА ТУРА</small><h1>Слање газдинству и потврда</h1><p>Изабери један од два корака.</p></div><button type="button" data-atm1-exit>← Оператива</button></header><div class="nd-atm1-step-list">'+homeCards.map((card,i)=>'<button type="button" class="nd-atm1-step" data-atm1-step="'+card.id+'"><span class="nd-atm1-step-number">'+(i+1)+'</span><span class="nd-atm1-step-copy"><b>'+esc(card.title)+'</b><small>'+esc(card.desc)+'</small></span><span class="nd-atm1-step-arrow" aria-hidden="true">›</span></button>').join('')+'</div></section>';
  root.querySelector('[data-atm1-exit]')?.addEventListener('click',()=>onBack?.());
  root.querySelectorAll('[data-atm1-step]').forEach(button=>button.addEventListener('click',()=>openStep(button.dataset.atm1Step,token)));
 }
 async function openStep(step,homeToken){
  if(disposed||homeToken!==requestToken)return;active=step;closeChild();
  const card=homeCards.find(x=>x.id===step)||(step==='viber'?{id:'viber',title:'Viber слање',desc:'Евиденција слања требовања у оквиру слања газдинству.'}:null);if(!card)return;
  const token=++requestToken;
  root.innerHTML='<section class="nd-atm1 nd-atm1-workspace"><header class="nd-atm1-stage-head"><button type="button" data-atm1-home>← Назад</button><div><small>МОДУЛ 1 · КОРАК '+(step==='viber'?1:homeCards.findIndex(x=>x.id===step)+1)+'</small><h1>'+esc(card.title)+'</h1><p>'+esc(card.desc)+'</p></div></header><div class="nd-atm1-stage-content" data-atm1-content><p class="nd-atm1-loading">Отварам корак…</p></div></section>';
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
