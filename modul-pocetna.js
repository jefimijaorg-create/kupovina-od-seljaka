import { podaciProjekta as podaci } from "./podaci-projekta.js";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function renderHome(){
 const p=podaci.pocetna||{};
 return '<section class="home-start" aria-label="Почетни екран">'+
 '<div class="home-welcome"><span class="home-welcome-kicker">ОД ГАЗДИНСТВА ДО ПУНКТА</span><h1>Наручи домаће</h1>'+
 '<div class="home-story">'+
 '<p>Пројекат <strong>„Наручи домаће“</strong> настао је из личне иницијативе коју водим ја, <strong>Јовица Вратница</strong> из Крњева (општина Велика Плана).</p>'+
 '<p>Како сам дошао на идеју за ово? Гледајући како мала породична газдинства у нашем крају муку муче да поштено продају свој сир, кајмак, јаја и домаће производе, а да са друге стране људи у великим градовима једу храну сумњивог квалитета, схватио сам да мора да постоји директна веза. Ова платформа не ради као велика фирма нити као класична курирска служба — ово је лична иницијатива коју водим поред редовних обавеза, са циљем да се село и град споје на најпоштенији могући начин.</p>'+
 '<p>Без посредника, без великих трговачких маржи и без компликованих продавница. Ви наручујете домаће производе, наши домаћини их припремају свеже за туру, а ја лично организујем прикупљање, паковање и превоз све до вашег краја у Београду.</p>'+
 '</div></div>'+
 '<p class="home-start-note">Шта желиш да погледаш?</p><div class="home-launch-grid">'+
 '<a class="home-launch home-launch-primary" href="#ture"><span class="home-launch-icon" aria-hidden="true">📍</span><span><strong>Пунктови / преузимање</strong><small>Места, туре и сатнице</small></span><span aria-hidden="true">›</span></a>'+
 '<a class="home-launch" href="#proizvodi"><span class="home-launch-icon" aria-hidden="true">🥬</span><span><strong>Понуда / производи</strong><small>Производи, паковања и цене</small></span><span aria-hidden="true">›</span></a>'+
 '<a class="home-launch" href="#funkcionise"><span class="home-launch-icon" aria-hidden="true">ℹ️</span><span><strong>Како функционише</strong><small>Наручивање и недељни ритам</small></span><span aria-hidden="true">›</span></a>'+
 '<a class="home-launch home-launch-viber" href="'+esc(podaci.viber)+'" target="_blank" rel="noopener"><span class="home-launch-icon" aria-hidden="true">✆</span><span><strong>Viber заједница</strong><small>Најаве, списак и сатнице пунктова</small></span><span aria-hidden="true">↗</span></a>'+
 '</div><a class="home-about-link" href="#omeni">Упознај Јовицу и причу иза иницијативе <span aria-hidden="true">›</span></a></section>';
}