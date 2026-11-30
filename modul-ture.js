import { loadPublicTours } from "./podaci-ture.js";
const safe = value => String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmtDate = value => {
  if (!value) return "Датум још није објављен";
  return new Intl.DateTimeFormat("sr-RS",{day:"numeric",month:"long",year:"numeric"}).format(new Date(value+"T12:00:00"));
};
export async function updateNextDelivery() {
  const node=document.getElementById("nextDeliveryDate");
  if(!node)return;
  try {
    const tours=await loadPublicTours();
    node.textContent=tours[0]?.datum ? fmtDate(tours[0].datum) : "Датум још није објављен";
  } catch {
    node.textContent="Датум тренутно није доступан";
  }
}
export async function renderTours() {
  try {
    const tours=await loadPublicTours();
    if(!tours.length) return '<section class="content-card"><h2>Туре и пунктови</h2><p class="notice">Тренутно нема објављене следеће туре.</p></section>';
    return '<section class="content-card"><h2>Туре и пунктови</h2><div class="content-grid">'+tours.map(t=>'<article class="data-item"><h3>'+safe(t.naziv||"Достава")+'</h3><p class="muted">'+safe(fmtDate(t.datum))+'</p>'+(t.punktovi.length?t.punktovi.map((p,i)=>'<p><strong>'+safe(i+1)+'. '+safe(p.name||"Пункт")+'</strong><br>'+safe([p.address,p.city].filter(Boolean).join(", ")||p.description||"")+(p.vreme?'<br>Време: '+safe(String(p.vreme).slice(0,5)):"")+'</p>').join(""):'<p>Пунктови за ову туру још нису објављени.</p>')+'</article>').join("")+'</div></section>';
  } catch {
    return '<section class="content-card"><h2>Туре и пунктови</h2><p class="notice">Податке о турама тренутно није могуће учитати. Покушајте поново касније.</p></section>';
  }
}
updateNextDelivery();
