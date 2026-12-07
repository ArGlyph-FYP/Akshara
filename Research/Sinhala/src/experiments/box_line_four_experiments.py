"""Four isolated refinements of the selected two-pass border mask.

Train/validation writers stay fixed; new audit crop rectangles exclude earlier
targets. All candidates select existing source pixels. No generated ink,
recolouring, resizing, or production writes are used.
"""
from __future__ import annotations

import argparse
import ast
import hashlib
import importlib.util
import json
import shutil
import time
from pathlib import Path

import cv2
import joblib
import numpy as np
import pandas as pd
from scipy import ndimage
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import maximum_flow, breadth_first_order
from sklearn.ensemble import HistGradientBoostingClassifier
from threadpoolctl import threadpool_limits

spec = importlib.util.spec_from_file_location("multipass", Path(__file__).with_name("box_line_multipass.py"))
mp = importlib.util.module_from_spec(spec); spec.loader.exec_module(mp)
ctx, base = mp.ctx, mp.base
ROOT, INTER, PREVIOUS = mp.ROOT, mp.INTER, mp.OUT_DEFAULT
OUT = INTER / "experiments/box_lines_four_2026-12-06"
CONFIG = {"seed":20261209, "samples_per_case":224, "cache_version":1,
          "core_validation_limit_pct":.025, "core_validation_pen_limit_pct":.05,
          "core_audit_limit_pct":.05, "core_audit_pen_limit_pct":.10,
          "extra_soft_mass_validation_limit_pp":.005,
          "extra_soft_mass_audit_limit_pp":.01, "new_line_limit_pct":.10,
          "reference_policy":"standard", "reference_passes":2,
          "boosting":{"max_iter":100,"max_leaf_nodes":15,"learning_rate":.08,
                      "min_samples_leaf":40,"l2_regularization":4.0}}
OPTIONS = {
    "local_veto": [("conservative",.50,.35),("medium",.60,.45),("strong",.70,.55)],
    "boosted_residual": [("conservative",.10,.985),("medium",.25,.985),("strong",.40,.985)],
    "toner_contrast": [("conservative",.18,3.5),("medium",.14,2.5),("strong",.10,2.)],
    "graph_cut": [("conservative",.50,.18),("medium",.65,.25),("strong",.75,.35)]}


def save(path, value):
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False), encoding="utf-8")


def inference_digest(path):
    tree=ast.parse(path.read_text(encoding="utf-8"))
    names={"local_guard","graph_keep","source_state","predict_boost","refine","metrics","pool","select"}
    nodes=[n for n in tree.body if (isinstance(n,ast.FunctionDef) and n.name in names) or
           (isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id in ("CONFIG","OPTIONS") for t in n.targets))]
    return hashlib.sha256(ast.dump(ast.Module(body=nodes,type_ignores=[]),include_attributes=False).encode()).hexdigest()


def prepare(out, ext, frames):
    writers, old, templates = ctx.load_prepared(PREVIOUS)
    earlier = list(old)
    earlier += json.loads((mp.PREVIOUS / "cases.json").read_text())
    earlier += json.loads((PREVIOUS / "initial_narrow_context/cases.json").read_text())
    target = out / "targets"; target.mkdir(parents=True, exist_ok=True)
    manifest = [c for c in old if c["split"] != "test"]
    for c in manifest:
        shutil.copy2(PREVIOUS / "targets" / c["target"], target / c["target"])
    for layout, image in templates.items(): cv2.imwrite(str(out / f"scanned_border_{layout}.png"), image)
    for sid, meta in writers.items():
        if meta["split"] != "test": continue
        fr = frames.loc[meta["layout"]]
        colour = cv2.imread(str(INTER / "03_handwriting/colour" / f"{sid}.png"))
        mask = cv2.imread(str(INTER / "03_handwriting/masks" / f"{sid}.png"), 0)
        origins = {tuple(c["origin"]) for c in earlier if c["writer"] == sid}
        x0,y0,x1,y1 = ctx.frame_local(fr); candidates=[]
        for y in range(y0+150,y1-500,180):
            for x in range(x0+150,x1-484,240):
                if any(abs(x-a)<384 and abs(y-b)<384 for a,b in origins): continue
                ink = mask[y:y+384,x:x+384]>76
                if .035<ink.mean()<.23: candidates.append((int(ink[100:284,80:304].sum()),x,y))
        selected=[]
        for _,x,y in sorted(candidates, reverse=True):
            if any(abs(x-a)<384 and abs(y-b)<384 for a,b in selected): continue
            selected.append((x,y))
            if len(selected)==2: break
        assert len(selected)==2, sid
        for number,(x,y) in enumerate(selected,1):
            name=f"{sid}_round4_{number}.png"
            cv2.imwrite(str(target/name),colour[y:y+384,x:x+384])
            for orientation in ("horizontal","vertical"):
                for layout in ("A","B","C"):
                    for blend in ("multiply","opaque"):
                        case=f"{sid}_round4_{number}_{orientation}_{layout}_{blend}"
                        rng=np.random.default_rng(int(hashlib.sha256(case.encode()).hexdigest()[:8],16))
                        manifest.append({"case":case,"writer":sid,"split":"test","target":name,"origin":[x,y],
                                         "orientation":orientation,"template":layout,"blend":blend,
                                         "width_scale":float(rng.choice([.75,1.,1.25])),
                                         "opacity":float(rng.choice([.65,.85,1.])),"slope":float(rng.choice([-.01,0.,.01]))})
        print("FRESH NONOVERLAPPING TARGETS",sid,flush=True)
    save(out/"writers.json",writers); save(out/"cases.json",manifest)
    save(out/"preparation.json",{"excluded_prior_crop_rectangles":True,"target_size":[384,384],
         "splits":{s:sum(c["split"]==s for c in manifest) for s in ("train","validation","test")},
         "writers_previously_examined_on_other_crops":True})


def local_guard(before, proposed, dist, half, protected):
    """Accept deletions region by region; never roll back unrelated regions.

    Fixed processing order gives deterministic conservative behaviour. All
    regions are tested against already accepted edits, so combined cuts cannot
    bypass the connection/last-loop checks.
    """
    candidate=before.copy()
    proposed=proposed & (before>0) & ~protected & (np.abs(dist)<=half)
    count,labels,stats,_=cv2.connectedComponentsWithStats(proposed.astype(np.uint8),connectivity=8)
    accepted=vetoed=0
    for label in sorted(range(1,count),key=lambda n:(int(stats[n,cv2.CC_STAT_AREA]),n)):
        region=labels==label
        trial=candidate.copy(); trial[region]=0
        trial,_,_=mp.topology_restore(candidate,trial,dist,half,protected)
        trial,_,_=mp.preserve_last_hole(candidate,trial)
        # The original guards can restore only pixels proposed in this region.
        changed=region & (trial==0)
        accepted+=int(changed.sum()); vetoed+=int((region & ~changed).sum())
        candidate=trial
    assert np.array_equal(candidate[protected],before[protected])
    return candidate,{"accepted":accepted,"vetoed":vetoed,"regions":count-1}


def graph_keep(probability, active, dirty, fixed, threshold, smoothing):
    """Binary Potts min-cut, with stronger normal-to-border continuity.

    Source side means keep. Integer-scaled capacities use scipy's exact max
    flow, followed by reachability in the residual graph (not the flow graph).
    """
    yy,xx=np.nonzero(active); n=len(yy)
    keep=np.zeros(active.shape,bool)
    if not n: return keep
    ids=np.full(active.shape,-1,np.int32); ids[yy,xx]=np.arange(n)
    p=np.clip(probability[yy,xx],1e-5,1-1e-5)
    odds=np.log(p/(1-p))-np.log(threshold/(1-threshold))
    adjusted=1/(1+np.exp(-np.clip(odds,-15,15)))
    delete_cost=-np.log(1-adjusted); keep_cost=-np.log(adjusted)
    delete_cost[fixed[yy,xx]]=10000.; keep_cost[fixed[yy,xx]]=0
    rows=[np.full(n,n),np.arange(n)]; cols=[np.arange(n),np.full(n,n+1)]
    caps=[delete_cost,keep_cost]
    # Outside-band ink remains fixed and anchors normal-direction neighbours.
    for dy,dx,factor in ((1,0,2.0),(0,1,.45)):
        ay,ax=np.nonzero(active[:-dy or None,:-dx or None] & active[dy:,dx:])
        by,bx=ay+dy,ax+dx
        a,b=ids[ay,ax],ids[by,bx]
        difference=np.mean((dirty[ay,ax].astype(float)-dirty[by,bx].astype(float))**2,axis=1)
        weight=smoothing*factor*np.exp(-difference/(2*35**2))
        rows.extend([a,b]); cols.extend([b,a]); caps.extend([weight,weight])
    capacity=csr_matrix((np.maximum(1,np.round(np.concatenate(caps)*1000)).astype(np.int64),
                         (np.concatenate(rows),np.concatenate(cols))),shape=(n+2,n+2))
    flow=maximum_flow(capacity,n,n+1)
    residual=(capacity-flow.flow).tocsr(); residual.data=(residual.data>0).astype(np.int8); residual.eliminate_zeros()
    reachable=breadth_first_order(residual,n,directed=True,return_predecessors=False)
    reachable=reachable[reachable<n]; keep[yy[reachable],xx[reachable]]=True
    return keep


def source_state(dirty,alpha,baseline,dist,half,model,first,residual):
    states,_=mp.passes(dirty,alpha,baseline,dist,half,model,first,residual,"standard")
    ref=states[2]
    coords,original,p1,blue=mp.case_state(dirty,alpha,baseline,dist,half,model,first)
    features=mp.residual_features(dirty,ref,dist,half,model,coords,original,p1)
    p2=np.zeros(alpha.shape,np.float32)
    if len(coords[0]):p2[coords]=residual.predict_proba(features)[:,1]
    return ref,coords,features,p1,p2,blue


def make_cache(out,api,writers,cases,templates,first,residual,split):
    directory=out/"cache"/split;directory.mkdir(parents=True,exist_ok=True)
    selected=[c for c in cases if c["split"]==split]
    tree=ast.parse(Path(__file__).read_text(encoding="utf-8"))
    state_node=next(n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name=="source_state")
    state_hash=hashlib.sha256(ast.dump(state_node,include_attributes=False).encode()).hexdigest()
    identity={"version":CONFIG["cache_version"],"cases_sha256":mp.sha(out/"cases.json"),
              "writers_sha256":mp.sha(out/"writers.json"),
              "source_state_function_ast_sha256":state_hash,
              "models":[mp.sha(mp.PREVIOUS/"context_model.joblib"),mp.sha(PREVIOUS/"residual_model.joblib")],
              "reference_sources":[mp.sha(Path(m.__file__)) for m in (mp,ctx,base)],
              "targets":{name:mp.sha(out/"targets"/name) for name in sorted({c["target"] for c in selected})}}
    record=directory/"identity.json"
    if record.exists():
        assert json.loads(record.read_text())==identity,"Cache inputs changed; use a new experiment output folder"
    save(record,identity)
    rng=np.random.default_rng(CONFIG["seed"]); xs=[];ys=[];ws=[]
    for number,c in enumerate(selected,1):
        path=directory/f"{c['case']}.npz"
        if path.exists() and split!="train": continue
        meta=writers[c["writer"]]; model=ctx.model_from(meta)
        dirty,clean,line,gt,alpha,baseline,dist,half=mp.wide_case(c,meta,templates,out,api)
        ref,coords,features,p1,p2,blue=source_state(dirty,alpha,baseline,dist,half,model,first,residual)
        if split=="train":
            # Oversample pixels present in either baseline or reference: the
            # classifier must learn residual false positives and false cuts.
            eligible=np.flatnonzero((baseline[coords]>0)|(ref[coords]>0))
            n=min(CONFIG["samples_per_case"],len(eligible))
            selected_idx=rng.choice(eligible,n,replace=False)
            subset=tuple(a[selected_idx] for a in coords); target=(gt[subset]>0).astype(np.uint8)
            xs.append(features[selected_idx]);ys.append(target)
            ws.append(np.where(target,8. if meta["pen"]=="black" else 5.,1.))
        else:
            np.savez_compressed(path,dirty=dirty,clean=clean,line=line,gt=gt,alpha=alpha,baseline=baseline,
                                ref=ref,dist=dist,half=half,p1=p1,p2=p2,blue=blue,coords_y=coords[0],coords_x=coords[1])
        if number%24==0: print(f"CACHE {split} {number}/{len(selected)}",flush=True)
    if split=="train":
        x,y,w=np.concatenate(xs),np.concatenate(ys),np.concatenate(ws)
        print("TRAIN BOOSTING",x.shape,flush=True)
        with threadpool_limits(limits=6):
            model=HistGradientBoostingClassifier(**CONFIG["boosting"],early_stopping=True,
                      validation_fraction=.1,random_state=CONFIG["seed"],n_iter_no_change=10)
            model.fit(x,y,sample_weight=w)
        joblib.dump(model,out/"boosted_residual.joblib",compress=3)
        save(out/"training.json",{"samples":len(y),"features":x.shape[1],"iterations":int(model.n_iter_),
              "writers":[s for s,m in writers.items() if m["split"]=="train"],"config":CONFIG,
              "early_stopping":"internal training pixels only; external validation writers never fitted"})


def predict_boost(d,model,boost):
    coords=(d["coords_y"],d["coords_x"])
    if not len(coords[0]):return np.zeros(d["alpha"].shape,np.float32)
    original=mp.model_features(d["dirty"],d["dist"],d["half"],model,coords)
    x=mp.residual_features(d["dirty"],d["ref"],d["dist"],d["half"],model,coords,original,d["p1"])
    result=np.zeros(d["alpha"].shape,np.float32)
    with threadpool_limits(limits=6):result[coords]=boost.predict_proba(x)[:,1]
    return result


def refine(d,meta,family,option,p3=None,manual=None):
    _,a,b=option
    ref,baseline,dist,half,dirty=(d[k] for k in ("ref","baseline","dist","half","dirty"))
    p1,p2,blue=(d[k] for k in ("p1","p2","blue"))
    band=np.abs(dist)<=half
    protected=blue | ((ref>0)&(baseline==0))
    if manual is None:manual=np.zeros(ref.shape,bool)
    protected|=manual
    state=ref.copy(); restore=np.zeros(ref.shape,bool)
    if family=="local_veto": proposed=(p1<a)&(p2<b)
    elif family=="boosted_residual":
        proposed=(p3<a)&(p1<.75)&(p2<.65)
        # Only undo a deletion of a pixel already in the original baseline.
        # No new scan location or fabricated pixel can be added here.
        near=ndimage.distance_transform_edt(~(ref>.2))<=3
        restore=band&(baseline>0)&(ref==0)&near&(p3>b)&(p1>=.15)
        state[restore]=baseline[restore]
    elif family=="toner_contrast":
        darkness,q95,_,_=base.line_profile(dirty,d["alpha"],dist,half)
        if q95>=.78 or meta["core"]<q95+a:
            return state,{"accepted":0,"vetoed":0,"regions":0,"restored":0,"toner_q95":q95}
        strong=(darkness>q95+a)|blue
        halo=ndimage.distance_transform_edt(~strong)<=b
        lab=cv2.cvtColor(dirty,cv2.COLOR_BGR2LAB)[...,1:].astype(float)-128
        neutral=np.linalg.norm(lab,axis=2)<13
        proposed=(darkness<=q95+.025)&neutral&~halo&(p1<.8)&(p2<.7)
        # Toner separated from the page's darker pen can refine a broad manual
        # keep rectangle. Opaque black-on-black keep rectangles remain pinned.
        protected=blue|((ref>0)&(baseline==0))|(manual&~proposed)
    elif family=="graph_cut":
        active=(ref>0)&(np.abs(dist)<=half+2)
        fixed=protected|(np.abs(dist)>half)
        keep=graph_keep(np.maximum(p1,p2),active,dirty,fixed,a,b)
        proposed=~keep&(p1<.8)&(p2<.7)
    else:raise ValueError(family)
    state,notes=local_guard(state,proposed,dist,half,protected)
    notes["restored"]=int(restore.sum())
    assert np.array_equal(state[~band],ref[~band])
    assert np.array_equal(state[(ref>0)&(baseline==0)],ref[(ref>0)&(baseline==0)])
    return state,notes


def metrics(state,d):
    gt,base_alpha,band=d["gt"],d["baseline"],np.abs(d["dist"])<=d["half"]
    result=ctx.count_metrics(state,base_alpha,gt,d["line"],band)
    result.update({"target_ink_mass":float(gt[band].sum(dtype=np.float64)),
                   "new_lost_ink_mass":float(gt[band&(base_alpha>0)&(state==0)].sum(dtype=np.float64)),
                   "lost_ink_mass":float(gt[band&(state==0)].sum(dtype=np.float64)),
                   "faint_target_pixels":int((band&(gt>0)&(gt<=.30)).sum()),
                   "new_faint_damage":int((band&(gt>0)&(gt<=.30)&(base_alpha>0)&(state==0)).sum())})
    return result


def pool(rows):
    result=ctx.pooled(rows)
    for method,group in pd.DataFrame(rows).groupby("method"):
        r=result[method]
        for key in ("target_ink_mass","new_lost_ink_mass","lost_ink_mass","faint_target_pixels","new_faint_damage"):
            r[key]=float(group[key].sum())
        r["new_soft_mass_loss_pct"]=100*r["new_lost_ink_mass"]/max(r["target_ink_mass"],1)
        r["soft_mass_loss_pct"]=100*r["lost_ink_mass"]/max(r["target_ink_mass"],1)
        r["new_faint_damage_pct"]=100*r["new_faint_damage"]/max(r["faint_target_pixels"],1)
    return result


def evaluate(out,writers,cases,split,chosen=None):
    boost=joblib.load(out/"boosted_residual.joblib"); rows=[]; cards=[]
    selected=[c for c in cases if c["split"]==split]
    directory=out/split/"crops";directory.mkdir(parents=True,exist_ok=True)
    options=OPTIONS if split=="validation" else {f:[v["option"]] for f,v in chosen["families"].items()}
    for number,c in enumerate(selected,1):
        with np.load(out/"cache"/split/f"{c['case']}.npz") as data:d={k:data[k] for k in data.files}
        meta=writers[c["writer"]];model=ctx.model_from(meta); p3=predict_boost(d,model,boost)
        candidates={"current":d["baseline"],"reference_two_pass":d["ref"]}
        for family,opts in options.items():
            for option in opts:
                name=f"{family}_{option[0]}"
                state,notes=refine(d,meta,family,option,p3)
                candidates[name]=state
        for name,state in candidates.items():
            rows.append({"case":c["case"],"writer":c["writer"],"pen":meta["pen"],"method":name,**metrics(state,d)})
        if split=="test" and c["target"].endswith("_1.png") and c["blend"]=="opaque" and c["template"]=="A":
            images=[d["clean"],d["dirty"]];labels=["Known target","Added border"]
            for name,state in candidates.items():
                im=d["dirty"].copy();im[state==0]=255;images.append(im);labels.append(name)
            if c["orientation"]=="vertical":images=[im.transpose(1,0,2).copy() for im in images]
            # Two rows keep the original-scale stroke details readable.
            top=out/split/"crops"/f"{c['case']}_a.png";bottom=top.with_name(top.stem[:-1]+"b.png")
            base.panel(top,f"{c['writer']} | {meta['pen']} | target and reference",images[:4],labels[:4])
            base.panel(bottom,f"{c['writer']} | four refinements",images[4:],labels[4:])
            cards.extend([str(p.relative_to(out)).replace('\\','/') for p in (top,bottom)])
        if number%24==0:print(f"SCORE {split} {number}/{len(selected)}",flush=True)
    save(out/f"{split}_metrics.json",rows)
    summaries=pool(rows);summaries["by_pen"]={p:pool([r for r in rows if r["pen"]==p]) for p in ("blue","black")}
    save(out/f"{split}_summary.json",summaries)
    if cards:save(out/"test_cards.json",cards)
    return summaries


def select(out,summary):
    ref=summary["reference_two_pass"];families={};all_options=[]
    for family,options in OPTIONS.items():
        group=[]
        for option in options:
            name=f"{family}_{option[0]}";r=summary[name]
            pen_damage={p:summary["by_pen"][p][name]["new_damage_pct"] for p in ("blue","black")}
            extra_soft=r["new_soft_mass_loss_pct"]-ref["new_soft_mass_loss_pct"]
            added=100*r["new_line_pixels"]/max(r["line_only_pixels"],1)
            feasible=(r["new_damage_pct"]<=CONFIG["core_validation_limit_pct"] and
                      max(pen_damage.values())<=CONFIG["core_validation_pen_limit_pct"] and
                      extra_soft<=CONFIG["extra_soft_mass_validation_limit_pp"] and added<=CONFIG["new_line_limit_pct"])
            record={"family":family,"option":option,"method":name,"feasible":feasible,"extra_soft_loss_pp":extra_soft,
                    "pen_new_damage_pct":pen_damage,"added_line_pct":added,**r}
            group.append(record);all_options.append(record)
        valid=[r for r in group if r["feasible"]]
        best=min(valid or group,key=lambda r:(r["line_residue_pct"] if valid else r["new_damage_pct"],r["new_soft_mass_loss_pct"]))
        families[family]=best
    viable=[r for r in families.values() if r["feasible"] and r["line_remaining"]<ref["line_remaining"]]
    winner=min(viable,key=lambda r:(r["line_remaining"],r["new_lost_ink_mass"])) if viable else None
    chosen={"families":families,"winner":winner,"selection":"validation only; frozen before audit", "config":CONFIG}
    save(out/"validation_options.json",all_options);save(out/"selected.json",chosen)
    print("SELECTED",json.dumps({f:{k:r[k] for k in ('method','feasible','line_residue_pct','new_damage_pct','extra_soft_loss_pp')} for f,r in families.items()},indent=2),flush=True)
    print("WINNER",None if winner is None else winner["method"],flush=True)
    return chosen


def audit_decision(out,summary,chosen):
    name=chosen["winner"]["method"] if chosen["winner"] else None
    result={"winner":name,"passed":False,"reason":"no validation improvement within safety limits"}
    if name:
        r=summary[name];ref=summary["reference_two_pass"]
        pen={p:summary["by_pen"][p][name]["new_damage_pct"] for p in ("blue","black")}
        extra=r["new_soft_mass_loss_pct"]-ref["new_soft_mass_loss_pct"]
        passed=(r["new_damage_pct"]<=CONFIG["core_audit_limit_pct"] and
                max(pen.values())<=CONFIG["core_audit_pen_limit_pct"] and
                extra<=CONFIG["extra_soft_mass_audit_limit_pp"] and
                100*r["new_line_pixels"]/max(r["line_only_pixels"],1)<=CONFIG["new_line_limit_pct"] and
                r["line_remaining"]<ref["line_remaining"])
        result={"winner":name,"passed":passed,"pen_new_damage_pct":pen,"extra_soft_loss_pp":extra,
                "reason":"frozen candidate meets audit criteria" if passed else "frozen candidate failed audit; retain previous two-pass candidate"}
    save(out/"audit_decision.json",result);print("AUDIT DECISION",json.dumps(result,indent=2),flush=True)
    return result


def report(out):
    selected=json.loads((out/"selected.json").read_text());summary=json.loads((out/"test_summary.json").read_text())
    decision=json.loads((out/"audit_decision.json").read_text());rows=[]
    for name in ["current","reference_two_pass",*[v["method"] for v in selected["families"].values()]]:
        r=summary[name]
        rows.append(f'<tr><td>{name}</td><td>{r["line_residue_pct"]:.4f}%</td><td>{r["handwriting_loss_pct"]:.4f}%</td><td>{r["new_damage_pct"]:.4f}%</td><td>{r["new_soft_mass_loss_pct"]:.4f}%</td><td>{r["new_faint_damage_pct"]:.4f}%</td><td>{selected["families"].get(name.rsplit("_",1)[0],{}).get("feasible","—")}</td></tr>')
    cards=json.loads((out/"test_cards.json").read_text())
    figs=''.join(f'<figure><a href="{p}"><img loading="lazy" src="{p}" alt="Known-target comparison"></a></figure>' for p in cards)
    real_section=''
    if (out/"real_cards.json").exists():
        real=json.loads((out/"real_cards.json").read_text())
        real_rows=pd.DataFrame(json.loads((out/"real_metrics.json").read_text()))
        edits=''.join(f'<tr><td>{name}</td><td>{int(g.deleted_vs_two_pass.sum())}</td><td>{int(g.restored_vs_two_pass.sum())}</td></tr>' for name,g in real_rows.groupby("method")) if len(real_rows) else ''
        real_section='<h2>Real-scan comparisons</h2><p>Edit counts below are changes relative to two passes, not labelled handwriting loss. Methods that failed validation remain comparison panels only. Click a panel for its full resolution.</p><table><tr><th>Method</th><th>Further removed pixels</th><th>Baseline pixels retained again</th></tr>'+edits+'</table>'
        real_section+=''.join(f'<figure><figcaption>{c["id"]} | {c["pen"]}</figcaption><a href="{c["path"]}"><img loading="lazy" src="{c["path"]}" alt="Real border comparison"></a></figure>' for c in real)
    export_section=''
    if (out/"paragraph_export_verification.json").exists():
        export_section='<h2>Isolated review copies</h2><p><a href="candidate/paragraphs/index.html">All 400 anonymous paragraph review images</a>. Existing IDs, cuts, placement and unaffected display pixels are preserved. Production images are unchanged.</p>'
    text=f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Akshara: four border refinements</title>
<style>body{{font:16px/1.6 system-ui;background:#f2f6f8;color:#153346;margin:24px}}main{{max-width:1800px;margin:auto}}table{{border-collapse:collapse;background:white}}td,th{{padding:10px;border:1px solid #ddd;text-align:left}}img{{max-width:100%}}figure{{margin:20px 0;background:white;padding:10px}}.note{{padding:16px;background:#fff0ce}}</style><main>
<h1>Four border-removal experiments</h1><p>All start from the previous selected two-pass mask: local safety vetoes, a gradient-boosted residual classifier, toner/pen contrast, and a colour-weighted graph cut. Existing source pixels are kept or removed; no handwriting is generated or recoloured.</p>
<p class="note">{decision['reason']}. Validation winner: {decision['winner']}. Experimental review copies only; the production dataset and earlier experiments are unchanged.</p>
<h2>New crop audit</h2><p>360 cases / 15 writers excluded from training and validation. New 384-pixel target rectangles do not overlap earlier target rectangles from these writers. These writers have been examined on other crops in earlier rounds; this is not a wholly untouched study holdout. All four settings, and the winner, were frozen using 192 validation cases before audit scoring.</p>
<table><tr><th>Method</th><th>Line-only pixels left</th><th>Total core ink missing</th><th>New core ink loss</th><th>New weighted ink loss</th><th>New faint-edge loss</th><th>Validation safety passed</th></tr>{''.join(rows)}</table>
<p>Core ink = target alpha &gt;0.30. Weighted loss counts all positive target alpha, including faint edges. Faint loss counts alpha in (0,0.30]. Percentages are pooled in the synthetic line bands; different denominators mean these columns cannot be added. Damage is cumulative against the original eraser, and recovery cannot cancel it. This is not a whole-page accuracy estimate.</p>
<h2>Methods and selection</h2><ol><li>Local veto: test connected deletion regions separately, preserving substantial stroke connections and the last sizeable loop.</li><li>Boosted residual: a different classifier learns from the leftovers of two passes; it can also undo a previous deletion of an existing baseline pixel.</li><li>Toner contrast: erase neutral toner-like pixels only where the pen is clearly darker, with a protected halo around stronger pen evidence.</li><li>Graph cut: globally balance pixel confidence and neighbouring colour/normal continuity, followed by the same local connection checks.</li></ol>
<p>Validation limits: core damage ≤0.025%, each pen ≤0.05%, extra weighted loss ≤0.005 percentage points above two passes. Audit limits: 0.05%, 0.10%, and 0.01 points respectively. Added line-only pixels ≤0.10%. Limits were fixed before scoring.</p>
<p><a href="validation_options.json">Every validation setting</a> · <a href="selected.json">Frozen selection</a> · <a href="test_summary.json">Audit counts and pen groups</a> · <a href="audit_decision.json">Audit decision</a></p>
{export_section}{real_section}<h2>Known-target visual checks</h2>{figs}</main></html>'''
    (out/"index.html").write_text(text,encoding="utf-8")


def self_check():
    # Unary preference and a fixed handwriting seed on a tiny graph.
    active=np.ones((3,4),bool);p=np.full((3,4),.02);p[:,0]=.99
    fixed=np.zeros_like(active);fixed[1,3]=True
    keep=graph_keep(p,active,np.zeros((3,4,3),np.uint8),fixed,.5,.01)
    assert keep[:,0].all() and keep[1,3] and not keep[:,1:3].any()
    # A cut spanning a real bridge is vetoed; a separate spur can be removed.
    before=np.zeros((35,60),np.float32);before[4:31,10:15]=1;before[4:31,40:45]=1
    before[16:19,10:45]=1;before[17:19,46:53]=1
    dist=np.broadcast_to(np.arange(-17,18)[:,None],before.shape);half=np.full((1,60),3.)
    proposed=np.zeros_like(before,bool);proposed[16:19,25:28]=True;proposed[17:19,49:53]=True
    after,_=local_guard(before,proposed,dist,half,np.zeros_like(proposed))
    assert np.all(after[16:19,25:28]>0) and not after[17:19,49:53].any()
    print("SELF CHECKS: min-cut labels, pinned seeds and local safety veto pass",flush=True)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stage",choices=["prepare","train","validate","test","report","check","all"],default="all")
    parser.add_argument("--out",type=Path,default=OUT)
    args=parser.parse_args();out=args.out.resolve();allowed=(INTER/"experiments").resolve()
    assert out.is_relative_to(allowed) and out!=allowed
    assert not any(out.is_relative_to(p.resolve()) for p in (PREVIOUS,mp.PREVIOUS,ctx.PRIOR))
    out.mkdir(parents=True,exist_ok=True);start=time.monotonic();self_check()
    if args.stage=="check":return
    api,ext,frames,notebook_hash=ctx.geometry()
    paths=[*sorted((ROOT/"data/01_raw").glob("*.png")),*sorted((INTER/"02_registered").glob("*.png")),
           *sorted((INTER/"03_handwriting/colour").glob("*.png")),*sorted((INTER/"03_handwriting/masks").glob("*.png")),
           *sorted((ROOT/"data/03_processed/display_v2/paragraphs").glob("*.png")),INTER/"03_handwriting/extraction_log.csv",ROOT/"configs/display_v2.json"]
    before=[base.fingerprint(p) for p in paths]
    (out/f"source_{args.stage}.py").write_bytes(Path(__file__).read_bytes())
    if args.stage in ("prepare","all"):prepare(out,ext,frames)
    writers,cases,templates=ctx.load_prepared(out)
    if args.stage in ("train","validate","test","all"):
        first=joblib.load(mp.PREVIOUS/"context_model.joblib");residual=joblib.load(PREVIOUS/"residual_model.joblib")
        # Small strip predictions avoid joblib worker warning-filter races on
        # Python 3.14. Tree weights and float32 probability maps are unchanged.
        first.n_jobs=residual.n_jobs=1
    if args.stage in ("train","all"):make_cache(out,api,writers,cases,templates,first,residual,"train")
    if args.stage in ("validate","all"):
        make_cache(out,api,writers,cases,templates,first,residual,"validation")
        chosen=select(out,evaluate(out,writers,cases,"validation"))
        save(out/"selection_freeze.json",{"selected_sha256":mp.sha(out/"selected.json"),"source_sha256":mp.sha(Path(__file__)),
             "validation_source_snapshot":f"source_{args.stage}.py","inference_ast_sha256":inference_digest(Path(__file__)),
             "boost_model_sha256":mp.sha(out/"boosted_residual.joblib"),"audit_metrics_existed":(out/"test_metrics.json").exists()})
    if args.stage in ("test","all"):
        chosen=json.loads((out/"selected.json").read_text());freeze=json.loads((out/"selection_freeze.json").read_text())
        assert freeze["selected_sha256"]==mp.sha(out/"selected.json")
        assert freeze["boost_model_sha256"]==mp.sha(out/"boosted_residual.joblib")
        assert inference_digest(Path(__file__))==inference_digest(out/freeze.get("validation_source_snapshot","source_validate.py")),"Inference changed after validation; start a new experiment"
        make_cache(out,api,writers,cases,templates,first,residual,"test")
        audit_decision(out,evaluate(out,writers,cases,"test",chosen),chosen)
    if args.stage in ("report","all"):report(out)
    assert before==[base.fingerprint(p) for p in paths],"Production files changed"
    save(out/f"provenance_{args.stage}.json",{"stage":args.stage,"config":CONFIG,"source_sha256":mp.sha(Path(__file__)),
          "models_sha256":[mp.sha(mp.PREVIOUS/"context_model.joblib"),mp.sha(PREVIOUS/"residual_model.joblib")],
          "protected_files":len(paths),"production_unchanged":True,"baseline_notebook_sha256":notebook_hash,
          "elapsed_seconds":round(time.monotonic()-start,2)})


if __name__=="__main__":main()
