import routePoints, { routePointPolicy } from './route-points.js';

(() => {
'use strict';

// Jedini izvor podataka je namenski route-points.js modul.
const points = [...routePoints].sort((a,b)=>a.order-b.order);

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
  return '<div class="route-point-popup"><span class="route-point-kicker">ПУНКТ '+(i+1)+' ОД 18</span><strong>'+esc(p.name)+'</strong><div class="route-point-coords">Координате: '+p.lat.toFixed(4)+', '+p.lng.toFixed(4)+'</div><p class="route-point-viber">'+esc(routePointPolicy.exactTimeNotice)+' До тада тачна сатница није позната.</p><p class="route-point-rules">'+esc(routePointPolicy.pickupRules)+'</p>'+saved+(confirmed?'<div class="route-point-next"><a href="ponuda.html">Погледај понуду</a><a href="korpa.html">Отвори корпу</a><a href="mesta-preuzimanja.html">Потврди пункт за поруџбину</a></div>':'')+'</div>';
}
function confirmPoint(i,marker){
  const p=points[i],choice={id:p.id,slug:p.slug,name:p.name,lat:p.lat,lng:p.lng,order:p.order};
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
    const popupElement=marker.getPopup().getElement();
    if(popupElement&&window.matchMedia('(max-width: 768px)').matches){
      popupElement.classList.add('route-mobile-sheet');
      popupElement.style.setProperty('transform','none','important');
    }
    const button=popupElement?.querySelector('[data-confirm-point]');
    if(button)button.addEventListener('click',()=>confirmPoint(i,marker),{once:true});
  });
  marker.on('popupclose',()=>{
    const popupElement=marker.getPopup().getElement();
    if(popupElement){
      popupElement.classList.remove('route-mobile-sheet');
      popupElement.style.removeProperty('transform');
    }
  });
  marker.on('click',()=>{
    selected=i;renderList();
    // Explicitly open the selected marker's bound details popup on touch devices too.
    marker.openPopup();
    status.textContent='Отворен је пункт '+(i+1)+' од 18. Прочитај услове и потврди избор у прозору пункта.';
  });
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