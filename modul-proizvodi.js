import { podaciProizvodi } from "./podaci-proizvodi.js";
const safe = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
export function renderProducts() {
  if (!podaciProizvodi.length) return '<section class="content-card"><h2>Производи са газдинстава</h2><p class="notice">Понуда и цене биће допуњене потврђеним подацима газдинстава.</p></section>';
  return '<section class="content-card"><h2>Производи са газдинстава</h2><div class="content-grid two">'+podaciProizvodi.map(p=>'<article class="data-item"><h3>'+safe(p.naziv)+'</h3><p class="muted">Газдинство: '+safe(p.gazdinstvo)+'</p><p>'+safe(p.pakovanje||p.jedinica||"")+'</p><p class="price">'+Number(p.cena||0).toLocaleString("sr-RS")+' дин.</p></article>').join("")+'</div></section>';
}
