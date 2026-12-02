// Prints Philippine PHP BVAL reference rates as JSON, e.g.
//   {"date":"2026-12-01","prev_date":"2026-11-27","source":"PDS","url":"https://www.pds.com.ph/government-securities/",
//    "rates":{"2Y":{"bval":7.2886,"chg_bp":10.2},"10Y":{...},...}}
//
// Primary source: PDS "PHP BVAL Benchmark Tenors" (pds.com.ph/government-securities/), published daily at 5 pm Manila.
//   The table is read with headless Chromium. If the selected date has no "today" rate yet, it steps back day by day
//   until it finds the latest published date; chg_bp is that day's rate minus the table's previous-day rate.
// Fallback: the Bureau of the Treasury homepage section "PDEx Fixed Income (FI) Market Summary – PHP BVAL Reference
//   Rates" (treasury.gov.ph), which often runs several days behind. Output then has "source":"BTr".
// Usage: node daily/_tools/ph_bval.js
const {chromium}=require('playwright');

const PDS_URL='https://www.pds.com.ph/government-securities/';
const BTR_URL='https://www.treasury.gov.ph/';
const iso=d=>d.toISOString().slice(0,10);
const manilaToday=()=>new Date(new Date().toLocaleString('en-US',{timeZone:'Asia/Manila'}).replace(/(\d+)\/(\d+)\/(\d+),.*/,'$3-$1-$2')+'T00:00:00Z');

function parseRows(text){
  const rows={};
  for(const m of text.matchAll(/^\s*(\d+[MY])\s+(-|-?\d+\.\d+)\s+(-|-?\d+\.\d+)\s*$/gm)){
    rows[m[1]]={today:m[2]==='-'?null:+m[2],prev:m[3]==='-'?null:+m[3]};
  }
  return rows;
}

async function readTable(fr){
  return parseRows(await fr.evaluate(()=>document.body.innerText));
}

async function fromPDS(b){
  const p=await b.newPage();
  await p.goto(PDS_URL,{waitUntil:'networkidle',timeout:90000});
  await p.getByText('PHP BVAL Benchmark Tenors',{exact:true}).first().click();
  await p.waitForTimeout(6000);
  const fr=p.frames().find(f=>/benchmark-tenors/.test(f.url()));
  if(!fr) throw new Error('PDS benchmark-tenors frame not found');
  let d=new Date(await fr.$eval('input[type=date]',e=>e.value)+'T00:00:00Z');
  for(let tries=0;tries<10;tries++){
    if(tries>0){
      d=new Date(d.getTime()-86400000);
      await fr.$eval('input[type=date]',(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));},iso(d));
      await fr.evaluate(()=>{const btn=[...document.querySelectorAll('button')].find(x=>/Refresh Data/i.test(x.innerText));if(btn)btn.click();});
      await p.waitForTimeout(5000);
    }
    const rows=await readTable(fr);
    if(rows['2Y']&&rows['2Y'].today!=null&&rows['10Y']&&rows['10Y'].today!=null){
      const rates={};
      for(const [k,v] of Object.entries(rows)) if(v.today!=null) rates[k]={bval:v.today,chg_bp:v.prev!=null?Math.round((v.today-v.prev)*1000)/10:null};
      return {date:iso(d),source:'PDS',url:PDS_URL,rates};
    }
    if(tries===0&&rows['2Y']&&rows['2Y'].today==null&&rows['2Y'].prev!=null){
      // Today's fixing not out yet: also keep the previous-day values in case stepping back fails.
      var prevOnly={date:null,source:'PDS',url:PDS_URL,note:'previous-day column of '+iso(d),rates:Object.fromEntries(Object.entries(rows).filter(([,v])=>v.prev!=null).map(([k,v])=>[k,{bval:v.prev,chg_bp:null}]))};
    }
  }
  if(typeof prevOnly!=='undefined') return prevOnly;
  throw new Error('No published PDS BVAL rates found');
}

async function fromBTr(b){
  const p=await b.newPage();
  await p.goto(BTR_URL,{waitUntil:'networkidle',timeout:90000});
  await p.waitForTimeout(3000);
  const text=await p.evaluate(()=>document.body.innerText);
  const i=text.search(/PHP BVAL Reference Rates/i);
  if(i<0) throw new Error('BVAL section not found on treasury.gov.ph');
  const sec=text.slice(i,i+1500);
  const date=(sec.match(/([A-Z][a-z]+ \d{1,2}, \d{4})/)||[])[1]||null;
  const rates={};
  for(const m of sec.matchAll(/^\s*(\d+[MY])\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)/gm)) rates[m[1]]={bval:+m[2],chg_bp:+m[3]};
  if(!rates['2Y']||!rates['10Y']) throw new Error('2Y/10Y rows not found on treasury.gov.ph');
  return {date:date?iso(new Date(date+' UTC')):null,source:'BTr',url:BTR_URL,rates};
}

(async()=>{
  const b=await chromium.launch();
  try{
    let out;
    try{ out=await fromPDS(b); }
    catch(e){ console.error('PDS failed: '+e.message+'; falling back to BTr'); out=await fromBTr(b); }
    console.log(JSON.stringify(out));
  }finally{ await b.close(); }
})().catch(e=>{console.error(e.message);process.exit(1);});
