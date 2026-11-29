/* NARUČI DOMAĆЕ · Delivery handover card · v1.1.1 */
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function renderDeliveryCustomerCard({html='',buyer='',orderId='',phone='',point='',charge='0 дин.',viber='',readyHtml='',notReadyHtml='',paymentHtml='',footerHtml=''}={}){
 if(typeof html==='string'&&html.trim())return html.replace('class="nd-ops-delivery-order-card"','class="nd-ops-delivery-order-card nd-delivery-handover-card" aria-label="Предаја купцу"');
 return '<article class="nd-delivery-customer-handover nd-delivery-handover-card" data-delivery-handover-card="'+esc(orderId)+'"><header class="nd-ops-delivery-order-head"><div class="nd-delivery-handover-buyer"><strong>'+esc(buyer)+'</strong><small>#'+esc(orderId)+' · '+esc(point)+'</small></div><div class="nd-delivery-handover-actions">'+(phone?'<a href="tel:'+esc(phone)+'">Позови</a>':'')+viber+'</div><strong>'+esc(charge)+'</strong></header><section><h3>Шта се доставља сада</h3>'+readyHtml+'</section><section><h3>Шта се не доставља сада</h3>'+notReadyHtml+'</section>'+paymentHtml+footerHtml+'</article>';
}
