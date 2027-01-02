"""金色のアロワナの絵を作る。見本の絵(ref.png、横向き・背景なし)のうろこや輝きを、Fish Kit(CC0)のアロワナの模型の、同じ場所へ写し取る。
使い方: python tools/gold-arowana.py 元のフォルダ(asianarowana.glb と _head.webp、_cover.webp、ref.png) 出力フォルダ
対応する点は、模型を横から見た図(1ピクセル = 1/2850)と、見本の絵の上の場所の組"""
import sys,io,json,struct,numpy as np
from PIL import Image,ImageDraw,ImageFilter
from scipy import ndimage as nd
from scipy.interpolate import RBFInterpolator,LinearNDInterpolator,NearestNDInterpolator
S,out=sys.argv[1],sys.argv[2]
raw=open(S+'/asianarowana.glb','rb').read(); n=struct.unpack('<I',raw[12:16])[0]; j=json.loads(raw[20:20+n]); data=raw[28+n:]
part_of=lambda i:data[j['bufferViews'][i].get('byteOffset',0):][:j['bufferViews'][i]['byteLength']]
at=j['meshes'][0]['primitives'][0]['attributes']; get=lambda n,c:np.frombuffer(part_of(j['accessors'][at[n]]['bufferView']),'f4').reshape(-1,c); P,U,part=get('POSITION',3),get('TEXCOORD_0',2),get('_FIN',3)[:,0]; FACES=np.frombuffer(part_of(j['accessors'][j['meshes'][0]['primitives'][0]['indices']]['bufferView']),'u2').reshape(-1,3).astype(int)
ATLAS=Image.open(io.BytesIO(part_of(j['images'][0]['bufferView']))).convert('RGBA')
k,cx,cy=2850,900,320; M=np.c_[cx-P[:,0]*k,cy-P[:,1]*k]
R=np.asarray(Image.open(S+'/ref.png').convert('RGBA')).astype(float); al=R[...,3]; H,W=al.shape
def ex(m,c,out=0):
    """絵の外がわへ、ふちの色をなめらかに広げる"""
    d,i=nd.distance_transform_edt(~m,return_indices=True); near=c[i[0],i[1]]; soft=near.copy()
    for g in (3,9): soft=np.where((d>g*.6)[...,None],nd.gaussian_filter(near,(g,g,0)),soft)
    return np.where(m[...,None],c,soft)
# 体にかぶさった胸びれを、すぐ上のうろこで埋める
poly=lambda p:np.asarray((lambda q:(ImageDraw.Draw(q).polygon(p,fill=255),q)[1])(Image.new('L',(W,H),0)))>0
body=R[...,:3].copy(); pm=poly([(470,536),(520,528),(700,522),(800,590),(890,625),(890,690),(480,690)]); w=nd.gaussian_filter(nd.binary_dilation(pm,iterations=4)*1.,4)[...,None]; sh=np.roll(body,(92,42),(0,1)); body=body*(1-w)+sh*w
bm=poly([(118,388),(128,375),(160,352),(270,316),(390,280),(500,248),(600,231),(760,207),(930,202),(1105,200),(1190,196),(1300,232),(1380,278),(1435,306),(1510,300),(1570,340),(1570,430),(1500,450),(1450,436),(1400,447),(1310,503),(1200,545),(1065,572),(900,588),(770,604),(540,604),(450,592),(350,580),(250,545),(180,500),(140,450)])
body=ex(nd.binary_erosion(bm,iterations=5)&((al>250)|pm),body)
def tps(a,b,s=0): return RBFInterpolator(np.array(a,float),np.array(b,float),kernel='thin_plate_spline',smoothing=s)
BODY=[((48,245),(122,386)),((60,235),(132,383)),((105,257),(185,415)),((150,302),(235,474)),((190,362),(280,523)),((203,398),(306,545)),((123,235),(186,381)),((190,262),(255,400)),((190,222),(255,361)),((190,302),(255,439)),((150,262),(216,400)),((230,262),(294,400)),
((70,216),(140,366)),((100,212),(162,354)),((200,197),(270,318)),((300,178),(390,282)),((400,157),(500,250)),((500,148),(600,233)),((700,139),(765,209)),((900,137),(935,203)),((1100,142),(1105,201)),((1190,147),(1170,197)),
((365,218),(455,325)),((415,300),(502,410)),((405,370),(500,478)),((345,430),(450,548)),((318,255),(388,350)),((320,340),(412,435)),((292,400),(408,505)),
((80,300),(142,450)),((130,365),(190,508)),((200,432),(255,545)),((300,470),(355,580)),((400,495),(450,592)),((500,506),(545,603)),((700,515),(770,603)),((900,512),(905,586)),((1050,507),(1060,570)),
((1290,190),(1300,231)),((1370,240),(1380,276)),((1405,262),(1435,305)),((1500,250),(1512,300)),((1530,320),(1563,380)),((1495,392),(1495,447)),((1200,490),(1200,542)),((1300,455),(1310,500)),((1400,400),(1400,446)),((1470,380),(1450,437))]
FIN={'dorsal':[((1190,147),(1165,195)),((1290,190),(1300,231)),((1370,240),(1380,276)),((1410,263),(1437,304)),((1250,120),(1225,165)),((1300,88),(1290,131)),((1350,62),(1345,110)),((1420,50),(1410,100)),((1490,80),(1480,125)),((1540,150),(1530,210)),((1530,200),(1525,255)),((1495,245),(1500,294))],
'caudal':[((1500,250),(1512,300)),((1530,320),(1563,380)),((1495,400),(1500,448)),((1560,190),(1592,218)),((1630,154),(1670,180)),((1700,190),(1725,232)),((1755,320),(1763,380)),((1715,450),(1735,500)),((1615,513),(1670,569)),((1550,465),(1590,530)),((1640,320),(1665,380))],
'anal':[((1050,507),(1065,572)),((1200,490),(1200,542)),((1300,455),(1310,501)),((1400,400),(1400,446)),((1470,383),(1452,438)),((1510,420),(1500,478)),((1517,475),(1508,520)),((1480,540),(1470,595)),((1400,600),(1410,645)),((1310,628),(1330,672)),((1230,636),(1270,675)),((1150,615),(1170,648)),((1095,565),(1108,608))],
'pect':[((365,440),(497,548)),((440,437),(590,536)),((585,437),(690,534)),((660,475),(745,562)),((700,530),(795,603)),((752,598),(880,655)),((700,592),(790,657)),((550,545),(640,628)),((440,490),(560,590))],
'far':[((388,490),(850,588)),((440,495),(890,586)),((495,530),(970,600)),((565,635),(1040,673)),((500,605),(960,655)),((420,545),(895,630))],
'pelvic':[((793,515),(858,588)),((925,512),(950,590)),((945,560),(990,622)),((972,655),(1036,670)),((900,612),(978,652)),((830,570),(912,620)),((885,645),(1000,660)),((860,540),(905,598))]}
AW,AH=2048,1280; at=np.asarray(ATLAS).astype(float); new=at.copy()
def sample(src,xy): return np.stack([nd.map_coordinates(src[...,c],[xy[:,1],xy[:,0]],order=3,mode='nearest') for c in range(3)],-1)
def fill(sel,pts,box,src,keep=None):
    x0,y0,x1,y1=box; X,Y=np.meshgrid(np.arange(x0,x1),np.arange(y0,y1)); q=np.c_[(X.ravel()+.5)/AW,(Y.ravel()+.5)/AH]; uv,i=np.unique(np.round(U[sel],5),axis=0,return_index=True); m=M[sel][i]
    p=LinearNDInterpolator(uv,m)(q); n=np.isnan(p[:,0]); p[n]=NearestNDInterpolator(uv,m)(q[n])
    a,b=zip(*pts); t=np.empty_like(p); f=tps(a,b); 
    for s in range(0,len(p),200000): t[s:s+200000]=f(p[s:s+200000])
    new[y0:y1,x0:x1,:3]=sample(src,t).reshape(y1-y0,x1-x0,3)
z=P[:,2]
fill((part==0)&(z>=-1e-6),BODY,(0,0,AW,801),body)
E0=part==6; u=U[E0]; fill(E0&(z>0),BODY,(int(u[:,0].min()*AW)-4,int(u[:,1].min()*AH)-4,int(u[:,0].max()*AW)+5,int(u[:,1].max()*AH)+5),R[...,:3])
fin=ex(nd.binary_erosion(al>250,iterations=5),R[...,:3])
# ひれごとに、絵の中の枠と、模型の場所
from scipy.sparse.csgraph import connected_components
from scipy.sparse import coo_matrix
I=FACES; g=coo_matrix((np.ones(len(I)*2),(np.r_[I[:,0],I[:,1]],np.r_[I[:,1],I[:,2]])),shape=(len(P),)*2); lab=connected_components(g,directed=False)[1]
done=set(); SHRINK={'pect':.93,'far':.90,'pelvic':.92}   # ふちの外を拾わないよう、ひれの絵は少し内がわを使う
for l in np.unique(lab[(part==1)|(part==4)]):
    s=(lab==l)&((part==1)|(part==4)); c=M[s].mean(0); bx=(U[s].min(0)*[AW,AH]).astype(int).tolist()+((U[s].max(0)*[AW,AH]).astype(int)+1).tolist(); mm=M[s]
    if bx[1]<790: continue
    n='caudal' if c[0]>1500 else 'dorsal' if c[1]<250 else 'anal' if c[0]>1050 else 'pect' if part[s][0]==4 else 'far' if c[0]<650 else 'pelvic'
    print(n,s.sum(),c.round(),bx,mm.min(0).round(),mm.max(0).round())
    if tuple(bx) in done: continue
    done.add(tuple(bx)); bx=[max(0,bx[0]-8),max(803,bx[1]-8),min(AW,bx[2]+8),min(AH,bx[3]+8)]; q=np.array([b for _,b in FIN[n]],float); c0=q.mean(0); fill(s&(z>=-1e-6) if (s&(z>=-1e-6)).sum()>5 else s,[(a,c0+(np.array(b)-c0)*SHRINK.get(n,.965)) for a,b in FIN[n]],bx,fin)
new[...,:3]=np.clip(new[...,:3]+(new[...,:3]-nd.gaussian_filter(new[...,:3],(1.6,1.6,0)))*.3,0,255)   # 引きのばした分、くっきりさせる
tex=Image.fromarray(new.astype('uint8'),'RGBA')
def webp(im,q):
    f=io.BytesIO(); im.save(f,'WEBP',quality=q,method=6,exact=True); return f.getvalue()
# 口の動きで見える所の絵(頭の写真と、えらぶた)
f=tps(*zip(*BODY)); X,Y=np.meshgrid(np.arange(463)+.5,np.arange(348)+.5); mx=(841.5-X)/2718.333; my=(414.88-(Y+254))/2718.333; h=sample(body,f(np.c_[(cx-mx*k).ravel(),(cy-my*k).ravel()])).reshape(348,463,3)
for n in('head','cover'):
    a=np.asarray(Image.open(f'{S}/asianarowana_{n}.webp').convert('RGBA')); open(f'{out}/arowana_gold_{n}.webp','wb').write(webp(Image.fromarray(np.dstack([np.clip(h,0,255).astype('uint8'),a[...,3]]),'RGBA'),90))
at=j['images'][0]['bufferView']; parts,off=[],0
for i,v in enumerate(j['bufferViews']):
    d=webp(tex,88) if i==at else data[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']]
    v['byteOffset'],v['byteLength']=off,len(d); d+=b'\0'*(-len(d)%4); parts.append(d); off+=len(d)
j['buffers'][0]['byteLength']=off; bd=b''.join(parts); hd=json.dumps(j,separators=(',',':')).encode(); hd+=b' '*(-len(hd)%4)
open(out+'/arowana_gold.glb','wb').write(struct.pack('<4sII',b'glTF',2,28+len(hd)+len(bd))+struct.pack('<I4s',len(hd),b'JSON')+hd+struct.pack('<I4s',len(bd),b'BIN\0')+bd)
