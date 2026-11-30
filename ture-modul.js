import { ture } from "./podaci-ture.js";
const dateText = value => { if(!value) return "Датум још није објављен"; const d=new Date(value+"T12:00:00"); return new Intl.DateTimeFormat("sr-RS",{day:"numeric",month:"long",year:"numeric"}).format(d); };
const dateNode=document.querySelector("[data-next-date]");
if(dateNode) dateNode.textContent=dateText(ture.sledecaDostava);
const note=document.querySelector("[data-tour-note]"); if(note) note.textContent=ture.napomena||"Информације о следећој тури биће објављене.";
const list=document.querySelector("[data-tour-list]");
if(list){ if(!ture.punktovi.length){list.innerHTML='<p class="empty">Пунктови ће бити приказани чим буду потврђени.</p>';}
else list.innerHTML=ture.punktovi.map((p,i)=>'<article class="item"><h3>'+String(i+1)+'. '+safe(p.naziv)+'</h3><p>'+safe(p.adresa||"")+'</p>'+(p.vreme?'<p class="meta">Оквирно време: '+safe(p.vreme)+'</p>':'')+(p.napomena?'<p class="meta">'+safe(p.napomena)+'</p>':'')+'</article>').join(''); }
function safe(s){return String(s??"").replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
