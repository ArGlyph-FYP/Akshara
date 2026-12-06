"""Residual learning and connectivity-protected multi-pass frame cleanup.

Production data and prior experiments are read-only. The second classifier
learns residuals from training writers only. Validation selects strength and
pass count under a cumulative new-damage budget. Fresh target crops are used
for evaluation. Every displayed ink pixel comes from the corrected scan.
"""
from __future__ import annotations
import argparse
import hashlib
import importlib.util
import json
import time
from pathlib import Path

import cv2
import joblib
import numpy as np
import pandas as pd
from scipy import ndimage
from sklearn.ensemble import ExtraTreesClassifier

spec = importlib.util.spec_from_file_location("context", Path(__file__).with_name("box_line_context.py"))
ctx = importlib.util.module_from_spec(spec); spec.loader.exec_module(ctx)
base = ctx.base
ROOT, INTER = ctx.ROOT, ctx.INTER
PREVIOUS = ctx.DEFAULT_OUT
OUT_DEFAULT = INTER / "experiments/box_lines_multipass_2026-12-06"
CONFIG = {"seed": 20261208, "trees": 88, "max_depth": 20, "samples_per_state": 160,
          "feature_version": 1, "graph_radius_px":128, "model_radius_px":64,
          "new_damage_limit_pct": .05, "pen_damage_limit_pct": .10,
          "validation_safety_factor":.5,
          "added_line_limit_pct": .10, "recovery_threshold": .97, "recovery_reach_px": 3,
          "foreground_threshold": .20, "seed_piece_min_px": 10, "hole_min_area_px":36,
          "policies": {"gentle": [[.20,.15],[.35,.25],[.50,.35]],
                       "standard": [[.30,.20],[.50,.35],[.65,.50]],
                       "strong": [[.40,.30],[.60,.50],[.75,.65]]}}


def save(p, x): p.write_text(json.dumps(x, ensure_ascii=False, indent=2), encoding="utf-8")
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()


def prepare(out, ext, frames):
    """Reuse training/validation writers; add fresh crops and six fresh blue writers."""
    writers, cases, templates = ctx.load_prepared(PREVIOUS)
    target = out / "targets"; target.mkdir(parents=True, exist_ok=True)
    import shutil
    for p in (PREVIOUS / "targets").glob("*.png"): shutil.copy2(p, target / p.name)
    for layout, image in templates.items(): cv2.imwrite(str(out / f"scanned_border_{layout}.png"), image)
    manifest = [c for c in cases if c["split"] != "test"]
    rng = np.random.default_rng(CONFIG["seed"])
    extra = []
    for layout, group in ext[(ext.pen_colour == "blue") & (~ext.index.isin(writers))].groupby("layout"):
        ids = group.index.to_numpy().copy(); rng.shuffle(ids); extra.extend(ids[:2])
    test_writers = [sid for sid,m in writers.items() if m["split"] == "test"] + extra
    for sid in test_writers:
        row = ext.loc[sid]; fr = frames.loc[row.layout]
        colour = cv2.imread(str(INTER / "03_handwriting/colour" / f"{sid}.png"))
        mask = cv2.imread(str(INTER / "03_handwriting/masks" / f"{sid}.png"), 0)
        colour_model = base.colour_model(colour, mask, ctx.frame_local(fr), row.pen_colour)
        writers[sid] = {"split":"test", "pen":row.pen_colour, "layout":row.layout, "core":float(row.ink_core),
                        "colour_model":None if colour_model is None else {"direction":colour_model["direction"].tolist(), "threshold":colour_model["threshold"]}}
        old_origins = [c["origin"] for c in cases if c["writer"] == sid]
        x0,y0,x1,y1 = ctx.frame_local(fr)
        candidates=[]
        for y in range(y0+180,y1-504,220):
            for x in range(x0+150,x1-484,300):
                if any(abs(x-a)+abs(y-b)<500 for a,b in old_origins): continue
                ink=mask[y:y+384,x:x+384]>76
                if .035<ink.mean()<.23: candidates.append((int(ink[100:284,80:304].sum()),x,y))
        selected=[]
        for _,x,y in sorted(candidates,reverse=True):
            if all(abs(x-a)+abs(y-b)>500 for a,b in selected):selected.append((x,y))
            if len(selected)==4:break
        assert len(selected)==4,sid
        # The first two fresh crops diagnosed the initial narrow-window pass.
        # Reserve the next two for a final audit after the safety revision.
        selected=selected[2:4]
        for number,(x,y) in enumerate(selected,1):
            name=f"{sid}_audit{number}.png";cv2.imwrite(str(target/name),colour[y:y+384,x:x+384])
            for orientation in ("horizontal","vertical"):
                for layout in ("A","B","C"):
                    for blend in ("multiply","opaque"):
                        case=f"{sid}_audit{number}_{orientation}_{layout}_{blend}"
                        rr=np.random.default_rng(int(hashlib.sha256(case.encode()).hexdigest()[:8],16))
                        manifest.append({"case":case,"writer":sid,"split":"test","target":name,"origin":[x,y],
                                         "orientation":orientation,"template":layout,"blend":blend,
                                         "width_scale":float(rr.choice([.75,1.,1.25])),
                                         "opacity":float(rr.choice([.65,.85,1.])),"slope":float(rr.choice([-.01,0.,.01]))})
        print("FRESH TARGETS",sid,flush=True)
    save(out/"writers.json",writers);save(out/"cases.json",manifest)
    return writers,manifest,templates


def protected_blue(flat, model):return base.colour_support(flat,model)


def topology_restore(before, candidate, dist, half, blue):
    """Rollback a whole parent component if two substantial trusted seed pieces split.

    This deliberately allows false frame connections to remain in ambiguous
    cases. Holes are not constrained: a frame can create spurious loop holes.
    """
    fg=before>CONFIG["foreground_threshold"]
    trusted=fg & ((np.abs(dist)>half+1)|blue)
    _,old_labels=cv2.connectedComponents(fg.astype(np.uint8),connectivity=8)
    _,new_labels=cv2.connectedComponents((candidate>CONFIG["foreground_threshold"]).astype(np.uint8),connectivity=8)
    pairs=np.stack([old_labels[trusted],new_labels[trusted]],axis=1)
    if not len(pairs):return candidate,0,0
    unique,counts=np.unique(pairs,axis=0,return_counts=True)
    good=(unique[:,0]>0)&(unique[:,1]>0)&(counts>=CONFIG["seed_piece_min_px"])
    parents,n=np.unique(unique[good,0],return_counts=True)
    bad=parents[n>1]
    deleted=(before>0)&(candidate==0)
    restore=deleted & np.isin(old_labels,bad)
    candidate[restore]=before[restore]
    return candidate,len(bad),int(restore.sum())


def case_state(dirty, alpha, baseline, dist, half, model, first_model):
    region=ctx.potential_region(alpha,baseline,dist,half)
    coords=np.nonzero(region)
    original_features=model_features(dirty,dist,half,model,coords) if len(coords[0]) else np.empty((0,120),np.float32)
    p1=np.zeros(alpha.shape,np.float32)
    if len(coords[0]):p1[coords]=first_model.predict_proba(original_features)[:,1]
    blue=protected_blue(dirty,model)
    return coords,original_features,p1,blue


def model_features(flat,dist,half,model,coords):
    """Keep the trained 129-row model view, while graph checks see wider context."""
    lo=flat.shape[0]//2-CONFIG["model_radius_px"]
    hi=lo+2*CONFIG["model_radius_px"]+1
    yy,xx=coords
    assert np.all((yy>=lo)&(yy<hi))
    return ctx.features(flat[lo:hi],dist[lo:hi],half,model,(yy-lo,xx))


def wide_case(case,meta,templates,out,api):
    # The known line and trained model view stay bit-identical. Extend only
    # the unchanged handwriting context; pad outside a target crop with paper.
    narrow=ctx.make_case(case,meta,templates,out,api)
    target=cv2.imread(str(out/"targets"/case["target"]))
    if case["orientation"]=="vertical":target=target.transpose(1,0,2).copy()
    d=1-target.min(axis=2).astype(np.float32)/255
    truth=np.clip((d-.08)/(meta["core"]-.08),0,1)
    yline=90+int(np.argmax((truth>.3).sum(axis=1)[90:294]))
    centre=yline+case["slope"]*(np.arange(384)-191.5)
    normal=np.arange(-CONFIG["graph_radius_px"],CONFIG["graph_radius_px"]+1)[:,None]
    rr=np.rint(centre)[None,:].astype(int)+normal
    cc=np.broadcast_to(np.arange(384)[None,:],rr.shape)
    valid=(rr>=0)&(rr<target.shape[0]);safe=np.clip(rr,0,target.shape[0]-1)
    clean=target[safe,cc].copy();clean[~valid]=255
    gt=truth[safe,cc].copy();gt[~valid]=0
    dirty=clean.copy();line=np.full(clean.shape,255,np.uint8)
    alpha=gt.copy();baseline=gt.copy()
    offset=CONFIG["graph_radius_px"]-CONFIG["model_radius_px"]
    region=slice(offset,offset+narrow[0].shape[0])
    dirty[region],clean[region],line[region],gt[region],alpha[region],baseline[region]=narrow[:6]
    dist=normal+(np.rint(centre)-centre)[None,:]
    return dirty,clean,line,gt,alpha,baseline,dist,narrow[7]


def preserve_last_hole(before,candidate):
    """Allow removal of a loop divider, but veto opening the last sizeable hole.

    A single false hole can also be preserved; this guard prioritizes retaining
    the writer's loops over erasing an uncertain frame fragment.
    """
    fg=before>CONFIG["foreground_threshold"]
    _,parents=cv2.connectedComponents(fg.astype(np.uint8),connectivity=8)
    def counts(image):
        contours,hierarchy=cv2.findContours((image>CONFIG["foreground_threshold"]).astype(np.uint8),cv2.RETR_CCOMP,cv2.CHAIN_APPROX_SIMPLE)
        result={}
        if hierarchy is None:return result
        for index,contour in enumerate(contours):
            outer=hierarchy[0,index,3]
            if outer<0 or cv2.contourArea(contour)<CONFIG["hole_min_area_px"]:continue
            pts=contours[outer][:,0]
            labels=parents[pts[:,1],pts[:,0]]
            labels=labels[labels>0]
            label=int(np.bincount(labels).argmax()) if len(labels) else 0
            if label>0:result[label]=result.get(label,0)+1
        return result
    old=counts(before);new=counts(candidate)
    bad=[label for label in old if new.get(label,0)==0]
    restore=(before>0)&(candidate==0)&np.isin(parents,bad)
    candidate[restore]=before[restore]
    return candidate,len(bad),int(restore.sum())


def residual_features(dirty, state, dist, half, model, coords, original_features, p1):
    visible=dirty.copy();visible[state==0]=255
    masked=model_features(visible,dist,half,model,coords)
    yy,xx=coords
    extras=np.stack([state[coords],p1[coords],
                     np.minimum(ndimage.distance_transform_edt(~(state>.3))[coords],32)/32,
                     np.minimum(ndimage.distance_transform_edt(~protected_blue(dirty,model))[coords],32)/32],axis=1)
    return np.concatenate([original_features,masked,extras],axis=1).astype(np.float32)


def fit(out,api,writers,cases,templates,first_model):
    rng=np.random.default_rng(CONFIG["seed"]);xs=[];ys=[];ws=[]
    train=[c for c in cases if c["split"]=="train"]
    for number,c in enumerate(train,1):
        meta=writers[c["writer"]];model=ctx.model_from(meta)
        dirty,clean,line,gt,alpha,baseline,dist,half=ctx.make_case(c,meta,templates,out,api)
        coords,original,p1,blue=case_state(dirty,alpha,baseline,dist,half,model,first_model)
        if not len(coords[0]):continue
        threshold=[.2,.4,.6][number%3]
        stage=baseline.copy();stage[(np.abs(dist)<=half)&(p1<threshold)&~blue]=0
        stage,_,_=topology_restore(baseline,stage,dist,half,blue)
        for state in (baseline,stage):
            n=min(CONFIG["samples_per_state"],len(coords[0]))
            chosen=rng.choice(len(coords[0]),n,replace=False)
            subset=tuple(a[chosen] for a in coords)
            x=residual_features(dirty,state,dist,half,model,subset,original[chosen],p1)
            y=gt[subset]>0
            xs.append(x);ys.append(y.astype(np.uint8));ws.append(np.where(y,12. if meta["pen"]=="black" else 8.,1.))
        if number%80==0:print(f"RESIDUAL FEATURES {number}/{len(train)}",flush=True)
    x=np.concatenate(xs);y=np.concatenate(ys);weights=np.concatenate(ws)
    del xs,ys,ws
    print(f"FIT RESIDUAL {len(y):,} samples x {x.shape[1]} features",flush=True)
    forest=ExtraTreesClassifier(n_estimators=CONFIG["trees"],max_depth=CONFIG["max_depth"],min_samples_leaf=3,
                               max_features=.65,n_jobs=6,random_state=CONFIG["seed"])
    forest.fit(x,y,sample_weight=weights);joblib.dump(forest,out/"residual_model.joblib",compress=3)
    save(out/"training.json",{"samples":len(y),"features":x.shape[1],"positive_share":float(y.mean()),
                                "writers":sorted(sid for sid,m in writers.items() if m["split"]=="train"),"config":CONFIG})
    return forest


def passes(dirty,alpha,baseline,dist,half,model,first,residual,policy,manual=None):
    coords,original,p1,blue=case_state(dirty,alpha,baseline,dist,half,model,first)
    band=np.abs(dist)<=half
    protect=blue.copy()
    if manual is not None:protect |= manual
    state=baseline.copy();states=[state.copy()];notes=[]
    if not len(coords[0]):
        empty={"deleted_pixels":0,"added_pixels":0,"component_rollbacks":0,"vetoed_pixels":0,"hole_rollbacks":0,"hole_vetoed_pixels":0}
        return [baseline.copy() for _ in range(4)],[{"pass":k,**empty} for k in (1,2,3)]
    for index,(t1,t2) in enumerate(CONFIG["policies"][policy],1):
        p2=np.zeros(alpha.shape,np.float32)
        if len(coords[0]):
            x=residual_features(dirty,state,dist,half,model,coords,original,p1)
            p2[coords]=residual.predict_proba(x)[:,1]
        old=state.copy()
        add=np.zeros(state.shape,bool)
        if index==1:
            # Recover only original scan pixels near established ink, requiring
            # agreement from both models. No repeated growth in later passes.
            near=ndimage.distance_transform_edt(~(baseline>.2))<=CONFIG["recovery_reach_px"]
            add=band&(baseline==0)&(alpha>0)&near&(p1>=CONFIG["recovery_threshold"])&(p2>=CONFIG["recovery_threshold"])
            state[add]=alpha[add]
        proposed=band&(state>0)&(p1<t1)&(p2<t2)&~protect
        state[proposed]=0
        state,rollbacks,veto_pixels=topology_restore(old,state,dist,half,protect)
        state,hole_rollbacks,hole_pixels=preserve_last_hole(old,state)
        # A deleted soft fringe cannot regrow after pass one.
        if index>1:assert np.all(state<=old+1e-7)
        assert np.array_equal(state[~band],baseline[~band])
        retained_protected=protect&band&(baseline>0)
        assert np.array_equal(state[retained_protected],baseline[retained_protected])
        notes.append({"pass":index,"deleted_pixels":int(((old>0)&(state==0)).sum()),
                      "added_pixels":int(add.sum()),"component_rollbacks":rollbacks,"vetoed_pixels":veto_pixels,
                      "hole_rollbacks":hole_rollbacks,"hole_vetoed_pixels":hole_pixels})
        states.append(state.copy())
    return states,notes


def score(out,api,writers,cases,templates,first,residual,split,policies,chosen=None):
    rows=[];cards=[];selected=[c for c in cases if c["split"]==split]
    picture_dir=out/f"{split}/crops";picture_dir.mkdir(parents=True,exist_ok=True)
    for number,c in enumerate(selected,1):
        meta=writers[c["writer"]];model=ctx.model_from(meta)
        dirty,clean,line,gt,alpha,baseline,dist,half=wide_case(c,meta,templates,out,api)
        band=np.abs(dist)<=half
        coords,_,p1,_=case_state(dirty,alpha,baseline,dist,half,model,first)
        region=np.zeros(alpha.shape,bool);region[coords]=True
        previous=ctx.masks(alpha,dirty,baseline,dist,half,model,p1,region,.4,.7)
        if split=="test":
            compare={m:previous[m] for m in ("current","context_guard","context_balanced")}
            compare["selective_previous"]=previous["context_guard"] if meta["pen"]=="blue" else previous["profile"]
            for method,state in compare.items():
                rows.append({"case":c["case"],"writer":c["writer"],"pen":meta["pen"],"policy":method,"pass":0,
                             "method":method,**ctx.count_metrics(state,baseline,gt,line,band)})
        for policy in policies:
            states,notes=passes(dirty,alpha,baseline,dist,half,model,first,residual,policy)
            for k,state in enumerate(states[1:],1):
                rows.append({"case":c["case"],"writer":c["writer"],"pen":meta["pen"],"policy":policy,"pass":k,
                             "method":f"{policy}_pass{k}",**ctx.count_metrics(state,baseline,gt,line,band),**{f"edit_{a}":b for a,b in notes[k-1].items() if a!="pass"}})
            if split=="test" and ("audit1" in c["target"] or "fresh1" in c["target"]) and c["blend"]=="opaque" and c["template"] in ("A","C"):
                ims=[clean,dirty]
                for state in (baseline,states[1],states[chosen["passes"]]):
                    im=dirty.copy();im[state==0]=255;ims.append(im)
                if c["orientation"]=="vertical":ims=[im.transpose(1,0,2).copy() for im in ims]
                name=c["case"]+".png"
                base.panel(picture_dir/name,f"{c['writer']} | {meta['pen']} | fresh crop",ims,
                           ["Known target","Added border","Current","After pass 1",f"Selected pass {chosen['passes']}"])
                cards.append({"id":c["writer"],"pen":meta["pen"],"path":f"test/crops/{name}"})
        if number%36==0:print(f"{split.upper()} {number}/{len(selected)}",flush=True)
    save(out/f"{split}_metrics.json",rows)
    if split=="test":
        save(out/"test_cards.json",cards)
        summaries=ctx.pooled(rows)
        summaries["by_pen"]={pen:ctx.pooled([r for r in rows if r["pen"]==pen]) for pen in ("blue","black")}
        save(out/"test_summary.json",summaries)
        print("FRESH TEST",json.dumps({k:v for k,v in summaries.items() if k!="by_pen"},indent=2),flush=True)
        return summaries
    return rows


def validate(out,rows):
    df=pd.DataFrame(rows);candidates=[]
    for (policy,k),g in df.groupby(["policy","pass"]):
        pooled=ctx.pooled(g.to_dict("records"))[f"{policy}_pass{k}"]
        pen_rates={pen:ctx.pooled(p.to_dict("records"))[f"{policy}_pass{k}"]["new_damage_pct"] for pen,p in g.groupby("pen")}
        added_line_pct=100*int(g.new_line_pixels.sum())/max(int(g.line_only_pixels.sum()),1)
        feasible=(pooled["new_damage_pct"]<=CONFIG["new_damage_limit_pct"]*CONFIG["validation_safety_factor"] and
                  max(pen_rates.values())<=CONFIG["pen_damage_limit_pct"]*CONFIG["validation_safety_factor"] and added_line_pct<=CONFIG["added_line_limit_pct"])
        candidates.append({"policy":policy,"passes":int(k),"feasible":feasible,"by_pen_new_damage_pct":pen_rates,
                           "added_line_pct":added_line_pct,"validation_safety_factor":CONFIG["validation_safety_factor"],**pooled})
    feasible=[c for c in candidates if c["feasible"]]
    # If the strict budget cannot be met, keep the least damaging candidate and
    # label it as failed; do not silently relax the budget.
    selected=min(feasible or candidates,key=lambda c:(c["line_residue_pct"] if feasible else c["new_damage_pct"],c["new_damage_pct"],c["passes"]))
    save(out/"validation_summary.json",candidates);save(out/"selected_policy.json",selected)
    print("SELECTED ON VALIDATION",json.dumps(selected,indent=2),flush=True)
    return selected


def real(out,api,ext,frames,first,residual,chosen,limit=None):
    pages=pd.read_csv(INTER/"01_inspection/inspection.csv",index_col="id").join(
        pd.read_csv(INTER/"02_registered/registration_log.csv",index_col="id")[["ref","status"]])
    refs=base.reference_geometry(api,pages,frames)
    benchmark=base.choose_benchmark(ext) if limit else ext.copy()
    if limit:benchmark=benchmark.head(limit)
    directory=out/"real/crops";directory.mkdir(parents=True,exist_ok=True)
    log_dir=out/"real/page_logs";log_dir.mkdir(parents=True,exist_ok=True)
    run_key={"policy":chosen,"first_model":sha(PREVIOUS/"context_model.joblib"),
             "residual_model":sha(out/"residual_model.joblib"),"source":sha(Path(__file__))}
    rows=[];cards=[]
    for number,(sid,row) in enumerate(benchmark.iterrows(),1):
        identity={**run_key,"inputs":[base.fingerprint(INTER/folder/f"{sid}.png") for folder in
                   ("02_registered","03_handwriting/colour","03_handwriting/masks")]}
        page_log=log_dir/f"{sid}.json"
        expected=[out/"candidate"/name/f"{sid}.png" for name in ("colour","masks","edit_maps")]
        if page_log.exists() and all(p.exists() for p in expected):
            cached=json.loads(page_log.read_text())
            if cached["identity"]==identity:
                rows.extend(cached["rows"]);cards.extend(cached["cards"])
                print(f"CACHED {number}/{len(benchmark)} {sid}",flush=True)
                continue
        row_start,card_start=len(rows),len(cards)
        start=time.monotonic()
        fr=frames.loc[row.layout];canvas=tuple(fr[["cx0","cy0","cx1","cy1"]].astype(int));cx0,cy0,cx1,cy1=canvas
        mask=cv2.imread(str(INTER/"03_handwriting/masks"/f"{sid}.png"),0)
        gray=cv2.imread(str(INTER/"02_registered"/f"{sid}.png"),cv2.IMREAD_GRAYSCALE)
        provisional=api["find_box"](gray,refs[row.layout],api["SEARCH"])
        near=False
        for side in base.SIDES:
            probe,dp,hp,*_=base.take_strip(mask,side,provisional,canvas,CONFIG["graph_radius_px"])
            near |= bool(((probe>0)&(np.abs(dp)<=hp+24)).any())
        if not near:
            # The 24-pixel guard is wider than the 3-pixel recovery reach.
            # There are no current pixels to erase or nearby pixels to recover.
            import shutil
            for name in ("colour","masks"):
                folder=out/"candidate"/name;folder.mkdir(parents=True,exist_ok=True)
                shutil.copy2(INTER/"03_handwriting"/name/f"{sid}.png",folder/f"{sid}.png")
            folder=out/"candidate/edit_maps";folder.mkdir(parents=True,exist_ok=True)
            cv2.imwrite(str(folder/f"{sid}.png"),np.zeros(mask.shape,np.uint8))
            for side in base.SIDES:
                for j in (1,2,3):
                    rows.append({"id":sid,"pen":row.pen_colour,"side":side,"pass":j,"deleted_vs_current":0,"added_vs_current":0,
                                 "step_deleted_pixels":0,"step_added_pixels":0,"step_component_rollbacks":0,"step_vetoed_pixels":0,
                                 "step_hole_rollbacks":0,"step_hole_vetoed_pixels":0,"no_near_border_ink":True})
            save(page_log,{"identity":identity,"rows":rows[row_start:],"cards":[],"no_near_border_ink":True})
            print(f"UNCHANGED {number}/{len(benchmark)} {sid} {time.monotonic()-start:.1f}s",flush=True)
            continue
        raw=cv2.imread(str(INTER/"02_registered"/f"{sid}.png"));page_shape=raw.shape[:2]
        box=api["find_box"](cv2.cvtColor(raw,cv2.COLOR_BGR2GRAY),refs[row.layout],api["SEARCH"])
        raw=raw[cy0:cy1,cx0:cx1].copy();paper=api["background"](raw)
        current=cv2.imread(str(INTER/"03_handwriting/colour"/f"{sid}.png"))
        model=base.colour_model(current,mask,ctx.frame_local(fr),row.pen_colour)
        private=ctx.privacy_canvas(sid,mask.shape,canvas,page_shape,api)
        manual=np.zeros(mask.shape,np.uint8)
        if row.pen_colour=="black":
            for x0,y0,x1,y1 in api["KEEP_BAND"].get(sid,[]):manual[y0:y1,x0:x1]=1
        k=chosen["passes"]
        # Full copies are exported only for the selected candidate. Per-pass
        # strip panels and counts show the trajectory without tripling storage.
        output=current.copy();output_mask=mask.copy();edits=np.zeros(mask.shape,np.uint8)
        for side in base.SIDES:
            original,dist,half,rr,cc,valid,lo=base.take_strip(raw,side,box,canvas,CONFIG["graph_radius_px"])
            bg,*_=base.take_strip(paper,side,box,canvas,CONFIG["graph_radius_px"])
            flat=np.round(np.minimum(original.astype(np.float32)/np.maximum(bg,1),1)*255).astype(np.uint8)
            existing,*_=base.take_strip(current,side,box,canvas,CONFIG["graph_radius_px"])
            old8,*_=base.take_strip(mask,side,box,canvas,CONFIG["graph_radius_px"])
            priv,*_=base.take_strip(private.astype(np.uint8),side,box,canvas,CONFIG["graph_radius_px"])
            keep,*_=base.take_strip(manual,side,box,canvas,CONFIG["graph_radius_px"])
            baseline=old8.astype(np.float32)/255
            d=1-flat.min(axis=2).astype(np.float32)/255
            alpha=np.clip((d-.08)/(float(row.ink_core)-.08),0,1);alpha[priv>0]=0
            states,notes=passes(flat,alpha,baseline,dist,half,model,first,residual,chosen["policy"],keep>0)
            band=(np.abs(dist)<=half)&valid&(priv==0)
            strip_images=[]
            for j,state in enumerate(states[1:],1):
                delete=band&(baseline>0)&(state==0);add=band&(baseline==0)&(state>0)
                im=existing.copy();im[delete]=255;im[add]=flat[add];strip_images.append(im)
                rows.append({"id":sid,"pen":row.pen_colour,"side":side,"pass":j,"deleted_vs_current":int(delete.sum()),
                             "added_vs_current":int(add.sum()),**{f"step_{a}":b for a,b in notes[j-1].items() if a!="pass"}})
                if j==k:
                    output[rr[delete],cc[delete]]=255;output[rr[add],cc[add]]=flat[add]
                    output_mask[rr[delete],cc[delete]]=0;output_mask[rr[add],cc[add]]=np.round(state[add]*255).astype(np.uint8)
                    edits[rr[delete],cc[delete]]=1;edits[rr[add],cc[add]]=2
            regions=base.crop_regions(baseline,dist,half)
            for i,(a,b) in enumerate(regions,1):
                ims=[original[:,a:b],existing[:,a:b],*[im[:,a:b] for im in strip_images]]
                if side in ("left","right"):ims=[im.transpose(1,0,2).copy() for im in ims]
                name=f"{sid}_{side}_{i:02d}.png"
                base.panel(directory/name,f"{sid} | {row.pen_colour} | {side}",ims,["Registered scan","Current","Pass 1","Pass 2","Pass 3"])
                cards.append({"id":sid,"pen":row.pen_colour,"side":side,"path":f"real/crops/{name}"})
        for name,array in [("colour",output),("masks",output_mask),("edit_maps",edits)]:
            folder=out/"candidate"/name;folder.mkdir(parents=True,exist_ok=True)
            if not edits.any() and name in ("colour","masks"):
                import shutil
                source=INTER/"03_handwriting"/name/f"{sid}.png"
                shutil.copy2(source,folder/f"{sid}.png")
            else:cv2.imwrite(str(folder/f"{sid}.png"),array,[cv2.IMWRITE_PNG_COMPRESSION,3])
        assert np.array_equal(output[private],current[private]),sid
        assert np.array_equal(output[edits==0],current[edits==0]),sid
        assert np.all(output[edits==1]==255),sid
        save(page_log,{"identity":identity,"rows":rows[row_start:],"cards":cards[card_start:]})
        print(f"REAL {number}/{len(benchmark)} {sid} {time.monotonic()-start:.1f}s",flush=True)
    save(out/"real_metrics.json",rows);save(out/"real_cards.json",cards)


def report(out):
    selected=json.loads((out/"selected_policy.json").read_text());summary=json.loads((out/"test_summary.json").read_text())
    cards=json.loads((out/"real_cards.json").read_text());tests=json.loads((out/"test_cards.json").read_text())
    policy=selected["policy"];rows=[]
    for name in ["current","selective_previous","context_guard","context_balanced",*[f"{policy}_pass{k}" for k in (1,2,3)]]:
        s=summary[name];rows.append(f'<tr><td>{name}</td><td>{s["line_residue_pct"]:.3f}%</td><td>{s["handwriting_loss_pct"]:.3f}%</td><td>{s["new_damage_pct"]:.3f}%</td><td>{s["recovered_pct"]:.3f}%</td></tr>')
    def figs(items):return '\n'.join(f'<figure data-id="{c["id"]}" data-pen="{c["pen"]}"><figcaption>{c["id"]} | {c["pen"]}</figcaption><a href="{c["path"]}"><img loading="lazy" src="{c["path"]}" alt="Pass comparison for {c["id"]}"></a></figure>' for c in items)
    text=f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Akshara: protected multi-pass line cleanup</title>
<style>body{{font:16px/1.55 system-ui;background:#f2f6f8;color:#173043}}main{{max-width:1700px;margin:auto;padding:24px}}img{{max-width:100%;height:auto}}figure{{background:white;padding:12px;border:1px solid #dce3e9;margin:16px 0}}table{{border-collapse:collapse;background:white;width:100%}}th,td{{text-align:left;padding:12px;border-bottom:1px solid #ddd}}.note{{background:#fff0ce;padding:16px}}.bar{{position:sticky;top:0;background:#f2f6f8;padding:8px}}input,button{{font:inherit;padding:8px}}a{{color:#075a90}}</style>
<main><h1>Protected multi-pass box-line cleanup</h1><p>A residual classifier reads both the original scan and the progressively cleaned mask. Proposed deletions are rolled back if they split established stroke-seed connections. Original source pixels can be retained again only during pass one; later passes are monotone deletion-only. Known black-pen manual keep regions stay protected.</p>
<div class="note">Experimental candidate, not a frozen rating dataset. Validation selected <strong>{policy}, {selected['passes']} passes</strong>; strict cumulative new-damage budget satisfied: <strong>{selected['feasible']}</strong>. Real overlaps have no clean target; black-on-black ambiguity and soft contours still need review.</div>
<h2>Fresh-crop stress test</h2><p>{summary['current']['cases']} cases / {summary['current']['writers']} writers excluded from both classifier training and validation. The nine previously evaluated writers have different crop origins; six additional blue writers are included. These are not claims of a wholly untouched study holdout. Settings use validation labels only.</p>
<table><tr><th>Method/pass</th><th>Line pixels remaining</th><th>Handwriting lost</th><th>New loss vs current</th><th>Recovered vs current</th></tr>{''.join(rows)}</table>
<p>All percentages refer to added-line bands. New damage is cumulative against the same original baseline, not reset after each pass. Recovery is reported separately so it cannot hide new damage. Validation target: new damage ≤ {CONFIG['new_damage_limit_pct']}%, each pen group ≤ {CONFIG['pen_damage_limit_pct']}%; not a guarantee for individual real scans.</p>
<h2>Real pass comparisons</h2><p>The exported candidate uses only the validation-selected pass; later exploratory passes shown here are not silently applied. Full-resolution output, masks and exact edit maps are under <code>candidate/</code>. No production image or earlier experiment is overwritten.</p>
<div class="bar"><input id="find" placeholder="SIN_009" aria-label="Find page"><button data-pen="all">All pens</button><button data-pen="blue">Blue</button><button data-pen="black">Black</button></div><section id="real">{figs(cards)}</section>
<details><summary>Known-target comparisons</summary>{figs(tests)}</details><p><a href="selected_policy.json">Selected validation policy</a> | <a href="validation_summary.json">All validation passes</a> | <a href="test_summary.json">Test results</a> | <a href="real_metrics.json">Real edit trajectories</a> | <a href="provenance.json">Provenance</a></p>
</main><script>let pen='all';const f=document.getElementById('find');function filter(){{document.querySelectorAll('#real figure').forEach(c=>c.hidden=!(c.dataset.id.toLowerCase().includes(f.value.trim().toLowerCase())&&(pen==='all'||c.dataset.pen===pen)));}}f.addEventListener('input',filter);document.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{{pen=b.dataset.pen;filter();}}));</script></html>'''
    (out/"index.html").write_text(text,encoding="utf-8")


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out",type=Path,default=OUT_DEFAULT)
    parser.add_argument("--stage",choices=["prepare","train","validate","test","real","report","all"],default="all")
    parser.add_argument("--limit-real",type=int)
    args=parser.parse_args();out=args.out.resolve();allowed=(INTER/"experiments").resolve()
    if not out.is_relative_to(allowed) or out in (allowed,PREVIOUS.resolve(),ctx.PRIOR.resolve()):raise SystemExit("Use a new experiment subfolder")
    out.mkdir(parents=True,exist_ok=True);start=time.monotonic();source=Path(__file__).read_bytes()
    (out/f"source_{args.stage}.py").write_bytes(source)
    api,ext,frames,notebook_hash=ctx.geometry()
    paths=[*sorted((ROOT/"data/01_raw").glob("*.png")),*sorted((INTER/"02_registered").glob("*.png")),
           *sorted((INTER/"03_handwriting/colour").glob("*.png")),*sorted((INTER/"03_handwriting/masks").glob("*.png")),
           *sorted((ROOT/"data/03_processed/display_v2/paragraphs").glob("*.png")),INTER/"03_handwriting/extraction_log.csv",ROOT/"configs/display_v2.json"]
    before=[base.fingerprint(p) for p in paths]
    if args.stage in ("all","prepare"):writers,cases,templates=prepare(out,ext,frames)
    else:writers,cases,templates=ctx.load_prepared(out)
    if args.stage not in ("prepare","report"):first=joblib.load(PREVIOUS/"context_model.joblib")
    if args.stage in ("all","train"):residual=fit(out,api,writers,cases,templates,first)
    elif args.stage not in ("prepare","report"):residual=joblib.load(out/"residual_model.joblib")
    if args.stage in ("all","validate"):
        rows=score(out,api,writers,cases,templates,first,residual,"validation",list(CONFIG["policies"]))
        chosen=validate(out,rows)
    elif args.stage not in ("prepare","train","report"):chosen=json.loads((out/"selected_policy.json").read_text())
    if args.stage in ("all","test"):score(out,api,writers,cases,templates,first,residual,"test",[chosen["policy"]],chosen)
    if args.stage in ("all","real"):real(out,api,ext,frames,first,residual,chosen,args.limit_real)
    assert before==[base.fingerprint(p) for p in paths],"Production files changed"
    save(out/f"provenance_{args.stage}.json",{"stage":args.stage,"config":CONFIG,"source_sha256":hashlib.sha256(source).hexdigest(),
         "previous_model_sha256":sha(PREVIOUS/"context_model.joblib"),"protected_files":len(paths),"production_unchanged":True,
         "baseline_notebook_sha256":notebook_hash,"elapsed_seconds":round(time.monotonic()-start,2)})
    if args.stage in ("all","report"):
        save(out/"provenance.json",{"stage_runs":[p.name for p in sorted(out.glob('provenance_*.json'))],"config":CONFIG})
        report(out);print("REPORT",out/"index.html",flush=True)


if __name__=="__main__":main()
