import { loadPublicProducts } from "./podaci-proizvodi.js";
const safe = value => String(value ?? "").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const money = value => Number(value||0).toLocaleString("sr-RS",{maximumFractionDigits:2})+" дин.";
export async function renderProducts() {
  try {
    const products=await loadPublicProducts();
    if(!products.length) return '<section class="content-card"><h2>Производи са газдинстава</h2><p class="notice">Тренутно нема активних производа у понуди.</p></section>';
    return '<section class="content-card"><h2>Производи са газдинстава</h2><div class="content-grid two">'+products.map(p=>'<article class="data-item">'+(p.image_url?'<img class="product-image" src="'+safe(p.image_url)+'" alt="'+safe(p.name)+'" loading="lazy">':'')+'<h3>'+safe(p.name||"Производ")+'</h3>'+(p.producer_name?'<p class="muted">Газдинство: '+safe(p.producer_name)+'</p>':'')+(p.description?'<p>'+safe(p.description)+'</p>':'')+'<div class="product-variants">'+(p.variants.length?p.variants.map(v=>'<p class="price-row"><span>'+safe(v.name)+'</span><strong>'+safe(money(v.price))+'</strong></p>').join(""):'<p class="price-row"><span>'+safe(p.unit||"Јединица")+'</span><strong>'+safe(money(p.price))+'</strong></p>')+'</div></article>').join("")+'</div></section>';
  } catch {
    return '<section class="content-card"><h2>Производи са газдинстава</h2><p class="notice">Понуду тренутно није могуће учитати. Покушајте поново касније.</p></section>';
  }
}
