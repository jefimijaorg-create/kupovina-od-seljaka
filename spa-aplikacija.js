import { renderTours } from "./modul-ture.js";
import { renderProducts } from "./modul-proizvodi.js";
const content = document.getElementById("spaContent");
const routeLinks = [...document.querySelectorAll("[data-route]")];
const home = () => `
<section class="content-card">
<h2>О нашим газдинствима</h2>
<p>„Наручи домаће“ је иницијатива Јовице Вратнице из Крњева, у околини Велике Плане. Повезујемо мала породична газдинства са купцима у Београду.</p>
<p>Газдинства припремају свеже производе, а ми организујемо превоз до договорених пунктова — без посредничких маржи.</p>
<p class="notice">Нема обавезне регистрације ни лозинки. У овој фази поруџбине и најаве прате се у Viber заједници. Ускоро ће бити могуће наручивање и директно путем сајта.</p>
</section>
<section class="content-card">
<h2>Правила преузимања</h2>
<div class="rules-list">
<div class="rule">Преузимање је на договореним пунктовима.</div>
<div class="rule">Нема доставе на кућну адресу ни уласка у зграде или станове.</div>
<div class="rule">Свеже млеко пакује се искључиво у новој PET амбалажи — никада у стаклу.</div>
</div>
</section>`;
const views = { pocetna: home, ture: renderTours, proizvodi: renderProducts };
let renderSequence=0;
async function navigate() {
  const sequence=++renderSequence;
  const key=location.hash.slice(1) || "pocetna";
  const route=Object.hasOwn(views,key)?key:"pocetna";
  routeLinks.forEach(link => {
    if(link.dataset.route===route) link.setAttribute("aria-current","page");
    else link.removeAttribute("aria-current");
  });
  if(route==="pocetna"){content.innerHTML=home();return;}
  content.innerHTML='<section class="content-card"><p>Учитавање података из базе…</p></section>';
  const html=await views[route]();
  if(sequence===renderSequence) content.innerHTML=html;
}
window.addEventListener("hashchange",navigate);
navigate();
