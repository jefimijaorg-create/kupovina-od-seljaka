import { kakoFunkcionise } from "./podaci-kako-funkcionise.js";
import { oMeni } from "./podaci-o-meni.js";
import { podaciProjekta } from "./podaci-projekta.js";

const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const linkFor = item => item.link === "viber"
  ? 'href="'+esc(podaciProjekta.viber)+'" target="_blank" rel="noopener"'
  : 'href="'+esc(item.link)+'"';

export function renderHowItWorks(){
  const sections = kakoFunkcionise.teme.map((item,index)=>
    '<details class="how-topic" data-how-topic="'+esc(item.id)+'">'+
      '<summary><span class="how-topic-number">'+String(index+1).padStart(2,"0")+'</span><span class="how-topic-title">'+esc(item.naslov)+'</span><span class="how-topic-toggle" aria-hidden="true">＋</span></summary>'+
      '<div class="how-topic-body"><p>'+esc(item.tekst)+'</p><a class="info-step-link" '+linkFor(item)+'>'+esc(item.dugme)+' <span aria-hidden="true">↗</span></a></div>'+
    '</details>'
  ).join("");
  return '<section class="content-card info-screen how-screen"><div class="how-hero"><span class="eyebrow">ЈАСНО И БЕЗ ИЗНЕНАЂЕЊА</span><h2>'+esc(kakoFunkcionise.naslov)+'</h2><p class="info-lead">'+esc(kakoFunkcionise.uvod)+'</p></div><div class="how-accordion" aria-label="Теме о начину рада">'+sections+'</div><a class="primary-action info-main-action" href="#ture">Изабери пункт</a><a class="secondary-action info-main-action" href="#proizvodi">Погледај понуду</a><a class="how-viber-action" '+linkFor({link:"viber"})+'>Viber заједница · Најаве и договори ↗</a></section>';
}

export function bindHowItWorks(root){
  const topics=[...root.querySelectorAll(".how-topic")];
  topics.forEach(topic=>topic.addEventListener("toggle",()=>{
    if(!topic.open)return;
    topics.forEach(other=>{if(other!==topic)other.open=false;});
  }));
}

export function renderAbout(){
  return '<section class="content-card info-screen about-screen"><span class="eyebrow">ЛИЧНА ИНИЦИЈАТИВА</span><h2>'+esc(oMeni.prica.naslov)+'</h2><div class="about-summary"><strong>'+esc(oMeni.pregled.ime)+'</strong><span>'+esc(oMeni.pregled.mesto)+'</span><b>'+esc(oMeni.pregled.uloga)+'</b><p>'+esc(oMeni.pregled.kratko)+'</p></div><h3>Моја прича</h3><p>'+esc(oMeni.prica.tekst)+'</p><div class="about-princip"><strong>Како радим</strong><p>'+esc(oMeni.prica.princip)+'</p></div><a class="primary-action info-main-action" href="#funkcionise">Како функционише</a><a class="secondary-action info-main-action" href="#proizvodi">Погледај понуду</a></section>';
}