/*
 * NARUČI DOMAĆE — TOUR OPERATIONS PANEL
 * Version: 1.5.112
 * Updated: 2026-11-30
 * Delivery: stops, customer drill-down, handover cards and checked-only charging split into focused modules.
 * Description: Delivery views and stock/charge logic split into focused modules; existing Supabase workflow retained.
 */
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const productPairKey = (row) => String(row.product_id ?? '') + '::' + String(row.variant_id ?? '');
const uniq = (values) => [...new Set(values.filter((value) => value !== null && value !== undefined))];
const fmtDate = (value) => value ? new Date(value + 'T12:00:00').toLocaleDateString('sr-RS') : 'Datum nije naveden';
const fmtQty = (count, size, unit) => {
  const a = Number(count), b = Number(size);
  return Number.isFinite(a) && Number.isFinite(b) ? (a * b).toLocaleString('sr-RS') + ' ' + esc(unit || '') : 'Količina nije dostupna';
};
const fail = (result, label) => { if (result.error) throw new Error(label + ': ' + result.error.message); return result.data || []; };

export async function mountTourOperations({ root, core, tourId, onBack, onOpenProcurement, onSectionChange, initialTab='orders' }) {
  if (!root || !core || core.authenticated !== true || !core.client || !tourId) throw new Error('Недостаје потврђено ADMIN језгро или ID туре.');
  const client = core.client;
  const [deliveryStopsModule, deliveryCustomersModule, deliveryCustomerCardModule, deliveryStockModule] = await Promise.all([
    import('/admin/delivery-stops.js?v=1.0.4'),
    import('/admin/delivery-customers.js?v=1.1.2'),
    import('/admin/delivery-customer-card.js?v=1.1.1'),
    import('/admin/delivery-stock-sync.js?v=1.0.3')
  ]);
  const role = core.getState().role;
  const canReadProducts = ['admin','super_admin'].includes(role);
  const canManageOrders = ['admin','super_admin','operator'].includes(role);
  let activeTab = ['orders','products','delivery','traceability','report'].includes(initialTab) ? initialTab : 'orders', returnFromReport='orders', disposed = false, loadToken = 0, groupedOrdersView = null, statusBusy = false, deliveryBusy = false, selectedDeliveryPointId = null, selectedDeliveryCustomerGroupKey = null;
  let deliveryView = 'routes', pickupFeedback='', deliveryFilterProductId=null, deliveryFilterVariantId=null;
  let calculatorExpression='0', calculatorJustEvaluated=false;
  const state = { tour:null, items:[], orders:[], customers:[], products:[], variants:[], productOffers:[], farms:[], itemAllocations:[], procurementAllocations:[], tourStops:[], points:[], deferredDeliveries:[], availableTours:[] };
  const orderSheetPromise = import('/admin/procurement/procurement-order-sheet.js?v=1.0.2').then(mod => mod.createProcurementOrderSheet({
    client,
    getState: () => ({ orders:state.orders, customers:state.customers, points:state.points, productCatalog:state.products }),
    refresh: () => load()
  }));
  root.innerHTML = '<section class="nd-tour-ops"><div class="nd-ops-loading">Учитавам податке из Supabase базе…</div></section>';
  const shell = root.querySelector('.nd-tour-ops');
  async function sendDeferredOrderViber(orderId){
    try{
      const orderResult=await client.from('porudzbine').select('id,kupac_id,telefon,punkt_id,ukupna_cena').eq('id',orderId).maybeSingle();
      if(orderResult.error)throw orderResult.error;if(!orderResult.data)throw new Error('Поруџбина #'+orderId+' није пронађена.');
      const order=orderResult.data;
      const customerResult=await client.from('kupci').select('id,ime_prezime,telefon').eq('id',order.kupac_id).maybeSingle();
      if(customerResult.error)throw customerResult.error;
      const buyer=customerResult.data||{},raw=String(order.telefon||buyer.telefon||''),digits=raw.replace(/[^0-9]/g,''),phone=digits?(digits.startsWith('00')?digits.slice(2):digits.startsWith('0')?'381'+digits.slice(1):digits.startsWith('381')?digits:'381'+digits):'';
      if(!phone)throw new Error('За Viber поруку није евидентиран телефон купца.');
      const lineResult=await client.from('stavke_porudzbine').select('id,porudzbina_id,product_id,variant_id,proizvod,variant_name,package_info,package_count,package_size,package_unit,broj_pakovanja,velicina_pakovanja,kolicina,kolicina_za_isporuku,unit_price,cena_stavke').eq('porudzbina_id',orderId);
      if(lineResult.error)throw lineResult.error;
      const lines=lineResult.data||[],pids=[...new Set(lines.map(x=>x.product_id).filter(Boolean))],vids=[...new Set(lines.map(x=>x.variant_id).filter(Boolean))];
      const [productsResult,variantsResult,deferredResult]=await Promise.all([
        pids.length?client.from('products').select('id,name').in('id',pids):Promise.resolve({data:[],error:null}),
        vids.length?client.from('product_variants').select('id,name,size_label,package_value,package_unit,unit').in('id',vids):Promise.resolve({data:[],error:null}),
        client.from('odlozene_isporuke').select('id,originalna_stavka_id,ciljna_tura_id,odlozena_kolicina,status').eq('porudzbina_id',orderId).in('status',['nova','odlozeno'])
      ]);
      if(productsResult.error)throw productsResult.error;if(variantsResult.error)throw variantsResult.error;if(deferredResult.error)throw deferredResult.error;
      const pm=new Map((productsResult.data||[]).map(x=>[String(x.id),x])),vm=new Map((variantsResult.data||[]).map(x=>[String(x.id),x])),dm=new Map();
      for(const d of deferredResult.data||[]){const k=String(d.originalna_stavka_id);if(!dm.has(k))dm.set(k,[]);dm.get(k).push(d);}
      const body=lines.map(line=>{const product=pm.get(String(line.product_id))||{},variant=vm.get(String(line.variant_id))||{},size=Number(line.package_size)||Number(line.velicina_pakovanja)||Number(variant.package_value)||1,unit=line.package_unit||variant.package_unit||variant.unit||line.jedinica||'пак.',count=Math.max(0,Number(line.package_count??line.broj_pakovanja??line.kolicina)||0),deferred=(dm.get(String(line.id))||[]).reduce((sum,d)=>sum+Number(d.odlozena_kolicina||0)/size,0),remaining=Math.max(0,count-deferred),name=product.name||line.proizvod||'Производ',pack=variant.name||line.variant_name||line.package_info||((size?size+' ':'')+unit);
        return '- '+name+' ('+pack+'): '+remaining.toLocaleString('sr-RS')+' пак. за ову доставу'+(deferred?' · '+deferred.toLocaleString('sr-RS')+' пак. пребачено':'');
      }).join('\n');
      const message='Поштовани '+(buyer.ime_prezime||('купче #'+order.kupac_id))+',\n\nСажетак Ваше поруџбине #'+order.id+':\n'+body+'\n\nНаручи домаће';
      try{await navigator.clipboard.writeText(message)}catch(_){window.prompt('Копирај Viber поруку:',message)}
      window.location.href='viber://chat?number='+encodeURIComponent(phone);
    }catch(error){showError(error)}
  }
  const load = async () => {
    /* Сачувај активни пункт/купца приликом локалног освежавања након уписа. */
    const preservedDeliveryScroll = activeTab==='delivery' ? window.scrollY : null;
    const token = ++loadToken;
    shell.querySelector('[data-ops-error]')?.remove();
    shell.querySelector('[data-ops-content]')?.remove();
    const result = await client.from('ture').select('id,naziv,datum,status,dostavljac').eq('id', tourId).maybeSingle();
    if (result.error) throw result.error;
    if (!result.data) throw new Error('Изабрана тура није пронађена или немате дозволу за читање.');
    if (!['open','processing'].includes(result.data.status)) throw new Error('Тура није отворена нити је у обради.');
    state.tour = result.data;
    const itemResult = await client.from('stavke_porudzbine').select('id,porudzbina_id,product_id,variant_id,gazdinstvo_id,status,status_stavke,package_count,package_size,package_unit,unit_price,cena_stavke,preuzeta_kolicina,isporucena_kolicina,kolicina_za_isporuku,stavka_cekirana').eq('tura_id', tourId);
    state.items = fail(itemResult, 'Ставке поруџбина');
    const [deferredResult, toursResult] = await Promise.all([
      client.from('odlozene_isporuke').select('id,originalna_stavka_id,porudzbina_id,izvorna_tura_id,ciljna_tura_id,odlozena_kolicina,status,created_at').or('izvorna_tura_id.eq.'+tourId+',ciljna_tura_id.eq.'+tourId).in('status',['nova','odlozeno','isporuceno']),
      client.from('ture').select('id,naziv,datum,status').in('status',['open','processing']).neq('id',tourId).gte('datum',new Date().toISOString().slice(0,10)).order('datum',{ascending:true})
    ]);
    state.deferredDeliveries = fail(deferredResult,'Одложене испоруке');
    state.availableTours = fail(toursResult,'Циљне туре');
    const currentItemIds=uniq(state.items.map(row=>row.id));
    if(currentItemIds.length){const q=await client.from('odlozene_isporuke').select('id,originalna_stavka_id,porudzbina_id,izvorna_tura_id,ciljna_tura_id,odlozena_kolicina,status,created_at').in('originalna_stavka_id',currentItemIds).in('status',['nova','odlozeno','isporuceno']);const related=fail(q,'Одлагања повезана са ставкама'),seen=new Set(state.deferredDeliveries.map(row=>String(row.id)));state.deferredDeliveries.push(...related.filter(row=>!seen.has(String(row.id))));}
    const sourceDeferred=state.deferredDeliveries.filter(row=>String(row.izvorna_tura_id)===String(tourId)&&['nova','odlozeno'].includes(String(row.status))),sourceIds=uniq(sourceDeferred.map(row=>row.originalna_stavka_id)).filter(id=>!state.items.some(item=>String(item.id)===String(id)));
    if(sourceIds.length){const q=await client.from('stavke_porudzbine').select('id,porudzbina_id,product_id,variant_id,gazdinstvo_id,status,status_stavke,package_count,package_size,package_unit,unit_price,cena_stavke,preuzeta_kolicina,isporucena_kolicina,kolicina_za_isporuku,stavka_cekirana,tura_id,broj_pakovanja,kolicina,jedinica,proizvod,variant_name,package_info').in('id',sourceIds);for(const row of fail(q,'Ставке пребачене из изворне туре')){const d=sourceDeferred.find(x=>String(x.originalna_stavka_id)===String(row.id));const count=Math.max(1,Number(row.package_count??row.broj_pakovanja)||1),size=Number(row.package_size)||(Number(row.kolicina)/count)||1;state.items.push({...row,package_count:count,package_size:size,package_unit:row.package_unit||row.jedinica||'kg',source_deferred_display:true,deferred_status:d?.status,source_tour_id:d?.izvorna_tura_id});}}
    // Изворне ставке добијају ознаку активног одлагања за приказ Мањкова/Viber-а;
    // не додељујемо deferred_record_id изворном реду јер је то ID записа за циљну испоруку.
    const activeDeferredByItem = new Map();
    for (const deferred of state.deferredDeliveries) {
      if (!['nova','odlozeno'].includes(String(deferred.status))) continue;
      const key=String(deferred.originalna_stavka_id);
      if (!activeDeferredByItem.has(key)) activeDeferredByItem.set(key,deferred);
    }
    state.items=state.items.map(item=>{
      const deferred=activeDeferredByItem.get(String(item.id));
      return deferred?{...item,deferred_status:deferred.status,source_tour_id:deferred.izvorna_tura_id}:item;
    });
    const targetDeferred=state.deferredDeliveries.filter(row=>String(row.ciljna_tura_id)===String(tourId));
    if(targetDeferred.length){
      const originalIds=uniq(targetDeferred.map(row=>row.originalna_stavka_id));
      const originalResult=await client.from('stavke_porudzbine').select('id,porudzbina_id,product_id,variant_id,gazdinstvo_id,status,status_stavke,package_count,package_size,package_unit,unit_price,cena_stavke,preuzeta_kolicina,isporucena_kolicina,kolicina_za_isporuku,stavka_cekirana,tura_id').in('id',originalIds);
      const originals=fail(originalResult,'Изворне ставке одложених испорука'),originalMap=new Map(originals.map(row=>[String(row.id),row]));
      for(const deferred of targetDeferred){const original=originalMap.get(String(deferred.originalna_stavka_id));if(!original)continue;const size=Number(original.package_size)||1,packages=Number(deferred.odlozena_kolicina)/size,sourcePackages=Math.max(0,Number(original.package_count)||0),unitPrice=sourcePackages>0&&original.cena_stavke!==null&&original.cena_stavke!==undefined&&original.cena_stavke!==''&&Number.isFinite(Number(original.cena_stavke))?Number(original.cena_stavke)/sourcePackages:Number(original.unit_price);if(!Number.isFinite(packages)||packages<=0)continue;state.items.push({...original,id:'deferred:'+deferred.id,tura_id:String(tourId),package_count:packages,kolicina_za_isporuku:Number(deferred.odlozena_kolicina),cena_stavke:Number.isFinite(unitPrice)?unitPrice*packages:null,unit_price:Number.isFinite(unitPrice)?unitPrice:null,isporucena_kolicina:deferred.status==='isporuceno'?Number(deferred.odlozena_kolicina):0,stavka_cekirana:deferred.status==='isporuceno',status_izdavanja:deferred.status==='isporuceno'?'izdato':'ceka_izdavanje',deferred_record_id:deferred.id,source_tour_id:deferred.izvorna_tura_id});}
    }
    const orderIds = uniq(state.items.map(x=>x.porudzbina_id));
    const productIds = uniq(state.items.map(x=>x.product_id));
    const variantIds = uniq(state.items.map(x=>x.variant_id));
    const farmIds = uniq(state.items.map(x=>x.gazdinstvo_id));
    const ordersResult = orderIds.length ? await client.from('porudzbine').select('id,kupac_id,status,procurement_status,telefon,punkt_id,adresa_dostave,dostava_obradjena,dostava_obradjena_at,ukupna_cena,naplaceno,napomena,dostavljac,created_at').in('id',orderIds) : {data:[],error:null};
    state.orders = fail(ordersResult, 'Поруџбине');
    /* Хронолошки редослед је tie-breaker при аутоматској расподели мањка. */
    const createdAtByOrder=new Map(state.orders.map(order=>[String(order.id),Date.parse(order.created_at)||0]));
    state.items.sort((a,b)=>(createdAtByOrder.get(String(a.porudzbina_id))||0)-(createdAtByOrder.get(String(b.porudzbina_id))||0)||String(a.porudzbina_id).localeCompare(String(b.porudzbina_id),'en',{numeric:true})||String(a.id).localeCompare(String(b.id),'en',{numeric:true}));
    // Поруџбене ставке су извор истине за продајни износ; заглавље може остати
    // застарело после измене ставке (нпр. додавања/промене козјег млека).
    const orderTotalsById=new Map();
    const orderTotalsKnownById=new Map();
    for(const item of state.items){
      const orderKey=String(item.porudzbina_id);
      if(!orderTotalsById.has(orderKey)){orderTotalsById.set(orderKey,0);orderTotalsKnownById.set(orderKey,true);}
      let lineTotal=null;
      if(item.cena_stavke!==null&&item.cena_stavke!==undefined&&item.cena_stavke!==''&&Number.isFinite(Number(item.cena_stavke))){
        lineTotal=Number(item.cena_stavke);
      }else if(item.unit_price!==null&&item.unit_price!==undefined&&item.unit_price!==''&&Number.isFinite(Number(item.unit_price))&&Number.isFinite(Number(item.package_count??item.broj_pakovanja))){
        lineTotal=Number(item.unit_price)*Number(item.package_count??item.broj_pakovanja);
      }
      if(lineTotal===null){orderTotalsKnownById.set(orderKey,false);continue;}
      orderTotalsById.set(orderKey,orderTotalsById.get(orderKey)+Math.max(0,lineTotal));
    }
    for(const order of state.orders){
      const orderKey=String(order.id),derivedTotal=orderTotalsById.get(orderKey);
      if(!orderTotalsKnownById.get(orderKey)||!Number.isFinite(derivedTotal))continue;
      if(Math.abs(Number(order.ukupna_cena||0)-derivedTotal)<0.005)continue;
      const corrected=await client.from('porudzbine').update({ukupna_cena:Number(derivedTotal.toFixed(2))}).eq('id',order.id).select('id,ukupna_cena').maybeSingle();
      if(corrected.error)throw corrected.error;
      if(!corrected.data)throw new Error('Није потврђена синхронизација износа поруџбине #'+order.id+'.');
      order.ukupna_cena=Number(corrected.data.ukupna_cena);
    }
    const transferredOrderIds=new Set(targetDeferred.filter(row=>row.status==='odlozeno').map(row=>String(row.porudzbina_id)));
    state.orders=state.orders.map(order=>transferredOrderIds.has(String(order.id))?{...order,dostava_obradjena:false,dostava_obradjena_at:null}:order);
    const customerIds = uniq(state.orders.map(x=>x.kupac_id));
    const customerResult = customerIds.length ? await client.from('kupci').select('id,ime_prezime,telefon').in('id',customerIds) : {data:[],error:null};
    state.customers = fail(customerResult, 'Купци');
    // ДОСТАВА: сви постојећи пунктови су доступни за преглед; веза са tura_punktovi није услов.
    const [pointsResult, tourStopsResult] = await Promise.all([
      client.from('punktovi').select('id,name,city,address,sort_order').order('sort_order',{ascending:true}),
      client.from('tura_punktovi').select('punkt_id,redosled,aktivan,vreme').eq('tura_id',tourId).eq('aktivan',true).order('redosled',{ascending:true})
    ]);
    state.points = fail(pointsResult,'Пунктови');
    state.tourStops = fail(tourStopsResult,'Редослед пунктова');
    if(state.tourStops.length){
      const routeOrder=new Map(state.tourStops.map((stop,index)=>[String(stop.punkt_id),Number.isFinite(Number(stop.redosled))?Number(stop.redosled):index]));
      state.points.sort((a,b)=>{
        const av=routeOrder.has(String(a.id))?routeOrder.get(String(a.id)):Number.MAX_SAFE_INTEGER;
        const bv=routeOrder.has(String(b.id))?routeOrder.get(String(b.id)):Number.MAX_SAFE_INTEGER;
        return av-bv || (Number(a.sort_order)||0)-(Number(b.sort_order)||0);
      });
    }
    if (canReadProducts) {
      const procurementResult = await client.from('tura_nabavka_dodele').select('id,tura_id,product_id,variant_id,gazdinstvo_id,broj_pakovanja,nabavna_cena,raspodela_kupcima,preuzeto_pakovanja,naruceno,potvrdjeno_pakovanja,odbijeno_pakovanja').eq('tura_id',tourId);
      const procurementRows = fail(procurementResult,'Набавка');
      const allProductIds = uniq([...productIds,...procurementRows.map(x=>x.product_id)]);
      const allVariantIds = uniq([...variantIds,...procurementRows.map(x=>x.variant_id)]);
      const allFarmIds = uniq([...farmIds,...procurementRows.map(x=>x.gazdinstvo_id)]);
      const [productsResult, variantsResult, itemAllocResult, offersResult] = await Promise.all([
        allProductIds.length ? client.from('products').select('id,name,gazdinstvo_id,price').in('id',allProductIds) : Promise.resolve({data:[],error:null}),
        allVariantIds.length ? client.from('product_variants').select('id,product_id,name,size_label,unit,package_value,package_unit,price,is_active').in('id',allVariantIds) : Promise.resolve({data:[],error:null}),
        state.items.some(x=>!String(x.id).startsWith('deferred:')) ? client.from('tura_stavke_raspodela').select('id,stavka_porudzbine_id,gazdinstvo_id,broj_pakovanja').in('stavka_porudzbine_id',state.items.filter(x=>!String(x.id).startsWith('deferred:')).map(x=>x.id)) : Promise.resolve({data:[],error:null}),
        allProductIds.length && allVariantIds.length ? client.from('product_offers').select('product_id,variant_id,gazdinstvo_id,sale_price').in('product_id',allProductIds).in('variant_id',allVariantIds) : Promise.resolve({data:[],error:null})
      ]);
      state.products=fail(productsResult,'Производи'); state.variants=fail(variantsResult,'Варијанте');
      state.itemAllocations=fail(itemAllocResult,'Расподела ставки'); state.productOffers=fail(offersResult,'Продајне цене'); state.procurementAllocations=procurementRows;
      const resolvedFarmIds = uniq([...allFarmIds,...state.products.map(product=>product.gazdinstvo_id)]);
      const farmsResult = resolvedFarmIds.length ? await client.from('gazdinstva').select('id,name,phone').in('id',resolvedFarmIds) : {data:[],error:null};
      state.farms=fail(farmsResult,'Газдинства');
    }
    if (token !== loadToken || disposed) return;
    render();
    if(preservedDeliveryScroll!==null) requestAnimationFrame(()=>window.scrollTo({top:preservedDeliveryScroll,behavior:'auto'}));
  };
  /* КАЛКУЛАТОР ДОСТАВЕ — САМОСТАЛАН ОБРАЧУН, БЕЗ УПИСА У БАЗУ */
  function calculateDeliveryExpression(source) {
    const text=String(source||'').replace(/,/g,'.').replace(/×/g,'*').replace(/÷/g,'/').replace(/−/g,'-').replace(/\s+/g,'');
    const tokens=text.match(/(?:\d+(?:\.\d*)?|\.\d+)|[()+\-*/]/g)||[];
    if(!tokens.length||tokens.join('')!==text) throw new Error('Неисправан израз');
    let i=0;
    function factor(){const t=tokens[i];if(t==='+'){i++;return factor();}if(t==='-'){i++;return -factor();}if(t==='('){i++;const v=expression();if(tokens[i]!==')')throw new Error('Недостаје заграда');i++;return v;}if(t===undefined||t===')')throw new Error('Недостаје број');i++;return Number(t);}
    function term(){let v=factor();while(tokens[i]==='*'||tokens[i]==='/'){const op=tokens[i++],r=factor();if(op==='/'&&r===0)throw new Error('Дељење нулом');v=op==='*'?v*r:v/r;}return v;}
    function expression(){let v=term();while(tokens[i]==='+'||tokens[i]==='-'){const op=tokens[i++],r=term();v=op==='+'?v+r:v-r;}return v;}
    const result=expression();if(i!==tokens.length||!Number.isFinite(result))throw new Error('Неисправан израз');return result;
  }
  const mapBy=(rows,key)=>new Map(rows.map(row=>[row[key],row]));
  const hasNumber=value=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value));
  const salePriceFor=item=>{
    const offers=state.productOffers.filter(row=>String(row.product_id)===String(item.product_id)&&String(row.variant_id)===String(item.variant_id));
    const exact=offers.find(row=>String(row.gazdinstvo_id)===String(item.gazdinstvo_id)&&hasNumber(row.sale_price));
    const available=exact||offers.find(row=>hasNumber(row.sale_price));
    if(available)return Number(available.sale_price);
    const variant=state.variants.find(row=>String(row.id)===String(item.variant_id));
    if(hasNumber(variant?.price))return Number(variant.price);
    const product=state.products.find(row=>String(row.id)===String(item.product_id));
    return hasNumber(product?.price)?Number(product.price):null;
  };
  function render() {
    const orderMap=mapBy(state.orders,'id'), customerMap=mapBy(state.customers,'id'), productMap=mapBy(state.products,'id'), variantMap=mapBy(state.variants,'id'), farmMap=mapBy(state.farms,'id'), pointMap=mapBy(state.points,'id');
    const title=esc(state.tour.naziv||('Тура #'+tourId));
    let body='';
    let deliverySaveGroups = new Map();
    let updateDeliveryAmounts = null;
    if(activeTab==='orders') body='<div data-grouped-orders-root></div>';
    if(activeTab==='products') body=!canReadProducts?'<div class="nd-ops-notice">Ваша ADMIN улога нема SELECT дозволу за производе и варијанте. Приказ је ограничен постојећим RLS правилима.</div>':state.items.length?state.items.map(item=>{const p=productMap.get(item.product_id),v=variantMap.get(item.variant_id),f=farmMap.get(item.gazdinstvo_id)||farmMap.get(p?.gazdinstvo_id);return '<article class="nd-ops-card" data-open-procurement-product="'+esc(item.product_id||'')+'" role="button" tabindex="0" aria-label="Отвори набавку за '+esc(p?.name||'производ')+'"><strong>'+esc(p?.name||'Назив производа није доступан')+'</strong><div>'+esc(v?.name||v?.size_label||'Варијанта није наведена')+'</div><div class="nd-ops-qty">'+fmtQty(item.package_count,item.package_size,item.package_unit)+'</div><small>'+esc(f?.name||'Газдинство није доступно')+'</small></article>'}).join(''):'<div class="nd-ops-empty">Нема производа за приказ.</div>';
    if(activeTab==='allocations') body=!canReadProducts?'<div class="nd-ops-notice">Ваша ADMIN улога нема SELECT дозволу за табеле расподеле. RLS правила нису мењана.</div>':'<h3>Расподела ставки поруџбина</h3>'+ (state.itemAllocations.map(a=>'<article class="nd-ops-card"><strong>Ставка #'+esc(a.stavka_porudzbine_id)+'</strong><div>'+esc(a.broj_pakovanja)+' паковања</div><small>'+esc(farmMap.get(a.gazdinstvo_id)?.name||'Газдинство није доступно')+'</small></article>').join('')||'<div class="nd-ops-empty">Нема редова у tura_stavke_raspodela.</div>')+'<h3>Набавка по производу и газдинству</h3>'+ (state.procurementAllocations.map(a=>'<article class="nd-ops-card"><strong>'+esc(productMap.get(a.product_id)?.name||'Производ није доступан')+'</strong><div>'+esc(a.broj_pakovanja)+' паковања · преузето '+esc(a.preuzeto_pakovanja??0)+'</div><small>'+esc(farmMap.get(a.gazdinstvo_id)?.name||'Газдинство није доступно')+'</small></article>').join('')||'<div class="nd-ops-empty">Нема редова у tura_nabavka_dodele.</div>');
    if(activeTab==='traceability') {
      if(!canReadProducts) body='<div class="nd-ops-notice">Немате дозволу за преглед производа и газдинстава.</div>';
      else {
        const customerFor=item=>{const order=orderMap.get(item.porudzbina_id);return customerMap.get(order?.kupac_id)?.ime_prezime||('Купац #'+(order?.kupac_id??'—'));};
        const packageFor=item=>{const variant=variantMap.get(item.variant_id);return variant?.name||variant?.size_label||((item.package_size??'')+' '+(item.package_unit||''))||'Амбалажа није наведена';};
        const farmGroups=new Map();
        state.items.forEach(item=>{
          const farmId=item.gazdinstvo_id??state.products.find(p=>String(p.id)===String(item.product_id))?.gazdinstvo_id??'unknown';
          const farmName=farmMap.get(farmId)?.name||(farmId==='unknown'?'Газдинство није повезано':('Газдинство #'+farmId));
          const key=String(farmId);
          if(!farmGroups.has(key))farmGroups.set(key,{name:farmName,products:new Map(),packages:new Map()});
          const farm=farmGroups.get(key),productName=productMap.get(item.product_id)?.name||'Производ није наведен';
          const productKey=String(item.product_id)+'::'+String(item.variant_id);
          if(!farm.products.has(productKey))farm.products.set(productKey,{name:productName,variant:packageFor(item),items:[]});
          farm.products.get(productKey).items.push(item);
          const packageKey=String(item.variant_id||'')+'::'+String(item.package_size||'')+'::'+String(item.package_unit||'');
          if(!farm.packages.has(packageKey))farm.packages.set(packageKey,{name:packageFor(item),product:productName,items:[]});
          farm.packages.get(packageKey).items.push(item);
        });
        const qtyFor=rows=>rows.reduce((sum,item)=>sum+(Number(item.package_count)||0),0);
        const pickedFor=item=>{let total=0;state.procurementAllocations.forEach(allocation=>{if(String(allocation.product_id)!==String(item.product_id)||String(allocation.variant_id)!==String(item.variant_id))return;let entries=allocation.raspodela_kupcima;if(typeof entries==='string'){try{entries=JSON.parse(entries)}catch(_){entries=[]}}if(Array.isArray(entries))entries.forEach(entry=>{if(String(entry.stavka_porudzbine_id)===String(item.id))total+=Math.max(0,Number(entry.preuzeto_pakovanja)||0)})});return total;};
        const detailsFor=rows=>rows.map(item=>'<div class="nd-trace-customer"><span>'+esc(customerFor(item))+'</span><b>Наручено '+esc(item.package_count??0)+' · преузето '+esc(pickedFor(item))+' пак.</b><small>Поруџбина #'+esc(item.porudzbina_id)+'</small></div>').join('');
        body='<div class="nd-trace-intro"><strong>Следљивост активне туре</strong><span>Изабери производ или амбалажу да видиш тачно ко је наручио и колико.</span></div>'+
          [...farmGroups.values()].sort((a,b)=>a.name.localeCompare(b.name,'sr')).map((farm,index)=>'<section class="nd-trace-farm"><header><strong>'+esc(farm.name)+'</strong><span>'+farm.products.size+' производа · '+farm.packages.size+' врста амбалаже</span></header>'+
          '<h3>Производи</h3>'+[...farm.products.values()].map((group,i)=>'<details class="nd-trace-group"><summary><span><b>'+esc(group.name)+'</b><small>'+esc(group.variant)+'</small></span><strong>'+qtyFor(group.items).toLocaleString('sr-RS')+' пак.</strong></summary><div class="nd-trace-details">'+detailsFor(group.items)+'</div></details>').join('')+
          '<h3>Амбалажа</h3>'+[...farm.packages.values()].map(group=>'<details class="nd-trace-group"><summary><span><b>'+esc(group.name)+'</b><small>'+esc(group.product)+'</small></span><strong>'+qtyFor(group.items).toLocaleString('sr-RS')+' пак.</strong></summary><div class="nd-trace-details">'+detailsFor(group.items)+'</div></details>').join('')+'</section>').join('')||
          '<div class="nd-ops-empty">Нема поруџбина за приказ у активној тури.</div>';
      }
    }
    if(activeTab==='report') {
      const money=value=>value===null||value===undefined?'Није обрачунато':Number(value).toLocaleString('sr-RS',{minimumFractionDigits:0,maximumFractionDigits:2})+' дин.';
      const qty=value=>Number(value||0).toLocaleString('sr-RS',{maximumFractionDigits:3});
      const lineSale=item=>{
        if(item.cena_stavke!==null&&item.cena_stavke!==undefined&&item.cena_stavke!==''&&Number.isFinite(Number(item.cena_stavke)))return Number(item.cena_stavke);
        if(item.unit_price!==null&&item.unit_price!==undefined&&item.unit_price!==''&&item.package_count!==null&&item.package_count!==undefined&&Number.isFinite(Number(item.unit_price))&&Number.isFinite(Number(item.package_count)))return Number(item.unit_price)*Number(item.package_count);
        const fallbackPrice=salePriceFor(item),count=Number(item.package_count);
        return fallbackPrice!==null&&Number.isFinite(count)&&count>=0?fallbackPrice*count:null;
      };
      const productName=item=>productMap.get(item.product_id)?.name||'Производ није наведен';
      const variantName=item=>{const v=variantMap.get(item.variant_id);return v?.name||v?.size_label||'Варијанта није наведена';};
      let sales=0,salesMissing=0;
      const salesByCustomer=new Map(),salesByProduct=new Map(),salesByPoint=new Map();
      for(const item of state.items){
        const value=lineSale(item),order=orderMap.get(item.porudzbina_id);
        if(value===null){salesMissing++;continue;} sales+=value;
        const customer=customerMap.get(order?.kupac_id)?.ime_prezime||('Купац #'+(order?.kupac_id??'—'));
        salesByCustomer.set(customer,(salesByCustomer.get(customer)||0)+value);
        const point=pointMap.get(order?.punkt_id)?.name||'Пункт није наведен';
        salesByPoint.set(point,(salesByPoint.get(point)||0)+value);
        const key=String(item.product_id)+'::'+String(item.variant_id);
        const old=salesByProduct.get(key)||{name:productName(item),variant:variantName(item),quantity:0,value:0};
        old.quantity+=Number(item.package_count)||0;old.value+=value;salesByProduct.set(key,old);
      }
      let purchase=0,purchaseMissing=0,pickedPackages=0;
      const purchaseByFarm=new Map(),purchaseByProduct=new Map();
      for(const row of state.procurementAllocations){
        const picked=Number(row.preuzeto_pakovanja);
        if(!Number.isFinite(picked)||picked<=0)continue;
        pickedPackages+=picked;
        const farm=farmMap.get(row.gazdinstvo_id)?.name||('Газдинство #'+row.gazdinstvo_id);
        const product=productMap.get(row.product_id)?.name||'Производ није наведен';
        const variant=variantMap.get(row.variant_id)?.name||variantMap.get(row.variant_id)?.size_label||'Варијанта није наведена';
        const key=String(row.product_id)+'::'+String(row.variant_id);
        const oldProduct=purchaseByProduct.get(key)||{name:product,variant,quantity:0,cost:0,known:true};
        oldProduct.quantity+=picked;
        const farmRow=purchaseByFarm.get(farm)||{quantity:0,cost:0,known:true,lines:0};
        farmRow.quantity+=picked;farmRow.lines++;
        if(row.nabavna_cena===null||row.nabavna_cena===undefined||row.nabavna_cena===''||!Number.isFinite(Number(row.nabavna_cena))){
          purchaseMissing++;farmRow.known=false;oldProduct.known=false;
        }else{
          const cost=picked*Number(row.nabavna_cena);purchase+=cost;farmRow.cost+=cost;oldProduct.cost+=cost;
        }
        purchaseByFarm.set(farm,farmRow);purchaseByProduct.set(key,oldProduct);
      }
      const hasProcurement=state.procurementAllocations.length>0;
      const purchaseKnown=hasProcurement;
      const salesKnown=true;
      const marginKnown=hasProcurement;
      const margin=marginKnown?sales-purchase:null;
      const marginPercent=marginKnown&&sales!==0?(margin/sales)*100:null;
      let paid=0,paidKnown=true,receivable=0,receivableKnown=true;
      for(const order of state.orders){
        const orderItems=state.items.filter(item=>String(item.porudzbina_id)===String(order.id));
        const orderValue=orderItems.reduce((sum,item)=>sum+(lineSale(item)??0),0);
        /* Ставке без продајне цене се прескачу; остале ставке остају у обрачуну. */
        const paidValue=order.naplaceno;
        if(paidValue===null||paidValue===undefined||paidValue===''||!Number.isFinite(Number(paidValue)))paidKnown=false;
        else paid+=Number(paidValue);
        if(orderItems.every(item=>lineSale(item)!==null))receivable+=Math.max(0,orderValue-(Number(paidValue)||0));
      }
      const missingCount=purchaseMissing+salesMissing;
      const rows=(map,renderRow)=>[...map.entries()].sort((a,b)=>Number(b[1])-Number(a[1])).map(([name,row])=>renderRow(name,row)).join('')||'<div class="nd-report-empty">Нема евидентираних ставки.</div>';
      /* ЦЕЛА НАРУЏБИНА ПО ГАЗДИНСТВИМА — набавка и продаја рачунају се по нарученој количини; преузето се приказује засебно. */
      const salesUnitByPair=new Map();
      for(const item of state.items){
        const count=Number(item.package_count),value=lineSale(item);
        if(!Number.isFinite(count)||count<=0||value===null)continue;
        const key=String(item.product_id)+'::'+String(item.variant_id);
        const old=salesUnitByPair.get(key)||{quantity:0,value:0};
        old.quantity+=count;old.value+=value;salesUnitByPair.set(key,old);
      }
      const farmOrderFinance=new Map();
      let orderPackages=0,pickedOrderPackages=0,orderPurchaseTotal=0,orderSalesTotal=0;
      let orderPurchaseMissing=0,orderSalesMissing=0;
      for(const allocation of state.procurementAllocations){
        const orderedRaw=allocation.broj_pakovanja??allocation.naruceno_pakovanja??allocation.naruceno??0;
        const ordered=Math.max(0,Number(orderedRaw)||0),picked=Math.max(0,Number(allocation.preuzeto_pakovanja)||0);
        if(ordered<=0&&picked<=0)continue;
        const farmName=farmMap.get(allocation.gazdinstvo_id)?.name||('Газдинство #'+allocation.gazdinstvo_id);
        const productName=productMap.get(allocation.product_id)?.name||'Производ није наведен';
        const variant=variantMap.get(allocation.variant_id)?.name||variantMap.get(allocation.variant_id)?.size_label||'Варијанта није наведена';
        const key=String(allocation.product_id)+'::'+String(allocation.variant_id);
        const salesMeta=salesUnitByPair.get(key);
        const salePerPackage=salesMeta&&salesMeta.quantity>0?salesMeta.value/salesMeta.quantity:null;
        const purchaseKnown=allocation.nabavna_cena!==null&&allocation.nabavna_cena!==undefined&&allocation.nabavna_cena!==''&&Number.isFinite(Number(allocation.nabavna_cena));
        const purchaseValue=purchaseKnown?ordered*Number(allocation.nabavna_cena):null;
        const salesValue=salePerPackage!==null?ordered*salePerPackage:null;
        let farm=farmOrderFinance.get(farmName);
        if(!farm){farm={ordered:0,picked:0,purchase:0,sales:0,purchaseKnown:true,salesKnown:true,products:new Map()};farmOrderFinance.set(farmName,farm);}
        farm.ordered+=ordered;farm.picked+=picked;
        if(purchaseValue===null){farm.purchaseKnown=false;orderPurchaseMissing++;}else{farm.purchase+=purchaseValue;orderPurchaseTotal+=purchaseValue;}
        if(salesValue===null){farm.salesKnown=false;orderSalesMissing++;}else{farm.sales+=salesValue;orderSalesTotal+=salesValue;}
        const productKey=key+'::'+String(allocation.gazdinstvo_id);
        const product=farm.products.get(productKey)||{name:productName,variant,ordered:0,picked:0,purchase:0,sales:0,purchaseKnown:true,salesKnown:true};
        product.ordered+=ordered;product.picked+=picked;
        if(purchaseValue===null)product.purchaseKnown=false;else product.purchase+=purchaseValue;
        if(salesValue===null)product.salesKnown=false;else product.sales+=salesValue;
        farm.products.set(productKey,product);
        orderPackages+=ordered;pickedOrderPackages+=picked;
      }
      const farmOrderCards=[...farmOrderFinance.entries()].sort((a,b)=>a[0].localeCompare(b[0],'sr')).map(([farmName,farm])=>
        '<article class="nd-report-farm-card"><header><div><strong>'+esc(farmName)+'</strong><small>'+qty(farm.ordered)+' наручено · '+qty(farm.picked)+' преузето</small></div><div class="nd-report-farm-totals"><span><small>Набавна вредност</small><b>'+money(farm.purchaseKnown?farm.purchase:null)+'</b></span><span><small>Продајна вредност</small><b>'+money(farm.salesKnown?farm.sales:null)+'</b></span></div></header>'+
        [...farm.products.values()].map(product=>'<div class="nd-report-farm-product"><div class="nd-report-farm-product-name"><strong>'+esc(product.name)+'</strong><small>'+esc(product.variant)+'</small><small>'+qty(product.ordered)+' наручено · '+qty(product.picked)+' преузето</small></div><div><small>Набавка</small><b>'+money(product.purchaseKnown?product.purchase:null)+'</b></div><div><small>Продаја</small><b>'+money(product.salesKnown?product.sales:null)+'</b></div></div>').join('')+'</article>'
      ).join('')||'<div class="nd-report-empty">Нема евидентираних газдинстава за ову туру.</div>';
      const farmOrderSummary='<div class="nd-report-order-summary"><div><small>Укупно наручено</small><strong>'+qty(orderPackages)+' паковања</strong></div><div><small>Укупно преузето</small><strong>'+qty(pickedOrderPackages)+' паковања</strong></div><div><small>Набавна вредност наруџбине</small><strong>'+money(orderPurchaseMissing?null:orderPurchaseTotal)+'</strong></div><div><small>Продајна вредност наруџбине</small><strong>'+money(orderSalesMissing?null:orderSalesTotal)+'</strong></div><div><small>Разлика у цени</small><strong>'+money(orderPurchaseMissing||orderSalesMissing?null:orderSalesTotal-orderPurchaseTotal)+'</strong></div></div>';
      const purchaseCards=[...purchaseByFarm.entries()].map(([name,row])=>'<article class="nd-report-row"><div><strong>'+esc(name)+'</strong><small>'+qty(row.quantity)+' преузетих паковања · '+row.lines+' ставки</small></div><b>'+money(row.cost)+'</b></article>').join('')||'<div class="nd-report-empty">Нема евидентиране набавке за ову туру.</div>';
      const customerCards=rows(salesByCustomer,(name,value)=>'<article class="nd-report-row"><div><strong>'+esc(name)+'</strong><small>Вредност поруџбина</small></div><b>'+money(value)+'</b></article>');
      const pointCards=rows(salesByPoint,(name,value)=>'<article class="nd-report-row"><div><strong>'+esc(name)+'</strong><small>Продајна вредност</small></div><b>'+money(value)+'</b></article>');
      const productCards=[...salesByProduct.entries()].map(([key,row])=>{const cost=purchaseByProduct.get(key);const profit=cost?.known&&row.value!==null?row.value-cost.cost:null;return '<article class="nd-report-product"><div><strong>'+esc(row.name)+'</strong><small>'+esc(row.variant)+' · '+qty(row.quantity)+' паковања</small></div><div><span>Продаја</span><b>'+money(row.value)+'</b></div><div><span>Набавка</span><b>'+money(cost?cost.cost:null)+'</b></div><div><span>Разлика</span><b>'+money(profit)+'</b></div></article>';}).join('')||'<div class="nd-report-empty">Нема производа за анализу.</div>';
      body='<section class="nd-report-page"><header class="nd-report-title"><div><small>КОМПЛЕТАН ФИНАНСИЈСКИ ИЗВЕШТАЈ · ТУРА #'+esc(tourId)+'</small><h2>'+title+'</h2><p>'+fmtDate(state.tour.datum)+' · Статус: '+esc(String(state.tour.status||'').toUpperCase())+'</p></div><button type="button" data-report-back>← Назад у оперативу</button></header>'+
        '<div class="nd-report-print"><button type="button" data-report-print>Штампај / сачувај као PDF</button></div><div class="nd-report-kpis"><article><small>Укупна набавка</small><strong>'+money(purchaseKnown?purchase:null)+'</strong><span>'+qty(pickedPackages)+' преузетих паковања</span></article><article><small>Укупна продаја</small><strong>'+money(sales)+'</strong><span>'+state.orders.length+' поруџбина</span></article><article><small>Разлика · бруто</small><strong>'+money(margin)+'</strong><span>'+(marginPercent===null?'Маржа није обрачуната':marginPercent.toLocaleString('sr-RS',{maximumFractionDigits:2})+'% од продаје')+'</span></article></div>'+
        '<div class="nd-report-notice '+(missingCount?'is-warning':'')+'"><strong>'+(missingCount?'Обрачун није потпун':'Обрачун цена је потпун')+'</strong><span>'+(hasProcurement?purchaseMissing+' ставки набавке без цене':'Набавка није евидентирана')+' · '+salesMissing+' ставки продаје без цене. Разлика је приказана само када су обе стране потпуне.</span></div>'+
        '<section class="nd-report-section nd-report-order-section"><h3>Целокупна наруџбина по газдинствима</h3>'+farmOrderSummary+farmOrderCards+'<p class="nd-report-foot">Набавна и продајна вредност рачунају се за целу наручену количину. Преузета количина је посебно приказана и не мења вредност наруџбине.</p></section>'+
        '<section class="nd-report-section"><h3>Трошак стварно преузете робе по газдинствима</h3>'+purchaseCards+'</section>'+
        '<section class="nd-report-section"><h3>Продаја по купцима</h3>'+customerCards+'</section>'+
        '<section class="nd-report-section"><h3>Продаја по пунктовима</h3>'+pointCards+'</section>'+
        '<section class="nd-report-section"><h3>Наплата</h3><article class="nd-report-row"><div><strong>Наплаћено</strong><small>Збир евидентираних уплата по поруџбинама</small></div><b>'+money(paidKnown?paid:null)+'</b></article><article class="nd-report-row"><div><strong>Преостало за наплату</strong><small>Вредност поруџбина умањена за евидентирану наплату</small></div><b>'+money(paidKnown?receivable:null)+'</b></article></section>'+
        '<section class="nd-report-section"><h3>Резултат по производима</h3>'+productCards+'</section>'+
        '<footer class="nd-report-foot">Извор: евиденција ставki поруџбина и набавка активне туре. Бруто разлика не укључује доставу, гориво, рад и друге режијске трошкове. Извештај је информативан и не мења податке.</footer></section>';
    }
    if(activeTab==='delivery') {
      /* МОДУЛ ДОСТАВА — КОМПАКТНО ПО КУПЦУ, СА ПОТВРЂЕНОМ ИСПОРУКОМ */
      const money=value=>value===null||value===undefined||value===''?'Није доступно':
        Number.isFinite(Number(value))?Number(value).toLocaleString('sr-RS',{minimumFractionDigits:0,maximumFractionDigits:2})+' дин.':'Није доступно';
      const hasNumber=value=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value));
      const packageCountLabel=count=>Number(count||0).toLocaleString('sr-RS',{maximumFractionDigits:3})+' пак.';
      const packageAmountLabel=(count,size,unit)=>{const amount=Number(count)*Number(size);return Number.isFinite(amount)?amount.toLocaleString('sr-RS',{maximumFractionDigits:3})+' '+esc(unit||''):'—'};
      const packageMeasureLabel=(count,size,unit)=>{const n=Number(count),s=Number(size),total=n*s,u=esc(unit||'');return Number.isFinite(n)&&Number.isFinite(s)&&s>0?n.toLocaleString('sr-RS',{maximumFractionDigits:3})+' пак. × '+s.toLocaleString('sr-RS',{maximumFractionDigits:3})+' '+u+' (укупно '+total.toLocaleString('sr-RS',{maximumFractionDigits:3})+' '+u+')':packageCountLabel(n)};
      const phoneDisplay=value=>{const raw=String(value||''),digits=raw.replace(/\D/g,'');if(digits.startsWith('381')&&digits.length===12)return '+381 '+digits.slice(3,5)+' '+digits.slice(5,8)+' '+digits.slice(8);if(digits.startsWith('0')&&digits.length===10)return digits.slice(0,3)+' '+digits.slice(3,6)+' '+digits.slice(6);return raw};
      const itemById=new Map(state.items.map(item=>[String(item.id),item]));
      const pickupByItem=new Map(),invalidItemIds=new Set(),invalidProductPairs=new Set();
      const productPair=row=>String(row.product_id??'')+'::'+String(row.variant_id??'');
      const hasDeliveryFilter=()=>deliveryFilterProductId!==null&&deliveryFilterVariantId!==null;
      const matchesDeliveryFilter=item=>!hasDeliveryFilter()||(String(item.product_id??'')===String(deliveryFilterProductId)&&String(item.variant_id??'')===String(deliveryFilterVariantId));
      const orderHasDeliveryFilter=order=>!hasDeliveryFilter()||state.items.some(item=>String(item.porudzbina_id)===String(order.id)&&matchesDeliveryFilter(item));
      deliverySaveGroups=new Map();

      /* ПРЕУЗИМАЊЕ СЕ ВОДИ ПО ПРОИЗВОДУ И ВАРИЈАНТИ — БЕЗ РУЧНЕ РАСПОДЕЛЕ КУПЦИМА */
      /* Одложене ставке су додате у state.items после првог учитавања; поново сортирај целу групу пре расподеле. */
      const chronologicalOrders=new Map(state.orders.map(order=>[String(order.id),Date.parse(order.created_at)||0]));
      state.items.sort((a,b)=>(chronologicalOrders.get(String(a.porudzbina_id))||0)-(chronologicalOrders.get(String(b.porudzbina_id))||0)||String(a.porudzbina_id).localeCompare(String(b.porudzbina_id),'en',{numeric:true})||String(a.id).localeCompare(String(b.id),'en',{numeric:true}));
      const pickupPool=new Map(),demandPool=new Map();
      for(const item of state.items){const pair=productPair(item);demandPool.set(pair,(demandPool.get(pair)||0)+Math.max(0,Number(item.package_count)||0))}
      for(const allocation of state.procurementAllocations){
        const pair=productPair(allocation),packages=Math.max(0,Number(allocation.preuzeto_pakovanja)||0);
        if(packages<=0)continue;
        if(!pickupPool.has(pair))pickupPool.set(pair,{total:0,allocations:[]});
        const pool=pickupPool.get(pair);pool.total+=packages;pool.allocations.push(allocation);
      }
      const partialPickupPairs=new Set(),requestedPool=new Map();
      const requestedPackagesFor=item=>{
        const ordered=Math.max(0,Number(item.package_count)||0),variant=variantMap.get(String(item.variant_id)),size=Number(item.package_size||variant?.package_value),raw=item.kolicina_za_isporuku,delivered=size>0?Math.max(0,Number(item.isporucena_kolicina||0)/size):0,requested=raw!==null&&raw!==undefined&&raw!==''&&Number.isFinite(size)&&size>0?Math.max(0,Number(raw)/size):ordered;
        return Math.min(ordered,Math.max(delivered,requested));
      };
      for(const item of state.items){const pair=productPair(item);requestedPool.set(pair,(requestedPool.get(pair)||0)+requestedPackagesFor(item));}
      for(const [pair,pool] of pickupPool){
        const demand=demandPool.get(pair)||0,items=state.items.filter(item=>productPair(item)===pair);
        if(pool.total+0.000001<demand){
          partialPickupPairs.add(pair);
          /* Мањак се додељује строго по created_at поруџбине; поштујемо припремљену количину сваког купца. */
          let remainingPickup=pool.total;
          for(const item of items){const requested=requestedPackagesFor(item),quantity=Math.min(requested,Math.max(0,remainingPickup));if(quantity>0){pickupByItem.set(String(item.id),[{quantity,allocation:null,pickedAtFarm:pool.total,exceedsPickup:false,autoPool:true,preparedOrderQuantity:true,chronologicalShortage:true}]);remainingPickup-=quantity;}}
          continue;
        }
        for(const item of items){
          const quantity=Math.max(0,Number(item.package_count)||0);
          if(quantity>0)pickupByItem.set(String(item.id),[{quantity,allocation:null,pickedAtFarm:pool.total,exceedsPickup:false,autoPool:true}]);
        }
      }
      const surplusByPair=new Map();
      for(const [pair,pool] of pickupPool){const surplus=Math.max(0,pool.total-(demandPool.get(pair)||0));if(surplus>0)surplusByPair.set(pair,surplus)}

      const pickupAlertHtml='';
      const lineSaleValue=item=>{
        if(hasNumber(item.cena_stavke))return Number(item.cena_stavke);
        if(hasNumber(item.unit_price)&&hasNumber(item.package_count))return Number(item.unit_price)*Number(item.package_count);
        const fallbackPrice=salePriceFor(item),count=Number(item.package_count);
        return fallbackPrice!==null&&Number.isFinite(count)&&count>=0?fallbackPrice*count:null;
      };
      const salePricePerPackage=item=>{
        const count=Number(item.package_count),total=lineSaleValue(item);
        if(total!==null&&Number.isFinite(count)&&count>0)return total/count;
        return hasNumber(item.unit_price)?Number(item.unit_price):salePriceFor(item);
      };
      /* Просечна евидентирана набавна цена по производу и варијанти — за информативни збир по купцу. */
      const farmUnitCostByPair=new Map();
      for(const row of state.procurementAllocations){
        const pair=productPair(row),qty=Math.max(0,Number(row.preuzeto_pakovanja)||0);
        if(qty<=0)continue;
        if(!farmUnitCostByPair.has(pair))farmUnitCostByPair.set(pair,{qty:0,cost:0,known:true});
        const cost=farmUnitCostByPair.get(pair);
        if(!hasNumber(row.nabavna_cena))cost.known=false;
        else cost.cost+=qty*Number(row.nabavna_cena);
        cost.qty+=qty;
      }
      for(const cost of farmUnitCostByPair.values()){
        cost.unitCost=cost.known&&cost.qty>0?cost.cost/cost.qty:null;
      }

      /* Набавна вредност се рачуна за СВЕ поруџбене ставке туре, по нарученој количини.
         Набавна цена по паковању је пондерисани просек стварно евидентираних преузимања
         за исти производ и варијанту; количина преузета од газдинства није основ укупног збира. */
      let purchaseTotal=0,purchaseKnown=true;
      for(const item of state.items){
        const ordered=Math.max(0,Number(item.package_count??item.broj_pakovanja??0)||0);
        if(ordered<=0)continue;
        const unitCost=farmUnitCostByPair.get(productPair(item));
        if(!unitCost||!unitCost.known||!hasNumber(unitCost.unitCost)){
          purchaseKnown=false;continue;
        }
        purchaseTotal+=ordered*Number(unitCost.unitCost);
      }
      let orderedSaleTotal=0,orderedSaleKnown=true;
      for(const item of state.items){const value=lineSaleValue(item);if(value===null)orderedSaleKnown=false;else orderedSaleTotal+=value}
      const activeOrders=state.orders.filter(order=>order.dostava_obradjena!==true&&orderHasDeliveryFilter(order));
      const completedCount=state.orders.filter(order=>order.dostava_obradjena===true).length;
      const activeCustomerIds=new Set(activeOrders.map(order=>String(order.kupac_id??'unknown-'+order.id)));
      let chargeTotal=0,chargeKnown=true;
      for(const item of state.items){
        const order=orderMap.get(item.porudzbina_id),size=Number(item.package_size);
        let packages=0,invalid=false;
        if(item.stavka_cekirana===true&&hasNumber(item.isporucena_kolicina)&&Number(item.isporucena_kolicina)>0){
          if(Number.isFinite(size)&&size>0)packages=Number(item.isporucena_kolicina)/size;else invalid=true;
        }
        if(invalid){chargeKnown=false;continue}
        if(packages>0){if(!Number.isFinite(size)||size<=0)chargeKnown=false;else {const price=salePricePerPackage(item);if(price===null)chargeKnown=false;else chargeTotal+=packages*price}}
      }
      const marginKnown=purchaseKnown&&orderedSaleKnown;
      const marginTotal=marginKnown?orderedSaleTotal-purchaseTotal:null;
      let summary='<section class="nd-ops-delivery-summary" aria-label="Укупни финансијски преглед туре">'+
        '<div><small>Укупна набавна вредност</small><strong>'+money(purchaseKnown?purchaseTotal:null)+'</strong></div>'+
        '<div><small>Укупна продајна вредност</small><strong>'+money(orderedSaleKnown?orderedSaleTotal:null)+'</strong></div>'+
        '<div><small>Укупна разлика</small><strong>'+money(marginTotal)+'</strong></div>'+
        '</section><div class="nd-ops-delivery-overview"><span>'+activeOrders.length+' активних поруџбина</span><span>'+activeCustomerIds.size+' купаца</span><span>'+completedCount+' завршених</span></div>';

      if(hasDeliveryFilter())summary='';
      const vehicleQty=value=>Number(value).toLocaleString('sr-RS',{maximumFractionDigits:3});

      const renderCustomerGroup=(pointKey,customerId,orders)=>{
        const customer=customerMap.get(orders[0]?.kupac_id),groupKey=String(pointKey)+':'+String(customerId),descriptors=[];
        let customerOrdered=0,customerOrderedKnown=true,customerCharge=0,customerChargeKnown=true,checkedLines=0,totalLines=0,hasIssue=false,excludedLines=0;
        let farmDemandPackages=0,farmPickedPackages=0,farmValue=0,farmValueKnown=true,unallocatedPartialPickup=false;
        const orderHtml=orders.map(order=>{
          const orderItems=state.items.filter(item=>String(item.porudzbina_id)===String(order.id)&&matchesDeliveryFilter(item));
          const renderedRows=orderItems.map(item=>{
            /* Ставке са количином 0 остају видљиве ради евиденције мањка/отказа. */
            totalLines++;
            const product=productMap.get(item.product_id),variant=variantMap.get(item.variant_id);
            const size=Number(item.package_size)||Number(variant?.package_value)||(Number(item.package_count??item.broj_pakovanja)>0?Number(item.kolicina)/Number(item.package_count??item.broj_pakovanja):0),ordered=Math.max(0,Number(item.package_count??item.broj_pakovanja??(Number(item.kolicina)/Math.max(size,0.000001)))||0),pickupRows=pickupByItem.get(String(item.id))||[];
            const picked=pickupRows.reduce((sum,row)=>sum+row.quantity,0);
            const activeDeferred=state.deferredDeliveries.find(row=>String(row.originalna_stavka_id)===String(item.id)&&['nova','odlozeno'].includes(String(row.status))),deferredQty=Number(activeDeferred?.odlozena_kolicina)||0,deferredPackages=Number.isFinite(size)&&size>0?deferredQty/size:0,deferredFully=!!activeDeferred&&deferredQty>0;
            farmDemandPackages+=ordered;
            farmPickedPackages+=picked;
            if(partialPickupPairs.has(productPair(item))&&invalidProductPairs.has(productPair(item)))unallocatedPartialPickup=true;
            const farmCost=farmUnitCostByPair.get(productPair(item));
            if(!farmCost||farmCost.unitCost===null)farmValueKnown=false;else farmValue+=ordered*farmCost.unitCost;
            const requestedPackages=Number.isFinite(Number(item.kolicina_za_isporuku))&&item.kolicina_za_isporuku!==null&&item.kolicina_za_isporuku!==''&&Number.isFinite(size)&&size>0?Math.max(0,Number(item.kolicina_za_isporuku)/size):ordered,available=partialPickupPairs.has(productPair(item))?Math.min(ordered,requestedPackages):Math.min(ordered,picked),deliveryPackages=Math.min(available,requestedPackages),deliveredBase=Math.max(0,Number(item.isporucena_kolicina)||0);
            const deliveredPackages=Number.isFinite(size)&&size>0?deliveredBase/size:0;
            const dataIssue=invalidItemIds.has(String(item.id))||invalidProductPairs.has(productPair(item))||
              picked>ordered+0.000001||deliveredPackages>available+0.000001||!Number.isFinite(size)||size<=0;
            const checked=item.stavka_cekirana===true,unavailable=item.status_stavke==='upitno';
            const deficitPackages=Math.max(0,ordered-picked-deferredPackages),deliveryDeficitPackages=deferredFully?0:Math.max(0,ordered-(checked?deliveredPackages:available));
            if(checked&&!unavailable)checkedLines++;if(dataIssue||unavailable)hasIssue=true;if(unavailable)excludedLines++;
            const sale=lineSaleValue(item);if(sale===null)customerOrderedKnown=false;else customerOrdered+=sale;
            const billablePackages=(deferredFully||unavailable)?0:(checked?deliveredPackages:0);
            if(dataIssue&&!deferredFully)customerChargeKnown=false;
            if(billablePackages>0){const price=salePricePerPackage(item);if(price===null||!Number.isFinite(size)||size<=0)customerChargeKnown=false;else customerCharge+=billablePackages*price}
            const partialShortage=partialPickupPairs.has(productPair(item));
            const status=deferredFully?'ОДЛОЖЕНО → ТУРА '+activeDeferred.ciljna_tura_id:deferredPackages>0?'ДЕЛИМИЧНО ОДЛОЖЕНО':unavailable?'УПИТНО':checked?'✓ Готово':requestedPackages<=0&&deliveredPackages<=0&&!item.deferred_record_id?'Није могло бити преузето':dataIssue?'Провери податке':
              partialShortage?(invalidProductPairs.has(productPair(item))?'КОЛИЧИНЕ ЗА ИСПОРУКУ ПРЕЛАЗЕ ПРЕУЗЕТО':'ПРЕУЗЕТО ПО ПРИПРЕМИ ПОРУЏБИНА'):
              picked+0.000001>=ordered&&ordered>0?'Роба доступна за доставу':
              picked>0?'Делимично преузето · недостаје '+packageCountLabel(deficitPackages):
              'Није преузето · недостаје '+packageCountLabel(deficitPackages);
            const statusClass=deferredFully?'deferred':deferredPackages>0?'partial':unavailable?'missing':checked?'complete':dataIssue?'missing':partialShortage?'partial':picked+0.000001>=ordered&&ordered>0?'complete':picked>0?'partial':'missing';
            const pickupMatchesOrder=Math.abs(ordered-picked)<=0.000001;
            const itemStatusHtml='';
            const farmLines='';
            const inputValue=deferredFully?0:checked?deliveredPackages:deliveryPackages,editable=canReadProducts&&state.tour.status==='processing'&&!dataIssue&&!unavailable&&!checked&&!deferredFully;
            const deliveryUnitPrice=salePricePerPackage(item);
            const deliveryLineAmount=deferredFully||!checked?0:deliveryUnitPrice!==null&&Number.isFinite(Number(deliveredPackages))?Number(deliveredPackages)*deliveryUnitPrice:null;
            const deferButtonHtml=canManageOrders&&!item.deferred_record_id&&!checked&&requestedPackages>0?'<button type="button" class="nd-ops-delivery-defer-btn nd-ops-delivery-quick nd-ops-delivery-defer-inline" data-defer-delivery="'+esc(item.id)+'" aria-label="Одложи ставку" title="Одложи">↷ <span>Одложи</span></button>':'';
            descriptors.push({order,item,availablePackages:available,effectivePackages:deliveryPackages,packageSize:size,hasDataIssue:dataIssue,isUnavailable:unavailable,isDeferred:deferredFully});
            const deficitLabel=deficitPackages>0?packageCountLabel(deficitPackages)+' · '+packageAmountLabel(deficitPackages,size,item.package_unit):'Нема мањка';
            const targetDeferredTour=activeDeferred?state.availableTours.find(t=>String(t.id)===String(activeDeferred.ciljna_tura_id)):null,targetDeferredDate=targetDeferredTour?.datum?String(targetDeferredTour.datum).split('-').reverse().join('.')+'.':'';
            const unitLabel = item.package_unit || variant?.package_unit || variant?.unit || '';
            const comparisonHtml = deferredFully
              ? ''
              : picked + 0.000001 >= ordered && ordered > 0
                ? '<div class="nd-ops-delivery-compare"><strong>Наручено: ' + packageCountLabel(ordered) + ' (' + packageAmountLabel(ordered, size, unitLabel) + ') · Преузето: ' + packageCountLabel(picked) + ' (' + packageAmountLabel(picked, size, unitLabel) + ')</strong></div>'
                : '<div class="nd-ops-delivery-compare"><strong>Наручено: ' + packageCountLabel(ordered) + ' (' + packageAmountLabel(ordered, size, unitLabel) + ') · Преузето: ' + packageCountLabel(picked) + ' (' + packageAmountLabel(picked, size, unitLabel) + ') · Мањак из набавке: ' + packageCountLabel(Math.max(0, ordered - picked)) + ' (не предаје се)</strong></div>';            const stockMeta='Наручено: '+packageCountLabel(ordered)+' ('+packageAmountLabel(ordered,size,unitLabel)+') · Преузето: '+packageCountLabel(picked)+' ('+packageAmountLabel(picked,size,unitLabel)+')'+(ordered>picked+0.000001?' · Мањак: '+packageCountLabel(Math.max(0,ordered-picked)):'');
            const deferredBadge='';
            const shortageBadge='<span class="nd-ops-delivery-status-badge is-shortage">Мањак из набавке · не предаје се</span>';
            const confirmAction='<input type="number" class="nd-ops-delivery-qty-input" min="0" max="'+String(available)+'" step="0.001" inputmode="decimal" data-delivery-qty="'+esc(item.id)+'" value="'+String(inputValue)+'" '+(editable?'':'disabled')+'>'+deferButtonHtml+'<button type="button" class="nd-ops-delivery-confirm-btn nd-ops-delivery-quick'+(checked?' is-complete':'')+'" data-confirm-delivery="'+esc(item.id)+'" '+(editable?'':'disabled')+'>'+(checked?'✓ Готово':'Потврди')+'</button>';
            const rowActions=deferredFully?deferredBadge:picked<=0.000001?shortageBadge+deferButtonHtml:confirmAction;
            const priority=deferredFully?2:picked<=0.000001?1:0;
            const itemClass=unavailable?' is-unavailable':deferredFully?' is-deferred':picked<=0.000001?' is-shortage':available>0.000001?' is-active':' is-shortage';
            const isActive=priority===0,amountText=deferredFully||!isActive?'0 дин.':(unavailable?'—':money(deliveryLineAmount)),packBadge='';
            const packageCountText=Math.max(0,Number(ordered)||0).toLocaleString('sr-RS',{maximumFractionDigits:3});
            const packageUnitRaw=String(unitLabel||'').trim().toLocaleLowerCase('sr-RS');
            const packageUnitDisplay=/^(л|l|лит|литар|литра|литре|литара)/.test(packageUnitRaw)?'ЛИТАР':/^(кг|kg|кил)/.test(packageUnitRaw)?'КИЛОГРАМ':/^(г|g|грам)/.test(packageUnitRaw)?'ГРАМ':packageUnitRaw.toLocaleUpperCase('sr-RS');
            const packageSizeText=Number(size).toLocaleString('sr-RS',{maximumFractionDigits:3})+' '+packageUnitDisplay;
            const packageTotalText=packageAmountLabel(Math.max(0,Number(ordered)||0),size,unitLabel);
            const packSpec='<div class="nd-delivery-pack-display"><span class="nd-delivery-pack-count">'+packageCountText+' ПАКОВАЊА</span><span class="nd-delivery-pack-times">×</span><strong class="nd-delivery-pack-size">'+esc(packageSizeText)+'</strong><span class="nd-delivery-pack-total">УКУПНО '+packageTotalText+'</span><span class="nd-delivery-pack-unit-price">'+(deliveryUnitPrice!==null?money(deliveryUnitPrice)+' / паковању':'Цена паковања није доступна')+'</span></div>';
            const statusText='Нар: '+packageCountLabel(ordered)+' · Преуз: '+packageCountLabel(picked)+(ordered>picked+0.000001?' · Мањак: '+packageCountLabel(Math.max(0,ordered-picked)):'');
            const actionsHtml=isActive?'<div class="nd-stepper"><button type="button" class="nd-step-btn" data-delivery-step="'+esc(item.id)+'" data-step-delta="-1" aria-label="Смањи">−</button><input type="number" class="nd-ops-delivery-qty-input" min="0" max="'+String(available)+'" step="0.001" inputmode="decimal" data-delivery-qty="'+esc(item.id)+'" value="'+String(inputValue)+'" '+(editable?'':'disabled')+'><button type="button" class="nd-step-btn" data-delivery-step="'+esc(item.id)+'" data-step-delta="1" aria-label="Повећај">+</button></div><button type="button" class="nd-ops-delivery-confirm-btn'+(checked?' is-done':'')+'" data-confirm-delivery="'+esc(item.id)+'" '+(editable?'':'disabled')+' aria-label="Потврди физички дату количину" title="Штиклирај физички дату пакет">✓ <span>Дато</span></button>'+deferButtonHtml:(deferredFully?deferButtonHtml:'<span class="nd-ops-delivery-status-badge is-shortage">Мањак</span>'+deferButtonHtml);
            const rowHtml='<div class="nd-ops-delivery-item'+itemClass+(checked?' is-confirmed':'')+(isActive?' is-active':'')+'" data-delivery-item-card="'+esc(item.id)+'" role="group" tabindex="0" aria-label="Ставка поруџбине"><div class="nd-ops-col-product"><div class="nd-ops-product-top"><strong class="nd-ops-delivery-item-title">'+esc(product?.name||'Производ није доступан')+'</strong><span class="nd-ops-pack-badge">'+esc(packBadge)+'</span></div><div class="nd-ops-delivery-pack-spec" data-delivery-pack-spec="'+esc(item.id)+'">'+packSpec+'</div><div class="nd-ops-delivery-stock-meta">'+esc(statusText)+'</div></div><div class="nd-ops-col-price"><strong class="nd-ops-delivery-item-total" data-delivery-line-amount="'+esc(item.id)+'">'+amountText+'</strong></div><div class="nd-ops-col-actions">'+actionsHtml+'</div></div>';
            return {priority,html:rowHtml};
          });
          const sortedRows=renderedRows.sort((a,b)=>a.priority-b.priority),activeRows=sortedRows.filter(row=>row.priority===0).map(row=>row.html).join(''),inactiveRows=sortedRows.filter(row=>row.priority>0).map(row=>row.html).join('');
          const rows='<div class="nd-section-caption">Спремно за предају ('+sortedRows.filter(row=>row.priority===0).length+' ставки)</div><div class="nd-ops-delivery-items nd-delivery-active-items">'+activeRows+'</div><div class="nd-section-caption is-secondary">Не предаје се сада ('+sortedRows.filter(row=>row.priority>0).length+' ставки)</div><div class="nd-ops-delivery-items nd-delivery-inactive-items">'+inactiveRows+'</div>';
          /* Наплата приказује целу наручену вредност, не само тренутно спремну количину. */
          let orderSaleKnown=true;const orderSale=descriptors.reduce((sum,line)=>{
            if(line.isUnavailable||line.isDeferred)return sum;
            const item=line.item,size=Number(line.packageSize)||1,packages=item.stavka_cekirana===true?Math.max(0,Number(item.isporucena_kolicina)||0)/size:0,price=salePricePerPackage(item);
            if(line.hasDataIssue&&packages>0){orderSaleKnown=false;return sum}
            if(price===null||!Number.isFinite(packages)){orderSaleKnown=false;return sum}
            return sum+packages*price;
          },0);
          const orderPhone=String(order.telefon||customer?.telefon||''),orderViber=orderPhone?'<button type="button" class="nd-ops-delivery-viber" data-delivery-viber-order="'+esc(order.id)+'">Viber</button>':'';
          const buyerName=customer?.ime_prezime||('Купац #'+(order.kupac_id??'—'));
          const orderAllocations=state.procurementAllocations.filter(a=>orderItems.some(item=>productPairKey(item)===productPairKey(a)));
          const orderPicked=orderAllocations.reduce((sum,a)=>sum+Math.max(0,Number(a.preuzeto_pakovanja)||0),0),orderConfirmed=orderAllocations.reduce((sum,a)=>sum+Math.max(0,Number(a.potvrdjeno_pakovanja)||0),0);
          const orderReady=orderItems.filter(item=>Number(item.isporucena_kolicina)>0||item.stavka_cekirana===true).length;
          const orderStageHtml='<div class="nd-delivery-order-statusline"><strong class="'+(order.dostava_obradjena===true?'is-complete':'')+'">'+(order.dostava_obradjena===true?'✓ Предаја закључена':'Предаја у току')+'</strong><span>'+orderReady+' / '+orderItems.length+' ставки потврђено</span><small>Преузето '+vehicleQty(orderPicked)+' · потврђено газдинство '+vehicleQty(orderConfirmed)+' пак.</small></div>';
          return deliveryCustomerCardModule.renderDeliveryCustomerCard({html:'<section class="nd-ops-delivery-order-card" data-delivery-order-card="'+esc(order.id)+'"><header class="nd-ops-delivery-order-head"><div class="nd-ops-delivery-order-buyer"><strong>'+esc(buyerName)+'</strong><small>#'+esc(order.id)+(orderPhone?' · '+esc(phoneDisplay(orderPhone)):'')+'</small><small>'+orderItems.length+' '+(orderItems.length===1?'ставка':orderItems.length>=2&&orderItems.length<=4?'ставке':'ставки')+'</small></div><div class="nd-ops-delivery-order-head-actions">'+orderViber+'</div></header>'+orderStageHtml+
            (order.adresa_dostave?'<small class="nd-ops-delivery-order-address">Адреса: '+esc(order.adresa_dostave)+'</small>':'')+
            '<div class="nd-ops-delivery-items">'+(rows||'<small>Нема ставки у поруџбини.</small>')+'</div><footer class="nd-ops-delivery-order-payment"><span>УКУПНО ЗА НАПЛАТУ</span><strong class="nd-ops-delivery-total-value nd-ops-delivery-order-charge" data-order-charge="'+esc(order.id)+'">'+money(orderSaleKnown?orderSale:null)+'</strong></footer>'+
            '<section class="nd-ops-delivery-handover" data-delivery-handover="'+esc(order.id)+'"><header class="nd-delivery-confirm-heading"><strong>Потврда предаје купцу</strong><small>Штиклирај стварно предате ставке. Наплата се рачуна само за њих.</small></header><label>Начин наплате<select data-delivery-payment-method="'+esc(order.id)+'"><option value="gotovina">Готовина</option><option value="uplata_racun">Уплата / Рачун</option></select></label><button type="button" data-delivery-record-handover="'+esc(order.id)+'" '+(order.dostava_obradjena===true&&String(order.napomena||'').includes('[Предаја евидентирана ·')?'disabled':order.dostava_obradjena===true?'':'disabled')+'>'+(order.dostava_obradjena===true?(String(order.napomena||'').includes('[Предаја евидентирана ·')?'✓ Потврђено':'✓ Потврди предају и наплату'):'Потврди све дате ставке пре евидентирања')+'</button><small data-handover-feedback role="status">'+(order.dostava_obradjena===true?(String(order.napomena||'').includes('[Предаја евидентирана ·')?'Потврђено · предаја и наплата сачуване.':'Предате ставке су сачуване. Изабери начин наплате и потврди наплату.'):'Потврда је доступна када су ставке разрешене.')+'</small></section></section>'});
        }).join('');
        deliverySaveGroups.set(groupKey,{orders,lines:descriptors});
        const status=hasIssue?'Провери податке':checkedLines===0?'Чека потврду':checkedLines===totalLines?'Све ставке потврђене':'Делимично потврђено';
        const statusClass=hasIssue?'missing':checkedLines===totalLines?'complete':checkedLines?'partial':'neutral';
        const phone=customer?.telefon||orders[0]?.telefon||'';
        const customerOrderIds=new Set(orders.map(order=>String(order.id)));
        const customerHasActiveDeferred=state.deferredDeliveries.some(row=>customerOrderIds.has(String(row.porudzbina_id))&&['nova','odlozeno'].includes(String(row.status)));
        const customerHasShortage=orders.some(order=>state.items.some(item=>String(item.porudzbina_id)===String(order.id)&&requestedPackagesFor(item)+0.000001<Math.max(0,Number(item.package_count)||0)));
        const viberAction=(customerHasActiveDeferred||customerHasShortage)&&phone?'<button type="button" class="nd-ops-delivery-viber" data-delivery-viber-order="'+esc(orders[0].id)+'">Viber</button>':'';
        return '<article class="nd-ops-delivery-customer" data-delivery-group="'+esc(groupKey)+'" data-delivery-customer-name="'+esc(customer?.ime_prezime||('Купац #'+customerId))+'">'+orderHtml+
          (canReadProducts&&state.tour.status==='processing'?'<button type="button" class="nd-ops-delivery-check-all" data-delivery-check-all="'+esc(groupKey)+'">Штиклирај све спремне ставке</button><small class="nd-ops-delivery-feedback" data-delivery-feedback aria-live="polite">Потврда предате количине чува се по ставци.</small>':'')+
          '</article>';
      };

      const renderPointSection=(pointId,pointName,pointMeta,orders)=>{
        if(!orders.length)return '';
        const byCustomer=new Map();
        for(const order of orders){const key=String(order.kupac_id??'unknown-'+order.id);if(!byCustomer.has(key))byCustomer.set(key,[]);byCustomer.get(key).push(order)}
        const cards=[...byCustomer.entries()].map(([customerId,customerOrders])=>{const key=String(pointId)+':'+String(customerId);if(selectedDeliveryCustomerGroupKey!==null&&String(selectedDeliveryCustomerGroupKey)!==key)return '';return renderCustomerGroup(pointId,customerId,customerOrders.sort((a,b)=>Number(a.id)-Number(b.id)));}).join('');
        return '<section class="nd-ops-card nd-ops-delivery-point"><div class="nd-ops-delivery-point-head"><div><strong>'+
          esc(pointName)+'</strong><small>'+esc(pointMeta||'')+'</small></div><span>'+byCustomer.size+' купаца</span></div>'+cards+'</section>';
      };
      const pointWork=state.points.map(point=>{
        const pointOrders=state.orders.filter(order=>String(order.punkt_id??'')===String(point.id)&&orderHasDeliveryFilter(order));
        if(!pointOrders.length)return null;
        const remaining=pointOrders.filter(order=>order.dostava_obradjena!==true);
        const stop=state.tourStops.find(row=>String(row.punkt_id)===String(point.id));
        const schedule=stop?.vreme?'Време: '+stop.vreme:'';
        const customers=new Set(pointOrders.map(order=>String(order.kupac_id??'unknown-'+order.id)));
        return {point,pointOrders,remaining,customers,schedule};
      // Активан приказ доставе остаје на пункту само док има купца коме роба није предата.
      // Завршени пункт се уклања искључиво из приказа; записи и историја остају нетакнути.
      }).filter(row=>row&&row.remaining.length>0);
      if(selectedDeliveryPointId!==null&&!pointWork.some(row=>String(row.point.id)===String(selectedDeliveryPointId))){
        selectedDeliveryPointId=null;
      }
      const remainingPoints=pointWork;
      const selectedWork=selectedDeliveryPointId===null?null:remainingPoints.find(row=>String(row.point.id)===String(selectedDeliveryPointId));
      const pointSections=selectedWork
         ? (selectedDeliveryCustomerGroupKey!==null
           ? (()=>{const customerId=String(selectedDeliveryCustomerGroupKey).split(':').slice(1).join(':');const selectedOrders=selectedWork.pointOrders.filter(order=>String(order.kupac_id??'unknown-'+order.id)===customerId);return '<section class="nd-delivery-customer-detail"><button type="button" class="nd-ops-delivery-back" data-delivery-back>← Купци пункта</button>'+renderCustomerGroup(selectedWork.point.id,selectedOrders[0]?.kupac_id??customerId,selectedOrders.sort((x,y)=>Number(x.id)-Number(y.id)))+'</section>';})()
           : (()=>{const pointItems=selectedWork.pointOrders.flatMap(order=>state.items.filter(item=>String(item.porudzbina_id)===String(order.id)&&matchesDeliveryFilter(item)).map(item=>{const variant=variantMap.get(item.variant_id),size=Number(item.package_size)||Number(variant?.package_value)||1,ordered=Math.max(0,Number(item.package_count??item.broj_pakovanja??(Number(item.kolicina)/size))||0),picked=(pickupByItem.get(String(item.id))||[]).reduce((sum,row)=>sum+Math.max(0,Number(row.quantity)||0),0),deferred=state.deferredDeliveries.filter(row=>String(row.originalna_stavka_id)===String(item.id)&&['nova','odlozeno'].includes(String(row.status))).reduce((sum,row)=>sum+Math.max(0,Number(row.odlozena_kolicina)||0)/size,0),product=productMap.get(item.product_id);return {productId:item.product_id,variantId:item.variant_id,name:product?.name||'Производ није доступан',variant:variant?.name||variant?.size_label||item.package_unit||'Паковање',ordered,picked,deferred};})),summary=deliveryStockModule.summarizePointPackages(pointItems),sum=key=>summary.reduce((n,row)=>n+row[key],0),fmt=value=>value.toLocaleString('sr-RS',{maximumFractionDigits:2}),summaryHtml='',customers=[...new Map(selectedWork.pointOrders.filter(order=>order.dostava_obradjena!==true).map(order=>[String(order.kupac_id??'unknown-'+order.id),order])).values()].map(order=>{const customer=customerMap.get(order.kupac_id)||{},groupOrders=selectedWork.pointOrders.filter(row=>row.dostava_obradjena!==true&&String(row.kupac_id??'unknown-'+row.id)===String(order.kupac_id??'unknown-'+order.id)),groupKey=String(selectedWork.point.id)+':'+String(order.kupac_id??'unknown-'+order.id),lines=groupOrders.flatMap(row=>state.items.filter(item=>String(item.porudzbina_id)===String(row.id)&&matchesDeliveryFilter(item))),charged=deliveryStockModule.checkedCharge({items:lines,pricePerPackage:salePricePerPackage});return {orderId:groupKey,name:customer.ime_prezime||('Купац #'+(order.kupac_id??order.id)),activeItems:lines.filter(item=>item.status_stavke!=='upitno'&&!item.deferred_record_id).length,status:groupOrders.every(row=>row.dostava_obradjena===true)?'Предато':lines.some(item=>item.stavka_cekirana===true)?'Делимично дато':'Чека предају',chargeText:charged.known?money(charged.amount):'Провери цену',phone:customer.telefon||order.telefon||'',viber:!!(customer.telefon||order.telefon)};});return '<div class="nd-ops-delivery-point-detail">'+deliveryCustomersModule.renderDeliveryCustomers({stopName:selectedWork.point.name||('Пункт #'+selectedWork.point.id),schedule:String(selectedWork.schedule||'').replace(/^Време:\\s*/,''),summaryHtml,customers})+'</div>';})())
         : deliveryStopsModule.renderDeliveryStops(remainingPoints.map(row=>{const lines=row.remaining.flatMap(order=>state.items.filter(item=>String(item.porudzbina_id)===String(order.id)&&matchesDeliveryFilter(item))),checked=deliveryStockModule.checkedCharge({items:lines,pricePerPackage:salePricePerPackage});return {id:row.point.id,name:row.point.name,schedule:String(row.schedule||'').replace(/^Време:\\s*/,''),customerCount:row.customers.size,orderCount:row.pointOrders.length,completed:row.pointOrders.length-row.remaining.length,checkedAmount:checked.known?checked.amount:0};}));
       const assignedPointIds=new Set(state.points.map(point=>String(point.id)));
      const unassignedOrders=activeOrders.filter(order=>!order.punkt_id||!assignedPointIds.has(String(order.punkt_id)));
      const unassignedSection=selectedDeliveryPointId===null&&unassignedOrders.length?'<section class="nd-delivery-unassigned"><header><strong>Поруџбине без познатог пункта</strong><small>Потребна је провера пункта</small></header><div class="nd-delivery-unassigned-list">'+unassignedOrders.map(order=>'<div class="nd-delivery-unassigned-order"><strong>Поруџбина #'+esc(order.id)+'</strong><span>'+esc(customerMap.get(order.kupac_id)?.ime_prezime||('Купац #'+(order.kupac_id??'—')))+' · '+(state.items.filter(item=>String(item.porudzbina_id)===String(order.id)).length)+' ставки</span></div>').join('')+'</div></section>':'';
      updateDeliveryAmounts=()=>{
        let total=0,known=true;
        for(const item of state.items){
          if(item.status_stavke==='upitno')continue;
          const input=shell.querySelector('[data-delivery-qty="'+item.id+'"]'),size=Number(item.package_size);
          let packages=0,invalid=false;
          if(input){
            packages=Number(input.value);
            const line=[...deliverySaveGroups.values()].flatMap(group=>group.lines).find(row=>String(row.item.id)===String(item.id));
            invalid=!!line?.hasDataIssue||input.disabled;
          }else if(item.stavka_cekirana===true&&hasNumber(item.isporucena_kolicina)&&Number(item.isporucena_kolicina)>0&&Number.isFinite(size)&&size>0){
            packages=Number(item.isporucena_kolicina)/size;
          }
          if(invalid||!Number.isFinite(packages)||packages<0){known=false;continue}
          if(item.stavka_cekirana===true&&packages>0){if(!Number.isFinite(size)||size<=0)known=false;else {const price=salePricePerPackage(item);if(price===null)known=false;else total+=packages*price}}
        }
        const totalNode=shell.querySelector('[data-charge-total]');
        if(totalNode)totalNode.textContent=money(known?total:null);
        for(const card of shell.querySelectorAll('.nd-ops-delivery-customer')){
          const group=deliverySaveGroups.get(card.dataset.deliveryGroup);
          if(!group)continue;
          const chargePackages=(line,ownerCard)=>{
            if(line.isUnavailable||line.isDeferred)return 0;
            const item=line.item,size=Number(line.packageSize)||1;
            if(item.stavka_cekirana===true)return Math.max(0,Number(item.isporucena_kolicina)||0)/size;
            const input=ownerCard.querySelector('[data-delivery-qty="'+item.id+'"]');
            const requested=input&&Number.isFinite(Number(input.value))?Math.max(0,Number(input.value)):0;
            return item.stavka_cekirana===true?Math.min(requested||Math.max(0,Number(line.availablePackages)||0),Math.max(0,Number(line.availablePackages)||0)):0;
          };
          let sum=0,customerKnown=true;
          for(const line of group.lines){
            const lineAmountNode=card.querySelector('[data-delivery-line-amount="'+line.item.id+'"]');
            const price=salePricePerPackage(line.item),packages=chargePackages(line,card);
            if(lineAmountNode)lineAmountNode.textContent=item.stavka_cekirana!==true?'0 дин.':price===null||!Number.isFinite(packages)?'—':money(packages*price);
            if(line.hasDataIssue&&packages>0){customerKnown=false;continue}
            if(price===null||!Number.isFinite(packages)){customerKnown=false;continue}
            sum+=packages*price;
          }
          const nodes=card.querySelectorAll('[data-customer-charge]');for(const node of nodes)node.textContent=money(customerKnown?sum:null);
          card.querySelectorAll('[data-delivery-order-card]').forEach(orderCard=>{
            const orderId=String(orderCard.dataset.deliveryOrderCard),orderLines=group.lines.filter(line=>String(line.order.id)===orderId);
            let orderSum=0,orderKnown=true;
            for(const line of orderLines){
              const packages=chargePackages(line,orderCard),price=salePricePerPackage(line.item);
              if(line.hasDataIssue&&packages>0){orderKnown=false;continue}
              if(price===null||!Number.isFinite(packages)){orderKnown=false;continue}
              orderSum+=packages*price;
            }
            const amount=orderCard.querySelector('[data-order-charge]');
            if(amount)amount.textContent=orderKnown?money(orderSum):'Није доступно';
          });
        }
        const bottom=shell.querySelector('[data-delivery-bottom-bar]');
        if(bottom){
          let customerCard=selectedDeliveryCustomerGroupKey===null?null:shell.querySelector('.nd-ops-delivery-customer[data-delivery-group="'+CSS.escape(selectedDeliveryCustomerGroupKey)+'"]');
          if(!customerCard)customerCard=shell.querySelector('.nd-ops-delivery-customer');
          if(customerCard)selectedDeliveryCustomerGroupKey=customerCard.dataset.deliveryGroup||null;
          let activeTotal=0,checkedTotal=0,activeCount=0,checkedCount=0,known=true;
          const customerLines=customerCard?deliverySaveGroups.get(customerCard.dataset.deliveryGroup)?.lines||[]:[];
          const customerName=customerCard?.dataset.deliveryCustomerName||'Купац није изабран';
          const customerNode=bottom.querySelector('[data-bottom-customer]');
          if(customerNode)customerNode.textContent='ЦЕНА ЗА: '+customerName;
          const chargePackages=(line)=>{
            if(line.isUnavailable||line.isDeferred)return 0;
            const item=line.item,size=Number(line.packageSize)||1;
            if(item.stavka_cekirana===true)return Math.max(0,Number(item.isporucena_kolicina)||0)/size;
            const input=customerCard.querySelector('[data-delivery-qty="'+item.id+'"]');
            const requested=input&&Number.isFinite(Number(input.value))?Math.max(0,Number(input.value)):0;
            return item.stavka_cekirana===true?Math.min(requested||Math.max(0,Number(line.availablePackages)||0),Math.max(0,Number(line.availablePackages)||0)):0;
          };
          for(const line of customerLines){
            const item=line.item,row=customerCard.querySelector('[data-delivery-item-card="'+item.id+'"]'),input=customerCard.querySelector('[data-delivery-qty="'+item.id+'"]');
            const packages=chargePackages(line),price=salePricePerPackage(item);
            activeCount++;
            if(item.stavka_cekirana===true)checkedCount++;
            if(packages<=0)continue;
            if(line.hasDataIssue||price===null||!Number.isFinite(packages)){known=false;continue}
            activeTotal+=packages*price;
            if(item.stavka_cekirana===true){
              const deliveredPackages=Math.max(0,Number(item.isporucena_kolicina)||0)/(Number(line.packageSize)||1);
              checkedTotal+=deliveredPackages*price;
            }
            const spec=row?.querySelector('[data-delivery-pack-spec]');
            if(spec){const size=Number(line.packageSize)||1,unit=item.package_unit||'пак.';spec.textContent=packages.toLocaleString('sr-RS')+' пак. ('+packageAmountLabel(packages,size,unit)+') · '+money(price)+'/пак.';}
          }
          const totalNode=bottom.querySelector('[data-bottom-total]'),checkedNode=bottom.querySelector('[data-bottom-checked]'),countNode=bottom.querySelector('[data-bottom-count]'),diffNode=bottom.querySelector('[data-bottom-diff]'),pill=bottom.querySelector('[data-bottom-checked-pill]');
          if(totalNode)totalNode.textContent=money(known?checkedTotal:null);if(checkedNode)checkedNode.textContent=money(known?checkedTotal:null);if(countNode)countNode.textContent=checkedCount+'/'+activeCount;
          const difference=Math.max(0,activeTotal-checkedTotal),complete=known&&activeCount>0&&checkedCount===activeCount&&Math.abs(difference)<0.005;
          if(diffNode){diffNode.textContent=complete?'✓ Купац је у потпуности штиклиран':'Означено '+checkedCount+' од '+activeCount+' ставки';diffNode.classList.toggle('is-ok',complete);}
          if(pill){pill.classList.toggle('is-checked',checkedCount>0);pill.classList.toggle('is-complete',complete);}
        }
      };

      /* Filter is local display state scoped to the entire active tour. */
      const filterPairs=[...new Map(state.items.map(item=>[productPair(item),{productId:item.product_id,variantId:item.variant_id}])).values()];
      const selectedPairItems=state.items.filter(matchesDeliveryFilter);
      const filterProduct=hasDeliveryFilter()?productMap.get(String(deliveryFilterProductId)):null,filterVariant=hasDeliveryFilter()?variantMap.get(String(deliveryFilterVariantId)):null;
      const filterLabel=hasDeliveryFilter()?(filterProduct?.name||'Производ')+' · '+(filterVariant?.name||filterVariant?.size_label||'Амбалажа'):'Сви производи и амбалаже (цела тура)';
      const filterOrdered=selectedPairItems.reduce((sum,item)=>sum+Math.max(0,Number(item.package_count??item.broj_pakovanja??0)||0),0);
      const filterPicked=state.procurementAllocations.filter(row=>!hasDeliveryFilter()||(String(row.product_id)===String(deliveryFilterProductId)&&String(row.variant_id)===String(deliveryFilterVariantId))).reduce((sum,row)=>sum+Math.max(0,Number(row.preuzeto_pakovanja)||0),0);
      const filterDelivered=selectedPairItems.reduce((sum,item)=>{const v=variantMap.get(String(item.variant_id)),size=Number(item.package_size)||Number(v?.package_value)||1;return sum+(item.stavka_cekirana===true?Math.max(0,Number(item.isporucena_kolicina)||0)/size:0);},0);
      const filterDeferred=state.deferredDeliveries.filter(row=>['nova','odlozeno'].includes(String(row.status))&&selectedPairItems.some(item=>String(item.id)===String(row.originalna_stavka_id))).reduce((sum,row)=>{const item=selectedPairItems.find(x=>String(x.id)===String(row.originalna_stavka_id)),v=variantMap.get(String(item?.variant_id)),size=Number(item?.package_size)||Number(v?.package_value)||1;return sum+Math.max(0,Number(row.odlozena_kolicina)||0)/size;},0);
      const filterUnit=filterVariant?.package_unit||filterVariant?.unit||selectedPairItems[0]?.package_unit||'';
      const filterReady=Math.max(0,Math.min(filterOrdered,filterPicked)-filterDelivered-filterDeferred);
      const filterMeasure=selectedPairItems.reduce((sum,item)=>{const v=variantMap.get(String(item.variant_id)),size=Number(item.package_size)||Number(v?.package_value)||1;return sum+Math.max(0,Number(item.package_count??item.broj_pakovanja??0)||0)*size;},0);
      const filterFmt=value=>Number(value||0).toLocaleString('sr-RS',{maximumFractionDigits:3});
      const tourFilterHtml='<section class="nd-delivery-tour-filter" aria-label="Филтер производа за целу туру"><div class="nd-delivery-tour-filter-controls"><label><span>Филтер за целу туру</span><select data-delivery-tour-filter><option value="">Сви производи и амбалаже (цела тура)</option>'+filterPairs.map(pair=>{const product=productMap.get(String(pair.productId)),variant=variantMap.get(String(pair.variantId)),value=String(pair.productId??'')+'::'+String(pair.variantId??''),label=(product?.name||'Производ')+' · '+(variant?.name||variant?.size_label||'Амбалажа');return '<option value="'+esc(value)+'" '+(hasDeliveryFilter()&&value===productPair({product_id:deliveryFilterProductId,variant_id:deliveryFilterVariantId})?'selected':'')+'>'+esc(label)+'</option>';}).join('')+'</select></label><button type="button" data-delivery-filter-clear '+(hasDeliveryFilter()?'':'disabled')+'>Очисти</button></div>'+(hasDeliveryFilter()?'<div class="nd-delivery-tour-filter-summary"><strong>'+esc(filterLabel)+'</strong><span>Наручено <b>'+filterFmt(filterOrdered)+' пак.</b> · мера '+filterFmt(filterMeasure)+' '+esc(filterUnit)+'</span><span>Преузето <b>'+filterFmt(filterPicked)+' пак.</b> · спремно за предају <b>'+filterFmt(filterReady)+' пак.</b> · физички дато <b>'+filterFmt(filterDelivered)+' пак.</b></span><span>Мањак <b>'+filterFmt(Math.max(0,filterOrdered-filterPicked))+' пак.</b> · вишак <b>'+filterFmt(Math.max(0,filterPicked-filterOrdered))+' пак.</b> · одложено '+filterFmt(filterDeferred)+' пак.</span></div>':'<small>Изабери производ и амбалажу да прикажеш само ту комбинацију на свим пунктовима.</small>')+'</section>';
      body=selectedDeliveryPointId===null?(pickupAlertHtml+summary+'<div class="nd-ops-delivery-overview"><strong>'+remainingPoints.length+' пунктова на тури</strong><span>'+pointWork.filter(row=>row.remaining.length===0).length+' завршених</span></div>'+(pointSections||'')+(unassignedSection||'')):(pointSections||'');
      /* У ВОЗИЛУ — целокупно стање по активној тури, производу и амбалажи */
      const vehicleGroups=new Map();
      const ensureVehicleGroup=(productId,variantId)=>{
        const key=String(productId??'')+'::'+String(variantId??'');
        if(!vehicleGroups.has(key)){
          const product=productMap.get(productId),variant=variantMap.get(variantId);
          vehicleGroups.set(key,{key,productId,variantId,name:product?.name||'Производ није доступан',
            variant:variant?.name||variant?.size_label||'Амбалажа није наведена',
            ordered:0,requested:0,delivered:0,picked:0});
        }
        return vehicleGroups.get(key);
      };
      for(const item of state.items.filter(matchesDeliveryFilter)){
        const group=ensureVehicleGroup(item.product_id,item.variant_id);
        group.ordered+=Math.max(0,Number(item.package_count)||0);
      }
      for(const allocation of state.procurementAllocations.filter(row=>!hasDeliveryFilter()||(String(row.product_id)===String(deliveryFilterProductId)&&String(row.variant_id)===String(deliveryFilterVariantId)))){
        const group=ensureVehicleGroup(allocation.product_id,allocation.variant_id);
        const requested=Math.max(0,Number(allocation.broj_pakovanja)||0);
        const confirmed=Math.max(0,Number(allocation.potvrdjeno_pakovanja)||0);
        group.requested+=allocation.naruceno===true?requested:0;
        group.delivered+=allocation.naruceno===true?confirmed:0;
        group.picked+=Math.max(0,Number(allocation.preuzeto_pakovanja)||0);
      }
      const stockSyncSnapshot=deliveryStockModule.reconcilePackageStock({procurement:state.procurementAllocations.filter(row=>!hasDeliveryFilter()||(String(row.product_id)===String(deliveryFilterProductId)&&String(row.variant_id)===String(deliveryFilterVariantId))),items:state.items.filter(matchesDeliveryFilter).map(item=>({...item,package_size:Number(item.package_size)||Number(variantMap.get(item.variant_id)?.package_value)||1}))});
      for(const sync of stockSyncSnapshot){const group=vehicleGroups.get(String(sync.product_id??'')+'::'+String(sync.variant_id??''));if(group){group.picked=sync.picked;group.delivered=sync.delivered;group.remaining=sync.remaining;group.shortage=sync.shortage;}}
      const vehicleList=[...vehicleGroups.values()].sort((a,b)=>(a.name+' '+a.variant).localeCompare(b.name+' '+b.variant,'sr'));
      const vehicleOrdered=vehicleList.reduce((sum,g)=>sum+g.ordered,0);
      const vehicleRequested=vehicleList.reduce((sum,g)=>sum+g.requested,0);
      const vehicleDelivered=vehicleList.reduce((sum,g)=>sum+g.delivered,0);
      const vehiclePicked=vehicleList.reduce((sum,g)=>sum+g.picked,0);
      const vehicleProducts=new Map();
      vehicleList.forEach(group=>{
        const productKey=String(group.productId??'');
        if(!vehicleProducts.has(productKey))vehicleProducts.set(productKey,{productId:group.productId,name:group.name,packages:[]});
        vehicleProducts.get(productKey).packages.push(group);
      });
      const vehicleRows=[...vehicleProducts.values()].sort((a,b)=>a.name.localeCompare(b.name,'sr')).map(product=>{
        const packageMarkup=product.packages.map(group=>{
          const requestedGap=Math.max(0,group.ordered-group.requested);
          const confirmationGap=Math.max(0,group.requested-group.delivered);
          const vehicleGap=Math.max(0,group.delivered-group.picked);
          const status=group.picked>group.delivered+0.000001
            ?'Провери вишак преузимања · '+vehicleQty(group.picked-group.delivered)+' пак.'
            :requestedGap>0.000001
              ?'Није требовано од газдинства · '+vehicleQty(requestedGap)+' пак.'
              :confirmationGap>0.000001
                ?'Чека се потврда · '+vehicleQty(confirmationGap)+' пак.'
                :vehicleGap>0.000001
                  ?'Потврђено, није у возилу · '+vehicleQty(vehicleGap)+' пак.'
                  :'Количине су усклађене';
          const statusClass=group.picked>group.delivered+0.000001?'is-error':requestedGap>0.000001||confirmationGap>0.000001||vehicleGap>0.000001?'is-warning':'is-ok';
          return '<section class="nd-vehicle-package">'+
            '<div class="nd-vehicle-package-name">'+esc(group.variant)+'</div>'+
            '<div class="nd-vehicle-metrics">'+
            '<div class="nd-vehicle-metric"><small>Купци наручили</small><strong>'+vehicleQty(group.ordered)+'</strong><span>пак.</span></div>'+
            '<div class="nd-vehicle-metric"><small>Газдинствима тражено</small><strong>'+vehicleQty(group.requested)+'</strong><span>пак.</span></div>'+
            '<div class="nd-vehicle-metric"><small>Газдинства потврдила</small><strong>'+vehicleQty(group.delivered)+'</strong><span>пак.</span></div>'+
            '<div class="nd-vehicle-metric"><small>Физички преузето</small><strong>'+vehicleQty(group.picked)+'</strong><span>пак.</span></div></div>'+
            '<div class="nd-vehicle-status '+statusClass+'">'+esc(status)+'</div></section>';
        }).join('');
        return '<article class="nd-vehicle-product"><header class="nd-vehicle-product-head"><strong>'+esc(product.name)+'</strong></header>'+packageMarkup+'</article>';
      }).join('');
      const vehicleHtml='<section class="nd-vehicle-list"><div class="nd-vehicle-summary">'+
        '<div><small>Купци наручили</small><strong>'+vehicleQty(vehicleOrdered)+' пак.</strong></div>'+
        '<div><small>Газдинствима тражено</small><strong>'+vehicleQty(vehicleRequested)+' пак.</strong></div>'+
        '<div><small>Газдинства потврдила</small><strong>'+vehicleQty(vehicleDelivered)+' пак.</strong></div>'+
        '<div class="is-clear"><small>Физички преузето · у возилу</small><strong>'+vehicleQty(vehiclePicked)+' пак.</strong></div></div>'+
        (vehicleRows||'<div class="nd-ops-empty">У активној тури нема ставки производа.</div>')+
        '<p class="nd-vehicle-note">Приказ је само евиденција тренутног стања робе у возилу. Количине се овде не уносе и не мењају.</p></section>';
      const pickupAllocations=state.procurementAllocations.filter(row=>!hasDeliveryFilter()||(String(row.product_id)===String(deliveryFilterProductId)&&String(row.variant_id)===String(deliveryFilterVariantId))).slice().sort((a,b)=>String(farmMap.get(a.gazdinstvo_id)?.name||'').localeCompare(String(farmMap.get(b.gazdinstvo_id)?.name||''),'sr'));
      const pickupTotal=pickupAllocations.reduce((sum,a)=>sum+Math.max(0,Number(a.preuzeto_pakovanja)||0),0),pickupConfirmed=pickupAllocations.reduce((sum,a)=>sum+Math.max(0,Number(a.potvrdjeno_pakovanja)||0),0);
      const pickupRows=pickupAllocations.map(a=>{const product=productMap.get(a.product_id),variant=variantMap.get(a.variant_id),farm=farmMap.get(a.gazdinstvo_id),confirmed=Math.max(0,Number(a.potvrdjeno_pakovanja)||0),picked=Math.max(0,Number(a.preuzeto_pakovanja)||0),editable=canReadProducts&&state.tour.status==='processing'&&confirmed>=0;return '<article class="nd-ops-card nd-delivery-pickup-row" data-pickup-allocation="'+esc(a.id)+'"><header><strong>'+esc(farm?.name||('Газдинство #'+a.gazdinstvo_id))+'</strong><small>'+esc(product?.name||'Производ')+' · '+esc(variant?.name||variant?.size_label||'Амбалажа')+'</small></header><div class="nd-delivery-pickup-metrics"><span>Тражено <b>'+vehicleQty(a.broj_pakovanja)+'</b></span><span>Потврђено <b>'+vehicleQty(confirmed)+'</b></span><span>Преузето <b>'+vehicleQty(picked)+'</b></span></div><label class="nd-delivery-pickup-input-label">Стварно преузето (паковања)<input type="number" min="0" max="'+String(confirmed)+'" step="0.001" inputmode="decimal" data-pickup-qty="'+esc(a.id)+'" value="'+String(picked)+'" '+(editable?'':'disabled')+'></label><button type="button" class="nd-ops-delivery-confirm-btn" data-pickup-save="'+esc(a.id)+'" '+(editable?'':'disabled')+'>Сачувај преузимање</button><small data-pickup-feedback aria-live="polite"></small></article>';}).join('');
      const pickupHtml='<section class="nd-delivery-pickup-flow"><header><strong>1. Преузимање од газдинстава</strong><p>Евидентирај количину коју си стварно узео. Мањак не улази у возило и не може бити предат купцу.</p></header><div class="nd-vehicle-summary"><div><small>Потврђено од газдинстава</small><strong>'+vehicleQty(pickupConfirmed)+' пак.</strong></div><div><small>Физички преузето</small><strong>'+vehicleQty(pickupTotal)+' пак.</strong></div></div>'+(pickupFeedback?'<p class="nd-delivery-pickup-feedback" role="status">'+esc(pickupFeedback)+'</p>':'')+(pickupRows||'<div class="nd-ops-empty">Нема евидентираних требовања газдинствима за ову туру.</div>')+'<button type="button" class="nd-ops-delivery-confirm-btn nd-delivery-next-step" data-delivery-view="routes">Настави на предају купцима →</button></section>';
      const deliveryTabs='<nav class="nd-ops-delivery-tabs" aria-label="Ток доставе"><button type="button" data-delivery-view="pickup" aria-pressed="'+(deliveryView==='pickup'?'true':'false')+'" class="'+(deliveryView==='pickup'?'is-active':'')+'">1. Преузимање</button><button type="button" data-delivery-view="routes" aria-pressed="'+(deliveryView==='routes'?'true':'false')+'" class="'+(deliveryView==='routes'?'is-active':'')+'">2. Предаја купцу</button><button type="button" data-delivery-view="vehicle" aria-pressed="'+(deliveryView==='vehicle'?'true':'false')+'" class="'+(deliveryView==='vehicle'?'is-active':'')+'">У возилу</button></nav>';
      if(deliveryView==='pickup')body=pickupHtml;else if(deliveryView==='vehicle')body=pickupAlertHtml+vehicleHtml;
      body=deliveryTabs+tourFilterHtml+body;
      if(deliveryView==='routes'&&selectedDeliveryPointId!==null&&selectedDeliveryCustomerGroupKey!==null&&(()=>{const ids=selectedWork?.pointOrders.filter(order=>String(order.kupac_id??'unknown-'+order.id)===String(selectedDeliveryCustomerGroupKey).split(':').slice(1).join(':')).map(order=>String(order.id))||[];return state.items.some(item=>ids.includes(String(item.porudzbina_id))&&item.stavka_cekirana!==true&&item.status_stavke!=='upitno'&&!state.deferredDeliveries.some(row=>String(row.originalna_stavka_id)===String(item.id)&&['nova','odlozeno'].includes(String(row.status)))&&(pickupByItem.get(String(item.id))||[]).some(row=>Number(row.quantity)>0));})())body+='<div class="nd-delivery-bottom-bar" data-delivery-bottom-bar role="status" aria-live="polite"><div class="nd-delivery-bottom-inner"><div class="nd-bottom-diff" data-bottom-diff>За проверу: —</div><div class="nd-bottom-stat-group"><div class="nd-bottom-pill is-checked" data-bottom-checked-pill><span class="nd-bottom-pill-label">ЧЕКИРАНО (<span data-bottom-count>0/0</span>)</span><strong class="nd-bottom-pill-value" data-bottom-checked>0 дин.</strong></div><div class="nd-bottom-pill"><span class="nd-bottom-pill-label" data-bottom-customer>НАПЛАТА ЗА ДАТО</span><strong class="nd-bottom-pill-value" data-bottom-total>0 дин.</strong></div></div></div></div>';
      if(deliveryView==='routes'&&selectedDeliveryPointId===null)body+='<button type="button" class="nd-ops-calculator-launch" data-calculator-open>⌗ Калкулатор</button>'+
        '<div class="nd-ops-calculator-overlay" data-calculator-overlay hidden><section class="nd-ops-calculator" role="dialog" aria-modal="true" aria-labelledby="ndCalculatorTitle">'+
        '<header><strong id="ndCalculatorTitle">Калкулатор</strong><button type="button" data-calculator-close aria-label="Затвори">×</button></header>'+
        '<div class="nd-ops-calculator-screen"><small data-calculator-expression>Рачунање</small><output data-calculator-display>0</output></div>'+
        '<div class="nd-ops-calculator-keys">'+['7','8','9','÷','4','5','6','×','1','2','3','−','C','0',',','+','(',')','⌫','='].map(key=>'<button type="button" data-calculator-key="'+key+'" class="'+(['÷','×','−','+','='].includes(key)?'operator':'')+(key==='='?' equals':'')+(key==='C'?' clear':'')+'">'+key+'</button>').join('')+'</div>'+
        '<small class="nd-ops-calculator-note">Самосталан рачун · не мења износ купца нити податке туре</small></section></div>';
    }
    if(groupedOrdersView){groupedOrdersView.destroy();groupedOrdersView=null;}
    const vehicleOnly=activeTab==='delivery'&&deliveryView==='vehicle';
    shell.classList.toggle('nd-tour-ops-vehicle-only',vehicleOnly);
    shell.classList.toggle('nd-tour-ops-delivery',activeTab==='delivery');
    shell.classList.toggle('nd-ops-delivery-panel',activeTab==='delivery');
    const opsHeader=vehicleOnly
      ?'<header class="nd-ops-head nd-vehicle-head"><div><small>УТОВАР · ТУРА #'+esc(tourId)+'</small><h1>'+title+'</h1><p>'+fmtDate(state.tour.datum)+'</p></div><button type="button" data-back>← Назад</button></header>'
      :'<header class="nd-ops-head"><div><small>'+(activeTab==='report'?'ФИНАНСИЈСКИ ИЗВЕШТАЈ':'ОПЕРАТИВНИ ПРЕГЛЕД')+' · #'+esc(tourId)+'</small><h1>'+title+'</h1><p>'+fmtDate(state.tour.datum)+' · '+esc(String(state.tour.status||'').toUpperCase())+'</p><div class="nd-ops-stats"><span>'+state.orders.length+' поруџбина</span><span>'+state.items.length+' ставки</span><span>'+state.customers.length+' купаца</span></div>'+(state.tour.status==='open'&&['admin','super_admin'].includes(role)?'<button type="button" data-tour-processing '+(statusBusy?'disabled':'')+'>'+(statusBusy?'Пребацујем…':'Затвори пријем · пребаци у обраду')+'</button>':'')+'</div>'+(canReadProducts?'<button type="button" data-open-report>Финансијски извештај</button>':'')+'<button type="button" data-back>← Назад</button></header>';
    document.querySelector('.nd-workspace .nd-topbar > .nd-ops-head')?.remove();
    shell.innerHTML=opsHeader+'<section class="nd-ops-content" data-ops-content>'+body+'</section>'+(vehicleOnly?'':'<footer class="nd-ops-foot"><span>Само читање · Подаци из Supabase</span><button type="button" data-refresh>Освежи</button></footer>');
    /* Оперативни HERO се премешта у глобално заглавље да би мени и подаци туре били у истом реду. */
    const compactOpsHead=shell.querySelector('.nd-ops-head');
    compactOpsHead?.querySelector('[data-back]')?.addEventListener('click',onBack);
    compactOpsHead?.querySelector('[data-open-report]')?.addEventListener('click',()=>{if(activeTab==='report')return;returnFromReport=activeTab;activeTab='report';onSectionChange?.('report');render();});
    shell.querySelector('[data-report-print]')?.addEventListener('click',()=>window.print());
    shell.querySelectorAll('[data-delivery-check-all]').forEach(button=>button.addEventListener('click',async()=>{
      if(deliveryBusy||button.disabled||state.tour.status!=='processing')return;
      const group=deliverySaveGroups.get(String(button.dataset.deliveryCheckAll)),card=button.closest('.nd-ops-delivery-customer'),feedback=card?.querySelector('[data-delivery-feedback]');
      if(!group||!feedback)return;
      const pending=group.lines.filter(line=>!line.item.stavka_cekirana&&line.item.status_stavke!=='upitno'&&!line.item.deferred_record_id&&!line.isUnavailable&&!line.hasDataIssue&&line.availablePackages>0);
      if(!pending.length){feedback.textContent='Нема нових спремних ставки за штиклирање.';return;}
      deliveryBusy=true;button.disabled=true;button.textContent='ЧУВАМ СТАВКЕ…';let saved=0;
      try{
        for(const line of pending){
          const input=card.querySelector('[data-delivery-qty="'+line.item.id+'"]'),packages=Number(input?.value),size=Number(line.packageSize);
          if(!input||!Number.isFinite(packages)||packages<0||packages>line.availablePackages+0.000001||!Number.isFinite(size)||size<=0)continue;
          const pair=productPairKey(line.item),pool=state.procurementAllocations.filter(row=>productPairKey(row)===pair).reduce((sum,row)=>sum+Math.max(0,Number(row.preuzeto_pakovanja)||0),0),already=state.items.filter(row=>productPairKey(row)===pair).reduce((sum,row)=>sum+Math.max(0,Number(row.isporucena_kolicina)||0)/(Number(row.package_size)||Number(variantMap.get(row.variant_id)?.package_value)||1),0);
          if(already+packages>pool+0.000001)throw new Error('Недовољно физички преузете робе за '+(productMap.get(line.item.product_id)?.name||'ставку')+'.');
          const quantity=Number((packages*size).toFixed(6)),status=packages+0.000001>=line.effectivePackages?'izdato':'delimicno_izdato';
          const result=await client.from('stavke_porudzbine').update({isporucena_kolicina:quantity,stavka_cekirana:true,status_izdavanja:status}).eq('id',line.item.id).eq('tura_id',tourId).select('id,isporucena_kolicina,stavka_cekirana,status_izdavanja').maybeSingle();
          if(result.error)throw result.error;if(!result.data||result.data.stavka_cekirana!==true||Math.abs(Number(result.data.isporucena_kolicina)-quantity)>0.000001)throw new Error('База није потврдила ставку #'+line.item.id+'.');
          Object.assign(line.item,result.data);saved++;
        }
        feedback.textContent='Сачувано штиклирање: '+saved+' ставки. Проверавам завршетак поруџбине…';
        for(const order of group.orders){
          const orderLines=state.items.filter(item=>String(item.porudzbina_id)===String(order.id)),resolved=orderLines.length&&orderLines.every(item=>item.stavka_cekirana===true||item.status_stavke==='upitno'||(Number(item.kolicina_za_isporuku)<=0&&Number(item.isporucena_kolicina)<=0)||Boolean(item.deferred_record_id));
          if(resolved&&order.dostava_obradjena!==true){const update=await client.from('porudzbine').update({dostava_obradjena:true,dostava_obradjena_at:new Date().toISOString()}).eq('id',order.id).eq('dostava_obradjena',false).select('id,dostava_obradjena,dostava_obradjena_at').maybeSingle();if(update.error)throw update.error;if(update.data)Object.assign(order,update.data);}
        }
        await load();
      }catch(error){feedback.textContent='Делимично сачувано ('+saved+'). '+(error.message||String(error));}
      finally{deliveryBusy=false;if(button.isConnected){button.disabled=false;button.textContent='Штиклирај све спремне ставке';}}
    }));
    shell.querySelectorAll('[data-delivery-record-handover]').forEach(button=>button.addEventListener('click',async()=>{
      if(deliveryBusy||button.disabled||state.tour.status!=='processing')return;
      const orderId=String(button.dataset.deliveryRecordHandover),order=state.orders.find(row=>String(row.id)===orderId),section=button.closest('[data-delivery-handover]'),select=section?.querySelector('[data-delivery-payment-method]'),feedback=section?.querySelector('[data-handover-feedback]');
      if(!order||!select||!feedback)return;
      const lines=state.items.filter(item=>String(item.porudzbina_id)===orderId),unresolved=lines.filter(item=>item.stavka_cekirana!==true&&item.status_stavke!=='upitno'&&!(Number(item.kolicina_za_isporuku)<=0&&Number(item.isporucena_kolicina)<=0)&&!item.deferred_record_id);
      if(unresolved.length){feedback.textContent='Још '+unresolved.length+' ставки није потврђено. Прво евидентирај предају сваке ставке.';return;}
      if(!['gotovina','uplata_racun'].includes(select.value)){feedback.textContent='Изабери начин наплате.';return;}
      const modeLabel=select.value==='gotovina'?'Готовина':'Уплата / Рачун',already=String(order.napomena||''),stamp=new Date().toLocaleString('sr-RS'),noteEntry='[Предаја евидентирана · '+stamp+' · '+modeLabel+']';
      if(already.includes('[Предаја евидентирана ·')){feedback.textContent='Предаја и начин наплате већ су евидентирани у напомени поруџбине.';return;}
      const amount=lines.reduce((sum,item)=>{if(item.status_stavke==='upitno'||item.deferred_record_id)return sum;const size=Number(item.package_size)||Number(variantMap.get(item.variant_id)?.package_value)||1,packs=Math.max(0,Number(item.isporucena_kolicina)||0)/size,price=salePricePerPackage(item);return price!==null&&Number.isFinite(packs)?sum+packs*price:sum;},0);
      deliveryBusy=true;button.disabled=true;button.textContent='ЧУВАМ…';feedback.textContent='Чувам евиденцију предаје и начина наплате…';
      try{
        const update={dostava_obradjena:true,dostava_obradjena_at:new Date().toISOString(),napomena:(already?already+'\n':'')+noteEntry};
        if(select.value==='gotovina'){const paid=Math.max(0,Number(order.naplaceno)||0);update.naplaceno=Number((paid+amount).toFixed(2));}
        const result=await client.from('porudzbine').update(update).eq('id',order.id).select('id,dostava_obradjena,dostava_obradjena_at,napomena,naplaceno').maybeSingle();
        if(result.error)throw result.error;if(!result.data||result.data.dostava_obradjena!==true||!String(result.data.napomena||'').includes(noteEntry))throw new Error('База није потврдила евиденцију предаје.');
        Object.assign(order,result.data);feedback.textContent='Потврђено · предаја и наплата сачуване · '+modeLabel+' · '+money(amount);await load();
      }catch(error){feedback.textContent='Није сачувано: '+(error.message||String(error));}
      finally{deliveryBusy=false;if(button.isConnected){button.disabled=order.dostava_obradjena!==true;button.textContent=order.dostava_obradjena===true?'✓ Потврђено':'✓ Потврди предају и наплату';}}
    }));
    shell.querySelectorAll('[data-pickup-save]').forEach(button=>button.addEventListener('click',async()=>{
      if(deliveryBusy||button.disabled||state.tour.status!=='processing')return;
      const id=String(button.dataset.pickupSave),allocation=state.procurementAllocations.find(row=>String(row.id)===id),input=shell.querySelector('[data-pickup-qty="'+id+'"]'),feedback=button.closest('[data-pickup-allocation]')?.querySelector('[data-pickup-feedback]');
      if(!allocation||!input)return;
      const raw=input.value,value=Number(raw),confirmed=Math.max(0,Number(allocation.potvrdjeno_pakovanja)||0),pair=productPairKey(allocation);
      if(raw===''||!Number.isFinite(value)||value<0||value>confirmed+0.000001){if(feedback)feedback.textContent='Унеси стварно преузету количину од 0 до потврђених '+vehicleQty(confirmed)+' паковања.';return;}
      const otherPicked=state.procurementAllocations.filter(row=>productPairKey(row)===pair&&String(row.id)!==id).reduce((sum,row)=>sum+Math.max(0,Number(row.preuzeto_pakovanja)||0),0),confirmedPool=state.procurementAllocations.filter(row=>productPairKey(row)===pair).reduce((sum,row)=>sum+Math.max(0,Number(row.potvrdjeno_pakovanja)||0),0),deliveredPool=state.items.filter(row=>productPairKey(row)===pair).reduce((sum,row)=>{const size=Number(row.package_size)||Number(variantMap.get(row.variant_id)?.package_value)||1;return sum+Math.max(0,Number(row.isporucena_kolicina)||0)/size;},0);
      if(otherPicked+value>confirmedPool+0.000001){if(feedback)feedback.textContent='Збир преузимања не може бити већи од укупно потврђене количине за овај производ и паковање.';return;}
      if(otherPicked+value+0.000001<deliveredPool){if(feedback)feedback.textContent='Не можеш смањити преузету количину испод већ евидентиране предаје купцима ('+vehicleQty(deliveredPool)+' пак.).';return;}
      deliveryBusy=true;button.disabled=true;button.textContent='ЧУВАМ…';if(feedback)feedback.textContent='Чувам физички преузету количину…';
      try{const result=await client.from('tura_nabavka_dodele').update({preuzeto_pakovanja:Number(value.toFixed(3)),updated_at:new Date().toISOString()}).eq('id',allocation.id).eq('tura_id',tourId).select('id,preuzeto_pakovanja,updated_at').maybeSingle();if(result.error)throw result.error;if(!result.data||String(result.data.id)!==id||Math.abs(Number(result.data.preuzeto_pakovanja)-value)>0.000001)throw new Error('База није потврдила евиденцију преузимања.');Object.assign(allocation,result.data);pickupFeedback='Преузимање је сачувано. Сада можеш да наставиш на предају купцима.';await load();}
      catch(error){if(feedback)feedback.textContent='Није сачувано: '+(error.message||String(error));else showError(error);}
      finally{deliveryBusy=false;}
    }));
    shell.querySelectorAll('[data-delivery-view]').forEach(button=>button.addEventListener('click',()=>{deliveryView=['pickup','vehicle'].includes(button.dataset.deliveryView)?button.dataset.deliveryView:'routes';render();}));
    shell.querySelector('[data-delivery-tour-filter]')?.addEventListener('change',event=>{const y=window.scrollY,value=event.currentTarget.value;if(!value){deliveryFilterProductId=null;deliveryFilterVariantId=null;}else{const parts=value.split('::');deliveryFilterProductId=parts[0];deliveryFilterVariantId=parts.slice(1).join('::');}selectedDeliveryPointId=null;selectedDeliveryCustomerGroupKey=null;render();window.scrollTo(0,y);});
    shell.querySelector('[data-delivery-filter-clear]')?.addEventListener('click',()=>{if(deliveryFilterProductId===null||deliveryFilterVariantId===null)return;const y=window.scrollY;deliveryFilterProductId=null;deliveryFilterVariantId=null;selectedDeliveryPointId=null;selectedDeliveryCustomerGroupKey=null;render();window.scrollTo({top:y,behavior:'instant'});});
    shell.querySelector('[data-report-back]')?.addEventListener('click',()=>{activeTab=['orders','products','delivery','traceability'].includes(returnFromReport)?returnFromReport:'orders';onSectionChange?.(activeTab);render();});
    const calcOverlay=shell.querySelector('[data-calculator-overlay]'),calcDisplay=shell.querySelector('[data-calculator-display]'),calcCaption=shell.querySelector('[data-calculator-expression]');
    const updateCalc=()=>{if(calcDisplay)calcDisplay.textContent=calculatorExpression.replace(/\./g,',')||'0';};
    const closeCalc=()=>{if(calcOverlay)calcOverlay.hidden=true;};
    shell.querySelector('[data-calculator-open]')?.addEventListener('click',()=>{if(calcOverlay){calcOverlay.hidden=false;updateCalc();shell.querySelector('[data-calculator-close]')?.focus();}});
    shell.querySelector('[data-calculator-close]')?.addEventListener('click',closeCalc);
    calcOverlay?.addEventListener('click',event=>{if(event.target===calcOverlay)closeCalc();});
    shell.querySelectorAll('[data-calculator-key]').forEach(button=>button.addEventListener('click',()=>{
      const key=button.dataset.calculatorKey;
      if(key==='C'){calculatorExpression='0';calculatorJustEvaluated=false;if(calcCaption)calcCaption.textContent='Рачунање';updateCalc();return;}
      if(key==='⌫'){calculatorExpression=calculatorExpression.length>1?calculatorExpression.slice(0,-1):'0';calculatorJustEvaluated=false;updateCalc();return;}
      if(key==='='){try{const result=calculateDeliveryExpression(calculatorExpression);calculatorExpression=String(Number(result.toPrecision(12)));calculatorJustEvaluated=true;if(calcCaption)calcCaption.textContent='Резултат';updateCalc();}catch(error){if(calcCaption)calcCaption.textContent=error.message||'Провери израз';}return;}
      const operator=['+','−','×','÷'].includes(key);
      if(calculatorJustEvaluated&&!operator&&key!==')')calculatorExpression='0';
      calculatorJustEvaluated=false;
      if(calculatorExpression==='0'&&!operator&&![')',','].includes(key))calculatorExpression=key;else calculatorExpression+=key;
      if(calcCaption)calcCaption.textContent='Рачунање';updateCalc();
    }));
    shell.querySelector('[data-tour-processing]')?.addEventListener('click', async event => {
      const button = event.currentTarget;
      if (statusBusy || state.tour.status !== 'open' || !['admin','super_admin'].includes(role)) return;
      statusBusy = true; button.disabled = true; button.textContent = 'Пребацујем…';
      try {
        const {data,error} = await client.from('ture').update({status:'processing'}).eq('id',tourId).eq('status','open').select('id,status').maybeSingle();
        if (error) throw error;
        if (!data || data.status !== 'processing') throw new Error('База није потврдила промену статуса. Освежи туру и провери тренутно стање.');
        state.tour.status = data.status;
        statusBusy = false;
        await load();
      } catch (error) { statusBusy = false; showError(error); }
    });
    if(activeTab==='orders'){
      import('./orders/tour-orders-grouped-view.js?v=1.3.26').then(mod=>{
        if(disposed || activeTab!=='orders') return;
        const target=shell.querySelector('[data-grouped-orders-root]');
        if(!target) return;
        groupedOrdersView=mod.mountTourOrdersGroupedView({root:target,client,orders:state.orders,items:state.items,customers:state.customers,points:state.points,products:state.products,variants:state.variants,procurementAllocations:state.procurementAllocations,tourId,tourStops:state.tourStops,deferredDeliveries:state.deferredDeliveries,availableTours:state.availableTours,canManage:canManageOrders,onOpenOrder:async orderId=>{try{const sheet=await orderSheetPromise;await sheet.open(orderId)}catch(error){showError(error)}},onRefresh:()=>load(),onViberOrder:sendDeferredOrderViber});
      }).catch(showError);
    }
    shell.querySelectorAll('[data-delivery-viber-order]').forEach(button=>button.addEventListener('click',async()=>{
      const orderId=String(button.dataset.deliveryViberOrder),order=state.orders.find(row=>String(row.id)===orderId);
      if(!order)return;
      const buyer=state.customers.find(row=>String(row.id)===String(order.kupac_id))||{};
      const raw=String(order.telefon||buyer.telefon||''),digits=raw.replace(/[^0-9]/g,''),phone=digits?(digits.startsWith('00')?digits.slice(2):digits.startsWith('0')?'381'+digits.slice(1):digits.startsWith('381')?digits:'381'+digits):'';
      if(!phone){showError(new Error('За Viber поруку није евидентиран телефон купца.'));return;}
      const orderLines=state.items.filter(line=>String(line.porudzbina_id)===orderId),activeDeferred=state.deferredDeliveries.filter(row=>String(row.porudzbina_id)===orderId&&['nova','odlozeno'].includes(String(row.status)));
      const productMap=new Map(state.products.map(row=>[String(row.id),row])),variantMap=new Map(state.variants.map(row=>[String(row.id),row])),targetTours=new Map(state.availableTours.map(row=>[String(row.id),row]));
      const missing=[],deferredLines=[],delivered=[];let total=0,totalKnown=true;
      for(const line of orderLines){const product=productMap.get(String(line.product_id)),variant=variantMap.get(String(line.variant_id)),size=Number(line.package_size)||Number(variant?.package_value)||1,unit=line.package_unit||variant?.package_unit||variant?.unit||'пак.',original=Math.max(0,Number(line.package_count)||0),current=Math.max(0,Number(requestedPackagesFor(line))||0),price=salePricePerPackage(line),name=product?.name||'Производ',packageText=(Number.isFinite(size)?fmtQty(1,size,unit).replace(/^1\s*/, ''):unit)||'Амбалажа';
        const defRows=activeDeferred.filter(row=>String(row.originalna_stavka_id)===String(line.id)),defQty=defRows.reduce((sum,row)=>sum+Math.max(0,Number(row.odlozena_kolicina)||0)/size,0);
        for(const deferred of defRows){const target=targetTours.get(String(deferred.ciljna_tura_id)),date=target?.datum?new Intl.DateTimeFormat('sr-RS',{weekday:'long',day:'numeric',month:'numeric',year:'numeric',timeZone:'Europe/Belgrade'}).format(new Date(target.datum+'T12:00:00')):'датум није евидентиран';deferredLines.push('- '+name+' ('+packageText+') — '+fmtQty(Number(deferred.odlozena_kolicina)/size,1,unit)+' (пребачено за Туру '+String(target?.id??deferred.ciljna_tura_id)+' — '+date+')');}
        const permanent=Math.max(0,original-current-defQty);if(permanent>0.000001)missing.push('- '+name+' ('+packageText+') — '+fmtQty(permanent,1,'пак.'));
        if(current>0){if(price!==null&&Number.isFinite(price)){const amount=current*price;delivered.push('- '+name+' ('+packageText+') — '+fmtQty(current,1,'пак.')+' ('+money(amount)+')');total+=amount;}else{delivered.push('- '+name+' ('+packageText+') — '+fmtQty(current,1,'пак.')+' (цена није евидентирана)');totalKnown=false;}}
      }
      const point=state.points.find(row=>String(row.id)===String(order.punkt_id)),stop=state.tourStops.find(row=>String(row.punkt_id)===String(order.punkt_id)),pointLine=delivered.length&&order.punkt_id?'\nПункт и време доставе: '+(point?.name||'Пункт није наведен')+' — '+(stop?.vreme||'време није наведено'):'';
      const message='Поштовање '+(buyer.ime_prezime||'')+', желим само да Вас обавестим о изменама у Вашој поруџбини за ову туру:'+(missing.length?'\n\nНеће бити преузето:\n'+missing.join('\n'):'')+(deferredLines.length?'\n\nОдложено за следећу туру:\n'+deferredLines.join('\n'):'')+'\n\nБиће преузето:\n'+(delivered.length?delivered.join('\n'):'Нема преосталих ставки за испоруку у овој тури.')+'\n\nУкупно за доставу: '+(delivered.length?(totalKnown?money(total):'провери цену ставки'):'0 дин')+pointLine+'\nХвала на разумевању — Наручи домаће.';
      try{await navigator.clipboard.writeText(message);}catch(_){window.prompt('Копирај Viber поруку:',message);}window.location.href='viber://chat?number='+encodeURIComponent(phone);
    }));
    shell.querySelectorAll('[data-open-order]').forEach(button=>button.addEventListener('click',async()=>{
      if(button.disabled)return;
      button.disabled=true;
      try { const sheet=await orderSheetPromise; await sheet.open(button.dataset.openOrder); }
      catch(error) { button.disabled=false; showError(error); }
    }));
    shell.querySelectorAll('[data-delivery-open-point],[data-delivery-stop]').forEach(button=>button.addEventListener('click',()=>{
      if(deliveryBusy||button.disabled)return;
      selectedDeliveryPointId=String(button.dataset.deliveryOpenPoint||button.dataset.deliveryStop);
      selectedDeliveryCustomerGroupKey=null;
      render();
    }));
    shell.querySelectorAll('[data-delivery-customer]').forEach(button=>button.addEventListener('click',event=>{
      event.preventDefault();selectedDeliveryCustomerGroupKey=String(button.dataset.deliveryCustomer);render();
    }));
    shell.querySelectorAll('[data-delivery-customers-back]').forEach(button=>button.addEventListener('click',()=>{selectedDeliveryCustomerGroupKey=null;render();}));
    shell.querySelectorAll('[data-delivery-call]').forEach(link=>link.addEventListener('click',event=>event.stopPropagation()));
    shell.querySelectorAll('[data-delivery-customer-viber]').forEach(button=>button.addEventListener('click',event=>{event.stopPropagation();const group=String(button.dataset.deliveryCustomerViber);const match=[...deliverySaveGroups.entries()].find(([key])=>key===group);if(match){const order=match[1].orders[0];shell.querySelector('[data-delivery-viber-order="'+order.id+'"]')?.click();}}));
    shell.querySelector('[data-delivery-back]')?.addEventListener('click',()=>{
      if(deliveryBusy)return;
      if(selectedDeliveryCustomerGroupKey!==null)selectedDeliveryCustomerGroupKey=null;else selectedDeliveryPointId=null;
      render();
    });
    if(updateDeliveryAmounts){
      shell.querySelectorAll('[data-delivery-qty]').forEach(input=>{
        input.addEventListener('input',updateDeliveryAmounts);
        input.addEventListener('change',async()=>{
          updateDeliveryAmounts();
          if(deliveryBusy||input.disabled||state.tour.status!=='processing')return;
          const line=[...deliverySaveGroups.values()].flatMap(group=>group.lines).find(row=>String(row.item.id)===String(input.dataset.deliveryQty));
          if(!line||line.item.stavka_cekirana===true||line.item.deferred_record_id)return;
          const packages=Number(input.value),size=Number(line.packageSize);
          if(input.value===''||!Number.isFinite(packages)||packages<0||packages>line.availablePackages+0.000001||!Number.isFinite(size)||size<=0)return;
          const quantity=Number((packages*size).toFixed(6));
          deliveryBusy=true;input.disabled=true;
          try{
            const saved=await client.from('stavke_porudzbine').update({kolicina_za_isporuku:quantity}).eq('id',line.item.id).eq('tura_id',tourId).select('id,kolicina_za_isporuku').maybeSingle();
            if(saved.error)throw saved.error;
            if(!saved.data||saved.data.kolicina_za_isporuku===null||Math.abs(Number(saved.data.kolicina_za_isporuku)-quantity)>0.000001)throw new Error('Количина није потврђена у бази.');
            Object.assign(line.item,saved.data);line.effectivePackages=packages;
            const status=input.closest('.nd-ops-delivery-customer')?.querySelector('[data-delivery-feedback]');
            if(status)status.textContent='Количина је сачувана.';
          }catch(error){const status=input.closest('.nd-ops-delivery-customer')?.querySelector('[data-delivery-feedback]');if(status)status.textContent='Количина није сачувана: '+(error.message||String(error));}
          finally{deliveryBusy=false;input.disabled=false;}
        });
      });
      shell.querySelectorAll('[data-fill-delivery]').forEach(button=>{
        button.addEventListener('click',()=>{
          if(button.disabled||deliveryBusy)return;
          const input=shell.querySelector('[data-delivery-qty="'+button.dataset.fillDelivery+'"]');
          if(!input||input.disabled)return;
          input.value=input.max;
          input.dispatchEvent(new Event('input',{bubbles:true}));
          input.dispatchEvent(new Event('change',{bubbles:true}));
          button.textContent='Количина је спремна за чување';
          button.classList.add('is-filled');
        });
      });
      shell.querySelectorAll('.nd-ops-delivery-customer').forEach(card=>card.addEventListener('click',()=>{selectedDeliveryCustomerGroupKey=card.dataset.deliveryGroup||null;updateDeliveryAmounts();}));
      updateDeliveryAmounts();
    }
    shell.querySelectorAll('[data-delivery-step]').forEach(button=>button.addEventListener('click',()=>{if(deliveryBusy||button.disabled)return;const id=String(button.dataset.deliveryStep),input=shell.querySelector('[data-delivery-qty="'+id+'"]');if(!input||input.disabled)return;const max=Number(input.max),current=Number(input.value)||0,delta=Number(button.dataset.stepDelta)||0;input.value=deliveryStockModule.clampDeliveryPackages(current+delta,Number.isFinite(max)?max:current+delta);input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));}));
    shell.querySelectorAll('[data-defer-delivery]').forEach(button=>{
      button.addEventListener('click',()=>{
        if(deliveryBusy||button.disabled)return;
        const itemId=String(button.dataset.deferDelivery);
        const group=deliverySaveGroups.get(button.closest('.nd-ops-delivery-customer')?.dataset.deliveryGroup);
        const line=group?.lines.find(row=>String(row.item.id)===itemId);
        if(!line){showError(new Error('Ставка није пронађена у активном приказу доставе.'));return;}
        const order=line.order,customer=state.customers.find(row=>String(row.id)===String(order.kupac_id))||{};
        const product=state.products.find(row=>String(row.id)===String(line.item.product_id))||{};
        const variant=state.variants.find(row=>String(row.id)===String(line.item.variant_id))||{};
        const already=state.deferredDeliveries.filter(row=>String(row.originalna_stavka_id)===itemId).reduce((sum,row)=>sum+Math.max(0,Number(row.odlozena_kolicina)||0),0);
        const remaining=Math.max(0,Number(line.effectivePackages)||0);
        const defaultQty=Math.max(1,Math.min(remaining,Math.ceil(Math.max(0,Number(line.orderedPackages||0)-remaining))));
        const overlay=document.createElement('div');overlay.className='nd-go-shortage-modal-backdrop';
        overlay.innerHTML='<section class="nd-go-shortage-modal" role="dialog" aria-modal="true" aria-label="Одложена испорука"><header><div><span>ОДЛОЖЕНА ИСПОРУКА</span><h2>'+esc(customer.ime_prezime||('Купац #'+order.kupac_id))+' · ТУРА '+esc(state.tour.naziv||tourId)+'</h2><strong>'+esc(product.name||'Производ')+' · '+esc(variant.name||variant.size_label||((line.item.package_size||'')+' '+(line.item.package_unit||'')))+'</strong></div><button type="button" data-defer-close aria-label="Затвори">×</button></header><div class="nd-go-shortage-modal-list"><p>Наручено '+esc(line.orderedPackages||line.item.package_count)+' паковања. За испоруку остаје '+esc(remaining)+' пак.</p><label>Количина за одлагање <input type="number" min="1" max="'+esc(remaining)+'" step="1" value="'+esc(defaultQty)+'" data-defer-qty></label><label>ИЗАБЕРИ ТУРУ <select data-defer-tour><option value="">Изабери туру</option>'+state.availableTours.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.naziv||('Тура '+t.id))+' · '+esc(t.datum||'')+'</option>').join('')+'</select></label><p data-defer-summary>Остатак за ову туру: '+esc(Math.max(0,remaining-defaultQty))+' пак.</p><small>Оригинална наручена количина остаје непромењена.</small></div><footer><button type="button" data-defer-close>Откажи</button><button type="button" data-defer-save>Одложи '+esc(defaultQty)+' паковања</button></footer></section>';
        shell.append(overlay);
        const qty=overlay.querySelector('[data-defer-qty]'),tour=overlay.querySelector('[data-defer-tour]'),summary=overlay.querySelector('[data-defer-summary]'),save=overlay.querySelector('[data-defer-save]');
        const refresh=()=>{const n=Math.max(0,Math.min(remaining,Math.floor(Number(qty.value)||0)));summary.textContent='Остатак за ову туру: '+(remaining-n).toLocaleString('sr-RS')+' пак.';save.textContent='Одложи '+n.toLocaleString('sr-RS')+' паковања';save.disabled=n<1||!tour.value||n>remaining;};
        qty.addEventListener('input',refresh);tour.addEventListener('change',refresh);refresh();
        overlay.querySelectorAll('[data-defer-close]').forEach(x=>x.addEventListener('click',()=>overlay.remove()));
        save.addEventListener('click',async()=>{
          const packs=Math.floor(Number(qty.value)),target=state.availableTours.find(row=>String(row.id)===String(tour.value));
          if(deliveryBusy||!target||!Number.isInteger(packs)||packs<1||packs>remaining)return;
          const size=Number(line.packageSize);if(!Number.isFinite(size)||size<=0){summary.textContent='Није могуће одложити: недостаје исправна величина паковања.';return;}
          deliveryBusy=true;save.disabled=true;save.textContent='ЧУВАМ…';
          let insertedId=null;
          try{
            const deferredAmount=Number((packs*size).toFixed(6)),newAmount=Number(((remaining-packs)*size).toFixed(6)),alreadyDelivered=Math.max(0,Number(line.item.isporucena_kolicina)||0)/size;if(remaining-packs+0.000001<alreadyDelivered){summary.textContent='Количина за доставу не може бити мања од већ предате количине ('+packageCountLabel(alreadyDelivered)+' пак.).';save.disabled=false;save.textContent='Исправи количину';return;}
            const created=await client.from('odlozene_isporuke').insert({originalna_stavka_id:Number(line.item.id),porudzbina_id:Number(order.id),izvorna_tura_id:Number(tourId),ciljna_tura_id:Number(target.id),odlozena_kolicina:deferredAmount,status:'odlozeno'}).select('id,originalna_stavka_id,porudzbina_id,izvorna_tura_id,ciljna_tura_id,odlozena_kolicina,status').single();
            if(created.error)throw created.error;if(!created.data)throw new Error('База није потврдила одложену ставку.');
            insertedId=created.data.id;
            const updated=await client.from('stavke_porudzbine').update({kolicina_za_isporuku:newAmount,...(packs>=remaining?{status_izdavanja:'ceka_izdavanje'}:{})}).eq('id',line.item.id).eq('tura_id',tourId).select('id,kolicina_za_isporuku,status_izdavanja').single();
            if(updated.error)throw updated.error;if(!updated.data||Math.abs(Number(updated.data.kolicina_za_isporuku)-newAmount)>0.000001)throw new Error('Измена изворне количине није потврђена.');
            Object.assign(line.item,updated.data);overlay.remove();await load();
          }catch(error){
            if(insertedId!==null){try{await client.from('odlozene_isporuke').delete().eq('id',insertedId).eq('status','odlozeno')}catch(_){ }}
            summary.textContent='Није сачувано: '+(error.message||String(error));save.disabled=false;save.textContent='Покушај поново';
          }finally{deliveryBusy=false;}
        });
      });
    });
    shell.querySelectorAll('[data-delivery-item-card]').forEach(itemCard=>{
      const focusQuantity=event=>{
        if(event.type==='click'&&event.target.closest('button,a,input,label'))return;
        if(event.type==='keydown'&&!['Enter',' '].includes(event.key))return;
        if(event.type==='keydown')event.preventDefault();
        itemCard.querySelector('[data-delivery-qty]')?.focus();
      };
      itemCard.addEventListener('click',focusQuantity);
      itemCard.addEventListener('keydown',focusQuantity);
    });
    shell.querySelectorAll('[data-confirm-delivery]').forEach(button=>{
      button.addEventListener('click',async()=>{
        if(deliveryBusy||state.tour.status!=='processing'||button.disabled)return;
        const itemId=button.dataset.confirmDelivery;
        const group=deliverySaveGroups.get(button.closest('.nd-ops-delivery-customer')?.dataset.deliveryGroup);
        const line=group?.lines.find(row=>String(row.item.id)===String(itemId));
        const card=button.closest('.nd-ops-delivery-customer'),feedback=card?.querySelector('[data-delivery-feedback]');
        const input=card?.querySelector('[data-delivery-qty="'+itemId+'"]');
        if(!line||!input)return;
        if(line.item.status_stavke==='upitno'){if(feedback)feedback.textContent='Ова ставка је означена као УПИТНО и не може да се потврди у достави.';return;}
        const packages=Number(input.value);
        let confirmationSaved=false;
        try{
          if(line.hasDataIssue)throw new Error('Постоји неусаглашеност у расподели. Ставка није потврђена.');
          if(!Number.isFinite(packages)||packages<0||packages>line.availablePackages+0.000001)
            throw new Error('Унеси количину до наручене количине.');
          const pair=productPairKey(line.item),poolLimit=state.procurementAllocations.filter(row=>productPairKey(row)===pair).reduce((sum,row)=>sum+Math.max(0,Number(row.preuzeto_pakovanja)||0),0);
          const packageSize=Number(line.item.package_size)||Number(state.variants.find(v=>String(v.id)===String(line.item.variant_id))?.package_value)||1;
          const alreadyDelivered=state.items.filter(row=>productPairKey(row)===pair).reduce((sum,row)=>sum+(Number(row.isporucena_kolicina)||0)/(Number(row.package_size)||Number(state.variants.find(v=>String(v.id)===String(row.variant_id))?.package_value)||1),0);
          const currentDelivered=(Number(line.item.isporucena_kolicina)||0)/packageSize;
          if(alreadyDelivered-currentDelivered+packages>poolLimit+0.000001)
            throw new Error('Недовољно преузете робе. Физички је преузето '+packageCountLabel(poolLimit)+'. Изабери мању количину или другог купца.');
          if(!Number.isFinite(line.packageSize)||line.packageSize<=0)throw new Error('Недостаје величина паковања за ову ставку.');
          deliveryBusy=true;button.disabled=true;button.textContent='ЧУВАМ ПОТВРДУ…';
          if(feedback)feedback.textContent='Чувам предату количину и проверавам одговор базе…';
          const baseQuantity=Number((packages*line.packageSize).toFixed(6));
          const issueStatus=packages+0.000001>=line.effectivePackages?'izdato':'delimicno_izdato';
          if(line.item.deferred_record_id){
            if(Math.abs(packages-line.effectivePackages)>0.000001)throw new Error('Пренета ставка се потврђује у целој одложеној количини. Унеси '+packageCountLabel(line.effectivePackages)+'.');
            const result=await client.from('odlozene_isporuke').update({status:'isporuceno'}).eq('id',line.item.deferred_record_id).eq('status','odlozeno').select('id,status').maybeSingle();
            if(result.error)throw result.error;
            if(!result.data||String(result.data.id)!==String(line.item.deferred_record_id)||result.data.status!=='isporuceno')throw new Error('База није потврдила испоруку пренете ставке.');
            Object.assign(line.item,{isporucena_kolicina:baseQuantity,stavka_cekirana:true,status_izdavanja:'izdato'});
          }else{
            const result=await client.from('stavke_porudzbine').update({
              isporucena_kolicina:baseQuantity,stavka_cekirana:true,status_izdavanja:issueStatus
            }).eq('id',line.item.id).eq('tura_id',tourId)
              .select('id,isporucena_kolicina,stavka_cekirana,status_izdavanja').maybeSingle();
            if(result.error)throw result.error;
            if(!result.data||result.data.stavka_cekirana!==true||result.data.status_izdavanja!==issueStatus||
              Math.abs(Number(result.data.isporucena_kolicina)-baseQuantity)>0.000001)
              throw new Error('База није потврдила количину за ставку #'+line.item.id+'.');
            Object.assign(line.item,result.data);
          }
          const orderItems=state.items.filter(item=>String(item.porudzbina_id)===String(line.order.id));
          /* Завршетак купца: све стварно предате ставке су потврђене, а ставке
             са нулом за ову туру (мањак/није преузето) не држе купца отвореним. */
          const orderResolved=orderItems.length&&orderItems.every(item=>{
            if(item.stavka_cekirana===true)return true;
            if(item.status_stavke==='upitno')return true;
            const deliveryQty=item.kolicina_za_isporuku;
            const noDeliveryForTour=deliveryQty!==null&&deliveryQty!==undefined&&deliveryQty!==''&&Number.isFinite(Number(deliveryQty))&&Number(deliveryQty)<=0;
            const deliveredQty=Math.max(0,Number(item.isporucena_kolicina)||0);
            const deferredDone=Boolean(item.deferred_record_id);
            return (noDeliveryForTour&&deliveredQty<=0.000001)||deferredDone;
          });
          if(orderResolved){
            const savedOrder=await client.from('porudzbine').update({
              dostava_obradjena:true,dostava_obradjena_at:new Date().toISOString()
            }).eq('id',line.order.id).eq('dostava_obradjena',false)
              .select('id,dostava_obradjena,dostava_obradjena_at').maybeSingle();
            if(savedOrder.error)throw savedOrder.error;
            if(savedOrder.data)Object.assign(line.order,savedOrder.data);
            else{
              const verify=await client.from('porudzbine').select('id,dostava_obradjena,dostava_obradjena_at').eq('id',line.order.id).maybeSingle();
              if(verify.error||verify.data?.dostava_obradjena!==true)
                throw new Error('Ставка је сачувана, али база није потврдила завршетак поруџбине #'+line.order.id+'. Ставка остаје сачувана ради провере.');
              Object.assign(line.order,verify.data);
            }
          }
          confirmationSaved=true;
          button.classList.add('is-done');
          button.textContent='✓';
          button.disabled=true;
          input.disabled=true;
          card.querySelector('[data-delivery-item-card="'+itemId+'"]')?.classList.add('is-confirmed');
          if(feedback)feedback.textContent='Предата количина је сачувана. Купац је закључен за ову туру и неће се поново појавити као незавршен.';
          await load();
        }catch(error){
          if(feedback)feedback.textContent='Потврда није завршена: '+(error.message||String(error));
          else showError(error);
        }finally{
          deliveryBusy=false;
          if(button.isConnected){button.disabled=confirmationSaved;button.textContent=confirmationSaved?'✓':'Понови потврду';}
        }
      });
    });
    shell.querySelectorAll('[data-open-procurement-product]').forEach(card=>{
      const open=()=>{const productId=card.dataset.openProcurementProduct;if(productId)onOpenProcurement?.(productId);};
      card.addEventListener('click',open);
      card.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();open();}});
    });
    shell.querySelector('[data-refresh]')?.addEventListener('click',async e=>{e.currentTarget.disabled=true;try{await load()}catch(error){showError(error)}finally{if(e.currentTarget)e.currentTarget.disabled=false}});
    const topbar=document.querySelector('.nd-workspace .nd-topbar');
    if(activeTab==='delivery'&&compactOpsHead){compactOpsHead.classList.add('nd-ops-delivery-local-head');shell.prepend(compactOpsHead);}
    else if(topbar&&compactOpsHead)topbar.append(compactOpsHead);
  }
  function showError(error){document.querySelector('.nd-workspace .nd-topbar > .nd-ops-head')?.remove();shell.innerHTML='<div class="nd-ops-error"><strong>Подаци нису учитани</strong><p>'+esc(error.message||String(error))+'</p><button type="button" data-back>Назад</button></div>';shell.querySelector('[data-back]').addEventListener('click',onBack)}
  try { await load(); } catch(error) { showError(error); }
  return { destroy(){disposed=true;loadToken++;if(groupedOrdersView)groupedOrdersView.destroy();orderSheetPromise.then(sheet=>sheet.destroy()).catch(()=>{});root.replaceChildren();} };
}
