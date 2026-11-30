/**
 * Наручи домаће — подаци доставне путање.
 * Издвојен модул података; не мења постојећу мапу или странице.
 * Координате и редослед синхронизовани су са public.punktovi у Supabase.
 * У будућем модулу мапе увозити: import routePoints from './route-points.js';
 */
export const routePointPolicy = Object.freeze({
  pickupOnly: true,
  homeDelivery: false,
  enterBuildingsOrApartments: false,
  exactTimeChannel: 'Viber заједница',
  exactTimeNotice:
    'Тачно време доставе објављује се у Viber заједници тек када се прикупе све поруџбине и одреди где се иде и којим током, односно редоследом руте.',
  pickupRules:
    'Преузимање је на пункту у Београду. Нема доставе на кућну адресу нити уласка у зграде или станове.'
});

const routePoints = Object.freeze([
  { id: 9991, slug: 'mali-mokri-lug', order: 1, name: 'Мали Мокри Луг', lat: 44.7606, lng: 20.5317 },
  { id: 9997, slug: 'ljermontova', order: 2, name: 'Љермонтова', lat: 44.7822, lng: 20.4835 },
  { id: 10007, slug: 'banjica-trzni-centar', order: 3, name: 'Бањица — Тржни центар', lat: 44.7568, lng: 20.4748 },
  { id: 9992, slug: 'sportski-centar', order: 4, name: 'Бањица — Спортски центар', lat: 44.7625, lng: 20.4776 },
  { id: 10014, slug: 'stadion-crvene-zvezde', order: 5, name: 'Стадион Црвене звезде', lat: 44.7834, lng: 20.4648 },
  { id: 10008, slug: 'autokomanda', order: 6, name: 'Аутокоманда', lat: 44.7894, lng: 20.4664 },
  { id: 10009, slug: 'pravni-fakultet', order: 7, name: 'Правни факултет', lat: 44.8074, lng: 20.4728 },
  { id: 10012, slug: 'cvijiceva', order: 8, name: 'Цвијићева', lat: 44.8125, lng: 20.4742 },
  { id: 9993, slug: 'vlade-divljana', order: 9, name: 'Владе Дивљана', lat: 44.8089, lng: 20.4751 },
  { id: 1, slug: 'bogoslovija-opciono', order: 10, name: 'Богословија – по избору, или круг код Владе Дивљана', lat: 44.8128, lng: 20.4825, optional: true },
  { id: 10015, slug: 'vukov-spomenik', order: 11, name: 'Вуков споменик', lat: 44.8055, lng: 20.4773 },
  { id: 9994, slug: 'zeleni-venac', order: 12, name: 'Зелени венац', lat: 44.8147, lng: 20.4575 },
  { id: 10013, slug: 'brankov-most', order: 13, name: 'Бранков мост', lat: 44.8153, lng: 20.4508 },
  { id: 10010, slug: 'usce', order: 14, name: 'Ушће', lat: 44.8194, lng: 20.4436 },
  { id: 10011, slug: 'tosin-bunar', order: 15, name: 'Тошин бунар', lat: 44.8185, lng: 20.4152 },
  { id: 23, slug: 'stadion-radnickog', order: 16, name: 'Стадион Радничког', lat: 44.8158, lng: 20.4055 },
  { id: 9995, slug: 'lidl-milos-veliki', order: 17, name: 'Лидл код кружног тока „Милош Велики“', lat: 44.7988, lng: 20.3885 },
  { id: 9996, slug: 'skretanje-surcin', order: 18, name: 'Скретање десно за Сурчин', lat: 44.7945, lng: 20.3760 }
]);

export default routePoints;
