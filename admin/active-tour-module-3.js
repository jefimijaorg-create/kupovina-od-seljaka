/* NARUVI OS — САМОСТАЛНИ МОДУЛ 3 · ПРАЗНА РАДНА ОСНОВА v1.0.0 */
export async function mountActiveTourModule3({root,tourId,onBack}){
 if(!root||!tourId)throw Error('Недостаје контекст активне туре.');
 root.innerHTML='<section class="nd-atm1 nd-atm1-empty"><header class="nd-atm1-head"><button type="button" data-module-back>← Назад</button><div><small>АКТИВНА ТУРА · МОДУЛ 3</small><h1>Вишкови и посебни изузеци</h1><p>Модул је припремљен. Функционалност ћемо додати у следећем кораку.</p></div></header><div class="nd-atm1-empty-body" aria-label="Празан модул"></div></section>';
 root.querySelector('[data-module-back]')?.addEventListener('click',()=>onBack?.());
 return {destroy(){root.replaceChildren()}};
}
