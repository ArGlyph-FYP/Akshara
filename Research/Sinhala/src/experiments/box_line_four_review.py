"""Compare all four frozen settings on real border contacts, without promotion.

Default: 34 difficult/control pages, strip comparisons only. --export writes
200 page copies only when the validation winner passes the new-crop audit.
--paragraphs maps those edits into the existing 400 anonymous display views.
"""
from __future__ import annotations
import argparse
import importlib.util
import json
import shutil
import time
from pathlib import Path

import cv2
import joblib
import numpy as np
import pandas as pd

spec=importlib.util.spec_from_file_location("four",Path(__file__).with_name("box_line_four_experiments.py"))
four=importlib.util.module_from_spec(spec);spec.loader.exec_module(four)
mp,ctx,base=four.mp,four.ctx,four.base


def run(out,export=False,limit=34):
    selected=json.loads((out/"selected.json").read_text())
    decision=json.loads((out/"audit_decision.json").read_text()) if (out/"audit_decision.json").exists() else {"passed":False}
    if export and not decision["passed"]:raise SystemExit("Audit rejected the validation winner; retain the previous two-pass candidate")
    api,ext,frames,nb_hash=ctx.geometry()
    pages=pd.read_csv(mp.INTER/"01_inspection/inspection.csv",index_col="id").join(
        pd.read_csv(mp.INTER/"02_registered/registration_log.csv",index_col="id")[["ref","status"]])
    refs=base.reference_geometry(api,pages,frames)
    first=joblib.load(mp.PREVIOUS/"context_model.joblib");residual=joblib.load(four.PREVIOUS/"residual_model.joblib")
    first.n_jobs=residual.n_jobs=1
    boost=joblib.load(out/"boosted_residual.joblib")
    benchmark=ext.copy() if export else base.choose_benchmark(ext).head(limit)
    paths=[*sorted((mp.INTER/"03_handwriting/colour").glob("*.png")),*sorted((mp.INTER/"03_handwriting/masks").glob("*.png")),
           *sorted((four.PREVIOUS/"candidate/colour").glob("*.png")),*sorted((four.PREVIOUS/"candidate/masks").glob("*.png")),
           *sorted((mp.ROOT/"data/03_processed/display_v2/paragraphs").glob("*.png"))]
    snapshots=[base.fingerprint(p) for p in paths]
    cards=[];rows=[];directory=out/"real/crops";directory.mkdir(parents=True,exist_ok=True)
    logs=out/("batch/page_logs" if export else "real/page_logs");logs.mkdir(parents=True,exist_ok=True)
    model_hashes=[mp.sha(mp.PREVIOUS/"context_model.joblib"),mp.sha(four.PREVIOUS/"residual_model.joblib"),mp.sha(out/"boosted_residual.joblib")]
    key={"models":model_hashes,"selected":mp.sha(out/"selected.json"),"inference_ast":four.inference_digest(Path(four.__file__)),
         "review_source":mp.sha(Path(__file__)),"export":export}
    for number,(sid,row) in enumerate(benchmark.iterrows(),1):
        start=time.monotonic();page_log=logs/f"{sid}.json"
        inputs=[base.fingerprint(p/f"{sid}.png") for p in [mp.INTER/"02_registered",mp.INTER/"03_handwriting/colour",mp.INTER/"03_handwriting/masks",
                                                          four.PREVIOUS/"candidate/colour",four.PREVIOUS/"candidate/masks"]]
        identity={**key,"inputs":inputs}
        expected=[out/"candidate"/n/f"{sid}.png" for n in ("colour","masks","edit_maps")]
        if page_log.exists():
            previous=json.loads(page_log.read_text())
            if previous["identity"]==identity and (not export or all(p.exists() for p in expected)):
                rows.extend(previous["rows"]);cards.extend(previous["cards"]);print("CACHED REAL",number,sid,flush=True);continue
        old_log=json.loads((four.PREVIOUS/"real/page_logs"/f"{sid}.json").read_text())
        assert old_log["identity"]["inputs"]==inputs[:3],(sid,"previous inputs changed")
        ref_colour=four.PREVIOUS/"candidate/colour"/f"{sid}.png";ref_mask=four.PREVIOUS/"candidate/masks"/f"{sid}.png"
        if old_log.get("no_near_border_ink"):
            if export:
                for name,source in (("colour",ref_colour),("masks",ref_mask)):
                    folder=out/"candidate"/name;folder.mkdir(parents=True,exist_ok=True);shutil.copy2(source,folder/source.name)
                folder=out/"candidate/edit_maps";folder.mkdir(parents=True,exist_ok=True)
                shutil.copy2(four.PREVIOUS/"candidate/edit_maps"/f"{sid}.png",folder/f"{sid}.png")
            four.save(page_log,{"identity":identity,"rows":[],"cards":[],"no_near_border_ink":True})
            print(f"NO BORDER INK {number}/{len(benchmark)} {sid}",flush=True);continue
        row_start,card_start=len(rows),len(cards)
        fr=frames.loc[row.layout];canvas=tuple(fr[["cx0","cy0","cx1","cy1"]].astype(int));cx0,cy0,cx1,cy1=canvas
        raw=cv2.imread(str(mp.INTER/"02_registered"/f"{sid}.png"));page_shape=raw.shape[:2]
        box=api["find_box"](cv2.cvtColor(raw,cv2.COLOR_BGR2GRAY),refs[row.layout],api["SEARCH"])
        raw=raw[cy0:cy1,cx0:cx1].copy();paper=api["background"](raw)
        current=cv2.imread(str(mp.INTER/"03_handwriting/colour"/f"{sid}.png"));mask=cv2.imread(str(mp.INTER/"03_handwriting/masks"/f"{sid}.png"),0)
        reference=cv2.imread(str(ref_colour));ref8=cv2.imread(str(ref_mask),0)
        output=reference.copy() if export else None;output_mask=ref8.copy() if export else None
        model=base.colour_model(current,mask,ctx.frame_local(fr),row.pen_colour)
        meta={"core":float(row.ink_core),"pen":row.pen_colour}
        private=ctx.privacy_canvas(sid,mask.shape,canvas,page_shape,api)
        manual=np.zeros(mask.shape,np.uint8)
        if row.pen_colour=="black":
            for x0,y0,x1,y1 in api["KEEP_BAND"].get(sid,[]):manual[y0:y1,x0:x1]=1
        for side in base.SIDES:
            original,dist,half,rr,cc,valid,lo=base.take_strip(raw,side,box,canvas,mp.CONFIG["graph_radius_px"])
            bg,*_=base.take_strip(paper,side,box,canvas,mp.CONFIG["graph_radius_px"])
            flat=np.round(np.minimum(original.astype(np.float32)/np.maximum(bg,1),1)*255).astype(np.uint8)
            existing,*_=base.take_strip(current,side,box,canvas,mp.CONFIG["graph_radius_px"])
            ref_rgb,*_=base.take_strip(reference,side,box,canvas,mp.CONFIG["graph_radius_px"])
            old,*_=base.take_strip(mask,side,box,canvas,mp.CONFIG["graph_radius_px"])
            ref,*_=base.take_strip(ref8,side,box,canvas,mp.CONFIG["graph_radius_px"])
            priv,*_=base.take_strip(private.astype(np.uint8),side,box,canvas,mp.CONFIG["graph_radius_px"])
            manual_strip,*_=base.take_strip(manual,side,box,canvas,mp.CONFIG["graph_radius_px"])
            baseline=old.astype(np.float32)/255;ref=ref.astype(np.float32)/255
            darkness=1-flat.min(axis=2).astype(np.float32)/255
            alpha=np.clip((darkness-.08)/(float(row.ink_core)-.08),0,1);alpha[priv>0]=0
            band=(np.abs(dist)<=half)&valid&(priv==0)
            if not (((ref>0)|(baseline>0))&band).any():continue
            coords,features,p1,blue=mp.case_state(flat,alpha,baseline,dist,half,model,first)
            p2=np.zeros(alpha.shape,np.float32)
            if len(coords[0]):p2[coords]=residual.predict_proba(mp.residual_features(flat,ref,dist,half,model,coords,features,p1))[:,1]
            d={"dirty":flat,"alpha":alpha,"baseline":baseline,"ref":ref,"dist":dist,"half":half,
               "p1":p1,"p2":p2,"blue":blue,"coords_y":coords[0],"coords_x":coords[1]}
            p3=four.predict_boost(d,model,boost);pictures=[];names=[]
            for family,setting in selected["families"].items():
                if export and setting["method"]!=decision["winner"]:continue
                state,notes=four.refine(d,meta,family,setting["option"],p3,manual_strip>0)
                delete=band&(ref>0)&(state==0);restore=band&(ref==0)&(state>0)
                image=ref_rgb.copy();image[delete]=255;image[restore]=existing[restore]
                pictures.append(image);names.append(family+(' [failed validation]' if not setting['feasible'] else ''))
                rows.append({"id":sid,"pen":row.pen_colour,"side":side,"method":setting["method"],
                             "validation_feasible":setting["feasible"],"deleted_vs_two_pass":int(delete.sum()),
                             "restored_vs_two_pass":int(restore.sum()),**notes})
                if export and setting["method"]==decision["winner"]:
                    output[rr[delete],cc[delete]]=255;output[rr[restore],cc[restore]]=existing[restore]
                    output_mask[rr[delete],cc[delete]]=0;output_mask[rr[restore],cc[restore]]=old[restore]
            for i,(a,b) in enumerate([] if export else base.crop_regions(baseline,dist,half),1):
                top=[original[:,a:b],existing[:,a:b],ref_rgb[:,a:b]];bottom=[im[:,a:b] for im in pictures]
                if side in ("left","right"):
                    top=[im.transpose(1,0,2).copy() for im in top];bottom=[im.transpose(1,0,2).copy() for im in bottom]
                for suffix,ims,labels in (("reference",top,["Registered scan","Original eraser","Selected two passes"]),("four",bottom,names)):
                    name=f"{sid}_{side}_{i:02d}_{suffix}.png"
                    base.panel(directory/name,f"{sid} | {row.pen_colour} | {side}",ims,labels)
                    cards.append({"id":sid,"pen":row.pen_colour,"path":f"real/crops/{name}"})
        if export:
            edits=np.zeros(mask.shape,np.uint8);edits[(mask>0)&(output_mask==0)]=1;edits[(mask==0)&(output_mask>0)]=2
            assert np.array_equal(output[edits==0],current[edits==0]),sid
            assert np.array_equal(output_mask[edits==0],mask[edits==0]),sid
            assert np.all(output[edits==1]==255),sid
            assert np.array_equal(output[private],current[private]),sid
            for name,array in (("colour",output),("masks",output_mask),("edit_maps",edits)):
                folder=out/"candidate"/name;folder.mkdir(parents=True,exist_ok=True)
                if not edits.any() and name in ("colour","masks"):shutil.copy2(mp.INTER/"03_handwriting"/name/f"{sid}.png",folder/f"{sid}.png")
                else:cv2.imwrite(str(folder/f"{sid}.png"),array,[cv2.IMWRITE_PNG_COMPRESSION,3])
        four.save(page_log,{"identity":identity,"rows":rows[row_start:],"cards":cards[card_start:]})
        print(f"REAL FOUR {number}/{len(benchmark)} {sid} {time.monotonic()-start:.1f}s",flush=True)
    assert snapshots==[base.fingerprint(p) for p in paths],"Source data changed"
    four.save(out/("batch_metrics.json" if export else "real_metrics.json"),rows)
    if not export:four.save(out/"real_cards.json",cards)
    four.save(out/("provenance_batch.json" if export else "provenance_real.json"),{"pages":len(benchmark),"exported":export,"source_files_unchanged":len(paths),
              "selection_sha256":mp.sha(out/"selected.json"),"models":model_hashes,"baseline_notebook_sha256":nb_hash,
              "earlier_fast_path_reused":"24-pixel no-ink screen independently verified in preceding round"})


def paragraphs(out):
    spec=importlib.util.spec_from_file_location("paragraphs",Path(__file__).with_name("box_line_paragraph_review.py"))
    p=importlib.util.module_from_spec(spec);spec.loader.exec_module(p)
    p.EXPERIMENT=out;p.OUTPUT=out/"candidate/paragraphs";p.refresh_report_summary=lambda:None;p.main()
    gallery=p.OUTPUT/"index.html"
    gallery.write_text(gallery.read_text(encoding="utf-8").replace("Two-pass paragraph review","Four-experiment paragraph review").replace("Full pass-by-pass report","Four-method comparison report"),encoding="utf-8")


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("--out",type=Path,default=four.OUT)
    parser.add_argument("--limit",type=int,default=34);parser.add_argument("--export",action="store_true")
    parser.add_argument("--paragraphs",action="store_true");args=parser.parse_args()
    out=args.out.resolve();assert out.is_relative_to((mp.INTER/"experiments").resolve())
    assert not any(out.is_relative_to(p.resolve()) for p in (four.PREVIOUS,mp.PREVIOUS,ctx.PRIOR))
    run(out,args.export,args.limit)
    if args.paragraphs:
        assert args.export,"Paragraphs require a completed, audited 200-page export"
        paragraphs(out)
