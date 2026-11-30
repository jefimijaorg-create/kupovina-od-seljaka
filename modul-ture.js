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
function slugPunkt(value) {
  const transliteracija = {
    а:"a", б:"b", в:"v", г:"g", д:"d", ђ:"dj", е:"e", ж:"z", з:"z", и:"i",
    ј:"j", к:"k", л:"l", љ:"lj", м:"m", н:"n", њ:"nj", о:"o", п:"p", р:"r",
    с:"s", т:"t", ћ:"c", у:"u", ф:"f", х:"h", ц:"c", ч:"c", џ:"dz", ш:"s"
  };
  return String(value || "punkt")
    .toLowerCase()
    .replace(/đ/g, "dj")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[а-яђјљњћџ]/g, character => transliteracija[character] || character)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "punkt";
}

function formatLokacija(p) {
  const addr = String(p.address || "").trim();
  const city = String(p.city || "").trim();
  const desc = String(p.description || "").trim();

  if (addr && city) {
    const addrKey = slugPunkt(addr);
    const cityKey = slugPunkt(city);
    return cityKey && addrKey.includes(cityKey) ? addr : addr + ", " + city;
  }
  return addr || city || desc || "";
}

export async function renderTours() {
  try {
    const tours = await loadPublicTours();

    if (!tours.length) {
      return '<section class="content-card"><h2>Туре и пунктови</h2><p class="notice">Тренутно нема објављене следеће туре.</p></section>';
    }

    return '<section class="content-card point-screen"><span class="eyebrow">ПРЕУЗИМАЊЕ У БЕОГРАДУ</span><h2>Пронађи свој пункт</h2><label class="search-label" for="pointSearch">Претражи крај или оријентир</label><input id="pointSearch" class="app-input" type="search" placeholder="Нпр. Вук, мост, тржни центар"><p class="small-note">Тачну сатницу за сваки пункт објављујемо средом увече у Viber заједници.</p><div class="content-grid">'
      tours.map(t =>
        '<article class="data-item tura-kartica">' +
          '<div class="tura-zaglavlje">' +
            '<h3>' + safe(t.naziv || "Достава") + '</h3>' +
            '<span class="muted">' + safe(fmtDate(t.datum)) + '</span>' +
          '</div>' +
          (t.punktovi.length
            ? '<div class="punktovi-lista">' +
              t.punktovi.map((p, i) => {
                const punktKey = slugPunkt(p.slug || p.name || p.id);
                const lokacija = formatLokacija(p);
                const vreme = p.vreme ? safe(String(p.vreme).slice(0, 5)) : "";
                return (
                  '<div class="punkt-stavka" data-punkt="' + safe(punktKey) + '" data-point-search="' + safe((p.name||"")+" "+lokacija+" "+(p.description||"")).toLowerCase() + '">' +
                    '<div class="punkt-vrh">' +
                      '<strong class="punkt-naslov">' + safe(i + 1) + '. ' + safe(p.name || "Пункт") + '</strong>' +
                      (vreme ? '<span class="punkt-vreme">' + vreme + '</span>' : '') +
                    '</div>' +
                    (lokacija ? '<div class="punkt-adresa">' + safe(lokacija) + '</div>' : '') +
                  '</div>'
                );
              }).join("") +
              '</div>'
            : '<p>Пунктови за ову туру још нису објављени.</p>'
          ) +
        '</article>'
      ).join("") +
      '</div><a class="secondary-action" href="https://invite.viber.com/?g2=AQBzEMpHOYv%2B1VY%2BFr%2FXK1wAQtohrqpwgZQIP%2FNehuBqGI%2BeL0OR9rkG0OYgMZ04" target="_blank" rel="noopener">Предложи нови пункт у Viber заједници</a></section>';
  } catch {
    return '<section class="content-card"><h2>Туре и пунктови</h2><p class="notice">Податке о турама тренутно није могуће учитати. Покушајте поново касније.</p></section>';
  }
}
updateNextDelivery();

export function bindTourActions(root){const search=root.querySelector("#pointSearch");search?.addEventListener("input",()=>{const q=search.value.toLocaleLowerCase("sr");root.querySelectorAll("[data-point-search]").forEach(point=>point.hidden=!point.dataset.pointSearch.includes(q));});}
