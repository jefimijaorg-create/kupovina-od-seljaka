/* NARUČI DOMAĆE · Delivery charge & stock sync · v1.0.1 */
const EPS=0.000001;
export function packagesFromQuantity(quantity,size){const q=Number(quantity),s=Number(size);return Number.isFinite(q)&&Number.isFinite(s)&&s>0?Math.max(0,q/s):0;}
export function checkedCharge({items=[],pricePerPackage=()=>null}={}){
 let amount=0,known=true,checkedCount=0,totalCount=0;
 for(const item of items){if(item.status_stavke==='upitno'||item.deferred_record_id)continue;totalCount++;
  const delivered=item.stavka_cekirana===true?packagesFromQuantity(item.isporucena_kolicina,item.package_size):0;
  if(delivered<=EPS)continue;checkedCount++;
  const price=pricePerPackage(item);if(price===null||!Number.isFinite(price)){known=false;continue;}amount+=delivered*price;
 }
 return {amount:known?amount:null,known,checkedCount,totalCount};
}
export function reconcilePackageStock({procurement=[],items=[]}={}){
 const map=new Map();
 const key=r=>String(r.product_id??'')+'::'+String(r.variant_id??'');
 for(const row of procurement){const k=key(row);if(!map.has(k))map.set(k,{product_id:row.product_id,variant_id:row.variant_id,confirmed:0,picked:0,delivered:0,remaining:0,shortage:0});const g=map.get(k);g.confirmed+=Math.max(0,Number(row.potvrdjeno_pakovanja)||0);g.picked+=Math.max(0,Number(row.preuzeto_pakovanja)||0);}
 for(const item of items){const k=key(item);if(!map.has(k))map.set(k,{product_id:item.product_id,variant_id:item.variant_id,confirmed:0,picked:0,delivered:0,remaining:0,shortage:0});map.get(k).delivered+=packagesFromQuantity(item.isporucena_kolicina,item.package_size);}
 for(const g of map.values()){g.remaining=Math.max(0,g.picked-g.delivered);g.shortage=Math.max(0,g.delivered-g.picked);}
 return [...map.values()];
}
export function clampDeliveryPackages(value,available){const n=Number(value),max=Number(available);return Number.isFinite(n)&&Number.isFinite(max)?Math.max(0,Math.min(max,n)):0;}
