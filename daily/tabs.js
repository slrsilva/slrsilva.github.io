// Turns the Top headlines groups (<div class="cats"> with <div class="cat"><h3>Markets</h3><ol>…</ol></div> blocks)
// into tabs: one button per group, showing one group at a time. Without JavaScript the groups stay laid out in full.
(function(){
  const cats=document.querySelector('.cats');
  if(!cats) return;
  const groups=[...cats.querySelectorAll(':scope > .cat')];
  if(groups.length<2) return;

  const bar=document.createElement('div');
  bar.className='tabbar';
  bar.setAttribute('role','tablist');
  bar.setAttribute('aria-label','Headline categories');

  const tabs=groups.map((g,i)=>{
    const h=g.querySelector('h3');
    const name=h?h.textContent.trim():'Group '+(i+1);
    const id='cat-'+name.toLowerCase().replace(/[^a-z0-9]+/g,'-');
    g.id=id+'-panel';
    g.setAttribute('role','tabpanel');
    g.setAttribute('tabindex','0');
    const b=document.createElement('button');
    b.type='button';
    b.id=id+'-tab';
    b.setAttribute('role','tab');
    b.setAttribute('aria-controls',g.id);
    b.textContent=name;
    g.setAttribute('aria-labelledby',b.id);
    bar.appendChild(b);
    return b;
  });

  let key='brief-tab';
  function show(i,focus){
    tabs.forEach((b,j)=>{
      const on=i===j;
      b.setAttribute('aria-selected',on);
      b.tabIndex=on?0:-1;
      groups[j].hidden=!on;
    });
    if(focus) tabs[i].focus();
    try{localStorage.setItem(key,groups[i].id);}catch(e){}
  }
  tabs.forEach((b,i)=>{
    b.addEventListener('click',()=>show(i,false));
    b.addEventListener('keydown',e=>{
      const last=tabs.length-1;
      let t=null;
      if(e.key==='ArrowRight') t=i===last?0:i+1;
      else if(e.key==='ArrowLeft') t=i===0?last:i-1;
      else if(e.key==='Home') t=0;
      else if(e.key==='End') t=last;
      if(t!==null){e.preventDefault();show(t,true);}
    });
  });

  cats.classList.add('tabbed');
  cats.parentNode.insertBefore(bar,cats);
  let start=0;
  try{const saved=localStorage.getItem(key);const k=groups.findIndex(g=>g.id===saved);if(k>=0)start=k;}catch(e){}
  show(start,false);

  // Takeaway "Related" links point at headlines (#markets-3): open that tab, scroll to the article and highlight it.
  function reveal(hash){
    const el=hash&&hash.length>1?document.getElementById(decodeURIComponent(hash.slice(1))):null;
    if(!el) return false;
    const i=groups.findIndex(g=>g.contains(el));
    if(i<0) return false;
    show(i,false);
    el.scrollIntoView({behavior:'smooth',block:'center'});
    el.classList.remove('flash');void el.offsetWidth;el.classList.add('flash');
    return true;
  }
  document.addEventListener('click',e=>{
    const a=e.target.closest('a[href^="#"]');
    if(a&&reveal(a.getAttribute('href'))){e.preventDefault();history.replaceState(null,'',a.getAttribute('href'));}
  });
  reveal(location.hash);
})();
