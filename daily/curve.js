// Draws yield-curve charts from the `curves` array each issue defines.
// curves = [{id, title, note, series:[{key:"latest"|"prior", label, date, src, url, pts:{"2Y":4.74,...}}]}]
// Tenors are spaced by maturity in years on a square-root scale, so the short end stays readable.
(function(){
  if(typeof curves==="undefined")return;
  const YEARS={"1M":1/12,"3M":.25,"6M":.5,"1Y":1,"2Y":2,"3Y":3,"5Y":5,"7Y":7,"10Y":10,"20Y":20,"25Y":25,"30Y":30};
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const W=520,H=260,L=44,R=92,T=16,B=34;
  curves.forEach(c=>{
    const host=document.getElementById("curve-"+c.id); if(!host)return;
    const tenors=[...new Set(c.series.flatMap(s=>Object.keys(s.pts)))].sort((a,b)=>YEARS[a]-YEARS[b]);
    const vals=c.series.flatMap(s=>Object.values(s.pts));
    let lo=Math.floor((Math.min(...vals)-.05)*10)/10, hi=Math.ceil((Math.max(...vals)+.05)*10)/10;
    const step=(hi-lo)>1?.25:.1;
    const sx=t=>L+(Math.sqrt(YEARS[t])-Math.sqrt(YEARS[tenors[0]]))/(Math.sqrt(YEARS[tenors.at(-1)])-Math.sqrt(YEARS[tenors[0]])||1)*(W-L-R);
    const sy=v=>T+(hi-v)/(hi-lo)*(H-T-B);
    let g="";
    for(let v=Math.ceil(lo/step)*step;v<=hi+1e-9;v+=step){
      g+=`<line class="grid" x1="${L}" x2="${W-R}" y1="${sy(v)}" y2="${sy(v)}"/><text class="tick" x="${L-6}" y="${sy(v)+4}" text-anchor="end">${v.toFixed(2)}%</text>`;
    }
    tenors.forEach(t=>{g+=`<text class="tick" x="${sx(t)}" y="${H-B+18}" text-anchor="middle">${t}</text>`});
    // Draw prior first so the latest curve sits on top; nudge end labels apart if they collide.
    const order=[...c.series].sort((a,b)=>(a.key==="latest")-(b.key==="latest"));
    const ends=order.map(s=>{const k=Object.keys(s.pts).sort((a,b)=>YEARS[a]-YEARS[b]).at(-1);return {s,k,y:sy(s.pts[k])}});
    if(ends.length===2&&Math.abs(ends[0].y-ends[1].y)<16){const m=(ends[0].y+ends[1].y)/2,up=ends[0].y<ends[1].y?0:1;ends[up].y=m-8;ends[1-up].y=m+8;}
    order.forEach((s,i)=>{
      const ks=Object.keys(s.pts).sort((a,b)=>YEARS[a]-YEARS[b]);
      const d=ks.map((k,j)=>(j?"L":"M")+sx(k)+" "+sy(s.pts[k])).join(" ");
      g+=`<path class="ln ${s.key}" d="${d}"/>`;
      ks.forEach(k=>{g+=`<circle class="pt ${s.key}" cx="${sx(k)}" cy="${sy(s.pts[k])}" r="4"/>`});
      const e=ends[i];
      g+=`<text class="end" x="${sx(e.k)+10}" y="${e.y+4}">${esc(s.label)}</text>`;
    });
    tenors.forEach(t=>{g+=`<rect class="hit" data-t="${t}" x="${sx(t)-22}" y="${T}" width="44" height="${H-T-B}"/>`});
    g+=`<line class="cross" x1="0" x2="0" y1="${T}" y2="${H-B}" style="display:none"/>`;
    const legend=c.series.map(s=>`<span class="key ${s.key}"><i></i>${esc(s.label)} · ${esc(s.date)} · <a href="${esc(s.url)}">${esc(s.src)}</a></span>`).join("");
    const rows=tenors.map(t=>`<tr><td>${t}</td>${c.series.map(s=>`<td>${s.pts[t]!=null?s.pts[t].toFixed(3)+"%":"—"}</td>`).join("")}</tr>`).join("");
    host.innerHTML=`<h3>${esc(c.title)}</h3><div class="legend">${legend}</div>
<div class="plot"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(c.title)}">${g}</svg><div class="tip" hidden></div></div>
${c.note?`<p class="flag">${esc(c.note)}</p>`:""}
<details><summary>Table</summary><table><thead><tr><th>Tenor</th>${c.series.map(s=>`<th>${esc(s.label)} (${esc(s.date)})</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></details>`;
    const svg=host.querySelector("svg"),tip=host.querySelector(".tip"),cross=host.querySelector(".cross");
    host.querySelectorAll(".hit").forEach(r=>{
      r.addEventListener("mouseenter",()=>{
        const t=r.dataset.t,x=sx(t);
        cross.setAttribute("x1",x);cross.setAttribute("x2",x);cross.style.display="";
        tip.innerHTML=`<b>${t}</b>`+c.series.map(s=>s.pts[t]!=null?`<div><span class="sw ${s.key}"></span>${esc(s.label)}: ${s.pts[t].toFixed(3)}%</div>`:"").join("");
        const lat=c.series.find(s=>s.key==="latest"),pri=c.series.find(s=>s.key==="prior");
        if(lat&&pri&&lat.pts[t]!=null&&pri.pts[t]!=null){const bp=Math.round((lat.pts[t]-pri.pts[t])*100);tip.innerHTML+=`<div class="chg">${bp>=0?"+":"−"}${Math.abs(bp)} bp over the month</div>`}
        tip.hidden=false;
        const bw=svg.getBoundingClientRect().width/W;
        tip.style.left=Math.min(x*bw+12,svg.getBoundingClientRect().width-150)+"px";
      });
      r.addEventListener("mouseleave",()=>{tip.hidden=true;cross.style.display="none"});
    });
  });
})();
