// Prints the latest completed daily close and % change for the board's equity rows, from Yahoo Finance, as JSON, e.g.
//   {"source":"Yahoo Finance","indices":{"S&P 500":{"symbol":"^GSPC","date":"2026-12-02","close":7401.26,"prev_close":7404.2,
//    "pct":-0.04,"url":"https://finance.yahoo.com/quote/%5EGSPC/","bloomberg":"https://www.bloomberg.com/quote/SPX:IND"},...}}
//
// Data: Yahoo Finance chart API (query1.finance.yahoo.com/v8/finance/chart), daily bars over the last 10 days.
//   A bar for a session still in progress is dropped, so "close" is always a finished session and "pct" is that close
//   versus the previous session's close. If Yahoo's daily history is missing (it sometimes is for PSEI.PS), each
//   session's close is taken from hourly bars instead and a "note" says so. An index that fails gets {"error":"..."}.
// The Bloomberg quote URL is for cross-checking and as the fallback link; Bloomberg blocks automated reads, so it is not fetched.
// Usage: node daily/_tools/indices.js
const {execFileSync}=require('child_process');

const INDICES=[
  ['S&P 500','^GSPC','SPX:IND'],
  ['QQQ','QQQ','QQQ:US'],
  ['PSEi','PSEI.PS','PCOMP:IND'],
];

function fetchJSON(url){
  // curl honours the environment's HTTPS proxy settings; Node's built-in fetch does not.
  const out=execFileSync('curl',['-sS','--fail','-m','30','-A','Mozilla/5.0',url],{encoding:'utf8'});
  return JSON.parse(out);
}

function bars(symbol,range,interval){
  const j=fetchJSON(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`);
  const r=j.chart&&j.chart.result&&j.chart.result[0];
  if(!r) throw new Error((j.chart&&j.chart.error&&j.chart.error.description)||'no chart data');
  const tz=r.meta.exchangeTimezoneName;
  const reg=r.meta.currentTradingPeriod&&r.meta.currentTradingPeriod.regular;
  const day=t=>new Date(t*1000).toLocaleDateString('en-CA',{timeZone:tz});
  // One close per session: the last non-null close on each local date.
  const byDay=new Map();
  (r.timestamp||[]).forEach((t,i)=>{const c=r.indicators.quote[0].close[i];if(c!=null)byDay.set(day(t),c);});
  const out=[...byDay].map(([date,c])=>({date,c}));
  // Drop today's session while it is still trading.
  if(reg&&Date.now()/1000<reg.end&&out.length&&out[out.length-1].date===day(reg.start)) out.pop();
  return out;
}

function latest(symbol){
  let b=bars(symbol,'10d','1d'),note;
  if(b.length<2){
    // Yahoo's daily history is sometimes missing (seen for PSEI.PS); hourly bars still carry each session's close.
    b=bars(symbol,'5d','1h');
    note='daily bars missing on Yahoo; closes taken from hourly bars';
  }
  if(b.length<2) throw new Error('fewer than two completed sessions');
  const [p,c]=b.slice(-2);
  return {date:c.date,prev_date:p.date,close:+c.c.toFixed(2),prev_close:+p.c.toFixed(2),pct:+((c.c/p.c-1)*100).toFixed(2),...(note?{note}:{})};
}

const indices={};
for(const [name,sym,bbg] of INDICES){
  const links={symbol:sym,url:`https://finance.yahoo.com/quote/${encodeURIComponent(sym)}/`,bloomberg:`https://www.bloomberg.com/quote/${bbg}`};
  try{ indices[name]={...links,...latest(sym)}; }
  catch(e){ indices[name]={...links,error:String(e.message||e).split('\n')[0]}; }
}
console.log(JSON.stringify({source:'Yahoo Finance',indices},null,1));
