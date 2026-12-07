"""Seek more border removal with no increase in measured handwriting loss.

Combine confidence halos, conservative baseline-pixel recovery and selective
toner cleanup. Select on validation writers only, then audit on new crops.
Production data and every preceding experiment are read-only.
"""
from __future__ import annotations
import argparse
import ast
import hashlib
import importlib.util
import json
import shutil
import sys
import time
from pathlib import Path
from types import SimpleNamespace

import cv2
import joblib
import numpy as np
import pandas as pd
from scipy import ndimage

spec=importlib.util.spec_from_file_location("four",Path(__file__).with_name("box_line_four_experiments.py"))
four=importlib.util.module_from_spec(spec);spec.loader.exec_module(four)
mp,ctx,base=four.mp,four.ctx,four.base
ROOT,INTER=mp.ROOT,mp.INTER
PRIOR=four.OUT
PREVIOUS=mp.OUT_DEFAULT  # the common two-pass source state, not a new output
OUT=INTER/"experiments/box_lines_precision_2026-12-06"
CONFIG={"seed":20261210,"core_validation_limit_pct":.025,"pen_validation_limit_pct":.05,
        "core_audit_limit_pct":.05,"pen_audit_limit_pct":.10,
        "new_line_limit_pct":.10,"preferred_loss_margin":.95,
        "halo_seed_p1":.85,"halo_seed_p3":.97,"manual_window_width":48,
        "manual_window_extra_normal":12,"evaluation_version":2,
        "toner_column_peak_quantile":.90,"toner_clean_column_quantile":.35,"toner_peak_tolerance":.02,
        "baseline_name":"previous_boost"}
OPTIONS=[{"id":f"h{str(halo).replace('.','p')}_m{int(margin*100)}_w{str(width).replace('.','p')}",
          "halo":halo,"margin":margin,"toner_halo":width}
         for halo in (0.,1.,1.5) for margin in (.14,.22) for width in (2.5,4.,6.)]
save=four.save
predict_boost=four.predict_boost


def inference_digest(path):
    names={"prepare_evidence","refine","select","make_manual","add_keep_cases","nonregression","audit","toner_profile"}
    tree=ast.parse(path.read_text(encoding="utf-8"))
    nodes=[n for n in tree.body if (isinstance(n,ast.FunctionDef) and n.name in names) or
           (isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id in ("CONFIG","OPTIONS") for t in n.targets))]
    text=ast.dump(ast.Module(body=nodes,type_ignores=[]),include_attributes=False)
    return hashlib.sha256((text+four.inference_digest(Path(four.__file__))).encode()).hexdigest()


def prepare(out,ext,frames):
    writers,old,templates=ctx.load_prepared(PRIOR)
    excluded=old+json.loads((PREVIOUS/"cases.json").read_text())+json.loads((mp.PREVIOUS/"cases.json").read_text())+json.loads((PREVIOUS/"initial_narrow_context/cases.json").read_text())
    manifest=[c for c in old if c["split"]!="test"]
    targets=out/"targets";targets.mkdir(parents=True,exist_ok=True)
    for name in {c["target"] for c in manifest}:shutil.copy2(PRIOR/"targets"/name,targets/name)
    for layout,image in templates.items():cv2.imwrite(str(out/f"scanned_border_{layout}.png"),image)
    shutil.copy2(PRIOR/"boosted_residual.joblib",out/"boosted_residual.joblib")
    for sid,meta in writers.items():
        if meta["split"]!="test":continue
        fr=frames.loc[meta["layout"]]
        colour=cv2.imread(str(INTER/"03_handwriting/colour"/f"{sid}.png"))
        mask=cv2.imread(str(INTER/"03_handwriting/masks"/f"{sid}.png"),0)
        origins={tuple(c["origin"]) for c in excluded if c["writer"]==sid}
        x0,y0,x1,y1=ctx.frame_local(fr);candidates=[]
        for y in range(y0+140,y1-500,170):
            for x in range(x0+140,x1-484,230):
                if any(abs(x-a)<384 and abs(y-b)<384 for a,b in origins):continue
                ink=mask[y:y+384,x:x+384]>76
                if .03<ink.mean()<.23:candidates.append((int(ink[100:284,80:304].sum()),x,y))
        selected=[]
        for _,x,y in sorted(candidates,reverse=True):
            if any(abs(x-a)<384 and abs(y-b)<384 for a,b in selected):continue
            selected.append((x,y))
            if len(selected)==2:break
        assert len(selected)==2,sid
        for number,(x,y) in enumerate(selected,1):
            name=f"{sid}_precision_{number}.png";cv2.imwrite(str(targets/name),colour[y:y+384,x:x+384])
            for orientation in ("horizontal","vertical"):
                for layout in ("A","B","C"):
                    for blend in ("multiply","opaque"):
                        case=f"{sid}_precision_{number}_{orientation}_{layout}_{blend}"
                        rng=np.random.default_rng(int(hashlib.sha256(case.encode()).hexdigest()[:8],16))
                        manifest.append({"case":case,"writer":sid,"split":"test","target":name,"origin":[x,y],
                            "orientation":orientation,"template":layout,"blend":blend,
                            "width_scale":float(rng.choice([.75,1.,1.25])),"opacity":float(rng.choice([.65,.85,1.])),"slope":float(rng.choice([-.01,0.,.01]))})
        print("NEW PRECISION TARGETS",sid,flush=True)
    manifest=add_keep_cases(manifest,writers)
    save(out/"writers.json",writers);save(out/"cases.json",manifest)
    save(out/"preparation.json",{"new_target_rectangles_exclude_all_earlier_targets":True,
        "audit_cases":sum(c["split"]=="test" for c in manifest),"audit_writers":15,"same_writers_previously_examined_on_other_crops":True,
        "manual_keep_variants":"one additional source-selected keep-window case per black-pen base case",
        "no_new_model_training":True,"model_sha256":mp.sha(out/"boosted_residual.joblib")})


def add_keep_cases(cases,writers):
    result=list(cases)
    for c in cases:
        if c["split"] not in ("validation","test") or writers[c["writer"]]["pen"]!="black":continue
        result.append({**c,"case":c["case"]+"_keep","parent_case":c["case"],"manual_keep":True})
    return result


def make_manual(d):
    """A 48-pixel keep window selected from visible source-side ink, not truth."""
    dist,half=d["dist"],d["half"]
    near=(np.abs(dist)>half+2)&(np.abs(dist)<=half+22)&(d["baseline"]>.3)
    score=ndimage.uniform_filter1d(near.sum(axis=0).astype(float),size=31)
    centre=30+int(np.argmax(score[30:-30]))
    along=np.abs(np.arange(dist.shape[1])-centre)<=CONFIG["manual_window_width"]//2
    return (np.abs(dist)<=half+CONFIG["manual_window_extra_normal"])&along[None,:]


def toner_profile(dirty,dist,half):
    """Estimate toner from low-peak columns; handwriting cannot set its tail.

    Selection reads the source image only. It never reads the known synthetic
    border or target. The original high-tail estimate was contaminated by ink
    in short, densely written strips.
    """
    darkness=1-dirty.min(axis=2).astype(np.float32)/255
    band=np.abs(dist)<=half
    peak=np.nanquantile(np.where(band,darkness,np.nan),CONFIG["toner_column_peak_quantile"],axis=0)
    clean=peak<=np.quantile(peak,CONFIG["toner_clean_column_quantile"])+CONFIG["toner_peak_tolerance"]
    sample=darkness[band&clean[None,:]]
    return darkness,float(np.quantile(sample,.95)) if sample.size else 1.


def prepare_evidence(d,p3):
    """Evidence uses only source pixels and frozen model probabilities."""
    ref,baseline,dist,half,dirty=(d[k] for k in ("ref","baseline","dist","half","dirty"))
    p1,p2,blue=(d[k] for k in ("p1","p2","blue"))
    seed=(ref>.3)&((p1>=CONFIG["halo_seed_p1"])|(p3>=CONFIG["halo_seed_p3"])|blue)
    distance=ndimage.distance_transform_edt(~seed) if seed.any() else np.full(ref.shape,1e6)
    darkness,q95=toner_profile(dirty,dist,half)
    lab=cv2.cvtColor(dirty,cv2.COLOR_BGR2LAB)[...,1:].astype(float)-128
    neutral=np.linalg.norm(lab,axis=2)<13
    return {"distance":distance,"darkness":darkness,"neutral":neutral,"q95":q95}


def refine(d,meta,family,option,p3=None,manual=None):
    if family=="previous_boost":
        if "prior" in d:return d["prior"].copy(),{}
        state,notes=four.refine(d,meta,"boosted_residual",("strong",.4,.985),p3,manual)
        d["prior"]=state.copy()
        return state,notes
    ref,baseline,dist,half=(d[k] for k in ("ref","baseline","dist","half"))
    band=np.abs(dist)<=half
    if manual is None:manual=np.zeros(ref.shape,bool)
    e=d.get("precision_evidence")
    if e is None:e=prepare_evidence(d,p3)
    halo=(e["distance"]<=option["halo"])&(ref>0) if option["halo"]>0 else np.zeros(ref.shape,bool)
    # Start with exactly the previous candidate; restore only old reference
    # pixels in a chosen confidence halo, then refine grey manual keep areas.
    if "prior" in d:state,notes=d["prior"].copy(),{}
    else:state,notes=four.refine(d,meta,"boosted_residual",("strong",.4,.985),p3,manual)
    restored=halo&(state==0);state[restored]=ref[restored]
    grey=e["q95"]<.78 and meta["core"]>=e["q95"]+option["margin"]
    strong=(e["darkness"]>e["q95"]+option["margin"])|d["blue"]
    separation=ndimage.distance_transform_edt(~strong) if strong.any() else np.full(ref.shape,1e6)
    toner=manual&(e["darkness"]<=e["q95"]+.025)&e["neutral"]&(separation>option["toner_halo"])&~halo if grey else np.zeros(ref.shape,bool)
    # A broad keep rectangle can be refined only by independently separated
    # grey toner. Opaque/manual black-on-black regions stay protected.
    fixed=d["blue"]|((ref>0)&(baseline==0))|halo|(manual&~toner)
    state,clean_notes=four.local_guard(state,toner,dist,half,fixed)
    notes.update({"toner_"+k:v for k,v in clean_notes.items()})
    notes["baseline_pixels_restored"]=int(restored.sum())
    notes["toner_proposals"]=int((toner&band&(ref>0)).sum())
    assert np.array_equal(state[~band],ref[~band])
    pinned=(ref>0)&(baseline==0)
    assert np.array_equal(state[pinned],ref[pinned])
    return state,notes


def cache(out,api,writers,cases,templates,split):
    boost=joblib.load(out/"boosted_residual.joblib")
    directory=out/"cache2"/split;directory.mkdir(parents=True,exist_ok=True)
    identity={"cases":mp.sha(out/"cases.json"),"writers":mp.sha(out/"writers.json"),"boost":mp.sha(out/"boosted_residual.joblib"),
              "first":mp.sha(mp.PREVIOUS/"context_model.joblib"),"residual":mp.sha(PREVIOUS/"residual_model.joblib"),
              "previous_inference":four.inference_digest(Path(four.__file__))}
    record=directory/"identity.json"
    if record.exists():assert json.loads(record.read_text())==identity,"Cache identity changed; use a new output folder"
    save(record,identity)
    first=residual=None
    selected=[c for c in cases if c["split"]==split]
    for number,c in enumerate(selected,1):
        path=directory/f"{c['case']}.npz"
        if path.exists():continue
        meta=writers[c["writer"]];model=ctx.model_from(meta)
        free=out/"cache"/split/f"{c.get('parent_case',c['case'])}.npz"
        if free.exists():
            with np.load(free) as z:d={k:z[k] for k in z.files if k not in ("p3","prior")}
        elif split=="validation":
            with np.load(PRIOR/"cache/validation"/f"{c.get('parent_case',c['case'])}.npz") as z:d={k:z[k] for k in z.files}
        else:
            if first is None:
                first=joblib.load(mp.PREVIOUS/"context_model.joblib");residual=joblib.load(PREVIOUS/"residual_model.joblib");first.n_jobs=residual.n_jobs=1
            dirty,clean,line,gt,alpha,baseline,dist,half=mp.wide_case(c,meta,templates,out,api)
            ref,coords,features,p1,p2,blue=four.source_state(dirty,alpha,baseline,dist,half,model,first,residual)
            d={"dirty":dirty,"clean":clean,"line":line,"gt":gt,"alpha":alpha,"baseline":baseline,
               "ref":ref,"dist":dist,"half":half,"p1":p1,"p2":p2,"blue":blue,"coords_y":coords[0],"coords_x":coords[1]}
        manual=make_manual(d) if c.get("manual_keep") else np.zeros(d["ref"].shape,bool)
        if c.get("manual_keep"):
            if first is None:
                first=joblib.load(mp.PREVIOUS/"context_model.joblib");residual=joblib.load(PREVIOUS/"residual_model.joblib");first.n_jobs=residual.n_jobs=1
            baseline=d["baseline"].copy();baseline[manual]=d["alpha"][manual]
            d["baseline"]=baseline
            states,_=mp.passes(d["dirty"],d["alpha"],baseline,d["dist"],d["half"],model,first,residual,"standard",manual)
            d["ref"]=states[2]
            coords,features,p1,blue=mp.case_state(d["dirty"],d["alpha"],baseline,d["dist"],d["half"],model,first)
            p2=np.zeros(baseline.shape,np.float32)
            if len(coords[0]):p2[coords]=residual.predict_proba(mp.residual_features(d["dirty"],d["ref"],d["dist"],d["half"],model,coords,features,p1))[:,1]
            d.update(p1=p1,p2=p2,blue=blue,coords_y=coords[0],coords_x=coords[1])
        p3=predict_boost(d,model,boost)
        prior,_=refine(d,meta,"previous_boost",None,p3,manual)
        d.update(p3=p3,prior=prior,manual=manual)
        np.savez_compressed(path,**d)
        if number%24==0:print(f"CACHE PRECISION {split} {number}/{len(selected)}",flush=True)


def evaluate(out,writers,cases,split,options):
    rows=[];cards=[];directory=out/split/"crops";directory.mkdir(parents=True,exist_ok=True)
    selected=[c for c in cases if c["split"]==split]
    for number,c in enumerate(selected,1):
        with np.load(out/"cache2"/split/f"{c['case']}.npz") as z:d={k:z[k] for k in z.files}
        d["precision_evidence"]=prepare_evidence(d,d["p3"])
        meta=writers[c["writer"]]
        states={"original":d["baseline"],"two_pass":d["ref"],"previous_boost":d["prior"]}
        for option in options:states[option["id"]]=refine(d,meta,"precision",option,d["p3"],d["manual"])[0]
        for name,state in states.items():
            rows.append({"case":c["case"],"writer":c["writer"],"pen":meta["pen"],"scenario":"keep_window" if c.get("manual_keep") else "ordinary","method":name,**four.metrics(state,d)})
        if options and split=="test" and c["target"].endswith("_1.png") and c["template"]=="A" and c["blend"]=="opaque":
            images=[d["clean"],d["dirty"]];labels=["Known target","Added line"]
            for name in ("previous_boost",options[0]["id"]):
                im=d["dirty"].copy();im[states[name]==0]=255;images.append(im);labels.append("Previous best" if name=="previous_boost" else "Precision candidate")
            if c["orientation"]=="vertical":images=[im.transpose(1,0,2).copy() for im in images]
            name=c["case"]+".png";base.panel(directory/name,f"{c['writer']} | {meta['pen']} | new crop",images,labels)
            cards.append(f"test/crops/{name}")
        if number%24==0:print(f"SCORE PRECISION {split} {number}/{len(selected)}",flush=True)
    save(out/f"{split}_metrics.json",rows)
    result=four.pool(rows);result["by_pen"]={p:four.pool([r for r in rows if r["pen"]==p]) for p in ("blue","black")}
    result["by_scenario"]={p:four.pool([r for r in rows if r["scenario"]==p]) for p in ("ordinary","keep_window")}
    save(out/f"{split}_summary.json",result)
    if split=="test":save(out/"test_cards.json",cards)
    return result


def nonregression(r,ref):
    return all(r[k]<=ref[k]+1e-9 for k in ("new_damage_pct","new_soft_mass_loss_pct","new_faint_damage_pct","handwriting_loss_pct","soft_mass_loss_pct"))


def select(out,summary):
    ref=summary["previous_boost"];candidates=[]
    for option in OPTIONS:
        r=summary[option["id"]]
        pen={p:summary["by_pen"][p][option["id"]] for p in ("blue","black")}
        feasible=(nonregression(r,ref) and all(nonregression(pen[p],summary["by_pen"][p]["previous_boost"]) for p in pen)
                  and r["new_lost_ink_mass"]<ref["new_lost_ink_mass"]-1e-9
                  and r["line_remaining"]<ref["line_remaining"] and r["new_damage_pct"]<=CONFIG["core_validation_limit_pct"]
                  and max(p["new_damage_pct"] for p in pen.values())<=CONFIG["pen_validation_limit_pct"])
        margin=all(r[k]<=ref[k]*CONFIG["preferred_loss_margin"]+1e-9 for k in ("new_damage_pct","new_soft_mass_loss_pct","new_faint_damage_pct"))
        candidates.append({"method":option["id"],"option":option,"feasible":feasible,"preferred_loss_margin_met":margin,**r})
    valid=[r for r in candidates if r["feasible"]]
    preferred=[r for r in valid if r["preferred_loss_margin_met"]]
    winner=min(preferred or valid,key=lambda r:(r["line_remaining"],r["new_lost_ink_mass"])) if valid else None
    selected={"winner":winner,"families":{"previous_boost":{"method":"previous_boost","option":None,"feasible":True}},
              "selection":"validation only; no loss regression pooled or within either pen group","config":CONFIG}
    if winner:selected["families"]["precision"]={"method":winner["method"],"option":winner["option"],"feasible":True}
    save(out/"validation_options.json",candidates);save(out/"selected.json",selected)
    print("PRECISION VALIDATION",json.dumps({"feasible":len(valid),"preferred":len(preferred),"winner":winner},indent=2),flush=True)
    return selected


def audit(out,summary,selected):
    winner=selected["winner"];decision={"winner":None,"passed":False,"reason":"No validation candidate improved removal without increasing loss"}
    if winner:
        name=winner["method"];r=summary[name];ref=summary["previous_boost"]
        pen_ok={p:nonregression(summary["by_pen"][p][name],summary["by_pen"][p]["previous_boost"]) for p in ("blue","black")}
        passed=(nonregression(r,ref) and all(pen_ok.values()) and r["line_remaining"]<ref["line_remaining"]
                and r["new_lost_ink_mass"]<ref["new_lost_ink_mass"]-1e-9
                and r["new_damage_pct"]<=CONFIG["core_audit_limit_pct"]
                and max(summary["by_pen"][p][name]["new_damage_pct"] for p in pen_ok)<=CONFIG["pen_audit_limit_pct"]
                and 100*r["new_line_pixels"]/max(r["line_only_pixels"],1)<=CONFIG["new_line_limit_pct"])
        decision={"winner":name,"passed":passed,"pen_nonregression":pen_ok,"pooled_nonregression":nonregression(r,ref),
                  "reason":"More line removal with no measured loss increase" if passed else "Audit did not confirm improvement on both objectives; retain previous candidate"}
    save(out/"audit_decision.json",decision);print("PRECISION AUDIT",json.dumps(decision,indent=2),flush=True)
    return decision


def real(out,export=False,paragraphs=False):
    spec=importlib.util.spec_from_file_location("review",Path(__file__).with_name("box_line_four_review.py"))
    review=importlib.util.module_from_spec(spec);spec.loader.exec_module(review)
    review.four=SimpleNamespace(PREVIOUS=PREVIOUS,OUT=out,save=save,inference_digest=inference_digest,
                               predict_boost=predict_boost,refine=refine,__file__=__file__)
    review.run(out,export=export)
    if paragraphs:
        assert export
        review.paragraphs(out)
        p=out/"candidate/paragraphs/index.html"
        p.write_text(p.read_text(encoding="utf-8").replace("Four-experiment paragraph review","Precision paragraph review").replace("Four-method comparison report","Precision comparison report"),encoding="utf-8")


def report(out):
    selected=json.loads((out/"selected.json").read_text());summary=json.loads((out/"test_summary.json").read_text());decision=json.loads((out/"audit_decision.json").read_text())
    rows=[]
    names=["original","two_pass","previous_boost"]+([selected["winner"]["method"]] if selected["winner"] else [])
    for name in names:
        r=summary[name];rows.append(f'<tr><td>{name}</td><td>{r["line_residue_pct"]:.4f}%</td><td>{r["new_damage_pct"]:.5f}%</td><td>{r["new_soft_mass_loss_pct"]:.5f}%</td><td>{r["new_faint_damage_pct"]:.4f}%</td><td>{r["handwriting_loss_pct"]:.4f}%</td></tr>')
    figures=''.join(f'<figure><a href="{p}"><img loading="lazy" src="{p}" alt="Known target comparison"></a></figure>' for p in json.loads((out/"test_cards.json").read_text()))
    real_section=''
    if (out/"real_cards.json").exists():
        real_section='<h2>Actual scan comparisons</h2><p>Before/after panels compare the previous boosted candidate with the new candidate. Pixel edits are not labelled real handwriting loss.</p>'
        real_section+=''.join(f'<figure><figcaption>{c["id"]} | {c["pen"]}</figcaption><a href="{c["path"]}"><img loading="lazy" src="{c["path"]}" alt="Actual border comparison"></a></figure>' for c in json.loads((out/"real_cards.json").read_text()))
    gallery='<p><a href="candidate/paragraphs/index.html">All 400 paragraph review copies</a></p>' if (out/"candidate/paragraphs/index.html").exists() else ''
    if (out/"pixel_verification.json").exists():
        checks=json.loads((out/"pixel_verification.json").read_text())
        gallery+=f'<p>Verified 200 page review copies: {checks["additional_deletions_vs_previous"]} further pixels removed inside protected black-pen areas and {checks["pixels_reinstated_vs_previous"]} original pixels reinstated. These edit counts are not labelled real handwriting loss. Retained RGB and masks are exact. <a href="pixel_verification.json">Pixel checks</a></p>'
    scenario_rows=''
    if selected["winner"]:
        for name,group in summary["by_scenario"].items():
            a,b=group["previous_boost"],group[selected["winner"]["method"]]
            scenario_rows+=f'<tr><td>{name}</td><td>{a["cases"]}</td><td>{a["line_residue_pct"]:.4f}% → {b["line_residue_pct"]:.4f}%</td><td>{a["new_soft_mass_loss_pct"]:.5f}% → {b["new_soft_mass_loss_pct"]:.5f}%</td></tr>'
    text=f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Akshara precision border cleanup</title>
<style>body{{font:16px/1.6 system-ui;background:#f2f6f8;color:#183346;margin:24px}}main{{max-width:1700px;margin:auto}}table{{border-collapse:collapse;background:white}}td,th{{padding:10px;border:1px solid #ddd;text-align:left}}figure{{margin:20px 0;background:white;padding:10px}}img{{max-width:100%}}.note{{padding:16px;background:#fff0ce}}</style><main>
<h1>Less handwriting loss and more line removal</h1><p class="note">{decision['reason']}. Validation selection: {decision['winner']}. Audit passed: {decision['passed']}. Experimental copies; production images and previous experiments are unchanged.</p>{gallery}
<p>The new method protects existing pixels near confident handwriting, can reinstate likely mistaken baseline cuts, and removes grey toner only when pen/print contrast is clear. Opaque black-on-black manual regions remain protected. No generated pixels, recolouring, resizing or global stroke normalization.</p>
<h2>Paired audit on new crop rectangles</h2><p>{summary['previous_boost']['cases']} controlled cases / 15 writers excluded from training and validation, with new 384-pixel crops that do not overlap earlier targets. These writers have been examined on other crops before. The {len(OPTIONS)} settings use validation labels only. An additional source-selected keep window is tested for each black-pen case, reflecting actual manually protected crossings. All ordinary cases remain included and are reported separately. The selected mask and thresholds are frozen before the new audit.</p>
<table><tr><th>Method</th><th>Line pixels left</th><th>New core loss</th><th>New weighted ink loss</th><th>New faint-edge loss</th><th>Total core ink missing</th></tr>{''.join(rows)}</table>
<p>Percentages apply to synthetic contact bands, not whole-page accuracy. Core ink is target alpha &gt;0.30; weighted loss includes all positive alpha; faint edges are alpha in (0,0.30]. These denominators differ. Damage is measured against the same original eraser. Both pooled and each pen group's new core, weighted, faint and total loss must not increase against the previous boosted candidate, while residual line pixels decrease. Absolute audit limits remain 0.05% core loss and 0.10% within each pen group.</p>
<h3>Same ordinary cases and added keep-window cases, separately</h3><table><tr><th>Scenario</th><th>Cases</th><th>Line residue: previous → new</th><th>Weighted loss: previous → new</th></tr>{scenario_rows}</table>
<p><a href="validation_options.json">All validation settings</a> · <a href="selected.json">Frozen selection</a> · <a href="test_summary.json">Paired counts and pen groups</a> · <a href="audit_decision.json">Audit decision</a></p>{real_section}<h2>Known-target visual checks</h2>{figures}</main></html>'''
    (out/"index.html").write_text(text,encoding="utf-8")


def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("--out",type=Path,default=OUT)
    parser.add_argument("--stage",choices=["prepare","validate","test","real","export","report","all"],default="all")
    args=parser.parse_args();out=args.out.resolve();allowed=(INTER/"experiments").resolve()
    assert out.is_relative_to(allowed) and out!=allowed
    assert not any(out.is_relative_to(p.resolve()) for p in (PRIOR,PREVIOUS,mp.PREVIOUS,ctx.PRIOR))
    out.mkdir(parents=True,exist_ok=True);start=time.monotonic()
    paths=[*sorted((ROOT/"data/01_raw").glob("*.png")),*sorted((INTER/"02_registered").glob("*.png")),
           *sorted((INTER/"03_handwriting/colour").glob("*.png")),*sorted((INTER/"03_handwriting/masks").glob("*.png")),
           *sorted((ROOT/"data/03_processed/display_v2/paragraphs").glob("*.png")),
           *sorted((PRIOR/"candidate/colour").glob("*.png")),*sorted((PRIOR/"candidate/masks").glob("*.png")),ROOT/"configs/display_v2.json"]
    before=[base.fingerprint(p) for p in paths];(out/f"source_{args.stage}.py").write_bytes(Path(__file__).read_bytes())
    api,ext,frames,h=ctx.geometry()
    if args.stage in ("prepare","all"):prepare(out,ext,frames)
    writers,cases,templates=ctx.load_prepared(out)
    if args.stage in ("validate","all"):
        cache(out,api,writers,cases,templates,"validation");selected=select(out,evaluate(out,writers,cases,"validation",OPTIONS))
        save(out/"selection_freeze.json",{"selected_sha256":mp.sha(out/"selected.json"),"inference_digest":inference_digest(Path(__file__)),
              "audit_existed":(out/"test_metrics.json").exists(),"boost_sha256":mp.sha(out/"boosted_residual.joblib")})
    if args.stage in ("test","all"):
        selected=json.loads((out/"selected.json").read_text());freeze=json.loads((out/"selection_freeze.json").read_text())
        assert freeze["selected_sha256"]==mp.sha(out/"selected.json") and freeze["inference_digest"]==inference_digest(Path(__file__))
        assert freeze["boost_sha256"]==mp.sha(out/"boosted_residual.joblib")
        cache(out,api,writers,cases,templates,"test")
        options=[selected["winner"]["option"]] if selected["winner"] else []
        audit(out,evaluate(out,writers,cases,"test",options),selected)
    if args.stage in ("real","all"):real(out)
    if args.stage=="export":real(out,True,True)
    if args.stage in ("report","all","real","export"):report(out)
    assert before==[base.fingerprint(p) for p in paths],"Production or preceding candidate changed"
    save(out/f"provenance_{args.stage}.json",{"stage":args.stage,"config":CONFIG,"inference_digest":inference_digest(Path(__file__)),
          "protected_files":len(paths),"production_and_previous_candidate_unchanged":True,"baseline_notebook_sha256":h,
          "elapsed_seconds":round(time.monotonic()-start,2)})


if __name__=="__main__":main()
