import { loadPublicProducts } from "./podaci-proizvodi.js";
import { readCart, addToCart, cartCount } from "./modul-korpa.js";
const safe = value => String(value ?? "").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const money = value => Number(value||0).toLocaleString("sr-RS",{maximumFractionDigits:2})+" дин.";
export async function renderProducts() {
 try {
  const products=await loadPublicProducts();
  if(!products.length)return '<section class="content-card"><h2>Понуда газдинстава</h2><p class="notice">Тренутно нема активних производа.</p></section>';
  const cats=[...new Set(products.map(p=>p.category).filter(Boolean))];
  return '<section class="content-card product-screen"><div class="screen-heading"><div><span class="eyebrow">СА ПОРОДИЧНИХ ГАЗДИНСТАВА</span><h2>Шта се данас нуди?</h2></div><span class="cart-pill">У корпи: <b>'+cartCount()+'</b></span></div><label class="search-label" for="productSearch">Пронађи производ</label><input id="productSearch" class="app-input" type="search" placeholder="Млеко, сир, јаја…"><div class="category-chips"><button class="chip is-active" data-category="all">Све</button>'+cats.map(c=>'<button class="chip" data-category="'+safe(c)+'">'+safe(c)+'</button>').join("")+'</div><div class="product-grid" id="productGrid">'+products.map(p=>{
   const variants=p.variants.length?p.variants:[{id:"base-"+p.id,name:p.unit||"комад",price:p.price}];
   const category=p.category||"Остало";
   return '<article class="product-tile" data-product-card data-search="'+safe((p.name+" "+(p.producer_name||"")+" "+category).toLowerCase())+'" data-cat="'+safe(category)+'">'+(p.image_url?'<img class="product-photo" src="'+safe(p.image_url)+'" alt="'+safe(p.name)+'" loading="lazy">':'<div class="product-photo product-photo-placeholder" aria-hidden="true">🌾</div>')+'<div class="product-copy"><span class="product-category">'+safe(category)+'</span><h3>'+safe(p.name||"Домаћи производ")+'</h3>'+(p.producer_name?'<p class="producer-name">'+safe(p.producer_name)+'</p>':'')+(p.description?'<p class="product-description">'+safe(p.description)+'</p>':'')+'<div class="product-options">'+variants.map(v=>'<div class="product-option"><span>'+safe(v.name)+'<strong>'+safe(money(v.price))+'</strong></span><button class="add-product" type="button" data-add-product data-id="'+safe(p.id)+'" data-variant="'+safe(v.id)+'" data-name="'+safe(p.name)+'" data-option="'+safe(v.name)+'" data-price="'+safe(v.price)+'" data-producer="'+safe(p.producer_name||"Породично газдинство")+'" aria-label="Додај '+safe(p.name)+' '+safe(v.name)+' у корпу">+</button></div>').join("")+'</div></div></article>';
  }).join("")+'</div><p class="small-note">Понуду и цене закључујемо и објављујемо средом увече. Количине су ограничене припремом газдинстава.</p></section>';
 }catch{return '<section class="content-card"><h2>Понуда газдинстава</h2><p class="notice">Понуду тренутно није могуће учитати. Проверите интернет и покушајте поново.</p></section>';}
}
export function bindProductActions(root){
 root.querySelectorAll("[data-add-product]").forEach(button=>button.addEventListener("click",()=>{
  addToCart({id:button.dataset.id,variant:button.dataset.variant,name:button.dataset.name,option:button.dataset.option,price:Number(button.dataset.price),producer:button.dataset.producer});
  button.textContent="✓";button.classList.add("added");setTimeout(()=>{button.textContent="+";button.classList.remove("added")},800);
  const count=document.getElementById("cartCount");if(count)count.textContent=cartCount();
  const pill=root.querySelector(".cart-pill b");if(pill)pill.textContent=cartCount();
 }));
 const search=root.querySelector("#productSearch");
 const chips=[...root.querySelectorAll("[data-category]")];
 let category="all";
 const filter=()=>{const q=(search?.value||"").toLocaleLowerCase("sr");root.querySelectorAll("[data-product-card]").forEach(card=>{card.hidden=!(card.dataset.search.includes(q)&&(category==="all"||card.dataset.cat===category));});};
 search?.addEventListener("input",filter);
 chips.forEach(chip=>chip.addEventListener("click",()=>{category=chip.dataset.category;chips.forEach(c=>c.classList.toggle("is-active",c===chip));filter();}));
}