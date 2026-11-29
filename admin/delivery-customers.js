/* NARUČI DOMAĆE · Delivery customers view · v1.0.0 */
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function renderDeliveryCustomers({stopName='',schedule='',customers=[],onSelectCustomer=()=>{}}={}){
 return '<section class="nd-delivery-customers"><header class="nd-delivery-customers-head"><button type="button" data-delivery-customers-back>← Пунктови</button><div><strong>'+esc(stopName)+'</strong><small>'+esc(schedule||'Сатница није наведена')+'</small></div></header>'+
 customers.map(c=>'<article class="nd-delivery-customer-card"><button type="button" class="nd-delivery-customer-open" data-delivery-customer="'+esc(c.orderId)+'"><span class="nd-delivery-customer-copy"><strong>'+esc(c.name)+'</strong><small>#'+esc(c.orderId)+' · '+Number(c.activeItems||0)+' активних ставки</small><small>'+esc(c.status||'Чека предају')+'</small></span><strong class="nd-delivery-customer-charge">'+esc(c.chargeText||'0 дин.')+'</strong></button><div class="nd-delivery-customer-actions">'+(c.phone?'<a href="tel:'+esc(c.phone)+'" data-delivery-call>Позови</a>':'')+(c.viber?'<button type="button" data-delivery-customer-viber="'+esc(c.orderId)+'">Viber</button>':'')+'</div></article>').join('')+
 (customers.length?'':'<p class="nd-ops-empty">На овом пункту нема активних купаца.</p>')+'</section>';
}
