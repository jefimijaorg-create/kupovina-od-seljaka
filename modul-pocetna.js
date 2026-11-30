import { podaciProjekta as podaci } from "./podaci-projekta.js";
import { loadPublicTours } from "./podaci-ture.js";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateLabel=v=>{if(!v)return "Датум још није објављен";const d=new Date(v+"T12:00:00");return Number.isNaN(d.getTime())?"Датум још није објављен":new Intl.DateTimeFormat("sr-Cyrl-RS",{weekday:"long",day:"numeric",month:"long"}).format(d);};
export async function renderHome(){
 const dateNode=document.getElementById("nextDeliveryDate");let dateText="Пратите Viber заједницу";
 try{const tours=await loadPublicTours();if(tours[0]?.datum)dateText=dateLabel(tours[0].datum);}catch{dateText="Потврда датума у Viber заједници";}
 if(dateNode)dateNode.textContent=dateText;
 const steps=podaci.koraci.map((s,i)=>'<article class="home-step"><span class="home-step-number">0'+(i+1)+'</span><h3>'+esc(s.naslov)+'</h3><p>'+esc(s.tekst)+'</p><a class="home-step-link" '+(s.href==="viber"?'href="'+esc(podaci.viber)+'" target="_blank" rel="noopener"':'href="'+esc(s.href)+'"')+'>'+esc(s.dugme)+' <span aria-hidden="true">↗</span></a></article>').join("");
 return '<section class="content-card home-intro"><span class="eyebrow">ОД ГАЗДИНСТВА ДО ПУНКТА</span><h2>'+esc(podaci.pocetna.naslov)+'</h2><p class="home-intro-lead">'+esc(podaci.pocetna.uvod)+'</p><p class="small-note">'+esc(podaci.pocetna.napomena)+'</p><div class="home-intro-actions"><a class="primary-action" href="#proizvodi">Погледај понуду</a><a class="secondary-action" href="'+esc(podaci.viber)+'" target="_blank" rel="noopener">Уђи у Viber заједницу</a></div></section>'+
 '<section class="content-card home-about"><span class="eyebrow">ЛИЧНА ИНИЦИЈАТИВА</span><h2>'+esc(podaci.oProjektu.naslov)+'</h2><p class="home-about-name">'+esc(podaci.pokretac)+' <span>· '+esc(podaci.mesto)+'</span></p><p>'+esc(podaci.oProjektu.tekst)+'</p></section>'+
 '<section class="content-card home-how"><span class="eyebrow">ЈЕДНОСТАВНО И ЈАСНО</span><h2>Како функционише?</h2><div class="home-steps">'+steps+'</div></section>'+
 '<section class="content-card home-rules"><span class="eyebrow">ВАЖНО ДА ЗНАТЕ</span><h2>Правила преузимања</h2><ul>'+podaci.pravila.map(r=>'<li>'+esc(r)+'</li>').join("")+'</ul></section>';
}