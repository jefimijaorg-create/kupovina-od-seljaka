import { KAKO_FUNKCIONISE_MODULI } from "./podaci-kako-funkcionise.js";
import { podaciProjekta } from "./podaci-projekta.js";

const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const akcijaLink = akcija => {
  if (akcija === "punktovi") return "#ture";
  if (akcija === "proizvodi") return "#proizvodi";
  if (akcija === "viber") return podaciProjekta.viber;
  return "#funkcionise";
};

export function uzmiCelinu(kljuc) {
  return KAKO_FUNKCIONISE_MODULI[kljuc] || KAKO_FUNKCIONISE_MODULI.oMeni;
}

export function prikaziCelinu(kljuc) {
  const c = uzmiCelinu(kljuc);
  const tacke = c.stavke.map(red => "<li>" + esc(red) + "</li>").join("");
  const href = akcijaLink(c.sledeciKorak.akcija);
  const external = c.sledeciKorak.akcija === "viber" ? ' target="_blank" rel="noopener"' : "";
  return '<article class="nd-celina" data-celina="' + esc(c.id) + '">' +
    '<a class="nd-kako-back" href="#funkcionise" data-kako-home>← Све теме</a>' +
    '<span class="nd-oznaka">' + esc(c.oznaka) + '</span>' +
    '<h2>' + esc(c.naslov) + '</h2>' +
    '<p class="nd-sazetak">' + esc(c.sazetak) + '</p>' +
    '<ul>' + tacke + '</ul>' +
    '<a class="nd-akcija" href="' + esc(href) + '"' + external + '>' + esc(c.sledeciKorak.tekst) + ' <span aria-hidden="true">→</span></a>' +
    '</article>';
}

export function renderKakoFunkcionise() {
  const teme = Object.entries(KAKO_FUNKCIONISE_MODULI).map(([key, c]) =>
    '<a class="nd-tema" href="#funkcionise" data-kako-celina="' + esc(key) + '">' +
      '<span class="nd-tema-oznaka">' + esc(c.oznaka) + '</span>' +
      '<strong>' + esc(c.naslov) + '</strong>' +
      '<span class="nd-tema-otvori">Прочитај тему →</span>' +
    '</a>'
  ).join("");
  return '<section class="content-card nd-kako-screen">' +
    '<span class="nd-oznaka">ИНФОРМАЦИЈЕ И ДОГОВОР</span>' +
    '<h2>Како функционише „Наручи домаће“</h2>' +
    '<p class="nd-kako-uvod">Изаберите тему. Приказује се само садржај који сте отворили.</p>' +
    '<div class="nd-teme">' + teme + '</div>' +
    '</section>';
}

export function bindKakoFunkcionise(root) {
  root.addEventListener("click", event => {
    if (event.target.closest("[data-kako-home]")) {
      event.preventDefault();
      root.innerHTML = renderKakoFunkcionise();
      return;
    }
    const link = event.target.closest("[data-kako-celina]");
    if (!link || !root.contains(link)) return;
    event.preventDefault();
    root.innerHTML = '<div class="screen-view nd-kako-detail">' + prikaziCelinu(link.dataset.kakoCelina) + '</div>';
  });
}
