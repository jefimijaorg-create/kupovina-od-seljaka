import { podaciProjekta as podaci } from "./podaci-projekta.js";
import routePoints from "./route-points.js";

const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

export function renderHome(){
 const viber=esc(podaci.viber);
 const founder=podaci.oProjektu?.tekst||"Иницијативу „Наручи домаће“ покренуо је Јовица Вратница из Крњева код Велике Плане.";
 const points=[...routePoints].sort((a,b)=>a.order-b.order);
 const pointList=points.map(p=>'<a class="home-point-link" href="ruta-dostave.html?point='+encodeURIComponent(p.slug)+'"><span class="home-point-no">'+p.order+'</span><span class="home-point-name">'+esc(p.name)+'</span><span class="home-point-arrow" aria-hidden="true">↗</span></a>').join("");
 return '<section class="home-start home-redesign" aria-label="Почетна страница Наручи домаће">'+
 '<section class="home-hero-photo">'+
 '<div class="home-hero-shade"></div><div class="home-hero-content">'+
 '<span class="home-hero-kicker">ИНИЦИЈАТИВА ЈОВИЦЕ ВРАТНИЦЕ · КРЊЕВО / ВЕЛИКА ПЛАНА</span>'+
 '<h1>Домаће са породичних газдинстава — до твог краја.</h1>'+
 '<p>Повезујем мала газдинства из нашег краја са купцима у Београду. Домаћини производе и припремају, ја прикупљам и довозим поруџбине до договорених пунктова.</p>'+
 '<div class="home-hero-actions"><a class="home-hero-primary" href="#proizvodi">Погледај домаћу понуду <span aria-hidden="true">→</span></a><a class="home-hero-viber" href="'+viber+'" target="_blank" rel="noopener">Уђи у Viber заједницу ↗</a></div>'+
 '</div></section>'+
 '<section class="home-tour-banner" aria-label="Најава следеће туре"><div class="home-tour-date"><span aria-hidden="true">📅</span><div><small>СЛЕДЕЋА ТУРА</small><strong>Субота</strong></div></div><p>Сатница и маршрута се одређују према прикупљеним поруџбинама. Коначне информације објављујем у Viber заједници.</p><a href="'+viber+'" target="_blank" rel="noopener">Прати најаву туре ↗</a></section>'+
 '<section class="home-points-preview" aria-labelledby="homePointsHeading"><div class="home-section-heading"><span class="home-section-kicker">БЕОГРАД · ПРЕУЗИМАЊЕ КОД ВОЗИЛА</span><h2 id="homePointsHeading">Пунктови су места на којима се срећемо.</h2><p>Изабери свој крај. Погледај тачну локацију и прати договорену сатницу.</p></div>'+
 '<div class="home-points-count"><strong>'+points.length+' пунктова</strong><span>на постојећој маршрути</span></div>'+
 '<div class="home-points-short">'+points.slice(0,6).map(p=>'<a href="ruta-dostave.html?point='+encodeURIComponent(p.slug)+'"><span>'+p.order+'</span>'+esc(p.name)+' <b>↗</b></a>').join("")+'</div>'+
 '<details class="home-all-points"><summary>Прикажи свих '+points.length+' пунктова <span aria-hidden="true">＋</span></summary><div class="home-all-points-list">'+pointList+'</div></details>'+
 '<a class="home-points-map-cta" href="#ture">Отвори целу мапу и списак пунктова <span aria-hidden="true">→</span></a></section>'+
 '<section class="home-quick-access" aria-label="Главни делови сајта"><div class="home-section-heading"><span class="home-section-kicker">НАСТАВИ ОДАКЛЕ ТИ ОДГОВАРА</span><h2>Твоја поруџбина почиње овде.</h2></div><div class="home-quick-grid">'+
 '<a class="home-quick-card home-quick-feature" href="#proizvodi"><span class="home-quick-icon" aria-hidden="true">🧺</span><strong>Погледај шта домаћини нуде</strong><small>Млади сир, кајмак, јаја, мед, млеко и још домаћих производа.</small><span class="home-quick-arrow">Отвори понуду →</span></a>'+
 '<a class="home-quick-card" href="#funkcionise"><span class="home-quick-icon" aria-hidden="true">🤝</span><strong>Како се наша прича одвија</strong><small>Од поруџбине на газдинству до преузимања на пункту.</small><span class="home-quick-arrow">Сазнај како →</span></a>'+
 '<a class="home-quick-card" href="#dostava"><span class="home-quick-icon" aria-hidden="true">📍</span><strong>Правила преузимања</strong><small>Где те чека роба и шта треба да знаш пре доласка.</small><span class="home-quick-arrow">Прочитај правила →</span></a>'+
 '<a class="home-quick-card" href="#korpa"><span class="home-quick-icon" aria-hidden="true">🛒</span><strong>Твој избор и корпа</strong><small>Прегледај изабране производе и припреми поруџбину.</small><span class="home-quick-arrow">Отвори корпу →</span></a>'+
 '</div></section>'+
 '<section class="home-founder-story"><span class="home-section-kicker">ЛИЧНА ИНИЦИЈАТИВА</span><h2>Ја сам покренуо ову причу.</h2><p>'+esc(founder)+'</p><p class="home-founder-signature">Јовица Вратница <span>·</span> Крњево / Велика Плана</p><a href="#omeni">Прочитај више о мени и иницијативи →</a></section>'+
 '<section class="home-field-rules"><h2>Да знамо како се договарамо.</h2><div class="home-rule"><span>01</span><p>Преузимање је на договореним пунктовима код возила. <strong>Нема кућне доставе ни уласка у зграде и станове.</strong></p></div><div class="home-rule"><span>02</span><p>Свеже кравље млеко пакује се искључиво у <strong>нову PET амбалажу</strong> — никада у стакло.</p></div><div class="home-rule"><span>03</span><p>Понуда, сатница и договори за туру објављују се у Viber заједници.</p></div></section>'+
 '<a class="home-viber-end" href="'+viber+'" target="_blank" rel="noopener"><span class="home-viber-mark" aria-hidden="true">✆</span><span><strong>Буди део наше Viber заједнице.</strong><small>Понуда, најаве тура и договори — на једном месту.</small></span><b aria-hidden="true">↗</b></a>'+
 '</section>';
}
