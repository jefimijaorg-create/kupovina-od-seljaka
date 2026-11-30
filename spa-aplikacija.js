import { renderTours } from "./modul-ture.js";
import { renderProducts } from "./modul-proizvodi.js";

const content=document.getElementById("spaContent");
const header=document.getElementById("appHeader");
const routeLinks=[...document.querySelectorAll("[data-route]")];
const home=()=>`
<section class="content-card">
<h2>О нашим газдинствима</h2>
<p>„Наручи домаће“ је иницијатива Јовице Вратнице из Крњева, у околини Велике Плане. Повезујемо мала породична газдинства са купцима у Београду.</p>
<p>Газдинства припремају свеже производе, а ми организујемо превоз до договорених пунктова — без посредничких маржи.</p>
<p class="notice">Нема обавезне регистрације ни лозинки. У овој фази поруџбине и најаве прате се у Viber заједници.</p>
<a class="viber-button home-cta" href="https://invite.viber.com/?g2=AQBzEMpHOYv%2B1VY%2BFr%2FXK1wAQtohrqpwgZQIP%2FNehuBqGI%2BeL0OR9rkG0OYgMZ04" target="_blank" rel="noopener">Придружи се Viber заједници →</a>
</section>
<section class="content-card">
<h2>Правила преузимања</h2>
<div class="rules-list">
<div class="rule">Преузимање је на договореним пунктовима.</div>
<div class="rule">Нема доставе на кућну адресу ни уласка у зграде или станове.</div>
<div class="rule">Свеже млеко пакује се искључиво у новој PET амбалажи — никада у стаклу.</div>
</div>
</section>`;
const views={pocetna:home,ture:renderTours,proizvodi:renderProducts};
const communityCta=`<section class="content-card community-cta"><h2>Будимо у контакту</h2><p>Објаве о следећој достави, производима и пунктовима стижу у Viber заједницу.</p><a class="viber-button" href="https://invite.viber.com/?g2=AQBzEMpHOYv%2B1VY%2BFr%2FXK1wAQtohrqpwgZQIP%2FNehuBqGI%2BeL0OR9rkG0OYgMZ04" target="_blank" rel="noopener">Придружи се Viber заједници →</a></section>`;
let renderSequence=0;
function measureHeader(){
 if(!header)return;
 const height=Math.ceil(header.getBoundingClientRect().height);
 document.documentElement.style.setProperty("--app-header-height",height+"px");
}
if("ResizeObserver" in window&&header)new ResizeObserver(measureHeader).observe(header);
window.addEventListener("resize",measureHeader,{passive:true});
window.addEventListener("load",measureHeader);
function updateActive(route){
 routeLinks.forEach(link=>{
  if(link.dataset.route===route)link.setAttribute("aria-current","page");
  else link.removeAttribute("aria-current");
 });
}
async function navigate(){
 const sequence=++renderSequence;
 const key=location.hash.slice(1)||"pocetna";
 const route=Object.hasOwn(views,key)?key:"pocetna";
 updateActive(route);
 if(route==="pocetna"){content.innerHTML=home();content.scrollTop=0;measureHeader();return;}
 content.innerHTML='<section class="content-card" role="status"><p>Учитавање података из базе…</p></section>';
 content.scrollTop=0;
 try{
  const html=await views[route]();
  if(sequence===renderSequence)content.innerHTML=html+communityCta;
 }catch{
  if(sequence===renderSequence)content.innerHTML='<section class="content-card"><p class="notice">Садржај тренутно није доступан. Проверите интернет везу и покушајте поново.</p><button class="retry-button" type="button">Покушај поново</button></section>';
 }
 measureHeader();
}
content.addEventListener("click",event=>{
 if(event.target.closest(".retry-button"))navigate();
});
window.addEventListener("hashchange",navigate);
if(!location.hash)history.replaceState(null,"","#pocetna");
navigate();
if("serviceWorker" in navigator&&location.protocol!=="file:"){
 window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(()=>{}));
}
