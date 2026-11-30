const POINT_KEY="naruci-domace-izabrani-punkt-v1";
const SUGGESTION_KEY="naruci-domace-predlog-punkta-v1";
export function getSelectedPickup(){try{return JSON.parse(localStorage.getItem(POINT_KEY)||"null");}catch{return null;}}
export function setSelectedPickup(point){localStorage.setItem(POINT_KEY,JSON.stringify({id:String(point.id),name:String(point.name||"Пункт"),address:String(point.address||""),city:String(point.city||""),tour:String(point.tour||""),date:String(point.date||"")}));document.dispatchEvent(new CustomEvent("pickup:change",{detail:getSelectedPickup()}));}
export function getPickupSuggestion(){try{return JSON.parse(localStorage.getItem(SUGGESTION_KEY)||"null");}catch{return null;}}
export function savePickupSuggestion(value){const suggestion={text:String(value||"").trim(),createdAt:new Date().toISOString()};localStorage.setItem(SUGGESTION_KEY,JSON.stringify(suggestion));return suggestion;}
