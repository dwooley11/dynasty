const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const B='https://keeptradecut.com';
const h=await (await fetch(B+'/dynasty-rankings?page=0&filters=QB|WR|RB|TE|RDP&format=2',{headers:{'User-Agent':UA}})).text();
const js=h.match(/src="([^"]*dataCache\.js[^"]*)"/)[1];
const t=await (await fetch(new URL(js,B),{headers:{'User-Agent':UA}})).text();
for (const k of ['KTC_PLAYERS_VERSION_HEADER','function ktcFetchVersionedData']){const i=t.indexOf(k);console.log('##',k,JSON.stringify(t.slice(i,i+1800)));}
const ver=h.match(/playersVersion = '([^']+)'/)[1];
const hdr=(t.match(/KTC_PLAYERS_VERSION_HEADER\s*=\s*['"]([^'"]+)/)||[])[1];
for (const [label,extra] of [['plain',{}],['ver?v',null],['hdr',hdr?{[hdr]:ver}:{}]]){
  const url=B+'/dynasty-rankings/player-pool'+(extra===null?'?v='+encodeURIComponent(ver):'');
  const r=await fetch(url,{headers:{'User-Agent':UA,'Accept':'application/json',...(extra||{})}});
  const body=await r.text();
  console.log('>>',label,r.status,r.headers.get('content-type'),body.length,body.slice(0,300));
  try{const j=JSON.parse(body);const a=Array.isArray(j)?j:Object.values(j).find(Array.isArray);console.log('   arr',a?.length,a&&Object.keys(a[0]).join(','));}catch(e){console.log('   notjson')}
}
const r2=await fetch(B+'/fantasy-rankings/player-pool',{headers:{'User-Agent':UA,'Accept':'application/json'}});const b2=await r2.text();console.log('>> fantasy',r2.status,b2.length,b2.slice(0,200));
