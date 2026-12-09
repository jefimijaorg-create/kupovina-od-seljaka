import { loadPublicTours } from "./podaci-ture.js";
import routePoints from "./route-points.js";
const STORAGE="naruci-domace-korpa-v1";
const PICKUP_STORAGE="naruci-domace-izabrani-punkt-v1";
const ORDER_DRAFT_STORAGE="naruci-domace-order-draft-session-v1";
const readPickup=()=>{try{return localStorage.getItem(PICKUP_STORAGE)||"";}catch{return"";}};
const savePickup=id=>{try{localStorage.setItem(PICKUP_STORAGE,String(id||""));}catch{}};
const VIBER="https://invite.viber.com/?g2=AQBzEMpHOYv%2B1VY%2BFr%2FXK1wAQtohrqpwgZQIP%2FNehuBqGI%2BeL0OR9rkG0OYgMZ04";
const read=()=>{try{return JSON.parse(localStorage.getItem(STORAGE)||"[]");}catch{return[];}};
const write=items=>{localStorage.setItem(STORAGE,JSON.stringify(items));document.dispatchEvent(new CustomEvent("cart:change",{detail:items}));};
const safe=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=v=>Number(v||0).toLocaleString("sr-RS",{maximumFractionDigits:2})+" дин.";
export const readCart=read;
export const cartCount=()=>read().reduce((n,x)=>n+x.qty,0);
export const cartTotal=()=>read().reduce((n,x)=>n+x.price*x.qty,0);
export function addToCart(item){const items=read();const key=String(item.id)+"|"+String(item.variant);const found=items.find(x=>x.key===key);if(found){found.qty++;}else{items.push({...item,key,qty:1});}write(items);}
export function changeQty(key,delta){const items=read().map(x=>x.key===key?{...x,qty:x.qty+delta}:x).filter(x=>x.qty>0);write(items);}
let activeTourDate="";
export async function renderCart(){
 const items=read();let tours=[];
 try{tours=await loadPublicTours();}catch(error){}
 activeTourDate=tours[0]?.datum||"";
 const points=tours[0]?.punktovi?.length?tours[0].punktovi:routePoints;
 const selectedPoint=readPickup();
 const selectedStatic=routePoints.find(p=>String(p.id)===selectedPoint);
 const mergedPoints=selectedStatic&&!points.some(p=>String(p.id)===selectedPoint)?[selectedStatic,...points]:points;
 const pointOptions=mergedPoints.map(p=>'<option value="'+safe(p.id)+'"'+(String(p.id)===selectedPoint?" selected":"")+'>'+safe(p.name)+(p.address?" — "+safe(p.address):"")+'</option>').join("");
 const itemRows=items.map(x=>'<div class="cart-line"><div class="cart-line-info"><strong>'+safe(x.name)+'</strong><small>'+safe(x.option)+' · '+safe(x.producer)+'</small><b>'+money(x.price*x.qty)+'</b></div><div class="qty-control"><button type="button" data-qty="-1" data-key="'+safe(x.key)+'" aria-label="Смањи количину">−</button><span>'+x.qty+'</span><button type="button" data-qty="1" data-key="'+safe(x.key)+'" aria-label="Повећај количину">+</button></div></div>').join("");
 const emptyMarkup='<div class="empty-cart"><span>🧺</span><h3>Корпа је празна</h3><p>Изабери нешто домаће из понуде.</p><a class="primary-action" href="#proizvodi">Прегледај производе</a></div>';
 const listMarkup='<div class="cart-lines">'+itemRows+'</div><div class="cart-total"><span>Укупно за производе</span><strong>'+money(cartTotal())+'</strong></div>';
 const formMarkup='<form id="orderForm" class="order-form"><h3>Пункт и контакт</h3><label for="pickupPoint">Пункт за преузимање <em>*</em></label><select id="pickupPoint" class="app-input" name="point" required><option value="">Изабери пункт</option>'+pointOptions+'</select><p class="form-help">Сатницу за пунктове објављујемо у Viber заједници када су поруџбине проверене и рута договорена.</p><label for="buyerName">Име и презиме <em>*</em></label><input class="app-input" id="buyerName" name="name" autocomplete="name" required maxlength="100" placeholder="Име и презиме"><label for="buyerPhone">Телефон за Viber / WhatsApp <em>*</em></label><input class="app-input" id="buyerPhone" name="phone" type="tel" autocomplete="tel" required maxlength="40" placeholder="Број телефона"><label for="buyerNote">Напомена (опционо)</label><textarea class="app-input" id="buyerNote" name="note" rows="3" maxlength="500" placeholder="Додатна напомена"></textarea><label class="pickup-rule"><input type="checkbox" required> Разумем да поруџбину преузимам лично код возила на пункту, у договорено време. Нема доставе на кућну адресу.</label><button class="primary-action order-submit" type="submit">Припреми поруџбину</button></form><div id="orderConfirmation" class="order-confirmation" hidden></div>';
 return '<section class="content-card cart-screen"><span class="eyebrow">ЈОШ НЕКОЛИКО КОРАКА</span><h2>Твоја корпа</h2>'+(items.length?listMarkup:emptyMarkup)+(items.length?formMarkup:"")+'</section>';
}
export function bindCartActions(root){
 root.querySelectorAll("[data-qty]").forEach(button=>button.addEventListener("click",async()=>{
  changeQty(button.dataset.key,Number(button.dataset.qty));
  root.innerHTML=await renderCart();
  bindCartActions(root);
 }));
 const form=root.querySelector("#orderForm");
 if(!form)return;
 const pointSelect=form.querySelector("#pickupPoint");
 pointSelect?.addEventListener("change",()=>savePickup(pointSelect.value));
 // Контактни подаци остају само у sessionStorage-у током текуће сесије, како се не би губили при повратку на приказ корпе.
 try{
  const draft=JSON.parse(sessionStorage.getItem(ORDER_DRAFT_STORAGE)||"{}");
  ["buyerName","buyerPhone","buyerNote"].forEach((id,key)=>{const field=form.querySelector("#"+id);if(field&&draft[key])field.value=draft[key];});
 }catch{}
 form.addEventListener("input",()=>{
  try{sessionStorage.setItem(ORDER_DRAFT_STORAGE,JSON.stringify([form.querySelector("#buyerName")?.value||"",form.querySelector("#buyerPhone")?.value||"",form.querySelector("#buyerNote")?.value||""]));}catch{}
 });
 form.addEventListener("submit",event=>{
  event.preventDefault();
  const items=read();
  if(!items.length)return;
  const data=new FormData(form),pointSelect=form.querySelector("#pickupPoint");
  if(!data.get("point")){pointSelect.focus();return;}
  const lines=items.map(x=>"- "+x.name+" ("+x.option+") × "+x.qty+" = "+money(x.price*x.qty));
  const message=["ПОРУЏБИНА — НАРУЧИ ДОМАЋЕ","Име: "+data.get("name"),"Телефон: "+data.get("phone"),"Пункт: "+pointSelect.selectedOptions[0].textContent,"Датум туре: "+(activeTourDate||"биће објављен"),"",...lines,"","Укупно: "+money(cartTotal()),data.get("note")?"Напомена: "+data.get("note"):""].filter(Boolean).join("\n");
  const box=root.querySelector("#orderConfirmation");
  box.hidden=false;
  box.innerHTML='<h3>Текст поруџбине је припремљен</h3><p>Поруџбина није аутоматски послата нити сачувана у бази. Копирај текст и пошаљи га у Viber заједници или договореном контакту. Сачекај потврду, а сатницу и место преузимања прати у најави туре. Робу преузимаш лично код возила на изабраном пункту — нема кућне доставе.</p><textarea class="app-input order-message" readonly rows="11"></textarea><button type="button" class="primary-action" id="copyOrder">Копирај поруџбину</button><a class="secondary-action" href="'+VIBER+'" target="_blank" rel="noopener">Отвори Viber заједницу</a>';
  box.querySelector("textarea").value=message;
  box.querySelector("#copyOrder").addEventListener("click",async()=>{
   try{await navigator.clipboard.writeText(message);box.querySelector("#copyOrder").textContent="Копирано ✓";}
   catch{box.querySelector("textarea").focus();box.querySelector("textarea").select();}
  });
  box.scrollIntoView({behavior:"smooth",block:"start"});
 });
}
document.addEventListener("cart:change",event=>{const count=event.detail.reduce((n,item)=>n+item.qty,0);const node=document.getElementById("cartCount");if(node)node.textContent=count;const header=document.getElementById("headerCartCount");if(header)header.textContent=count;});
