"""Build lossless, numbered review crops for every changed cleanup page.

Only comparison assets are written. Every changed pixel is covered, and a
sparse RGB patch reconstructs the candidate exactly from each original crop.
The packed data can be embedded in an offline conversation visualization.
"""
from __future__ import annotations
import base64
from io import BytesIO
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

ROOT=Path(__file__).resolve().parents[2]
INTER=ROOT/"data/02_intermediate"
EXPERIMENT=INTER/"experiments/box_lines_precision_2026-12-06"
OUT=EXPERIMENT/"review_36"


def encode_image(rgb):
    im=Image.fromarray(rgb)
    webp=BytesIO();im.save(webp,format="WEBP",lossless=True,method=6)
    png=BytesIO();im.save(png,format="PNG",compress_level=9)
    kind,payload=min((("webp",webp.getvalue()),("png",png.getvalue())),key=lambda x:len(x[1]))
    decoded=np.asarray(Image.open(BytesIO(payload)).convert("RGB"))
    assert np.array_equal(decoded,rgb),"Preview compression changed source pixels"
    return f"data:image/{kind};base64,"+base64.b64encode(payload).decode("ascii")


def regions(edit):
    yy,xx=np.nonzero(edit);points=np.stack([xx,yy],axis=1)
    parent=np.arange(len(points))
    def find(i):
        while parent[i]!=i:
            parent[i]=parent[parent[i]];i=parent[i]
        return i
    for a,b in cKDTree(points).query_pairs(72,p=np.inf):
        ra,rb=find(a),find(b)
        if ra!=rb:parent[rb]=ra
    groups={}
    for i,(x,y) in enumerate(points):groups.setdefault(find(i),[]).append((int(x),int(y)))
    boxes=[];h,w=edit.shape
    for group in groups.values():
        a=np.array(group);lo=a.min(axis=0);buckets={}
        for x,y in group:
            bucket=((x-int(lo[0]))//180,(y-int(lo[1]))//180)
            buckets.setdefault(bucket,[]).append((x,y))
        for bucket in buckets.values():
            a=np.array(bucket);x0,y0=a.min(axis=0)-40;x1,y1=a.max(axis=0)+41
            if x1-x0<120:
                centre=(x0+x1)//2;x0,x1=centre-60,centre+60
            if y1-y0<100:
                centre=(y0+y1)//2;y0,y1=centre-50,centre+50
            boxes.append((max(0,int(x0)),max(0,int(y0)),min(w,int(x1)),min(h,int(y1))))
    return sorted(set(boxes),key=lambda b:(b[1],b[0]))


def build():
    OUT.mkdir(parents=True,exist_ok=True)
    records=json.loads((EXPERIMENT/"page_pixel_checks.json").read_text())
    changed=[r for r in records if not r["unchanged"]]
    assert len(changed)==36
    source_files=[p for r in changed for p in (INTER/"03_handwriting/colour"/f"{r['id']}.png",
                  EXPERIMENT/"candidate/colour"/f"{r['id']}.png",EXPERIMENT/"candidate/edit_maps"/f"{r['id']}.png")]
    before=[(str(p),p.stat().st_size,p.stat().st_mtime_ns) for p in source_files]
    pages=[];all_edits=covered_edits=0
    for number,row in enumerate(changed,1):
        sid=row["id"];name=sid+".png"
        original=cv2.cvtColor(cv2.imread(str(INTER/"03_handwriting/colour"/name)),cv2.COLOR_BGR2RGB)
        candidate=cv2.cvtColor(cv2.imread(str(EXPERIMENT/"candidate/colour"/name)),cv2.COLOR_BGR2RGB)
        edit=cv2.imread(str(EXPERIMENT/"candidate/edit_maps"/name),0)
        assert np.array_equal((original!=candidate).any(axis=2),edit>0),sid
        h,w=edit.shape;mw=100;mh=round(mw*h/w)
        ink=(original.min(axis=2)<240).astype(np.float32)
        occupancy=cv2.resize(ink,(mw,mh),interpolation=cv2.INTER_AREA)>.015
        overview=base64.b64encode(np.packbits(occupancy).tobytes()).decode("ascii")
        details=[];coverage=np.zeros(edit.shape,bool)
        for i,(x0,y0,x1,y1) in enumerate(regions(edit),1):
            a=original[y0:y1,x0:x1];b=candidate[y0:y1,x0:x1];e=edit[y0:y1,x0:x1]
            yy,xx=np.nonzero(e);rgb=b[yy,xx]
            packed=np.stack([xx&255,xx>>8,yy&255,yy>>8,rgb[:,0],rgb[:,1],rgb[:,2],e[yy,xx]],axis=1).astype(np.uint8)
            reconstructed=a.copy();reconstructed[yy,xx]=rgb
            assert np.array_equal(reconstructed,b),(sid,i)
            data={"id":f"R{i:02d}","box":[x0,y0,x1,y1],"w":x1-x0,"h":y1-y0,
                  "before":encode_image(a),"patch":base64.b64encode(packed.tobytes()).decode("ascii"),
                  "removed":int((e==1).sum()),"restored":int((e==2).sum())}
            details.append(data);coverage[y0:y1,x0:x1]=True
        assert np.all(coverage[edit>0]),sid
        all_edits+=int((edit>0).sum());covered_edits+=int((coverage&(edit>0)).sum())
        pages.append({"id":sid,"index":number,"w":w,"h":h,"mapW":mw,"mapH":mh,"map":overview,
                      "removed":int((edit==1).sum()),"restored":int((edit==2).sum()),"regions":details})
        print(f"REVIEW {number}/36 {sid}: {len(details)} regions",flush=True)
    assert before==[(str(p),p.stat().st_size,p.stat().st_mtime_ns) for p in source_files]
    data={"pages":pages,"beforeLabel":"Original extraction","afterLabel":"Latest candidate"}
    path=OUT/"review-data.json";path.write_text(json.dumps(data,separators=(",",":")),encoding="utf-8")
    checks={"pages":36,"regions":sum(len(p["regions"]) for p in pages),"changed_pixels":all_edits,
            "covered_changed_pixels":covered_edits,"all_edits_covered":all_edits==covered_edits,
            "lossless_previews_verified":True,"each_patch_reconstructs_candidate_exactly":True,
            "source_files_unchanged":True,"json_bytes":path.stat().st_size}
    (OUT/"checks.json").write_text(json.dumps(checks,indent=2),encoding="utf-8")
    print(json.dumps(checks,indent=2),flush=True)


if __name__=="__main__":build()
