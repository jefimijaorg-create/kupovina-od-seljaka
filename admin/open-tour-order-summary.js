/*
 * NARUVI OS — ПРЕГЛЕД НАРУЧЕНИХ КОЛИЧИНА
 * Version: 1.0.0
 * Scope: Read-only cascade for an OPEN tour.
 * Source of truth: stavke_porudzbine.tura_id + porudzbine + kupci + punktovi.
 * No database writes and no schema changes.
 */
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[char]));
const fail = (result, label) => {
  if (result.error) throw new Error(label + ': ' + result.error.message);
  return result.data || [];
};
const cancelled = value => ['otkazano','otkazana','отказано','отказана','cancelled','canceled','deleted','obrisano']
  .includes(String(value || '').trim().toLocaleLowerCase('sr'));
const number = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
const quantity = row => {
  if (number(row.total_quantity)) return Number(row.total_quantity);
  if (number(row.kolicina)) return Number(row.kolicina);
  const count = Number(row.package_count ?? row.broj_pakovanja);
  const size = Number(row.package_size ?? row.velicina_pakovanja);
  return Number.isFinite(count) && Number.isFinite(size) ? count * size : 0;
};
const unit = row => String(row.quantity_unit || row.jedinica || row.package_unit || 'ком').trim().toLowerCase();
const unitLabel = value => ({l:'л',lt:'л',liter:'л',litre:'л',kg:'кг',g:'г',kom:'ком.',komad:'ком.',pcs:'ком.'}[value] || value);
const formatNumber = value => new Intl.NumberFormat('sr-RS',{maximumFractionDigits:3}).format(value);
const formatQuantity = (value, rawUnit) => {
  const u = String(rawUnit || '').toLowerCase();
  if (u === 'kg' && value > 0 && value < 1) return formatNumber(value * 1000) + ' г';
  if (u === 'g') return formatNumber(value) + ' г';
  return formatNumber(value) + ' ' + unitLabel(u);
};
const unique = values => [...new Set(values.filter(value => value !== null && value !== undefined && value !== ''))];

export async function mountOpenTourOrderSummary({root, core, tourId, onBack}) {
  if (!root || core?.authenticated !== true || !core.client || !tourId) {
    throw new Error('Недостаје потврђена ADMIN сесија или ID туре.');
  }
  const db = core.client;
  const selectedTourId = String(tourId);
  const state = {
    tour:null, rows:[], orders:[], customers:[], points:[],
    products:[], selectedProduct:null, selectedCustomer:null, selectedOrder:null, selectedItem:null,
    level:'products', cancelledCount:0
  };
  let disposed = false, requestToken = 0;

  root.innerHTML = '<section class="nd-open-summary"><div class="nd-osm-loading">Учитавам наручене количине…</div></section>';
  const shell = root.querySelector('.nd-open-summary');

  async function load() {
    const token = ++requestToken;
    shell.innerHTML = '<div class="nd-osm-loading">Освежавам податке из отворене туре…</div>';
    const tourResult = await db.from('ture').select('id,naziv,datum,status').eq('id',selectedTourId).maybeSingle();
    if (tourResult.error) throw tourResult.error;
    if (!tourResult.data) throw new Error('Тура није пронађена или немате дозволу за читање.');
    if (tourResult.data.status !== 'open') throw new Error('Овај преглед је доступан само док је тура отворена.');
    state.tour = tourResult.data;

    const itemResult = await db.from('stavke_porudzbine')
      .select('id,porudzbina_id,product_id,variant_id,proizvod,kolicina,jedinica,total_quantity,quantity_unit,package_info,package_count,package_size,package_unit,variant_name,status,status_stavke')
      .eq('tura_id',selectedTourId)
      .order('id',{ascending:true});
    const allRows = fail(itemResult,'Ставке поруџбина');
    const orderIds = unique(allRows.map(row => row.porudzbina_id));
    const orderResult = orderIds.length
      ? await db.from('porudzbine').select('id,kupac_id,status,punkt_id,telefon,napomena,created_at').in('id',orderIds)
      : {data:[],error:null};
    state.orders = fail(orderResult,'Поруџбине');
    const orderById = new Map(state.orders.map(row => [String(row.id),row]));
    const cancelledOrders = new Set(state.orders.filter(row => cancelled(row.status)).map(row => String(row.id)));
    const candidateRows = allRows.filter(row => !cancelled(row.status) && !cancelled(row.status_stavke) && !cancelledOrders.has(String(row.porudzbina_id)));
    state.cancelledCount = allRows.length - candidateRows.length;

    const customerIds = unique(state.orders.filter(row => !cancelled(row.status)).map(row => row.kupac_id));
    const pointIds = unique(state.orders.filter(row => !cancelled(row.status)).map(row => row.punkt_id));
    const [customerResult, pointResult] = await Promise.all([
      customerIds.length ? db.from('kupci').select('id,ime_prezime,telefon').in('id',customerIds) : Promise.resolve({data:[],error:null}),
      pointIds.length ? db.from('punktovi').select('id,name').in('id',pointIds) : Promise.resolve({data:[],error:null})
    ]);
    state.customers = fail(customerResult,'Купци');
    state.points = fail(pointResult,'Пунктови');
    const customerById = new Map(state.customers.map(row => [String(row.id),row]));
    const pointById = new Map(state.points.map(row => [String(row.id),row]));
    state.rows = candidateRows.map(row => {
      const order = orderById.get(String(row.porudzbina_id)) || {};
      return {
        ...row,
        qty:quantity(row),
        qtyUnit:unit(row),
        order,
        customer:customerById.get(String(order.kupac_id)) || null,
        point:pointById.get(String(order.punkt_id)) || null
      };
    }).filter(row => row.qty > 0);

    const groups = new Map();
    state.rows.forEach(row => {
      const name = String(row.proizvod || 'Производ без назива').trim();
      const key = name.toLocaleLowerCase('sr') + '::' + row.qtyUnit;
      if (!groups.has(key)) groups.set(key,{key,name,unit:row.qtyUnit,qty:0,rows:[]});
      const group = groups.get(key);
      group.qty += row.qty;
      group.rows.push(row);
    });
    state.products = [...groups.values()].sort((a,b)=>a.name.localeCompare(b.name,'sr'));
    if (token !== requestToken || disposed) return;
    render();
  }

  const rowsForProduct = () => state.rows.filter(row =>
    String(row.proizvod || 'Производ без назива').trim().toLocaleLowerCase('sr') + '::' + row.qtyUnit === state.selectedProduct?.key);
  const buyerKey = row => row.order?.kupac_id != null ? String(row.order.kupac_id) : 'order:' + String(row.porudzbina_id);
  const buyerName = row => row.customer?.ime_prezime || ('Купац #' + (row.order?.kupac_id ?? row.porudzbina_id));
  const rowsForCustomer = () => rowsForProduct().filter(row => buyerKey(row) === state.selectedCustomer);
  const rowsForOrder = () => state.rows.filter(row => String(row.porudzbina_id) === state.selectedOrder);

  function header(title, subtitle, backAction, showRefresh=false) {
    return '<header class="nd-osm-head">' +
      '<button type="button" class="nd-osm-back" data-osm-back>← Назад</button>' +
      '<div class="nd-osm-heading"><small>ОТВОРЕНА ТУРА · #' + esc(state.tour.id) + '</small><h1>' + esc(title) + '</h1><p>' + esc(subtitle) + '</p></div>' +
      (showRefresh ? '<button type="button" class="nd-osm-refresh" data-osm-refresh aria-label="Освежи">↻</button>' : '') +
      '</header>';
  }
  function bindHeader(backAction) {
    shell.querySelector('[data-osm-back]')?.addEventListener('click',backAction);
    shell.querySelector('[data-osm-refresh]')?.addEventListener('click',async buttonEvent=>{
      const button=buttonEvent.currentTarget;button.disabled=true;
      try { await load(); } catch(error) { showError(error); }
      finally { button.disabled=false; }
    });
  }
  function showError(error) {
    shell.innerHTML = '<section class="nd-osm-error"><strong>Преглед није доступан</strong><p>' + esc(error?.message || String(error)) + '</p><button type="button" data-osm-retry>Покушај поново</button></section>';
    shell.querySelector('[data-osm-retry]')?.addEventListener('click',()=>load().catch(showError));
  }
  function renderProducts() {
    state.level='products';
    const cards = state.products.map(group =>
      '<button type="button" class="nd-osm-product" data-osm-product="' + esc(group.key) + '">' +
        '<span class="nd-osm-product-copy"><strong>' + esc(group.name) + '</strong><small>' + group.rows.length + ' ставки · ' + unique(group.rows.map(row=>row.porudzbina_id)).length + ' поруџбина</small></span>' +
        '<b class="nd-osm-quantity">' + esc(formatQuantity(group.qty,group.unit)) + '</b><span class="nd-osm-chevron">›</span></button>'
    ).join('');
    shell.innerHTML = header('Укупно наручено',state.tour.naziv || ('Тура #' + state.tour.id),onBack,true) +
      '<div class="nd-osm-content"><div class="nd-osm-summary-meta"><span>' + esc(state.tour.datum || '') + '</span><span>' + state.products.length + ' врста производа</span></div>' +
      (cards || '<div class="nd-osm-empty">У овој тури још нема наручених производа.</div>') +
      (state.cancelledCount ? '<p class="nd-osm-footnote">Искључено отказаних ставки: ' + state.cancelledCount + '.</p>' : '') +
      '</div>';
    bindHeader(onBack);
    shell.querySelectorAll('[data-osm-product]').forEach(button=>button.addEventListener('click',()=>{
      state.selectedProduct=state.products.find(group=>group.key===button.dataset.osmProduct)||null;
      if(state.selectedProduct)renderCustomers();
    }));
  }
  function renderCustomers() {
    state.level='customers';
    const groups = new Map();
    rowsForProduct().forEach(row=>{
      const key=buyerKey(row);
      if(!groups.has(key))groups.set(key,{key,name:buyerName(row),rows:[],qty:0});
      const group=groups.get(key);group.rows.push(row);group.qty+=row.qty;
    });
    const cards=[...groups.values()].sort((a,b)=>a.name.localeCompare(b.name,'sr')).map(group=>
      '<button type="button" class="nd-osm-row" data-osm-customer="' + esc(group.key) + '">' +
        '<span><strong>' + esc(group.name) + '</strong><small>' + unique(group.rows.map(row=>row.porudzbina_id)).length + ' поруџбина</small></span>' +
        '<b>' + esc(formatQuantity(group.qty,state.selectedProduct.unit)) + '</b><span class="nd-osm-chevron">›</span></button>'
    ).join('');
    shell.innerHTML=header(state.selectedProduct.name,'Купци који су наручили овај производ',renderProducts) +
      '<div class="nd-osm-content">' + (cards || '<div class="nd-osm-empty">Нема купаца за овај производ.</div>') + '</div>';
    bindHeader(renderProducts);
    shell.querySelectorAll('[data-osm-customer]').forEach(button=>button.addEventListener('click',()=>{
      state.selectedCustomer=button.dataset.osmCustomer;renderOrders();
    }));
  }
  function renderOrders() {
    state.level='orders';
    const orders = new Map();
    rowsForCustomer().forEach(row=>{
      const key=String(row.porudzbina_id);
      if(!orders.has(key))orders.set(key,{id:key,rows:[],qty:0,order:row.order,point:row.point});
      const group=orders.get(key);group.rows.push(row);group.qty+=row.qty;
    });
    const cards=[...orders.values()].sort((a,b)=>Number(b.id)-Number(a.id)).map(group=>
      '<button type="button" class="nd-osm-row nd-osm-order" data-osm-order="' + esc(group.id) + '">' +
        '<span><strong>Поруџбина #' + esc(group.id) + '</strong><small>' + esc(group.point?.name || 'Пункт није наведен') + '</small></span>' +
        '<b>' + esc(formatQuantity(group.qty,state.selectedProduct.unit)) + '</b><span class="nd-osm-chevron">›</span></button>'
    ).join('');
    shell.innerHTML=header(buyerName(rowsForCustomer()[0]||{}),'Поруџбине купца за изабрани производ',renderCustomers) +
      '<div class="nd-osm-content">' + (cards || '<div class="nd-osm-empty">Нема поруџбина за овог купца.</div>') + '</div>';
    bindHeader(renderCustomers);
    shell.querySelectorAll('[data-osm-order]').forEach(button=>button.addEventListener('click',()=>{
      state.selectedOrder=button.dataset.osmOrder;renderOrder();
    }));
  }
  function renderOrder() {
    state.level='order';
    const rows=rowsForOrder();
    const order=rows[0]?.order||{};
    const point=rows[0]?.point?.name||'Пункт није наведен';
    const cards=rows.map(row=>
      '<button type="button" class="nd-osm-row nd-osm-item" data-osm-item="' + esc(row.id) + '">' +
        '<span><strong>' + esc(row.proizvod || 'Производ') + '</strong><small>' + esc(row.package_info || row.variant_name || 'Детаљи паковања нису наведени') + '</small></span>' +
        '<b>' + esc(formatQuantity(row.qty,row.qtyUnit)) + '</b><span class="nd-osm-chevron">›</span></button>'
    ).join('');
    shell.innerHTML=header('Поруџбина #' + state.selectedOrder,point + ' · ' + buyerName(rows[0]||{}),renderOrders) +
      '<div class="nd-osm-content">' + (cards || '<div class="nd-osm-empty">Поруџбина нема активне ставке.</div>') +
      '<p class="nd-osm-footnote">Изабери ставку за њен детаљан преглед.</p></div>';
    bindHeader(renderOrders);
    shell.querySelectorAll('[data-osm-item]').forEach(button=>button.addEventListener('click',()=>{
      state.selectedItem=rows.find(row=>String(row.id)===button.dataset.osmItem)||null;
      if(state.selectedItem)renderItem();
    }));
  }
  function renderItem() {
    state.level='item';
    const row=state.selectedItem;
    const order=row.order||{};
    const details=[
      ['Купац',buyerName(row)],
      ['Пункт',row.point?.name||'Није наведен'],
      ['Количина',formatQuantity(row.qty,row.qtyUnit)],
      ['Паковање',row.package_info||row.variant_name||'Није наведено'],
      ['Статус ставке',row.status_stavke||row.status||'Није наведен'],
      ['ID ставке',String(row.id)]
    ];
    shell.innerHTML=header(row.proizvod||'Ставка поруџбине','Поруџбина #' + row.porudzbina_id,renderOrder) +
      '<div class="nd-osm-content"><section class="nd-osm-detail-card">' +
      details.map(pair=>'<div><span>' + esc(pair[0]) + '</span><strong>' + esc(pair[1]) + '</strong></div>').join('') +
      '</section><p class="nd-osm-footnote">Ово је преглед постојеће ставке. Подаци нису мењани.</p></div>';
    bindHeader(renderOrder);
  }

  try { await load(); } catch(error) { showError(error); }
  return {
    destroy(){disposed=true;requestToken++;root.replaceChildren();},
    refresh(){return load();}
  };
}
