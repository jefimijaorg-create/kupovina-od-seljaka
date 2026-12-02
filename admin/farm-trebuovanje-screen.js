/* NARUVI OS — Самостални оперативни модул „НАРУЧЕНО И ТРЕБОВАЊЕ“ · Version 1.0.0
   Користи постојећи модул набавке као јединствени доменски механизам.
   Не дуплира читање/упис расподеле нити креира нову евиденцију.
*/
import { mountProcurementProductsModule } from './procurement-products-module.js';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export async function mountFarmTrebuovanjeScreen({root,core,tourId,onBack,onOpenViberEvidence,onOpenConfirmation}){
 if(!root||!core?.client||!tourId)throw Error('Недостаје ADMIN база или ID активне туре.');
 const db=core.client;
 const check=await db.from('ture').select('id,naziv,status').eq('id',tourId).maybeSingle();
 if(check.error)throw check.error;
 if(!check.data||check.data.status!=='processing')throw Error('„Наручено и требовање“ ради само у активној тури у статусу „У обради“.');
 root.innerHTML='<section class="nd-proc-live"><header class="ndp-module-heading"><div><small>АКТИВНА ТУРА · '+esc(check.data.naziv||('#'+tourId))+'</small><h1>НАРУЧЕНО И ТРЕБОВАЊЕ</h1><p>Преглед наручених количина и припрема расподеле газдинствима.</p></div><button type="button" data-trebuovanje-back>← Оператива</button></header><div data-trebuovanje-engine><div class="ndp-empty">Учитавам наручене ставке и требовање…</div></div></section>';
 const back=root.querySelector('[data-trebuovanje-back]');
 back?.addEventListener('click',()=>onBack?.(),{once:true});
 const engineRoot=root.querySelector('[data-trebuovanje-engine]');
 const mount=await mountProcurementProductsModule({root:engineRoot,core,tourId,initialStage:'request',onBack,onOpenViberEvidence,onOpenConfirmation});
 return {destroy(){mount?.destroy?.();root.replaceChildren()},refresh(){return mount?.refresh?.()}};
}
