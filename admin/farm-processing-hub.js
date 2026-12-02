/* NARUVI OS — Централна међустраница активне туре · v1.0.0 */
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export async function mountFarmProcessingHub({root,core,tourId,onExit,onOpenTrebuovanje,onOpenConfirmation,onOpenViber,onOpenOrders,onOpenPickup,onOpenDelivery,onOpenReport,onOpenHistory}){
 if(!root||!core?.client||!tourId)throw Error('Недостаје ADMIN контекст или ID туре.');
 const result=await core.client.from('ture').select('id,naziv,datum,status').eq('id',tourId).maybeSingle();
 if(result.error)throw result.error;
 if(!result.data||result.data.status!=='processing')throw Error('Оперативни центар је доступан само за туру у статусу „У обради“.');
 const cards=[
 ['trebuovanje','01','Наручено и требовање','Преглед наручених производа и расподела количина газдинствима',onOpenTrebuovanje],
 ['confirmation','02','Чека потврду','Провери шта су газдинства потврдила или одбила',onOpenConfirmation],
 ['viber','03','Евиденција Viber слања','Праћење слања требовања и порука газдинствима',onOpenViber],
 ['pickup','04','Преузимање робе','Евиденција преузете робе и припрема за даљи ток',onOpenPickup],
 ['delivery','05','Достава купцима','Оперативни преглед и предаја наручене робе купцима',onOpenDelivery],
 ['orders','06','Поруџбине','Преглед поруџбина и ставки активне туре',onOpenOrders],
 ['report','07','Извештај','Финансијски и оперативни преглед туре',onOpenReport],
 ['history','08','Историја набавке','Преглед претходних корака и евиденције набавке',onOpenHistory]
 ];
 root.innerHTML='<section class="nd-farm-processing-hub"><header class="nd-fph-head"><div><small>ЦЕНТРАЛНИ ОПЕРАТИВНИ ПАНЕЛ · ТУРА #'+esc(tourId)+'</small><h1>'+esc(result.data.naziv||'Активна тура')+'</h1><p>'+esc(result.data.datum||'Датум није наведен')+' · У ОБРАДИ</p></div><button type="button" data-fph-exit>← Све туре</button></header><div class="nd-fph-intro"><strong>Шта желиш да обрадиш?</strong><span>Изабери оперативни модул. Сви модули раде над истом активном туром.</span></div><div class="nd-fph-grid">'+cards.map(([key,num,title,desc])=>'<button type="button" class="nd-fph-card" data-fph-open="'+key+'"><span class="nd-fph-number">'+num+'</span><span class="nd-fph-card-copy"><strong>'+title+'</strong><small>'+desc+'</small></span><span class="nd-fph-arrow" aria-hidden="true">→</span></button>').join('')+'</div></section>';
 root.querySelector('[data-fph-exit]')?.addEventListener('click',()=>onExit?.());
 const actions={trebuovanje:onOpenTrebuovanje,confirmation:onOpenConfirmation,viber:onOpenViber,pickup:onOpenPickup,delivery:onOpenDelivery,orders:onOpenOrders,report:onOpenReport,history:onOpenHistory};
 root.querySelectorAll('[data-fph-open]').forEach(button=>button.addEventListener('click',()=>actions[button.dataset.fphOpen]?.()));
 return {destroy(){root.replaceChildren()},refresh(){}};
}