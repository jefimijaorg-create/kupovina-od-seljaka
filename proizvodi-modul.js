import { proizvodi } from "./podaci-proizvodi.js";
const list=document.querySelector("[data-products-list]"); const status=document.querySelector("[data-products-status]");
if(status) status.textContent=proizvodi.length?"Понуда газдинстава":"Јавни списак производа биће допуњен потврђеним ценама газдинстава.";
if(list){if(!proizvodi.length) list.innerHTML='<p class="empty">Понуда се припрема. Актуелни производи и цене биће објављени овде.</p>';else list.innerHTML=proizvodi.map(p=>'<article class="item"><h3>'+safe(p.naziv)+'</h3><p class="meta">Газдинство: '+safe(p.gazdinstvo)+'</p><p>'+safe(p.pakovanje||p.jedinica||"")+'</p><p class="price">'+Number(p.cena).toLocaleString("sr-RS")+' дин.</p></article>').join('');}
function safe(s){return String(s??"").replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
