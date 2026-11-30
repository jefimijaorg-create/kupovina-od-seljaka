// Активна понуда и варијанте читају се директно из постојеће Supabase базе.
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
export async function loadPublicProducts() {
  const [products, variants] = await Promise.all([
    api("products?select=id,name,description,category,price,currency,unit,image_url,producer_name,is_active,has_variants&is_active=eq.true&order=name.asc&limit=150"),
    api("product_variants?select=id,product_id,name,price,is_active&is_active=eq.true&limit=300")
  ]);
  return products.filter(p => p.is_active !== false).map(p => ({
    ...p,
    variants: variants.filter(v => String(v.product_id) === String(p.id) && v.is_active !== false)
  }));
}
