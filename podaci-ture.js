// Јавни подаци тура и пунктова читају се директно из постојеће Supabase базе.
const URL = "https://kszkehxrcuagymlfowqj.supabase.co";
const KEY = "sb_publishable_TRZp6skXsdIUsE4Vl65_2Q_QskFb532";
const api = async path => {
  const response = await fetch(URL + "/rest/v1/" + path, {
    headers: { apikey: KEY, Authorization: "Bearer " + KEY },
    cache: "no-store"
  });
  if (!response.ok) throw new Error("База није доступна (HTTP " + response.status + ").");
  return response.json();
};
const todayLocal = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
};
let toursPromise;
export function loadPublicTours() {
  if (!toursPromise) toursPromise = (async () => {
    const today = todayLocal();
    const tours = await api("ture?select=id,naziv,datum,status&status=in.(open,scheduled)&datum=gte." + today + "&order=datum.asc,id.desc&limit=1");
    if (!tours.length) return [];
    const tour = tours[0];
    const relations = await api("tura_punktovi?select=punkt_id,vreme,redosled,aktivan&tura_id=eq." + encodeURIComponent(tour.id) + "&aktivan=eq.true&order=redosled.asc");
    const ids = [...new Set(relations.map(row => String(row.punkt_id)))];
    if (!ids.length) return [{...tour,punktovi:[]}];
    const points = await api("punktovi?select=id,name,city,address,description,vreme,is_active,aktivan&id=in.(" + ids.join(",") + ")");
    const byId = new Map(points.filter(p => p.is_active !== false && p.aktivan !== false).map(p => [String(p.id),p]));
    return [{...tour,punktovi:relations.map(r => {
      const p=byId.get(String(r.punkt_id));
      return p ? {...p,vreme:r.vreme||p.vreme,redosled:r.redosled} : null;
    }).filter(Boolean)}];
  })().catch(error => { toursPromise=null; throw error; });
  return toursPromise;
}
