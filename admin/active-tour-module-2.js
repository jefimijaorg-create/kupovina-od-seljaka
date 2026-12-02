/* NARUVI OS — МОДУЛ 2 · ЧЕКА ПОТВРДУ ГАЗДИНСТВА · v1.1.1 */
export async function mountActiveTourModule2({root,core,tourId,onBack}){
 if(!root||!core?.client||!tourId)throw Error('Недостаје ADMIN контекст или ID активне туре.');
 root.innerHTML='<section class="nd-atm1"><header class="nd-atm1-head"><button type="button" data-module-back>← Назад</button><div><small>АКТИВНА ТУРА · МОДУЛ 2</small><h1>ЧЕКА ПОТВРДУ</h1><p>Послато газдинству преко Viber-а. Евидентирај шта газдинство може да испоручи.</p></div></header><div data-module-confirmation></div></section>';
 const host=root.querySelector('[data-module-confirmation]');
 const back=()=>onBack?.();
 root.querySelector('[data-module-back]')?.addEventListener('click',back);
 const mod=await import('/admin/farm-confirmation-screen.js?v=1.1.1');
 const panel=await mod.mountFarmConfirmationScreen({root:host,core,tourId,onBack:back});
 return {destroy(){panel?.destroy();root.replaceChildren()},refresh(){return panel?.refresh?.()}};
}
