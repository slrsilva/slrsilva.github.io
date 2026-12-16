// US Treasury yield-curve spread monitor for My Morning Brief.
// Prints JSON with the latest value of seven spreads and their change over 1 day, 1 month and 1 year, e.g.
//   {"source":"US Treasury","asof":"2026-12-15","spreads":[{"name":"3M–10Y","now":0.45,"d1_bp":-2,"m1_bp":5,"y1_bp":-3,...}]}
// With --html it prints the ready-made "US yield curve spreads" section to paste into the issue instead.
//
// Data: US Treasury daily par yield curve rates (home.treasury.gov, this year and last year).
//   If Treasury can't be reached, it falls back to the same rates on FRED (DGS3MO, DGS2, DGS5, DGS10, DGS30),
//   which usually run one business day behind. "source" and "asof" say which was used.
// Usage: node daily/_tools/spreads.js [--html] [--source=fred]
const {execFileSync}=require('child_process');

const SPREADS=[ // [name, short tenor, long tenor, what it reads]
  ['3M–10Y','3M','10Y','Recession signal the Fed watches'],
  ['2s10s','2Y','10Y','Classic curve slope'],
  ['2s5s','2Y','5Y','Near-term rate path; inverts earliest'],
  ['3M–2Y','3M','2Y','Hikes vs cuts priced'],
  ['5s30s','5Y','30Y','Long end / term premium'],
  ['2s30s','2Y','30Y','Whole-curve slope'],
  ['10s30s','10Y','30Y','Ultra-long demand'],
];
const TENORS=['3M','2Y','5Y','10Y','30Y'];
const POST='/writing/2026-12-16-yield-curve-spreads/';

function get(url,browser){
  // curl honours the environment's HTTPS proxy settings; Node's built-in fetch does not.
  // Treasury wants a browser-like user agent; FRED stalls on one, so it gets curl's default.
  const ua=browser?['-A','Mozilla/5.0']:[];
  return execFileSync('curl',['-sS','--fail','--http1.1','--retry','5','--retry-delay','5','--retry-all-errors','-m','60',...ua,url],{encoding:'utf8'});
}
function csvRows(text){
  const lines=text.trim().split(/\r?\n/);
  const head=lines[0].split(',').map(s=>s.replace(/"/g,'').trim());
  return lines.slice(1).map(l=>{const c=l.split(',');const o={};head.forEach((h,i)=>o[h]=c[i]);return o;});
}
function fromTreasury(){
  const y=new Date().getUTCFullYear(),map=new Map();
  for(const yr of [y-1,y]){
    const url=`https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${yr}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${yr}&page&_format=csv`;
    for(const r of csvRows(get(url,true))){
      const [m,d,yy]=r.Date.split('/');const k=`${yy}-${m}-${d}`;
      const pick={'3M':r['3 Mo'],'2Y':r['2 Yr'],'5Y':r['5 Yr'],'10Y':r['10 Yr'],'30Y':r['30 Yr']};
      const o={};for(const t of TENORS){const v=parseFloat(pick[t]);o[t]=isNaN(v)?null:v;}
      map.set(k,o);
    }
  }
  return {source:'US Treasury',url:'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve',map};
}
function fromFRED(){
  // One request for all five series (FRED sometimes drops connections, so fewer calls is more reliable).
  const ids={'3M':'DGS3MO','2Y':'DGS2','5Y':'DGS5','10Y':'DGS10','30Y':'DGS30'};
  const start=new Date(Date.now()-400*864e5).toISOString().slice(0,10),map=new Map();
  for(const r of csvRows(get(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${Object.values(ids).join(',')}&cosd=${start}`))){
    const k=r.observation_date||r.DATE,o={};
    for(const t of TENORS){const v=parseFloat(r[ids[t]]);o[t]=isNaN(v)?null:v;}
    map.set(k,o);
  }
  return {source:'FRED (US Treasury data)',url:'https://fred.stlouisfed.org/series/DGS10',map};
}

function build(src){
  const days=[...src.map].filter(([,o])=>TENORS.every(t=>o[t]!=null)).sort((a,b)=>a[0]<b[0]?-1:1);
  if(days.length<260) throw new Error('not enough history: '+days.length+' days');
  const last=days.length-1,asof=days[last][0];
  const back=(ymd)=>{let i=last;while(i>0&&days[i][0]>ymd)i--;return i;};  // latest day on or before ymd
  const shift=(m)=>{const d=new Date(asof+'T00:00:00Z');d.setUTCMonth(d.getUTCMonth()-m);return d.toISOString().slice(0,10);};
  const i1m=back(shift(1)),i1y=back(shift(12));
  const sp=(o,a,b)=>+(o[b]-o[a]).toFixed(2),bp=(x,y)=>Math.round((x-y)*100);
  const spreads=SPREADS.map(([name,a,b,reads])=>{
    const s=days.map(([,o])=>sp(o,a,b));
    return {name,reads,now:s[last],d1_bp:bp(s[last],s[last-1]),m1_bp:bp(s[last],s[i1m]),y1_bp:bp(s[last],s[i1y]),
      inverted:s[last]<0,year:s.slice(i1y)};
  });
  return {source:src.source,url:src.url,asof,prev:days[last-1][0],month_ago:days[i1m][0],year_ago:days[i1y][0],spreads};
}

function spark(vals){
  const w=120,h=28,lo=Math.min(0,...vals),hi=Math.max(0,...vals),span=hi-lo||1;
  const X=i=>(i/(vals.length-1)*w).toFixed(1),Y=v=>(h-2-(v-lo)/span*(h-4)).toFixed(1);
  const d=vals.map((v,i)=>(i?'L':'M')+X(i)+','+Y(v)).join('');
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">`+
    `<line x1="0" x2="${w}" y1="${Y(0)}" y2="${Y(0)}" class="zero"/><path d="${d}"/>`+
    `<circle cx="${X(vals.length-1)}" cy="${Y(vals[vals.length-1])}" r="2.5"/></svg>`;
}
const fmtD=s=>{const [y,m,d]=s.split('-');return `${+d} ${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][m-1]} ${y}`;};
const sg=(v,dp)=>(v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(dp);
const chg=v=>`<td class="${v>0?'up':v<0?'dn':''}">${sg(v,0)}</td>`;

function html(r){
  const rows=r.spreads.map(s=>`<tr><td><b>${s.name}</b><small>${s.reads}</small></td>`+
    `<td class="lvl${s.inverted?' inv':''}">${sg(s.now,2)}${s.inverted?' <span class="tag">Inverted</span>':''}</td>`+
    chg(s.d1_bp)+chg(s.m1_bp)+chg(s.y1_bp)+`<td>${spark(s.year)}</td></tr>`).join('\n');
  return `<section class="band" style="padding-top:0">
<div class="wrap">
<h2>US yield curve spreads</h2>
<div class="scroll"><table class="spreads">
<thead><tr><th>Spread</th><th>Level (pts)</th><th>1 day (bp)</th><th>1 month (bp)</th><th>1 year (bp)</th><th>Past year</th></tr></thead>
<tbody>
${rows}
</tbody></table></div>
<p class="flag">Long-term minus short-term Treasury yield, as of ${fmtD(r.asof)} (<a href="${r.url}">${r.source}</a>). Below zero = inverted. Changes are versus ${fmtD(r.prev)}, ${fmtD(r.month_ago)} and ${fmtD(r.year_ago)}. <a href="${POST}">Full spread monitor and history →</a></p>
</div>
</section>`;
}

const args=process.argv.slice(2);
let src;
try{ src=args.includes('--source=fred')?fromFRED():fromTreasury(); }
catch(e){ try{ src=fromFRED(); }catch(e2){ console.log(JSON.stringify({error:`Treasury: ${e.message.split('\n')[0]}; FRED: ${e2.message.split('\n')[0]}`})); process.exit(1); } }
const r=build(src);
if(args.includes('--html')) console.log(html(r));
else console.log(JSON.stringify({...r,spreads:r.spreads.map(({year,...s})=>s)},null,1));
