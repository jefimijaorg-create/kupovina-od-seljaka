import { podaciProjekta as podaci } from "./podaci-projekta.js";
import { oMeni } from "./podaci-o-meni.js";
import { kakoFunkcionise } from "./podaci-kako-funkcionise.js";
import { loadPublicTours } from "./podaci-ture.js";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateLabel=v=>{if(!v)return "Датум још није објављен";const d=new Date(v+"T12:00:00");return Number.isNaN(d.getTime())?"Датум још није објављен":new Intl.DateTimeFormat("sr-Cyrl-RS",{weekday:"long",day:"numeric",month:"long"}).format(d);};
export async function renderHome(){
 const dateNode=document.getElementById("nextDeliveryDate");let dateText="Пратите Viber заједницу";
 try{const tours=await loadPublicTours();if(tours[0]?.datum)dateText=dateLabel(tours[0].datum);}catch{dateText="Потврда датума у Viber заједници";}
 if(dateNode)dateNode.textContent=dateText;
 return '<section class="content-card home-welcome"><span class="eyebrow">ДОМАЋЕ · ПОРОДИЧНО · ДИРЕКТНО</span><h1>'+esc(podaci.pocetna.naslov)+'</h1><p class="home-welcome-lead">'+esc(podaci.pocetna.uvod)+'</p><div class="home-actions"><a class="primary-action" href="#proizvodi">Погледај понуду</a><a class="secondary-action" href="#ture">Изабери пункт</a><a class="home-viber-action" href="'+esc(podaci.viber)+'" target="_blank" rel="noopener">Viber · Најаве тура и понуда</a></div></section>'+
 '<section class="content-card home-person"><span class="eyebrow">ЧОВЕК ИЗА ПРОЈЕКТА</span><h2>'+esc(oMeni.pregled.ime)+'</h2><p>'+esc(oMeni.pregled.kratko)+'</p><a class="home-detail-link" href="#omeni">О мени <span aria-hidden="true">→</span></a></section>'+
 '<section class="content-card home-info-links" aria-label="Информације о пројекту"><a class="home-info-link" href="#funkcionise"><span><strong>'+esc(kakoFunkcionise.naslov)+'</strong><small>Наручивање, прикупљање и преузимање</small></span><span aria-hidden="true">→</span></a><a class="home-info-link" href="#omeni"><span><strong>Моја прича</strong><small>Ко стоји иза „Наручи домаће“</small></span><span aria-hidden="true">→</span></a></section>';
}