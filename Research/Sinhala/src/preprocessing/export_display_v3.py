"""Rebuild the 400 accepted paragraph images from the 200 cleaned page images.

The verified registration, extraction and accepted-cleanup checkpoints are
reused. Every paragraph canvas is rendered afresh from page RGB, with frozen
IDs, component assignments, cut paths, extents and far-mark decisions. Existing
paragraph images are read only as independent equality checks, never as the
pixel source for an output image. No production-v2 or experiment file is edited.
"""
from __future__ import annotations

import ast
import hashlib
import importlib.util
import json
import time
from pathlib import Path

import cv2
import numpy as np
import pandas as pd

ROOT=Path(__file__).resolve().parents[2]
INTER=ROOT/"data/02_intermediate"
ACCEPTED=INTER/"experiments/box_lines_precision_2026-12-06"
OUTPUT=ROOT/"data/03_processed/display_v3"
PRIVATE=INTER/"exports/display_v3"
CONFIG=ROOT/"configs/display_v3.json"


def save(path,value):
    path.write_text(json.dumps(value,indent=2,ensure_ascii=False),encoding="utf-8")


def sha(path):
    digest=hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda:stream.read(4*1024*1024),b""):digest.update(chunk)
    return digest.hexdigest()


def fingerprint(path):
    stat=path.stat()
    return {"path":path.relative_to(ROOT).as_posix(),"bytes":stat.st_size,"mtime_ns":stat.st_mtime_ns}


def load_assignment():
    path=ROOT/"notebooks/01_preprocessing/04_paragraph_segmentation.ipynb"
    nb=json.loads(path.read_text(encoding="utf-8"));namespace={"np":np,"cv2":cv2};functions=[]
    for cell in nb["cells"]:
        if cell["cell_type"]!="code":continue
        for node in ast.parse("".join(cell["source"])).body:
            if isinstance(node,ast.FunctionDef) and node.name=="assign_strokes":functions.append(node)
            elif isinstance(node,ast.Assign):
                try:value=ast.literal_eval(node.value)
                except (ValueError,TypeError):continue
                for target in node.targets:
                    if isinstance(target,ast.Name) and target.id.isupper():namespace[target.id]=value
    assert len(functions)==1
    exec(compile(ast.Module(body=functions,type_ignores=[]),str(path),"exec"),namespace)
    return namespace["assign_strokes"],int(namespace["PAD"]),sha(path)


def extend_assignments(side,old_mask,new_mask):
    """New source pixels inherit the nearest old solid-ink paragraph label."""
    result=side.copy();yy,xx=np.nonzero((old_mask==0)&(new_mask>0));ties=0
    for y,x in zip(yy,xx):
        r0,r1=max(0,y-5),min(old_mask.shape[0],y+6)
        c0,c1=max(0,x-5),min(old_mask.shape[1],x+6)
        rr,cc=np.nonzero(old_mask[r0:r1,c0:c1]>51)
        assert len(rr),(int(y),int(x),"new source pixel has no original seed")
        rr+=r0;cc+=c0;dist=(rr-y)**2+(cc-x)**2
        labels=side[rr[dist==dist.min()],cc[dist==dist.min()]];labels=labels[labels>0]
        assert len(labels),(int(y),int(x),"no paragraph label on nearest seed")
        ties+=int(len(np.unique(labels))>1)
        result[y,x]=int(np.bincount(labels).argmax())
    assert ties==0,"Ambiguous paragraph membership for recovered ink"
    return result,len(yy)


def render(colour,mask,side,k,top,bottom,xoff,width,height,pad,drops):
    para=colour[top:bottom+1].copy()
    blank=(side[top:bottom+1]!=k)&(mask[top:bottom+1]>0)
    for row in drops.itertuples():
        r0,r1=max(int(row.r0)-top,0),min(int(row.r1)-top,len(para)-1)
        if r0<=r1:blank[r0:r1+1]|=side[top+r0:top+r1+1]==k
    para[blank]=255
    c0,c1=max(0,-xoff),min(para.shape[1],width-xoff)
    lost=int((para[:,:c0]!=255).any(axis=2).sum()+(para[:,c1:]!=255).any(axis=2).sum())
    assert lost==0 and pad+len(para)<=height,"Ink would be clipped by display frame"
    canvas=np.full((height,width,3),255,np.uint8)
    canvas[pad:pad+len(para),xoff+c0:xoff+c1]=para[:,c0:c1]
    return canvas


def add_recovered_fringe(canvas,colour,old_mask,new_mask,side,k,top,bottom,xoff,pad,drops):
    yy,xx=np.nonzero((old_mask==0)&(new_mask>0)&(side==k))
    for y,x in zip(yy,xx):
        if any(int(row.r0)<=y<=int(row.r1) for row in drops.itertuples()):continue
        assert top-3<=y<=bottom+3,"Recovered source pixel is outside frozen paragraph allowance"
        dy,dx=pad+int(y)-top,xoff+int(x)
        assert 0<=dy<canvas.shape[0] and 0<=dx<canvas.shape[1]
        canvas[dy,dx]=colour[y,x]


def gallery(ids):
    cards="".join(f'<figure data-sample="{sid}"><figcaption>{sid}</figcaption><a href="paragraphs/{sid}.png"><img loading="lazy" src="paragraphs/{sid}.png" alt="Paragraph {sid}" width="5100" height="2550"></a></figure>' for sid in ids)
    return f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Akshara Sinhala — display_v3</title>
<style>body{{font:16px/1.6 system-ui;margin:24px;background:#f3f6f8;color:#173043}}main{{max-width:1500px;margin:auto}}section{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr));gap:16px}}figure{{margin:0;background:white;padding:12px}}img{{width:100%;height:auto}}input{{font:inherit;padding:10px;max-width:100%;box-sizing:border-box}}figcaption{{margin-bottom:8px}}</style><main>
<h1>400 Sinhala paragraph images</h1><p>display_v3 · 5100 × 2550 pixels · existing sample IDs and placement preserved.</p><p><a href="manifest.csv">Sample manifest</a> · <a href="verification.json">Export verification</a></p><label>Sample ID <input id="find" aria-label="Find sample ID" autocomplete="off"></label><section>{cards}</section>
<script>document.getElementById('find').addEventListener('input',event=>{{const q=event.target.value.toLowerCase().trim();document.querySelectorAll('figure').forEach(f=>f.hidden=!f.dataset.sample.toLowerCase().includes(q));}});</script></main></html>'''


def main():
    start=time.monotonic()
    assign,pad,nb_hash=load_assignment()
    keys=pd.read_csv(INTER/"04_paragraphs/sample_key.csv")
    split=pd.read_csv(INTER/"04_paragraphs/split_log.csv",index_col="id")
    frames=pd.read_csv(INTER/"03_handwriting/frames.csv",index_col="layout")
    far=pd.read_csv(INTER/"04_paragraphs/far_marks.csv")
    cuts=dict(np.load(INTER/"04_paragraphs/cuts.npz"))
    old_config=json.loads((ROOT/"configs/display_v2.json").read_text());width,height=old_config["frame_px"]
    selection=json.loads((ACCEPTED/"selected.json").read_text());freeze=json.loads((ACCEPTED/"selection_freeze.json").read_text())
    assert sha(ACCEPTED/"selected.json")==freeze["selected_sha256"]
    assert sha(ACCEPTED/"boosted_residual.joblib")==freeze["boost_sha256"]
    assert json.loads((ACCEPTED/"audit_decision.json").read_text())["passed"]
    ids=sorted(keys.sample_id.astype(str));pages=sorted(keys.id.unique())
    assert len(ids)==len(set(ids))==400 and len(pages)==200
    assert all(set(g.paragraph)=={1,2} and len(g)==2 for _,g in keys.groupby("id"))
    assert set(pages)=={p.stem for p in (ROOT/"data/01_raw").glob("SIN_*.png")}
    assert all(split.loc[sid,"status"]=="ok" for sid in pages)
    review_manifest=json.loads((ACCEPTED/"candidate/paragraphs/manifest.json").read_text())
    assert set(ids)==set(review_manifest["sample_ids"])
    config={"version":"display_v3","parent_version":"display_v2","source_pages":200,"paragraph_images":400,
        "frame_px":[width,height],"pad_top_px":pad,"colour":"Retained original-extraction RGB; recovery uses verified corrected scan pixels; no recolouring",
        "placement":"Frozen box-centre alignment and paragraph-top placement; no resizing, deskewing or slant/size normalization",
        "cleanup":{"method":selection["winner"]["method"],"parameters":selection["winner"]["option"],
                   "inference_digest":freeze["inference_digest"],"boosted_model_sha256":freeze["boost_sha256"]},
        "upstream_checkpoints":"Verified registration, original extraction and accepted 200-page cleanup are reused",
        "paragraphs":"Fresh canvases from cleaned page RGB; existing cuts, extents, component membership, far-mark decisions and anonymous IDs retained",
        "new_source_pixel_assignment":"Nearest original solid-ink label within 5 px; prior crop allowance 3 px",
        "sample_key_exported":False,"accepted_page_checkpoint":(ACCEPTED/"candidate").relative_to(ROOT).as_posix()}
    shared=[INTER/"04_paragraphs/sample_key.csv",INTER/"04_paragraphs/cuts.npz",INTER/"04_paragraphs/split_log.csv",
            INTER/"04_paragraphs/far_marks.csv",INTER/"03_handwriting/frames.csv",ROOT/"configs/display_v2.json"]
    identity={"config":config,"frozen_input_sha256":{p.relative_to(ROOT).as_posix():sha(p) for p in shared}}
    PRIVATE.mkdir(parents=True,exist_ok=True);identity_path=PRIVATE/"export_identity.json"
    if OUTPUT.exists():
        assert identity_path.exists(),"display_v3 already exists without this export identity; do not overwrite it"
        assert json.loads(identity_path.read_text())==identity,"Inputs changed; create a new display version"
    if CONFIG.exists():assert json.loads(CONFIG.read_text())==config,"display_v3 configuration differs; use a new version"
    save(identity_path,identity)
    target=OUTPUT/"paragraphs";target.mkdir(parents=True,exist_ok=True)
    watched=list(shared)
    for sid in pages:
        watched.extend([ROOT/"data/01_raw"/f"{sid}.png",INTER/"02_registered"/f"{sid}.png",
                        INTER/"03_handwriting/colour"/f"{sid}.png",INTER/"03_handwriting/masks"/f"{sid}.png",
                        ACCEPTED/"candidate/colour"/f"{sid}.png",ACCEPTED/"candidate/masks"/f"{sid}.png"])
    watched.extend(ROOT/"data/03_processed/display_v2/paragraphs"/f"{sid}.png" for sid in ids)
    watched.extend(ACCEPTED/"candidate/paragraphs"/f"{sid}.png" for sid in ids)
    snapshot=[fingerprint(p) for p in watched]
    logs=[];lineage=[];public=[];changed_total=0;changed_count=0;raw_fresh=0
    for number,(sid,group) in enumerate(keys.groupby("id",sort=True),1):
        raw_path=ROOT/"data/01_raw"/f"{sid}.png";registered=INTER/"02_registered"/f"{sid}.png"
        old_rgb=INTER/"03_handwriting/colour"/f"{sid}.png";old_mask_path=INTER/"03_handwriting/masks"/f"{sid}.png"
        new_rgb=ACCEPTED/"candidate/colour"/f"{sid}.png";new_mask_path=ACCEPTED/"candidate/masks"/f"{sid}.png"
        log=json.loads((ACCEPTED/"batch/page_logs"/f"{sid}.json").read_text())
        cached=[{**entry,"path":entry["path"].replace("\\","/")} for entry in log["identity"]["inputs"][:3]]
        assert cached==[fingerprint(p) for p in (registered,old_rgb,old_mask_path)],(sid,"stale accepted page inputs")
        assert raw_path.stat().st_mtime_ns<=registered.stat().st_mtime_ns,(sid,"raw image newer than cached registration")
        raw_fresh+=1
        colour=cv2.imread(str(old_rgb));mask=cv2.imread(str(old_mask_path),0)
        cleaned=cv2.imread(str(new_rgb));clean_mask=cv2.imread(str(new_mask_path),0)
        assert colour.shape==cleaned.shape and mask.shape==clean_mask.shape==colour.shape[:2]
        side,ncut=assign(mask,cuts[sid]);assert ncut==int(split.loc[sid,"strokes_cut"]),(sid,"original component assignment changed")
        new_side,recovered=extend_assignments(side,mask,clean_mask)
        frame=frames.loc[split.loc[sid,"layout"]]
        centre=(float(frame.x0)+float(frame.x1))/2-float(frame.cx0);xoff=width//2-int(round(centre))
        page_changed=0
        for key in group.itertuples():
            k=int(key.paragraph);sample=str(key.sample_id);top=int(split.loc[sid,f"p{k}_top"]);bottom=int(split.loc[sid,f"p{k}_bottom"])
            drops=far[(far.id==sid)&(far.paragraph==k)&(far.verdict=="drop")]
            baseline=render(colour,mask,side,k,top,bottom,xoff,width,height,pad,drops)
            old_display=cv2.imread(str(ROOT/"data/03_processed/display_v2/paragraphs"/f"{sample}.png"))
            assert np.array_equal(baseline,old_display),(sid,k,"fresh baseline differs from existing paragraph")
            result=render(cleaned,clean_mask,new_side,k,top,bottom,xoff,width,height,pad,drops)
            add_recovered_fringe(result,cleaned,mask,clean_mask,new_side,k,top,bottom,xoff,pad,drops)
            approved=cv2.imread(str(ACCEPTED/"candidate/paragraphs"/f"{sample}.png"))
            assert np.array_equal(result,approved),(sid,k,"fresh render differs from accepted review")
            changed=int((result!=baseline).any(axis=2).sum());changed_total+=changed;changed_count+=int(changed>0);page_changed+=changed
            path=target/f"{sample}.png";assert cv2.imwrite(str(path),result,[cv2.IMWRITE_PNG_COMPRESSION,3])
            digest=sha(path);public.append({"sample_id":sample,"sha256":digest})
            logs.append({"id":sid,"sample_id":sample,"paragraph":k,"width":width,"height":height,"changed_pixels_vs_v2":changed,
                         "matches_accepted_review":True,"baseline_reconstruction_exact":True,"sha256":digest})
        lineage.append({"id":sid,"raw_sha256":sha(raw_path),"registered_sha256":sha(registered),
                        "original_extraction_rgb_sha256":sha(old_rgb),"original_mask_sha256":sha(old_mask_path),
                        "accepted_page_rgb_sha256":sha(new_rgb),"accepted_mask_sha256":sha(new_mask_path),
                        "recovered_source_pixels":recovered,"display_changed_pixels":page_changed})
        if number%10==0:print(f"REBUILT {number}/200 pages | {2*number}/400 paragraphs",flush=True)
    assert snapshot==[fingerprint(p) for p in watched],"Source dataset or preceding outputs changed"
    assert {p.stem for p in target.glob('*.png')}==set(ids)
    assert changed_total==int(json.loads((ACCEPTED/"paragraph_export_verification.json").read_text())["changed_pixels"])
    pd.DataFrame(public).sort_values("sample_id").to_csv(OUTPUT/"checksums.csv",index=False)
    pd.DataFrame({"sample_id":ids}).to_csv(OUTPUT/"manifest.csv",index=False)
    pd.DataFrame(logs).to_csv(PRIVATE/"paragraph_export_log.csv",index=False)
    pd.DataFrame(lineage).to_csv(PRIVATE/"source_lineage.csv",index=False)
    save(CONFIG,config);save(OUTPUT/"config.json",config)
    verification={"version":"display_v3","source_pages":200,"paragraph_images":400,"frame_px":[width,height],
        "rendered_afresh_from_accepted_page_images":True,"pixel_source_is_existing_paragraphs":False,
        "baseline_reconstruction_matches_all_400_v2_images":True,"pixel_identical_to_all_400_accepted_review_images":True,
        "ids_cuts_placement_and_far_mark_decisions_preserved":True,"changed_paragraphs_vs_v2":changed_count,
        "unchanged_paragraph_pixels_vs_v2":400-changed_count,"changed_pixels_vs_v2":changed_total,
        "original_and_accepted_inputs_unchanged":True,"registered_cache_not_older_than_raw_pages":raw_fresh,
        "protected_input_files":len(watched),"source_notebook_sha256":nb_hash,"renderer_sha256":sha(Path(__file__)),
        "elapsed_seconds":round(time.monotonic()-start,2)}
    save(OUTPUT/"verification.json",verification);save(PRIVATE/"verification.json",verification)
    (OUTPUT/"index.html").write_text(gallery(ids),encoding="utf-8")
    (OUTPUT/"README.txt").write_text("Akshara Sinhala — display_v3\n\n400 preprocessed paragraph PNG images from 200 source pages, two per page.\nFrame: 5100 x 2550 pixels. Existing anonymous IDs, cuts, placement and source colour are preserved.\nRegistration, baseline extraction and the accepted cleanup checkpoints are reused; all paragraph canvases are rebuilt from cleaned page RGB.\nAll 400 images match the accepted review images pixel for pixel. display_v2 and source data remain unchanged.\n\nparagraphs/: images\nmanifest.csv: sample IDs only\nchecksums.csv: sample IDs and SHA-256 hashes\nindex.html: image gallery\nverification.json and config.json: reproducibility records\n\nParticipant mappings and detailed source lineage remain private under data/02_intermediate/exports/display_v3/.\n",encoding="utf-8")
    print(json.dumps(verification,indent=2),flush=True)
    print("FINAL PARAGRAPHS",target.resolve(),flush=True)


if __name__=="__main__":main()
