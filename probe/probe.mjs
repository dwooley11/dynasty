const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const B='https://keeptradecut.com';
const page=B+'/dynasty-rankings?page=0&filters=QB|WR|RB|TE|RDP&format=2';
const pr=await fetch(page,{headers:{'User-Agent':UA,'Accept':'text/html'}});
const h=await pr.text();
const cookies=(pr.headers.getSetCookie?.()||[]).map(c=>c.split(';')[0]);
console.log('## cookies',cookies.map(c=>c.split('=')[0]));
const js=h.match(/src="([^"]*dataCache\.js[^"]*)"/)[1];
const t=await (await fetch(new URL(js,B),{headers:{'User-Agent':UA}})).text();
let i=t.indexOf('function ktcDataCacheNetworkFetch');console.log('## NF',JSON.stringify(t.slice(i,i+1500)));
const sr=(t.match(/KTC_DATA_CACHE_SCHEMA_REV\s*=\s*['"]?([^'";\s]+)/)||[])[1];console.log('## sr',sr);
const ver=h.match(/playersVersion = '([^']+)'/)[1];
const url=B+'/dynasty-rankings/player-pool?v='+encodeURIComponent(ver)+'&sr='+encodeURIComponent(sr);
const base={'User-Agent':UA,'Accept':'application/json, */*','Referer':page,'Cookie':cookies.join('; ')};
for (const [label,hd] of [['cookie',{}],['cookie+hdr',{'X-KTC-Players-Version':ver}],['cookie+hdr+xhr',{'X-KTC-Players-Version':ver,'X-Requested-With':'XMLHttpRequest','Sec-Fetch-Site':'same-origin','Sec-Fetch-Mode':'cors'}]]){
  const r=await fetch(url,{headers:{...base,...hd}});const body=await r.text();
  console.log('>>',label,r.status,r.headers.get('content-type'),body.length,body.slice(0,200).replace(/\s+/g,' '));
  try{const j=JSON.parse(body);const a=Array.isArray(j)?j:Object.values(j).find(Array.isArray);console.log('   arr',a?.length,a&&Object.keys(a[0]).join(','));}catch{}
}
