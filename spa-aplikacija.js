import { renderHome } from "./modul-pocetna.js";
import { renderTours, bindTourActions } from "./modul-ture.js";
import { renderDeliveryInfo } from "./modul-dostava.js";
import { renderProducts, bindProductActions } from "./modul-proizvodi.js";
import { renderCart, bindCartActions, cartCount } from "./modul-korpa.js";
import { renderAbout } from "./modul-informacije.js";
import { renderKakoFunkcionise, bindKakoFunkcionise } from "./modul-kako-funkcionise.js";
const content=document.getElementById("spaContent"),header=document.getElementById("appHeader"),routeLinks=[...document.querySelectorAll("[data-route]")];
const views={pocetna:renderHome,ture:renderTours,dostava:renderDeliveryInfo,proizvodi:renderProducts,korpa:renderCart,funkcionise:renderKakoFunkcionise,omeni:renderAbout};let sequence=0,currentRoute='pocetna',savedHomeScroll=0,hasSavedHomeScroll=false,restoreHomeScroll=false;
function measureHeader(){if(header)document.documentElement.style.setProperty("--app-header-height",Math.ceil(header.getBoundingClientRect().height)+"px");}
if("ResizeObserver"in window&&header)new ResizeObserver(measureHeader).observe(header);
window.addEventListener("resize",measureHeader,{passive:true});
function updateActive(route){routeLinks.forEach(a=>{if(a.dataset.route===route)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");});}
async function navigate(){
 const seq=++sequence,key=location.hash.slice(1)||"pocetna",route=Object.hasOwn(views,key)?key:"pocetna";
 let restorePosition=null;
 if(route==="proizvodi"&&currentRoute==="pocetna"){
  savedHomeScroll=content.scrollTop;
  hasSavedHomeScroll=true;
 }
 if(route==="pocetna"){
  if(restoreHomeScroll&&hasSavedHomeScroll)restorePosition=savedHomeScroll;
  restoreHomeScroll=false;
  if(restorePosition===null){savedHomeScroll=0;hasSavedHomeScroll=false;}
 }else if(route!=="proizvodi"){
  restoreHomeScroll=false;savedHomeScroll=0;hasSavedHomeScroll=false;
 }
 currentRoute=route;
 updateActive(route);
 content.scrollTop=0;
 content.innerHTML='<section class="content-card" role="status"><p>Учитавање…</p></section>';
 try{
  const html=await views[route]();
  if(seq!==sequence)return;
  content.innerHTML=route==="pocetna"?html:route==="proizvodi"
   ?'<div class="screen-view product-screen-view">'+html+'</div>'
   :'<div class="screen-view"><a class="screen-close" href="#pocetna">← Почетна</a>'+html+'</div>';
  if(route==="ture")bindTourActions(content);
  if(route==="proizvodi")bindProductActions(content);
  if(route==="korpa")bindCartActions(content);
  if(route==="funkcionise")bindKakoFunkcionise(content);
 }catch{
  if(seq===sequence)content.innerHTML='<section class="content-card"><p class="notice">Садржај тренутно није доступан. Проверите везу и покушајте поново.</p><button class="retry-button" type="button">Покушај поново</button></section>';
 }
 if(seq!==sequence)return;
 if(restorePosition!==null){
  requestAnimationFrame(()=>{if(seq===sequence)content.scrollTop=restorePosition;});
  savedHomeScroll=0;hasSavedHomeScroll=false;
 }
 measureHeader();
 const count=document.getElementById("cartCount");
 if(count)count.textContent=cartCount();
 const headerCount=document.getElementById("headerCartCount");
 if(headerCount)headerCount.textContent=cartCount();
}
content.addEventListener("click",e=>{
 if(e.target.closest("[data-close-products]")){
  restoreHomeScroll=hasSavedHomeScroll;
  if(e.target.closest("button"))location.hash="#pocetna";
 }
 if(e.target.closest(".retry-button"))navigate();
});
window.addEventListener("hashchange",navigate);if(!location.hash)history.replaceState(null,"","#pocetna");navigate();
if("serviceWorker"in navigator&&location.protocol!=="file:")window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(()=>{}));