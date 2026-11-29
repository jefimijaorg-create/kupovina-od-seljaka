(() => {
'use strict';
const points=[
{name:'Бањица — Тржни центар',lat:44.7568,lng:20.4748},
{name:'Звездарски стадион',lat:44.7897,lng:20.4956},
{name:'Славија',lat:44.8025,lng:20.4636},
{name:'Храм Светог Саве',lat:44.7981,lng:20.4694},
{name:'Владетина',lat:44.8089,lng:20.4751},
{name:'Зелени венац',lat:44.8147,lng:20.4575},
{name:'Ушће',lat:44.8194,lng:20.4436},
{name:'Студентски парк',lat:44.8186,lng:20.4583},
{name:'Трг републике',lat:44.8165,lng:20.4601},
{name:'Лидо',lat:44.8433,lng:20.4272},
{name:'Котеж',lat:44.8542,lng:20.4836}
];
const map=L.map('routeMap',{scrollWheelZoom:true,zoomControl:true}).setView([44.814,20.465],12);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(map);
const line=L.polyline(points.map(p=>[p.lat,p.lng]),{color:'#1b4332',weight:4,opacity:.8}).addTo(map);
const markers=[],list=document.getElementById('pointList'),status=document.getElementById('searchStatus');
let chosen=-1,userMarker=null;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function select(i,zoom=true){
 chosen=i;const p=points[i];
 markers[i].openPopup();
 if(zoom)map.setView([p.lat,p.lng],15,{animate:true});
 render();
}
function render(){
 list.innerHTML=points.map((p,i)=>'<button type="button" class="point-button '+(i===chosen?'active':'')+'" data-point="'+i+'"><span class="point-number">'+(i+1)+'</span><span class="point-copy"><strong>'+esc(p.name)+'</strong><small>'+p.lat.toFixed(4)+', '+p.lng.toFixed(4)+'</small></span></button>').join('');
 list.querySelectorAll('[data-point]').forEach(b=>b.addEventListener('click',()=>select(Number(b.dataset.point))));
}
points.forEach((p,i)=>{
 const marker=L.marker([p.lat,p.lng]).addTo(map).bindPopup('<strong>'+esc(p.name)+'</strong><br><small>Пункт '+(i+1)+' на рути</small>');
 markers.push(marker);marker.on('click',()=>{chosen=i;render()});
});
function showAll(){map.fitBounds(line.getBounds().pad(.22));chosen=-1;render()}
document.getElementById('showAll').addEventListener('click',showAll);\ndocument.getElementById('togglePoints').addEventListener('click',()=>{const panel=document.getElementById('pointsPanel'),btn=document.getElementById('togglePoints'),collapsed=panel.classList.toggle('collapsed');btn.setAttribute('aria-expanded',String(!collapsed));btn.textContent=collapsed?'Пунктови ☰':'Сакриј пунктове ×'});
document.getElementById('searchButton').addEventListener('click',async()=>{
 const query=document.getElementById('routeSearch').value.trim(),button=document.getElementById('searchButton');
 if(query.length<2){status.textContent='Упиши бар два слова — насеље, улицу или пункт.';return}
 button.disabled=true;status.textContent='Проналазим адресу…';
 try{
  const url='https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=rs&accept-language=sr&q='+encodeURIComponent(query);
  const response=await fetch(url,{headers:{Accept:'application/json'}});
  if(!response.ok)throw Error('Геокодер тренутно није доступан.');
  const result=await response.json();
  if(!result.length){status.textContent='Адреса није пронађена. Провери унос.';return}
  const location={lat:Number(result[0].lat),lng:Number(result[0].lon)};
  const km=(a,b)=>{const rad=Math.PI/180,R=6371,dLat=(b.lat-a.lat)*rad,dLng=(b.lng-a.lng)*rad,x=Math.sin(dLat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dLng/2)**2;return 2*R*Math.asin(Math.sqrt(x))};
  let nearest=0,dist=Infinity;
  points.forEach((p,i)=>{const d=km(location,p);if(d<dist){dist=d;nearest=i}});
  if(userMarker)map.removeLayer(userMarker);
  userMarker=L.circleMarker([location.lat,location.lng],{radius:8,color:'#d97706',fillColor:'#d97706',fillOpacity:1}).addTo(map).bindPopup('Унета локација');
  map.fitBounds(L.latLngBounds([[location.lat,location.lng],[points[nearest].lat,points[nearest].lng]]).pad(.25));
  status.textContent='Најближи пункт: '+points[nearest].name+' (приближно '+dist.toFixed(1)+' км ваздушном линијом).';
  select(nearest,false);
 }catch(error){status.textContent='Претрага адресе није доступна. Изабери пункт директно са мапе или списка.'}
 finally{button.disabled=false}
});
document.getElementById('routeSearch').addEventListener('keydown',e=>{if(e.key==='Enter')document.getElementById('searchButton').click()});
render();showAll();\nsetTimeout(()=>map.invalidateSize(),150);
})();