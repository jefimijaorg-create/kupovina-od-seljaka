/* NARUČI DOMAĆE · Delivery stops view · v1.0.0 */
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = value => Number(value||0).toLocaleString('sr-RS',{maximumFractionDigits:2});
export function sortStopsBySchedule(stops=[]){
  return [...stops].sort((a,b)=>{
    const time = v => { const m=String(v||'').match(/^(\d{1,2}):(\d{2})/); return m?Number(m[1])*60+Number(m[2]):Number.MAX_SAFE_INTEGER; };
    return time(a.schedule)-time(b.schedule) || String(a.name||'').localeCompare(String(b.name||''),'sr');
  });
}
export function renderDeliveryStops(stops=[],onSelectStop=()=>{}){
  const ordered=sortStopsBySchedule(stops);
  return '<section class="nd-delivery-stops" aria-label="Пунктови испоруке">'+ordered.map(stop=>
    '<button type="button" class="nd-delivery-stop-card" data-delivery-stop="'+esc(stop.id)+'">'+
    '<span class="nd-delivery-stop-time">'+esc(stop.schedule||'—')+'</span>'+
    '<span class="nd-delivery-stop-main"><strong>'+esc(stop.name||('Пункт #'+stop.id))+'</strong><small>'+Number(stop.customerCount||0)+' купаца · '+Number(stop.orderCount||0)+' поруџбина</small></span>'+
    '<span class="nd-delivery-stop-progress">'+Number(stop.completed||0)+'/'+Number(stop.orderCount||0)+' предато</span>'+
    '<strong class="nd-delivery-stop-charge">'+esc(fmt(stop.checkedAmount))+' дин.</strong><span aria-hidden="true">›</span></button>').join('')+
    (ordered.length?'':'<p class="nd-ops-empty">Нема активних пунктова за ову туру.</p>')+'</section>';
}
