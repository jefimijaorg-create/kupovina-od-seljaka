import { podaciProjekta as podaci } from "./podaci-projekta.js";

const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

export function renderHome(){
 const viber=esc(podaci.viber);
 return '<section class="home-start home-redesign home-centered" aria-label="Почетна страница Наручи домаће">'+
  '<div class="home-hero-photo">'+
   '<div class="home-hero-shade"></div>'+
   '<div class="home-hero-content">'+
    '<span class="home-hero-kicker">🌿 НАРУЧИ ДОМАЋЕ · КРЊЕВО / ВЕЛИКА ПЛАНА</span>'+
    '<h1>Домаће са породичних газдинстава — до твог краја.</h1>'+
    '<p>Домаћинства припремају свеже производе, а ја организујем прикупљање и превоз до договорених пунктова у Београду. Поруџбина је могућа без обавезне регистрације налога.</p>'+
    '<nav class="home-center-actions" aria-label="Главни делови">'+
     '<a class="home-center-button home-center-products" href="#proizvodi"><span aria-hidden="true">🧺</span><strong>Понуда производа</strong><small>Погледај шта домаћини нуде</small><b aria-hidden="true">→</b></a>'+
     '<a class="home-center-button" href="#ture"><span aria-hidden="true">📍</span><strong>Пунктови и туре</strong><small>Места преузимања и маршрута</small><b aria-hidden="true">→</b></a>'+
     '<a class="home-center-button" href="#funkcionise"><span aria-hidden="true">🤝</span><strong>Како функционише</strong><small>Од газдинства до пункта</small><b aria-hidden="true">→</b></a>'+
     '<a class="home-center-button home-center-viber" href="'+viber+'" target="_blank" rel="noopener"><span aria-hidden="true">✆</span><strong>Viber заједница</strong><small>Најаве, понуда и тачна сатница</small><b aria-hidden="true">↗</b></a>'+
    '</nav>'+
    '<p class="home-center-note">Преузимање је на договореним пунктовима — нема кућне доставе ни уласка у зграде или станове. Свеже млеко је искључиво у новој PET амбалажи, никада у стаклу.</p>'+
    '<span class="home-center-signature">Јовица Вратница · иницијатива из Крњева</span>'+
   '</div>'+
  '</div>'+
 '</section>';
}
