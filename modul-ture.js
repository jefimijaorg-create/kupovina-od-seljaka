import { podaciTure } from "./podaci-ture.js";
const fmtDate = value => {
  if (!value) return "Датум још није објављен";
  const date = new Date(value + "T12:00:00");
  return new Intl.DateTimeFormat("sr-RS", { day: "numeric", month: "long", year: "numeric" }).format(date);
};
const safe = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
export function renderTours() {
  const upcoming = document.getElementById("nextDeliveryDate");
  if (upcoming) upcoming.textContent = fmtDate(podaciTure.sledecaDostava);
  const tours = podaciTure.ture || [];
  if (!tours.length) return '<section class="content-card"><h2>Туре и пунктови</h2><p class="notice">'+safe(podaciTure.napomena)+'</p><p>Списак пунктова биће објављен када рута буде потврђена.</p></section>';
  return '<section class="content-card"><h2>Туре и пунктови</h2><div class="content-grid">'+tours.map(t=>'<article class="data-item"><h3>'+safe(t.naziv||"Достава")+'</h3><p class="muted">'+safe(fmtDate(t.datum))+'</p>'+(t.punktovi||[]).map((p,i)=>'<p><strong>'+safe(i+1)+'. '+safe(p.naziv)+'</strong><br>'+safe(p.adresa||"")+(p.vreme?'<br>Време: '+safe(p.vreme):"")+'</p>').join("")+'</article>').join("")+'</div></section>';
}
