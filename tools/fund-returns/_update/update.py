#!/usr/bin/env python3
"""Monthly update of the Funds Screener Tool. Read README.md first.
  python3 -I update.py fetch WORK    unzip last month's sheets, download the current ones
  python3 -I update.py read  WORK    read returns from new sheets -> WORK/report.json, WORK/review.txt
  python3 -I update.py apply WORK    write accepted readings + WORK/fixes.json into data.json
  python3 -I update.py build WORK    data.json + sheets -> Excel files, funds.js, two zips
  python3 -I update.py test  WORK    accuracy test of the reader on last month's sheets"""
import sys,os,re,json,subprocess,hashlib,zipfile,shutil,collections
from concurrent.futures import ThreadPoolExecutor
from datetime import date,datetime,timedelta,timezone
from urllib.parse import urlparse
HERE=os.path.dirname(os.path.abspath(__file__)); SITE=os.path.dirname(HERE)
K=['1y','3y','5y','10y','si']; LAB=['1Y','3Y','5Y','10Y','since inception']
ZIP='fund-fact-sheets-part-%d.zip'; XLS='fund-returns.xlsx'
UA='Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'
def load(): return json.load(open(HERE+'/data.json'))
def save(R): open(HERE+'/data.json','w').write('[\n'+',\n'.join(json.dumps(r,ensure_ascii=False) for r in R)+'\n]\n')
def fname(t): return t.replace(' ','_')+'.pdf'
def ispdf(p): return os.path.exists(p) and open(p,'rb').read(1024).find(b'%PDF')>=0

# ---------------------------------------------------------------- fetch
def fetch(W):
    for d in('old','new'): os.makedirs(f'{W}/{d}',exist_ok=True)
    for i in(1,2):
        with zipfile.ZipFile(f'{SITE}/{ZIP%i}') as z:
            for n in z.namelist():
                b=os.path.basename(n)
                if b.endswith('.pdf'): open(f'{W}/old/{b}','wb').write(z.read(n))
    R=[r for r in load() if r['sheet']]; H=collections.defaultdict(list)
    for r in R: H[urlparse(r['sheet']).netloc].append(r)
    def one(r):
        p=f'{W}/new/{fname(r["tk"])}'
        if ispdf(p): return r['tk'],'ok'
        t=p+'.part'; q=subprocess.run(['curl','-sSL','--compressed','-m','45','-b','','-A',UA,'-o',t,'-w','%{http_code}',r['sheet']],capture_output=True,text=True)
        if ispdf(t): os.replace(t,p); return r['tk'],'ok'
        return r['tk'],f'{q.stdout} {q.stderr.strip()[:80]} not a PDF'.strip()
    def host(rs):
        with ThreadPoolExecutor(4) as e: return list(e.map(one,rs))
    with ThreadPoolExecutor(16) as e: S=dict(x for y in e.map(host,H.values()) for x in y)
    json.dump(S,open(W+'/fetch.json','w'),indent=1)
    bad={t:s for t,s in S.items() if s!='ok'}; print(len(S),'links,',len(S)-len(bad),'downloaded; failed:'); [print(' ',t,s) for t,s in bad.items()]

# ---------------------------------------------------------------- reader
NUM=re.compile(r'^[-−–‒+(]?\$?\d[\d,]*\.\d+\)?%?\)?$'); HOLE=re.compile(r'^(-|–|—|--|n/?a|N/?A)%?$')
def num(s):
    v=float(re.sub(r'[^\d.]','',s)); return -v if s[0] in '-−–‒(' else v
MON={m:i for i,m in enumerate('jan feb mar apr may jun jul aug sep oct nov dec'.split(),1)}
DR=re.compile(r'(\d{4})年(\d{1,2})月(\d{1,2})日|(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})|(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b|(\d{1,2})(?:st|nd|rd|th)?[ -]([A-Za-z]{3,9})\.?,?[ -](\d{4})|([A-Za-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})|\b([A-Z][a-z]{2,8}|[A-Z]{3,9}) (\d{4})')
def dates(t):
    out=[]
    for m in DR.finditer(t):
        g=m.groups(); y=None
        try:
            if g[0]: y,mo,d=map(int,g[:3])
            elif g[3]: y,mo,d=map(int,g[3:6])
            elif g[6]:
                a,b,y=map(int,g[6:9]); y+=2000 if y<100 else 0; mo,d=(b,a) if a>12 else (a,b)
            elif g[9]: d,mo,y=int(g[9]),MON[g[10][:3].lower()],int(g[11])
            elif g[12]: mo,d,y=MON[g[12][:3].lower()],int(g[13]),int(g[14])
            else: mo,y=MON[g[15][:3].lower()],int(g[16]); n=date(y+mo//12,mo%12+1,1)-timedelta(1); d=n.day
            v=date(y,mo,d).isoformat()
        except(KeyError,ValueError): continue
        out.append((v,re.sub(r'[^a-z]','',t[max(0,m.start()-40):m.start()].lower())[-14:]))
    return out
_C={}
def doc(p):
    if p in _C: return _C[p]
    t=subprocess.run(['pdftotext','-layout',p,'-'],capture_output=True,text=True).stdout
    b=subprocess.run(['pdftotext','-bbox',p,'-'],capture_output=True,text=True).stdout
    W=[];pg=0
    for l in b.split('\n'):
        if '<page' in l: pg+=1
        m=re.search(r'xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)</word',l)
        if m and (NUM.match(m[5]) or HOLE.match(m[5])): W.append((pg,(float(m[1])+float(m[3]))/2,float(m[3]),float(m[2]),m[5]))
    L=[];seen=collections.Counter()
    for l in t.split('\n'):
        w=l.split(); n=[x for x in w if NUM.match(x) or HOLE.match(x)]
        if not n: continue
        lab=re.sub(r'[\d.,%()\s*†‡§¹²³-]','',''.join(x for x in w if x not in n)).lower()[:60]
        L.append((lab,seen[(lab,len(n))],n,l)); seen[(lab,len(n))]+=1
    _C[p]=(L,W,dates(t),t); return _C[p]
near=lambda a,b:abs(a-b)<.0051
def rowread(A,B,v,fund=False):
    """same labelled line(s) in the new sheet; returns values, or None"""
    ks=list(v); L,L2=A[0],{(x[0],x[1],len(x[2])):x for x in B[0]}; cand=[]
    for x in L:                                   # all periods on one line
        idx=[];i=0
        for k in ks:
            while i<len(x[2]) and not(NUM.match(x[2][i]) and near(num(x[2][i]),v[k])): i+=1
            if i==len(x[2]): break
            idx.append(i); i+=1
        if len(idx)==len(ks): cand.append((x,idx))
    o={}
    for x,idx in cand:
        y=L2.get((x[0],x[1],len(x[2])))
        if not x[0]: continue
        if fund and 'market' in x[0]: o[('market',)]=(x[0],False); continue
        if not y or any(HOLE.match(y[2][i]) for i in idx): o[None]=(x[0],False); continue
        o[tuple(num(y[2][i]) for i in idx)]=(x[0],any(HOLE.match(p) and NUM.match(q) for p,q in zip(x[2],y[2])))
    if len(o)>1:                                  # several rows held these figures: keep only the net asset value row
        o={v:l for v,l in o.items() if re.search(r'nav|netasset|nettotal',l[0]) and 'market' not in l[0]}
        if len(o)!=1: return 'ambiguous',False
    if len(o)==1 and None not in o: v,l=next(iter(o.items())); return dict(zip(ks,v)),l[1]
    return None,False
def posread(A,B,vf,vb):
    """same place on the page: exact column, and row or chart height nearly unchanged"""
    W,W2=A[1],B[1]; items=[('f',k,x) for k,x in vf.items()]+[('b',k,x) for k,x in vb.items()]
    import itertools
    T=[]
    for pg in {w[0] for w in W}:
        C=[[w for w in W if w[0]==pg and NUM.match(w[4]) and near(num(w[4]),x)] for _,_,x in items]; n=1
        for c in C: n*=len(c)
        if n>3000: return 'ambiguous'
        for combo in itertools.product(*C):
            if len(set(combo))<len(combo): continue
            T.append((max(w[3] for w in combo)-min(w[3] for w in combo)+.2*(max(w[1] for w in combo)-min(w[1] for w in combo)),combo))
    if not T: return None
    m=min(t[0] for t in T); res=[]
    for s,combo in T:
        if s>m*1.5+15: continue
        ys=[w[3] for w in combo]; flat=len({round(y) for y in ys})<=max(2,len(combo)//2+1); out={'f':{},'b':{}}
        for (c,k,_),w in zip(items,combo):
            z=[z for z in W2 if z[0]==w[0] and NUM.match(z[4]) and min(abs(z[1]-w[1]),abs(z[2]-w[2]))<4 and (abs(z[3]-w[3])<5 if flat else min(ys)-45<z[3]<max(ys)+45)]
            if len(z)!=1: break
            out[c][k]=num(z[0][4])
        else:
            if out not in res: res.append(out)
    return res[0] if len(res)==1 else 'ambiguous' if res else None
def newdate(A,B,d):
    lab=collections.Counter(l for v,l in A[2] if v==d); D=[v for v,l in B[2] if l and l in lab]
    if D: return collections.Counter(D).most_common(1)[0][0]
    t=date.today().isoformat(); D=[v for v,_ in B[2] if d<=v<=t]
    return collections.Counter(D).most_common(1)[0][0] if D else ''
def jumps(vf,vb,f,b):
    w=[]
    for k,g in(('10y',4),('5y',12),('3y',30)):
        if k in f and k in vf and abs(f[k]-vf[k])>g: w.append(f'{k} moved from {vf[k]} to {f[k]}')
    for k in b:
        if k in f and k in vf and k in vb and abs((f[k]-b[k])-(vf[k]-vb[k]))>max(1.5,.8*abs(vf[k]-vb[k])): w.append(f'{k} gap to benchmark moved from {vf[k]-vb[k]:.2f} to {f[k]-b[k]:.2f}')
    return w
def readone(r,po,pn):
    """-> dict(f,b,d,why[]) ; an empty why means both the reading and the sanity checks passed"""
    A,B=doc(po),doc(pn); vf={k:v for k,v in((k,r['f'].get(k)) for k in K) if v is not None}; vb={k:v for k,v in((k,r['b'].get(k)) for k in K) if v is not None}
    if not vf: return dict(f={},b={},d='',why=['no earlier returns to learn from'])
    f,h1=rowread(A,B,vf,True); b,h2=rowread(A,B,vb) if vb else ({},False); p=posread(A,B,vf,vb); why=[]; how='row'
    amb='ambiguous' in(f,b)
    if amb: f=b=None
    if amb and isinstance(p,dict) or p=='ambiguous' and f is None: p=None; amb=True
    if amb: return dict(f={},b={},d=newdate(A,B,r['d']),why=['more than one row fits (for example net asset value and market price)'])
    if p=='ambiguous': p=None
    if f is not None and b is not None:
        if p and (p['f']!=f or p['b']!=b): why.append('the two reading methods disagree')
        elif p: how='both'
    elif p: f,b,how=p['f'],p['b'],'position'
    else: return dict(f={},b={},d=newdate(A,B,r['d']),why=['layout not recognised'])
    d=newdate(A,B,r['d'])
    if h1 or h2: why.append('a period that was blank now has a figure')
    if not d: why.append('no date found')
    elif d<r['d']: why.append(f'sheet date {d} is older than {r["d"]}')
    elif d==r['d'] and (f!=vf or b!=vb): why.append('same date but different figures')
    elif d>r['d']:
        if d>date.today().isoformat(): why.append('date in the future')
        if f==vf and len(vf)>1: why.append('new date but unchanged figures')
        why+=jumps(vf,vb,f,b)
    return dict(f=f,b=b,d=d,why=why,how=how)
def read(W):
    S=json.load(open(W+'/fetch.json')); out={}; R=load()
    def job(r):
        t=r['tk'];o,n=f'{W}/old/{fname(t)}',f'{W}/new/{fname(t)}'
        if not r['sheet']: return t,dict(state='no sheet link')
        if not ispdf(n): return t,dict(state='review',why=['download failed: '+S.get(t,'?')])
        if ispdf(o) and hashlib.sha1(open(o,'rb').read()).digest()==hashlib.sha1(open(n,'rb').read()).digest(): return t,dict(state='unchanged')
        if not ispdf(o): return t,dict(state='review',why=['new sheet, not seen before'])
        if r['src']!='Fact sheet': return t,dict(state='review',why=['sheet changed; returns now come from '+(r['src'] or 'nowhere')])
        x=readone(r,o,n); x['state']='review' if x['why'] else 'same figures' if x['d']==r['d'] else 'updated'; return t,x
    with ThreadPoolExecutor(6) as e: out=dict(e.map(job,R))
    json.dump(out,open(W+'/report.json','w'),indent=1)
    print(collections.Counter(x['state'] for x in out.values()))
    with open(W+'/review.txt','w') as h:
        for r in R:
            x=out[r['tk']]
            if x['state']=='review':
                h.write(f"## {r['tk']} | {r['name']}\n why: {'; '.join(x['why'])}\n old: {r['d']} F {r['f']} B {r['b']} ({r['bn']})\n read: {x.get('d')} F {x.get('f')} B {x.get('b')}\n")
                n=f'{W}/new/{fname(r["tk"])}'
                if ispdf(n): h.write(''.join('  | '+re.sub(r'\s{3,}','   ',l).strip()[:200]+'\n' for *_,l in [z for z in doc(n)[0] if len([q for q in z[2] if NUM.match(q)])>=3][:14]))
        h.write('\n# Not updated for over 100 days: look for a newer sheet link\n')
        for r in R:
            d=out[r['tk']].get('d') or r['d']
            if r['src'] and d and (date.today()-date.fromisoformat(d)).days>100: h.write(f" {r['tk']} {d} {r['sheet'] or r['page']}\n")
    print('see',W+'/review.txt')
def apply(W):
    P=json.load(open(W+'/report.json')); X=json.load(open(W+'/fixes.json')) if os.path.exists(W+'/fixes.json') else {}; R=load(); n=c=0
    T={r['tk'] for r in R}; assert set(X)<=T,set(X)-T
    for r in R:
        x=P.get(r['tk'],{})
        if x.get('state')=='updated': r.update(f=x['f'],b=x['b'],d=x['d']); n+=1
        if r['tk'] in X:
            u=X[r['tk']]; assert set(u)<={'name','sheet','page','f','b','d','bn','src','note'},u; r.update(u); c+=1
    save(R); check(R); print(n,'updated by the reader,',c,'by hand')
def check(R):
    td=(datetime.now(timezone.utc)+timedelta(hours=8)).date().isoformat(); assert len({r['tk'] for r in R})==len(R)
    for r in R:
        t=r['tk']; assert r['src'] in('Fact sheet','Fund page',''),t; assert set(r['f'])<=set(K) and set(r['b'])<=set(K),t
        r['f']={k:r['f'][k] for k in K if r['f'].get(k) is not None}; r['b']={k:r['b'][k] for k in K if r['b'].get(k) is not None}
        assert bool(r['src'])==bool(r['f'])==bool(r['d']),t; assert not r['b'] or(r['f'] and r['bn']),t; assert not r['d'] or '2020'<r['d']<=td,t
        if r['src']=='Fact sheet': assert r['sheet'],t
        if r['src']=='Fund page': assert r['page'],t
        assert not re.search(r'\bFT\b|Yahoo|Financial Times|Morningstar data',r['note']),t
        for u in(r['sheet'],r['page']): assert not u or u.startswith('https://'),(t,u)

# ---------------------------------------------------------------- build
def book(R,path,kind,upd):
    """kind: web (no local PDF links), zip (links into Fact_Sheets), full (as zip, tickers ending in Equity)"""
    import xlsxwriter
    from xlsxwriter.utility import xl_rowcol_to_cell as c1
    wb=xlsxwriter.Workbook(path); wb.set_properties({'title':'Funds Screener Tool','author':'Sandro Silva'})
    F=lambda **k:wb.add_format({'font_name':'Arial','font_size':9,**k}); P={'num_format':'0.00%;(0.00%);0.00%'}
    f0,ind,lk,inp,cal=F(),F(indent=1),F(font_color='#0563C1',underline=1),F(font_color='#0000FF',**P),F(**P); lki=F(font_color='#0563C1',underline=1,indent=1); dt=F(num_format='dd-mmm-yyyy',align='center')
    hd=lambda c:F(bold=True,font_color='#FFFFFF',bg_color=c,text_wrap=True,valign='vcenter',align='center')
    ws=wb.add_worksheet('Funds'); nt=wb.add_worksheet('Notes'); nice=f'{upd.day} {upd:%B %Y}'
    ws.write(0,0,'ILC summary for foreign funds: fact sheets and net returns' if kind=='full' else 'Funds Screener Tool',F(bold=True,font_size=13)); ws.write(1,0,f"Updated as of {nice}. Net total returns, annualised beyond 1 year, in each class's own currency. As-of dates differ by issuer. See the Notes tab.",F(italic=True))
    H=['Ticker','Fund','Fact sheet link','Fund page link','Downloaded fact sheet','Status','Returns as of']+['Fund net '+x for x in LAB]+['Benchmark']+['Benchmark '+x for x in LAB]+['Difference '+x for x in LAB]+['Returns source','Notes']
    for i,h in enumerate(H): ws.write(2,i,h,hd('#2F5597' if 7<=i<=11 else '#548235' if 12<=i<=17 else '#7F6000' if 18<=i<=22 else '#1F3864'))
    ws.set_row(2,40); C=collections.Counter()
    for n,r in enumerate(R,3):
        st='Fund + benchmark' if r['f'] and r['b'] else 'Fund only' if r['f'] else 'No returns'; C[st]+=1; C[r['src']]+=1; C['s']+=bool(r['sheet']); C['p']+=bool(r['page']); C['0']+=not(r['sheet'] or r['page']); C['f']+=bool(r['file'])
        ws.write(n,0,r['tk']+(' Equity' if kind=='full' else ''),f0); ws.write(n,1,r['name'],f0)
        for c,u in((2,r['sheet']),(3,r['page'])):
            if u: ws.write_url(n,c,u,lk,u[:255])
        if kind!='web' and r['file']: ws.write_url(n,4,'external:Fact_Sheets/'+r['file'],lk,r['file'])
        ws.write(n,5,st,f0)
        if r['d']: ws.write_datetime(n,6,datetime.fromisoformat(r['d']),dt)
        if r['b']: ws.write(n,12,r['bn'],ind)
        for j,k in enumerate(K):
            a,b=r['f'].get(k),r['b'].get(k)
            if a is not None: ws.write_number(n,7+j,round(a/100,6),inp)
            if b is not None: ws.write_number(n,13+j,round(b/100,6),inp)
            if a is not None and b is not None: ws.write_formula(n,18+j,f'={c1(n,7+j)}-{c1(n,13+j)}',cal,round((a-b)/100,6))
        if r['src']: ws.write_url(n,23,r['sheet'] if r['src']=='Fact sheet' else r['page'],lki,r['src'])
        if r['note']: ws.write(n,24,r['note'],f0)
    e=2+len(R)+1
    for i,w in enumerate([18,46,40,40,20,17,12]+[9.5]*5+[38]+[10.5]*10+[14,90]): ws.set_column(i,i,w,None,{'hidden':kind=='web' and i==4})
    ws.freeze_panes(3,2); ws.autofilter(2,0,e-1,len(H)-1); ws.set_landscape(); ws.fit_to_pages(1,0); ws.repeat_rows(2)
    D=sorted(r['d'] for r in R if r['d']); fmt=lambda d:date.fromisoformat(d).strftime('%-d %b %Y'); rg=lambda c:f"Funds!{c}4:{c}{e}"
    cnt=lambda c,s:(f'=COUNTIF({rg(c)},"{s}")',C[s])
    N=[('Coverage',None),('Updated as of',nice),('Funds listed',(f'=COUNTA({rg("A")})',len(R))),('Fund and benchmark returns',cnt('F','Fund + benchmark')),('Fund return only',cnt('F','Fund only')),('No returns',cnt('F','No returns')),('Returns from a fact sheet',cnt('X','Fact sheet')),('Returns from a fund page',cnt('X','Fund page'))]
    if kind!='web': N.append(('Fact sheets downloaded',(f'=COUNTA({rg("E")})',C['f'])))
    N+=[('Funds with a fact sheet link',(f'=COUNTA({rg("C")})',C['s'])),('Funds with a fund page link',(f'=COUNTA({rg("D")})',C['p'])),('Funds with neither link',(f'=SUMPRODUCT(({rg("C")}="")*({rg("D")}=""))',C['0'])),
    ('How to read this file',None),('Links',"Fact sheet links open the issuer's own copy, which may since have been updated. Fund page links open the fund's page on the issuer's website. A few open another share class of the same fund, or the issuer's fund list or home page; the note says so."+('' if kind=='web' else ' Column E opens the downloaded PDF in the Fact_Sheets folder; keep that folder next to this workbook.'))]
    if kind!='full': N.append(('Disclaimer','Personal project for learning. Not financial advice or a recommendation to buy any fund. Check figures against the issuer before relying on them.'))
    N+=[('Net return','NAV total return after fund fees, with distributions reinvested, as printed by the issuer. 1Y is cumulative; longer periods are annualised.'),
    ('Benchmark','The index printed on the same fact sheet or fund page, same date. Where a sheet lists several, the first is used. Currency-hedged classes are compared with the index exactly as the issuer prints it, so the difference can include currency effects.'),
    ('Difference','Fund minus benchmark, calculated by formula. Blank if either side is missing.'),('Leveraged and inverse funds','The benchmark shown is the plain index, not the leveraged multiple.'),('Since inception','The issuer may use a different start date for the index than for the fund.'),
    ('Return sources',None),('Fact sheet',f"Read from the issuer's PDF. Return dates in this file run from {fmt(D[0])} to {fmt(D[-1])}."),('Fund page',"Read from the fund's page on the issuer's website where no usable fact sheet was found. The benchmark is the index shown on that page."),
    ('Worked-out averages','Where an issuer prints only cumulative or 12-month returns, longer periods were converted to yearly averages. The Notes column says so.'),('No other sources','If neither the fact sheet nor the fund page gives a readable return, the cells are blank.')]
    nt.set_column(0,0,34); nt.set_column(1,1,120); nt.set_landscape(); nt.fit_to_pages(1,0)
    h=F(font_size=10,bold=True,font_color='#FFFFFF',bg_color='#1F3864'); a=F(font_size=10,bold=True,valign='top',text_wrap=True); b=F(font_size=10,valign='top',align='left',text_wrap=True)
    for i,(x,y) in enumerate(N):
        nt.write(i,0,x,a if y is not None else h)
        if y is None: nt.write_blank(i,1,None,h)
        elif isinstance(y,tuple): nt.write_formula(i,1,y[0],b,y[1])
        else: nt.write(i,1,y,b)
    wb.close(); return C
def build(W):
    R=load(); check(R); upd=(datetime.now(timezone.utc)+timedelta(hours=8)).date(); FS=W+'/sheets'; shutil.rmtree(FS,ignore_errors=True); os.makedirs(FS)
    for r in R:                                   # newest PDF we hold for each fund
        r['file']=''
        for d in('new','old'):
            p=f'{W}/{d}/{fname(r["tk"])}'
            if r['sheet'] and ispdf(p): shutil.copyfile(p,FS+'/'+fname(r['tk'])); r['file']=fname(r['tk']); break
    book(R,f'{SITE}/{XLS}','web',upd); book(R,f'{W}/zip.xlsx','zip',upd); book(R,f'{W}/ILC_Summary_for_Foreign_Funds_Fact_Sheets.xlsx','full',upd)
    fs=sorted(r['file'] for r in R if r['file']); tot=sum(os.path.getsize(f'{FS}/{f}') for f in fs); c=0; P=[[],[]]; mb=[]
    for f in fs: P[c>=tot/2].append(f); c+=os.path.getsize(f'{FS}/{f}')
    for i,p in enumerate(P,1):
        o=f'{SITE}/{ZIP%i}'
        with zipfile.ZipFile(o,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
            z.write(W+'/zip.xlsx','Funds_and_Fact_Sheets/'+XLS); [z.write(f'{FS}/{f}','Funds_and_Fact_Sheets/Fact_Sheets/'+f) for f in p]
        s=os.path.getsize(o); assert s<100*2**20,f'{o} is over the 100 MB GitHub limit: split into more parts'; mb.append(round(s/1e6))
    rows=[[r['tk'],r['name'],r['sheet'],r['d'],r['bn'] if r['b'] else '',[r['f'].get(k) for k in K],[r['b'].get(k) for k in K],r['src'],r['page'] if r['src']=='Fund page' else '',r['note']]+([r['page']] if r['page'] else []) for r in R]
    open(SITE+'/funds.js','w').write('// Written by _update/update.py\nconst FUNDS_META = '+json.dumps(dict(updated=upd.isoformat(),sheets=len(fs),zipMB=mb))+';\n// [ticker, name, fact sheet link, as of, benchmark, fund % [1y,3y,5y,10y,since inception], benchmark %, source, source link, note, fund page link]\nconst FUNDS = [\n'+',\n'.join(json.dumps(x,ensure_ascii=False,separators=(',',':')) for x in rows)+'\n];\n')
    print(len(R),'funds,',len(fs),'sheets, zips',mb,'MB, updated',upd,collections.Counter(r['src'] or 'none' for r in R))

# ---------------------------------------------------------------- test
def test(W):
    """learn on one fund's sheet, read a different fund from the same issuer, compare with its known figures"""
    R=[r for r in load() if r['src']=='Fact sheet' and ispdf(f'{W}/old/{fname(r["tk"])}')]; G=collections.defaultdict(list)
    for r in R: G[urlparse(r['sheet']).netloc,tuple(r['f']),tuple(r['b'])].append(r)
    c=collections.Counter(); bad=[]
    def one(ab):
        a,b=ab; pa,pb=(f'{W}/old/{fname(x["tk"])}' for x in ab); A,B=doc(pa),doc(pb); f,_=rowread(A,B,a['f'],True); g,_=rowread(A,B,a['b']) if a['b'] else({},0); p=posread(A,B,a['f'],a['b'])
        if 'ambiguous' in(f,g) or p=='ambiguous' and None in(f,g): return 'refused: ambiguous',ab,None
        if p=='ambiguous': p=None
        if f is not None and g is not None: v=(f,g); s='row' if not p else 'both' if p=={'f':f,'b':g} else 'disagree'
        elif p: v=(p['f'],p['b']); s='position'
        else: return 'not read',ab,None
        ok=v[0]==b['f'] and v[1]==b['b']; caught=s=='disagree' or jumps(b['f'],b['b'],*v); return s+(' right' if ok else ' wrong, caught' if caught else ' WRONG, MISSED'),ab,v
    J=[(g[i],g[(i+1)%len(g)]) for g in G.values() if len(g)>1 for i in range(len(g))]
    with ThreadPoolExecutor(6) as e:
        for s,(a,b),v in e.map(one,J):
            c[s]+=1
            if 'MISSED' in s: bad.append((a['tk'],b['tk'],v,b['f'],b['b']))
    print(len(J),c); [print(' ',x) for x in bad[:25]]
    s=collections.Counter()
    miss=[]
    for r in R:
        x=readone(r,*[f'{W}/old/{fname(r["tk"])}']*2); s[x.get('how','none') if not x['why'] else x['why'][0]]+=1
        if x['why']: miss.append(r['tk'])
    print('own sheet:',s,miss)
if __name__=='__main__': globals()[{'fetch':'fetch','read':'read','apply':'apply','build':'build','test':'test'}[sys.argv[1]]](sys.argv[2])
