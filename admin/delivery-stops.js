/* NARUČI DOMAĆЕ · Delivery stops · v1.0.2 */
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=value=>Number(value||0).toLocaleString('sr-RS',{maximumFractionDigits:2});
const cleanSchedule=value=>String(value||'').replace(/^(?:Време:\\s*)+/i,'').trim();\nexport function sortStopsBySchedule(stops=[]){const minutes=v=>{const m=cleanSchedule(v).match(/^(\\d{1,2}):(\\d{2})/);return m?Number(m[1])*60+Number(m[2]):Number.MAX_SAFE_INTEGER};return [...stops].sort((a,b)=>minutes(a.schedule)-minutes(b.schedule)||String(a.name||'').localeCompare(String(b.name||''),'sr'))}
/* Version: 1.0.4 */
export function renderDeliveryStops(stops=[],onSelectStop=()=>{}){
 const ordered=sortStopsBySchedule(stops);
 return '<section class="nd-delivery-stops" aria-label="Пунктови испоруке">'+ordered.map(stop=>'<button type="button" class="nd-delivery-stop-card" data-delivery-stop="'+esc(stop.id)+'"><span class="nd-delivery-stop-time">Време: '+esc(cleanSchedule(stop.schedule)||'—')+'</span><span class="nd-delivery-stop-main"><strong>'+esc(stop.name||('Пункт #'+stop.id))+'</strong><span class="nd-delivery-stop-meta"><span class="nd-delivery-stop-count">'+fmt(stop.customerCount)+' купаца</span><span class="nd-delivery-stop-count">'+fmt(stop.orderCount)+' поруџбина</span></span><span class="nd-delivery-stop-progress"><strong>'+fmt(stop.completed)+' / '+fmt(stop.orderCount)+'</strong><small>предато</small></span><span class="nd-delivery-stop-charge">'+fmt(stop.checkedAmount)+' <small>дин.</small></span></button>').join('')+(ordered.length?'':'<p class="nd-ops-empty">Нема активних пунктова за ову туру.</p>')+'</section>';
}
