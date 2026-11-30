import { loadPublicProducts } from "./podaci-proizvodi.js";
import { addToCart, cartCount } from "./modul-korpa.js";
const safe = value => String(value ?? "").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const money = value => Number(value||0).toLocaleString("sr-RS",{maximumFractionDigits:2})+" дин.";
const PICKUP_STORAGE="naruci-domace-izabrani-punkt-v1";
const pickupSelected=()=>{try{return !!localStorage.getItem(PICKUP_STORAGE);}catch{return false;}};
let productSearchValue="",productCategoryValue="all";
const productModuleHeader='<header class="product-module-header"><a href="#pocetna" data-close-products>← Почетна</a><strong>Понуда производа</strong><button type="button" data-close-products aria-label="Затвори понуду и врати се на почетну">×</button></header>';
export async function renderProducts() {
 try {
  const products=await loadPublicProducts();
  if(!products.length)return '<section class="content-card product-screen">'+productModuleHeader+'<h2>Понуда газдинстава</h2><p class="notice">Тренутно нема активних производа.</p></section>';
  const cats=[...new Set(products.map(p=>p.category).filter(Boolean))];\n  if(productCategoryValue!=="all"&&!cats.includes(productCategoryValue))productCategoryValue="all";
  return '<section class="content-card product-screen">'+productModuleHeader+'<div class="screen-heading"><div><span class="eyebrow">СА ПОРОДИЧНИХ ГАЗДИНСТАВА</span><h2>Шта се данас нуди?</h2></div><span class="cart-pill">У корпи: <b>'+cartCount()+'</b></span></div><div class="pickup-inline-note" id="productPickupNotice">'+(pickupSelected()?'Изабран пункт је сачуван.':'Понуду можеш да разгледаш без избора пункта; за додавање у корпу прво изабери место преузимања.')+'</div><label class="search-label" for="productSearch">Пронађи производ</label><input id="productSearch" class="app-input" type="search" value="'+safe(productSearchValue)+'" placeholder="Млеко, сир, јаја…"><div class="category-chips"><button class="chip '+(productCategoryValue==="all"?"is-active":"")+'" data-category="all" type="button">Све</button>'+cats.map(c=>'<button class="chip '+(productCategoryValue===c?"is-active":"")+'" data-category="'+safe(c)+'" type="button">'+safe(c)+'</button>').join("")+'</div><div class="product-grid" id="productGrid">'+products.map(p=>{
   const isMilk=/млеко|mleko/i.test(p.name||"");
   const permitted=p.variants.filter(v=>{
    const label=String(v.name||v.package_info||"");
    if(/стакл|glass/i.test(label))return false;
    if(!isMilk)return true;
    const approvedSize=/(1[,.]?5\s?(l|л)|2\s?(l|л)|5\s?(l|л)|6\s?(l|л))/i.test(label);
    const approvedMaterial=/(\bpet\b|пет|пластичн|балон)/i.test(label);
    return approvedSize&&approvedMaterial;
   });
   const variants=permitted.length?permitted:(!isMilk&&!p.variants.length?[{id:"base-"+p.id,name:p.unit||"комад",price:p.price}]:[]);
   const category=p.category||"Остало";
   return '<article class="product-tile" data-product-card data-search="'+safe((p.name+" "+(p.producer_name||"")+" "+category).toLocaleLowerCase("sr"))+'" data-cat="'+safe(category)+'">'+(p.image_url?'<img class="product-photo" src="'+safe(p.image_url)+'" alt="'+safe(p.name)+'" loading="lazy">':'<div class="product-photo product-photo-placeholder" aria-hidden="true">🌾</div>')+'<div class="product-copy"><span class="product-category">'+safe(category)+'</span><h3>'+safe(p.name||"Домаћи производ")+'</h3>'+(p.producer_name?'<p class="producer-name">'+safe(p.producer_name)+'</p>':'')+(p.description?'<p class="product-description">'+safe(p.description)+'</p>':'')+(isMilk?'<p class="milk-pack-note">Свеже кравље млеко — искључиво нова PET пластична амбалажа / балони: 1,5 л · 2 л · 5 л · 6 л. Без стакла.</p>':'')+(isMilk&&!variants.length?'<p class="small-note">Ниједно паковање није потврђено као нова PET амбалажа од дозвољених величина. За сада није могуће додати млеко.</p>':'')+'<div class="product-options">'+variants.map(v=>'<div class="product-option"><span>'+safe(v.name)+'<strong>'+safe(money(v.price))+'</strong></span><button class="add-product" type="button" data-add-product data-id="'+safe(p.id)+'" data-variant="'+safe(v.id)+'" data-name="'+safe(p.name)+'" data-option="'+safe(v.name)+'" data-price="'+safe(v.price)+'" data-producer="'+safe(p.producer_name||"Породично газдинство")+'" aria-label="Додај '+safe(p.name)+' '+safe(v.name)+' у корпу">+</button></div>').join("")+'</div></div></article>';
  }).join("")+'</div><p class="small-note">Поруџбине примамо до среде у 20:00. У четвртак и петак проверавамо доступност; коначан списак објављујемо у петак увече у Viber групи.</p></section>';
 }catch{return '<section class="content-card product-screen">'+productModuleHeader+'<h2>Понуда газдинстава</h2><p class="notice">Понуду тренутно није могуће учитати. Проверите интернет и покушајте поново.</p></section>';}
}
export function bindProductActions(root){
 root.querySelectorAll("[data-add-product]").forEach(button=>button.addEventListener("click",()=>{
  if(!pickupSelected()){alert("Пре додавања производа, изаберите пункт за преузимање.");location.hash="#ture";return;}
  addToCart({id:button.dataset.id,variant:button.dataset.variant,name:button.dataset.name,option:button.dataset.option,price:Number(button.dataset.price),producer:button.dataset.producer});
  button.textContent="✓";button.classList.add("added");setTimeout(()=>{button.textContent="+";button.classList.remove("added")},800);
  const count=document.getElementById("cartCount");if(count)count.textContent=cartCount();
  const pill=root.querySelector(".cart-pill b");if(pill)pill.textContent=cartCount();
 }));
 const search=root.querySelector("#productSearch"),chips=[...root.querySelectorAll("[data-category]")];
 if(search)search.value=productSearchValue;
 chips.forEach(chip=>chip.classList.toggle("is-active",chip.dataset.category===productCategoryValue));
 const filter=()=>{const q=(search?.value||"").toLocaleLowerCase("sr");root.querySelectorAll("[data-product-card]").forEach(card=>{card.hidden=!(card.dataset.search.includes(q)&&(productCategoryValue==="all"||card.dataset.cat===productCategoryValue));});};
 search?.addEventListener("input",()=>{productSearchValue=search.value;filter();});
 chips.forEach(chip=>chip.addEventListener("click",()=>{productCategoryValue=chip.dataset.category;chips.forEach(c=>c.classList.toggle("is-active",c===chip));filter();}));
 filter();
}