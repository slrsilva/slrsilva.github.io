// Prints the PHP BVAL reference rates shown on the Bureau of the Treasury homepage
// (section "PDEx Fixed Income (FI) Market Summary – PHP BVAL Reference Rates") as JSON:
//   {"date":"November 25, 2026","source":"https://www.treasury.gov.ph/","rates":{"2Y":{"bval":7.187,"chg_bp":-0.48},...}}
// The site sits behind a bot check, so it is read with headless Chromium (Playwright).
// Usage: node daily/_tools/ph_bval.js
const {chromium}=require('playwright');
(async()=>{
  const b=await chromium.launch();
  try{
    const p=await b.newPage();
    await p.goto('https://www.treasury.gov.ph/',{waitUntil:'networkidle',timeout:90000});
    await p.waitForTimeout(3000);
    const text=await p.evaluate(()=>document.body.innerText);
    const i=text.search(/PHP BVAL Reference Rates/i);
    if(i<0) throw new Error('BVAL section not found on treasury.gov.ph');
    const sec=text.slice(i,i+1500);
    const date=(sec.match(/([A-Z][a-z]+ \d{1,2}, \d{4})/)||[])[1]||null;
    const rates={};
    for(const m of sec.matchAll(/^\s*(\d+[MY])\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)/gm)) rates[m[1]]={bval:+m[2],chg_bp:+m[3]};
    if(!rates['2Y']||!rates['10Y']) throw new Error('2Y/10Y rows not found');
    console.log(JSON.stringify({date,source:'https://www.treasury.gov.ph/',rates}));
  }finally{await b.close();}
})().catch(e=>{console.error(e.message);process.exit(1);});
