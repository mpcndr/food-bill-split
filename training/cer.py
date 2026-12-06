import json, subprocess, sys, unicodedata, re
def lev(a,b):
    p=list(range(len(b)+1))
    for i,ca in enumerate(a,1):
        q=[i]
        for j,cb in enumerate(b,1): q.append(min(p[j]+1,q[j-1]+1,p[j-1]+(ca!=cb)))
        p=q
    return p[-1]
norm=lambda s: re.sub(r'\s+','',unicodedata.normalize('NFC',s).replace('ำ','ํา'))
def run(langs, tessdir, files):
    E=N=0; worst=[]
    for f in files:
        gt=open(f'lines/{f}.gt.txt').read().strip()
        out=subprocess.run(['tesseract',f'lines/{f}.png','-','--psm','7','-l',langs,'--tessdata-dir',tessdir],capture_output=True,text=True).stdout.strip()
        e=lev(norm(out),norm(gt)); E+=e; N+=len(norm(gt)); worst.append((e/max(1,len(norm(gt))),gt,out))
    return E/N, sorted(worst,reverse=True)
if __name__=='__main__':
    langs,tessdir=sys.argv[1],sys.argv[2]
    ev=json.load(open('split.json'))['eval']
    cer,w=run(langs,tessdir,ev)
    print(f'{langs}: CER {cer*100:.1f}% on {len(ev)} held-out lines')
    for r,g,o in w[:5]: print(f'  {r*100:.0f}%  {g}  →  {o}')
