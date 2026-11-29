(() => {
'use strict';

// Тачке и редослед доставне руте — изричито задати координатама.
const points = [
  {name:'Мали Мокри Луг',lat:44.7606,lng:20.5317},
  {name:'Лермонтова',lat:44.7822,lng:20.4835},
  {name:'Бањица – тржни центар',lat:44.7568,lng:20.4748},
  {name:'Спортски центар',lat:44.7625,lng:20.4776},
  {name:'Стадион Црвене звезде',lat:44.7834,lng:20.4648},
  {name:'Аутокоманда',lat:44.7894,lng:20.4664},
  {name:'Правни факултет',lat:44.8074,lng:20.4728},
  {name:'Цвијићева',lat:44.8125,lng:20.4742},
  {name:'Владе Дивљана',lat:44.8089,lng:20.4751},
  {name:'Богословија – по избору, или круг код Владе Дивљана',lat:44.8128,lng:20.4825,optional:true},
  {name:'Вуков споменик',lat:44.8055,lng:20.4773},
  {name:'Зелени венац',lat:44.8147,lng:20.4575},
  {name:'Бранков мост',lat:44.8153,lng:20.4508},
  {name:'Ушће',lat:44.8194,lng:20.4436},
  {name:'Тошин бунар',lat:44.8185,lng:20.4152},
  {name:'Стадион Радничког',lat:44.8158,lng:20.4055},
  {name:'Лидл код кружног тока „Милош Велики“',lat:44.7988,lng:20.3885},
  {name:'Скрећемо десно за Сурчин',lat:44.7945,lng:20.3760}
];

const map=L.map('routeMap',{scrollWheelZoom:true,zoomControl:true}).setView([44.807,20.456],12);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{
  maxZoom:19,attribution:'&copy; OpenStreetMap'
}).addTo(map);

// Права линија између узастопних пунктова, не аутоматско навођење кроз улице/паркове.
const routeLine=L.polyline(points.map(p=>[p.lat,p.lng]),{
  color:'#1b4332',weight:4,opacity:.86
}).addTo(map);
const markers=[],list=document.getElementById('pointList'),status=document.getElementById('searchStatus');
let selected=-1,userMarker=null;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const distanceKm=(a,b)=>{
  const rad=Math.PI/180,R=6371,dLat=(b.lat-a.lat)*rad,dLng=(b.lng-a.lng)*rad;
  const x=Math.sin(dLat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dLng/2)**2;
  return 2*R*Math.asin(Math.sqrt(x));
};
function pointPopup(p,i,confirmed=false){
  const saved=confirmed?'<div class="route-point-confirmed">✓ Избор овог пункта је запамћен на овом уређају.</div>':'<button type="button" class="route-point-confirm" data-confirm-point="'+i+'">Потврди избор пункта</button>';
  return '<div class="route-point-popup"><span class="route-point-kicker">ПУНКТ '+(i+1)+' ОД 18</span><strong>'+esc(p.name)+'</strong><div class="route-point-coords">Координате: '+p.lat.toFixed(4)+', '+p.lng.toFixed(4)+'</div><p class="route-point-viber">Тачно време доставе објављује се у Viber заједници тек када се прикупе све поруџбине и одреди где се иде и којим редоследом, односно рутом. До тада тачна сатница није позната.</p><p class="route-point-rules">Преузимање је на пункту у Београду. Нема доставе на кућну адресу нити уласка у зграде или станове.</p>'+saved+(confirmed?'<div class="route-point-next"><a href="ponuda.html">Погледај понуду</a><a href="korpa.html">Отвори корпу</a><a href="mesta-preuzimanja.html">Потврди пункт за поруџбину</a></div>':'')+'</div>';
}
function confirmPoint(i,marker){
  const p=points[i],choice={id:'route-map-'+String(i+1).padStart(2,'0'),name:p.name,lat:p.lat,lng:p.lng,order:i+1};
  try{
    const state=JSON.parse(localStorage.getItem('seljaciState')||'{}');
    state.selectedRoutePoint=choice;
    state.routePointConfirmed=true;
    localStorage.setItem('seljaciState',JSON.stringify(state));
    marker.setPopupContent(pointPopup(p,i,true));
    marker.openPopup();
    status.textContent='Избор пункта '+(i+1)+': '+p.name+' је запамћен. За поруџбину потврди доступан пункт у кораку преузимања.';
  }catch(error){
    status.textContent='Избор је приказан, али прегледач није дозволио локално памћење. Настави ка избору пункта за поруџбину.';
    marker.setPopupContent(pointPopup(p,i,true));
    marker.openPopup();
  }
}
function selectPoint(i,zoom=true){
  selected=i;
  const p=points[i];
  markers[i].openPopup();
  if(zoom)map.setView([p.lat,p.lng],15,{animate:true});
  renderList();
}
function renderList(){
  list.innerHTML=points.map((p,i)=>'<button type="button" class="point-button '+(i===selected?'active':'')+'" data-point="'+i+'"><span class="point-number">'+(i+1)+'</span><span class="point-copy"><strong>'+esc(p.name)+'</strong><small>'+p.lat.toFixed(4)+', '+p.lng.toFixed(4)+'</small></span></button>').join('');
  list.querySelectorAll('[data-point]').forEach(b=>b.addEventListener('click',()=>selectPoint(Number(b.dataset.point))));
}
points.forEach((p,i)=>{
  const marker=L.marker([p.lat,p.lng]).addTo(map).bindPopup(pointPopup(p,i),{maxWidth:310});
  markers.push(marker);
  marker.on('popupopen',()=>{
    const button=marker.getPopup().getElement()?.querySelector('[data-confirm-point]');
    if(button)button.addEventListener('click',()=>confirmPoint(i,marker),{once:true});
  });
  marker.on('click',()=>{selected=i;renderList();status.textContent='Отворен је пункт '+(i+1)+' од 18. Прочитај услове и потврди избор у прозору пункта.'});
});
function showAll(){map.fitBounds(routeLine.getBounds().pad(.2));selected=-1;renderList();}
function nearestTo(location){
  let nearest=0,best=Infinity;
  points.forEach((p,i)=>{const d=distanceKm(location,p);if(d<best){best=d;nearest=i;}});
  return {index:nearest,distance:best};
}
function showLocation(location,label){
  const nearest=nearestTo(location),p=points[nearest.index];
  if(userMarker)map.removeLayer(userMarker);
  userMarker=L.circleMarker([location.lat,location.lng],{radius:8,color:'#d97706',fillColor:'#d97706',fillOpacity:1})
    .addTo(map).bindPopup(esc(label||'Твоја локација'));
  map.fitBounds(L.latLngBounds([[location.lat,location.lng],[p.lat,p.lng]]).pad(.25));
  status.textContent='Најближи пункт: '+p.name+' · око '+nearest.distance.toFixed(1)+' км ваздушном линијом.';
  selectPoint(nearest.index,false);
}
document.getElementById('showAll').addEventListener('click',showAll);
document.getElementById('togglePoints').addEventListener('click',()=>{
  const panel=document.getElementById('pointsPanel'),btn=document.getElementById('togglePoints');
  const collapsed=panel.classList.toggle('collapsed');
  btn.setAttribute('aria-expanded',String(!collapsed));
  btn.textContent=collapsed?'Пунктови ☰':'Сакриј пунктове ×';
});
document.getElementById('searchButton').addEventListener('click',async()=>{
  const query=document.getElementById('routeSearch').value.trim(),button=document.getElementById('searchButton');
  if(query.length<2){status.textContent='Упиши бар два слова — насеље, улицу или пункт.';return;}
  button.disabled=true;status.textContent='Проналазим адресу…';
  try{
    const url='https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=rs&accept-language=sr&q='+encodeURIComponent(query);
    const response=await fetch(url,{headers:{Accept:'application/json'}});
    if(!response.ok)throw Error('Геокодер тренутно није доступан.');
    const results=await response.json();
    if(!results.length){status.textContent='Адреса није пронађена. Провери унос.';return;}
    showLocation({lat:Number(results[0].lat),lng:Number(results[0].lon)},results[0].display_name||query);
  }catch(error){status.textContent='Претрага адресе није доступна. Изабери пункт директно са мапе или списка.';}
  finally{button.disabled=false;}
});
document.getElementById('routeSearch').addEventListener('keydown',e=>{if(e.key==='Enter')document.getElementById('searchButton').click();});
document.getElementById('useMyLocation').addEventListener('click',()=>{
  if(!navigator.geolocation){status.textContent='Овај прегледач не подржава тренутну локацију. Унеси насеље или адресу.';return;}
  status.textContent='Тражим твоју локацију…';
  navigator.geolocation.getCurrentPosition(
    pos=>showLocation({lat:pos.coords.latitude,lng:pos.coords.longitude},'Твоја тренутна локација'),
    ()=>{status.textContent='Локација није доступна или дозвола није одобрена. Унеси адресу или насеље.';},
    {enableHighAccuracy:true,timeout:12000,maximumAge:60000}
  );
});
renderList();
showAll();
setTimeout(()=>map.invalidateSize(),150);
})();