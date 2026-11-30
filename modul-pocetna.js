import { podaciProjekta as podaci } from "./podaci-projekta.js";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function renderHome(){
 const p=podaci.pocetna||{};
 return '<section class="home-start" aria-label="Почетни екран">'+
 '<div class="home-welcome"><span class="home-welcome-kicker">ОД ГАЗДИНСТВА ДО ПУНКТА</span><h1>Наручи домаће</h1>'+
 '<p class="home-tagline">Газдинства производе. Ви наручујете. Ми вам достављамо.</p>'+
 '<p class="home-owner">Лична иницијатива Јовице Вратнице · Крњево / Велика Плана</p></div>'+
 '<section class="home-tour-card"><strong>Следећа тура</strong><p>Поруџбине прикупљамо до среде у 20:00. Туру организујемо за викенд, у суботу или недељу. Дан и сатницу по пункту објављујемо у Viber групи када договоримо руту.</p><a href="#ture">Пронађи свој пункт →</a></section>'+
 '<p class="home-start-note">Изабери шта ти је потребно</p><div class="home-launch-grid">'+
 '<a class="home-launch home-launch-primary" href="#proizvodi"><span class="home-launch-icon" aria-hidden="true">🥬</span><span><strong>Понуда производа</strong><small>Погледај шта газдинства нуде</small></span><span aria-hidden="true">›</span></a>'+
 '<a class="home-launch" href="#ture"><span class="home-launch-icon" aria-hidden="true">📍</span><span><strong>Пунктови и преузимање</strong><small>Пронађи свој крај и изабери пункт</small></span><span aria-hidden="true">›</span></a>'+
 '<a class="home-launch" href="#dostava"><span class="home-launch-icon" aria-hidden="true">🚚</span><span><strong>Како преузимаш</strong><small>Правила доставе и договор</small></span><span aria-hidden="true">›</span></a>'+
 '<a class="home-launch" href="#funkcionise"><span class="home-launch-icon" aria-hidden="true">ℹ️</span><span><strong>Како функционише</strong><small>Недељни ритам и поруџбина</small></span><span aria-hidden="true">›</span></a>'+
 '<a class="home-launch home-launch-viber" href="'+esc(podaci.viber)+'" target="_blank" rel="noopener"><span class="home-launch-icon" aria-hidden="true">✆</span><span><strong>Viber заједница</strong><small>Понуда, коначни списак и сатница</small></span><span aria-hidden="true">↗</span></a>'+
 '<a class="home-launch" href="#korpa"><span class="home-launch-icon" aria-hidden="true">🧺</span><span><strong>Моја корпа</strong><small>Провери ставке и припреми поруџбину</small></span><span aria-hidden="true">›</span></a>'+
 '</div><a class="home-about-link" href="#omeni">Упознај Јовицу и личну иницијативу <span aria-hidden="true">›</span></a></section>';
}