const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const r=await fetch('https://keeptradecut.com/dynasty-rankings?page=0&filters=QB|WR|RB|TE|RDP&format=2',{headers:{'User-Agent':UA}});
const h=await r.text();
const scripts=[...h.matchAll(/<script[^>]*src="([^"]+)"/g)].map(m=>m[1]);
console.log('SCRIPTS',scripts);
for (const k of ['ktcFetchPlayerPool','oneQBPlayers','filteredPlayersIds','playersVersion']) {let i=-1;while((i=h.indexOf(k,i+1))>=0) console.log('==',k,i,JSON.stringify(h.slice(Math.max(0,i-200),i+400)));}
const m=h.match(/var oneQBPlayers = (\[.*?\]);\n/s); if(m){try{console.log('oneQBPlayers len',JSON.parse(m[1]).length)}catch(e){console.log('parse err',e.message)}}
for (const s of scripts){ const u=new URL(s,'https://keeptradecut.com/').href; if(!u.includes('keeptradecut'))continue; const t=await (await fetch(u,{headers:{'User-Agent':UA}})).text(); const i=t.indexOf('ktcFetchPlayerPool'); if(i>=0){console.log('### FOUND in',u); console.log(t.slice(Math.max(0,i-500),i+3000));} }
