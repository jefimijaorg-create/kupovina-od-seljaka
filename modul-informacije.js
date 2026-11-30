import { kakoFunkcionise } from "./podaci-kako-funkcionise.js";
import { oMeni } from "./podaci-o-meni.js";
import { podaciProjekta } from "./podaci-projekta.js";
const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const linkFor = item => item.link === "viber"
  ? 'href="https://invite.viber.com/?g2=AQBzEMpHOYv%2B1VY%2BFr%2FXK1wAQtohrqpwgZQIP%2FNehuBqGI%2BeL0OR9rkG0OYgMZ04" target="_blank" rel="noopener"'
  : 'href="'+esc(item.link)+'"';
export function renderHowItWorks(){
  const cards = kakoFunkcionise.celine.map((item,index)=>'<article class="info-step"><span class="info-step-number">'+String(index+1).padStart(2,"0")+'</span><h3>'+esc(item.naslov)+'</h3><p>'+esc(item.tekst)+'</p><a class="info-step-link" '+linkFor(item)+'>'+esc(item.dugme)+' <span aria-hidden="true">↗</span></a></article>').join("");
  return '<section class="content-card info-screen"><a class="info-back" href="#pocetna">← Почетна</a><span class="eyebrow">ЈАСНО И БЕЗ ИЗНЕНАЂЕЊА</span><h2>'+esc(kakoFunkcionise.naslov)+'</h2><p class="info-lead">'+esc(kakoFunkcionise.uvod)+'</p><div class="info-list">'+cards+'</div><a class="primary-action info-main-action" href="#proizvodi">Пређи на понуду</a></section>';
}
export function renderAbout(){
  return '<section class="content-card info-screen about-screen"><a class="info-back" href="#pocetna">← Почетна</a><span class="eyebrow">ЛИЧНА ИНИЦИЈАТИВА</span><h2>'+esc(oMeni.prica.naslov)+'</h2><div class="about-summary"><strong>'+esc(oMeni.pregled.ime)+'</strong><span>'+esc(oMeni.pregled.mesto)+'</span><b>'+esc(oMeni.pregled.uloga)+'</b><p>'+esc(oMeni.pregled.kratko)+'</p></div><h3>Моја прича</h3><p>'+esc(oMeni.prica.tekst)+'</p><div class="about-princip"><strong>Како радим</strong><p>'+esc(oMeni.prica.princip)+'</p></div><a class="primary-action info-main-action" href="#funkcionise">Како функционише</a><a class="secondary-action info-main-action" href="#proizvodi">Погледај понуду</a></section>';
}