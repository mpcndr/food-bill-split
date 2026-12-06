import json, subprocess, csv, random, re, sys, os, difflib, unicodedata
from PIL import Image, ImageOps, ImageFilter
BEST='/home/claude/tesseract-ocr/tessdata_best'
OUT='lines'; os.makedirs(OUT, exist_ok=True); os.makedirs('prep', exist_ok=True)
def node(*a): return json.loads(subprocess.run(['node','--experimental-strip-types','rows.ts',*a],capture_output=True,text=True).stdout)

# photos that need straightening / cropping by hand before the automatic paper finder
PRE={'av':(8,(515,120,1085,2110))}
def prepare(name):
    im=Image.open(f'img/{name}.jpg').convert('L')
    if name in PRE:
        a,box=PRE[name]; im=im.rotate(a,expand=True,fillcolor=0).crop(box)
    s=im.resize((200, round(im.size[1]*200/im.size[0]))); open('/tmp/s.gray','wb').write(s.tobytes())
    r=node('paper','/tmp/s.gray','200'); k=im.size[0]/200
    if r: im=im.crop((int(r['x']*k),int(r['y']*k),int((r['x']+r['width'])*k),int((r['y']+r['height'])*k)))
    w=max(1200,min(1800,im.size[0])); im=im.resize((w,round(im.size[1]*w/im.size[0])))
    im=ImageOps.autocontrast(im,cutoff=1).filter(ImageFilter.UnsharpMask(radius=2,percent=80))
    im.save(f'prep/{name}.png'); return im, bool(r)

def ocr_rows(name, psm):
    subprocess.run(['tesseract',f'prep/{name}.png','/tmp/o','--psm',str(psm),'-l','tha+eng','--tessdata-dir',BEST,'tsv'],capture_output=True)
    lines={}
    for r in csv.DictReader(open('/tmp/o.tsv'),delimiter='\t',quoting=csv.QUOTE_NONE):
        if r['level']=='5' and r['text'].strip():
            k=(r['block_num'],r['par_num'],r['line_num']); x0,y0=int(r['left']),int(r['top']); x1,y1=x0+int(r['width']),y0+int(r['height'])
            L=lines.setdefault(k,{'t':[],'b':[x0,y0,x1,y1],'c':[]}); L['t'].append(r['text']); L['c'].append(float(r['conf']))
            b=L['b']; L['b']=[min(b[0],x0),min(b[1],y0),max(b[2],x1),max(b[3],y1)]
    units=[{'text':' '.join(v['t']),'confidence':sum(v['c'])/len(v['c']),'bbox':dict(zip(['x0','y0','x1','y1'],v['b']))} for v in lines.values()]
    json.dump(units,open('/tmp/u.json','w')); return node('rows','/tmp/u.json')

norm=lambda s: re.sub(r'\s+','',unicodedata.normalize('NFC',s).replace('ํา','ำ'))
sim=lambda a,b: difflib.SequenceMatcher(None,norm(a),norm(b)).ratio()

DROP={'av_058','av_059','av_020','super_001','super_006','kubkao_005'}
def inkspan(im,y0,y1,x0,x1,h):
    # widen the detected text left/right while more ink follows within a short gap (qty column, prices);
    # stop at a long gap or where the strip turns dark (table beyond the paper edge)
    strip=im.crop((0,y0,im.size[0],y1)); W,H=strip.size; px=strip.load()
    ink=[sum(1 for y in range(H) if px[x,y]<110) for x in range(W)]
    dark=[c>0.6*H for c in ink]
    gap=int(h*4)
    def walk(start,step):
        x=start; last=start
        while 0<=x<W:
            if dark[x]: break
            if ink[x]>=2: last=x
            elif abs(x-last)>gap: break
            x+=step
        return last
    L=walk(max(0,x0),-1); R=walk(min(W-1,x1),1)
    m=int(h*0.4); return max(0,L-m),min(W,R+m)

manifest=[]
for name in ['ak','av','super','bk','grab','paorak','habita','mogan']:
    im,cropped=prepare(name)
    gt=[l.strip() for l in open(f'gt/{name}.txt') if l.strip()]
    rows=sorted(ocr_rows(name,4),key=lambda r:r['bbox']['y0'])
    # pair OCR rows (top to bottom) with answer-key lines in order: identical lines ("#Pro DISCOUNT 20%")
    # then get the right amount. Best total similarity, pairs below 0.55 not allowed.
    R,G=len(rows),len(gt); S=[[sim(rows[i]['text'],gt[j]) for j in range(G)] for i in range(R)]
    D=[[0.0]*(G+1) for _ in range(R+1)]; P=[[None]*(G+1) for _ in range(R+1)]
    for i in range(1,R+1):
        for j in range(1,G+1):
            best=(D[i-1][j],'u'); 
            if D[i][j-1]>best[0]: best=(D[i][j-1],'l')
            if S[i-1][j-1]>=0.55 and len(norm(rows[i-1]['text']))<=1.6*len(norm(gt[j-1]))+5 and D[i-1][j-1]+S[i-1][j-1]>best[0]: best=(D[i-1][j-1]+S[i-1][j-1],'d')
            D[i][j],P[i][j]=best
    matched=[]; i,j=R,G
    while i>0 and j>0:
        p=P[i][j]
        if p=='d': matched.append((i-1,j-1,S[i-1][j-1])); i-=1; j-=1
        elif p=='u': i-=1
        else: j-=1
    for i,j,s in sorted(matched):
        if f'{name}_{j:03d}' in DROP: continue
        b=rows[i]['bbox']; h=b['y1']-b['y0']; pad=max(3,int(h*0.08)); mx=int(h*1.5)
        y0,y1=max(0,b['y0']-pad),min(im.size[1],b['y1']+pad)
        box=(*inkspan(im,y0,y1,b['x0'],b['x1'],h),y1); box=(box[0],y0,box[1],y1)
        fn=f'{name}_{j:03d}'; im.crop(box).save(f'{OUT}/{fn}.png'); open(f'{OUT}/{fn}.gt.txt','w').write(gt[j]+'\n')
        manifest.append({'file':fn,'receipt':name,'gt':gt[j],'ocr':rows[i]['text'],'sim':round(s,2)})
    print(f'{name}: cropped={cropped} rows={len(rows)} gt={len(gt)} matched={len(matched)}')
json.dump(manifest,open('manifest.json','w'),ensure_ascii=False,indent=1)
print('total lines', len(manifest))
