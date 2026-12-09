import { podaciProjekta as podaci } from "./podaci-projekta.js";
import { loadPublicTours } from "./podaci-ture.js";

const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const formatDate=value=>{
 if(!value)return "";
 const date=new Date(String(value).slice(0,10)+"T00:00:00");
 if(Number.isNaN(date.getTime()))return "";
 return new Intl.DateTimeFormat("sr-RS",{day:"numeric",month:"long",year:"numeric"}).format(date);
};

export async function renderHome(){
 let nextTour=null;
 try{nextTour=(await loadPublicTours())[0]||null;}catch{}
 const date=formatDate(nextTour?.datum);
 const viber=esc(podaci.viber);
 return '<section class="home-landing" aria-label="Почетна страница Наручи домаће">'+
  '<header class="home-intro">'+
   '<span class="home-kicker">🌿 ИНИЦИЈАТИВА ИЗ КРЊЕВА</span>'+
   '<h1>Домаће са породичних газдинстава — до твог краја.</h1>'+
   '<p>Газдинства производе. Ви наручујете. Ми вам достављамо до договореног пункта.</p>'+
  '</header>'+
  (date?'<section class="home-next-tour" aria-label="Следећа тура"><span>📅 Следећа тура</span><strong>'+esc(date)+'</strong><small>Тачну сатницу по пунктовима објављујемо у Viber заједници.</small></section>':'')+
  '<section class="home-actions" aria-label="Главне целине">'+
   '<a class="home-action home-action-primary" href="#proizvodi"><span class="home-action-icon" aria-hidden="true">🧺</span><span><strong>Производи</strong><small>Погледај домаћу понуду</small></span><b aria-hidden="true">→</b></a>'+
   '<a class="home-action" href="#ture"><span class="home-action-icon" aria-hidden="true">📍</span><span><strong>Пунктови</strong><small>Изабери место преузимања</small></span><b aria-hidden="true">→</b></a>'+
   '<a class="home-action" href="#korpa"><span class="home-action-icon" aria-hidden="true">🛒</span><span><strong>Корпа</strong><small>Прегледај и припреми поруџбину</small></span><b aria-hidden="true">→</b></a>'+
   '<a class="home-action" href="#funkcionise"><span class="home-action-icon" aria-hidden="true">🤝</span><span><strong>Како функционише</strong><small>Од газдинства до пункта</small></span><b aria-hidden="true">→</b></a>'+
   '<a class="home-action" href="#omeni"><span class="home-action-icon" aria-hidden="true">👤</span><span><strong>О пројекту</strong><small>Ко стоји иза иницијативе</small></span><b aria-hidden="true">→</b></a>'+
  '</section>'+
  '<a class="home-viber-link" href="'+viber+'" target="_blank" rel="noopener"><span aria-hidden="true">✆</span><span><strong>Viber заједница</strong><small>Најаве тура, понуда и тачна сатница</small></span><b aria-hidden="true">↗</b></a>'+
  '<p class="home-pickup-note">Преузимање је искључиво на договореним пунктовима. Нема доставе на кућну адресу ни уласка у зграде. Свеже кравље млеко је у новој PET амбалажи — никада у стаклу.</p>'+
  '<p class="home-signature">Јовица Вратница · Крњево / Велика Плана</p>'+
 '</section>';
}
