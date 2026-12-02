// Draws the snapshot board from the `rows` array each issue defines.
// Row: [name, value, pctChange|null, why, url, sourceLabel, changeLabel?, barValue?]
(function(){
  const el=document.getElementById("board");
  if(!el||typeof rows==="undefined")return;
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const MAX=5;
  el.innerHTML=rows.map(([n,v,p,why,url,src,lab,barv])=>{
    const x=p??barv??0, up=x>=0, w=Math.min(Math.abs(x)/MAX*50,50);
    const txt=lab??((p>0?"+":p<0?"−":"")+Math.abs(p).toFixed(2)+"%");
    return `<div class="row"><span class="n">${esc(n)}</span><span class="v">${esc(v)}</span><span class="track"><span class="bar ${up?"u":"d"}" style="width:${w}%"></span></span><span class="c ${up?"u":"d"}">${esc(txt)}</span><span class="why">${esc(why)} <a href="${esc(url)}">${esc(src)}</a></span></div>`;
  }).join("");
})();
