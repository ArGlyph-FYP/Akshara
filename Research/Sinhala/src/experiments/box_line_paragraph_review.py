"""Apply isolated candidate edits to copies of the existing 400 paragraph views.

Keep sample IDs, paragraph assignment, existing far-mark decisions, placement,
frame dimensions and every unaffected displayed pixel. No production writes.
Newly retained scan pixels are assigned by their nearest original ink seed.
Anything outside the original view plus the recovery reach is logged, not
silently added as a new far mark. Full candidate pages remain available.
"""
from pathlib import Path
import ast
import hashlib
import json
import shutil

import cv2
import numpy as np
import pandas as pd


ROOT=Path(__file__).resolve().parents[2]
INTER=ROOT/"data/02_intermediate"
EXPERIMENT=INTER/"experiments/box_lines_multipass_2026-12-06"
OUTPUT=EXPERIMENT/"candidate/paragraphs"


def save(path,value):path.write_text(json.dumps(value,indent=2),encoding="utf-8")


def assign_function():
    path=ROOT/"notebooks/01_preprocessing/04_paragraph_segmentation.ipynb"
    nb=json.loads(path.read_text(encoding="utf-8"));namespace={"np":np,"cv2":cv2}
    funcs=[]
    for cell in nb["cells"]:
        if cell["cell_type"]!="code":continue
        for node in ast.parse(''.join(cell["source"])).body:
            if isinstance(node,ast.FunctionDef) and node.name=="assign_strokes":funcs.append(node)
            if isinstance(node,ast.Assign):
                try:value=ast.literal_eval(node.value)
                except (ValueError,TypeError):continue
                for name in node.targets:
                    if isinstance(name,ast.Name) and name.id.isupper():namespace[name.id]=value
    exec(compile(ast.Module(body=funcs,type_ignores=[]),str(path),"exec"),namespace)
    return namespace["assign_strokes"],namespace["PAD"],hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    OUTPUT.mkdir(parents=True,exist_ok=True)
    keys=pd.read_csv(INTER/"04_paragraphs/sample_key.csv")
    splits=pd.read_csv(INTER/"04_paragraphs/split_log.csv",index_col="id")
    far=pd.read_csv(INTER/"04_paragraphs/far_marks.csv")
    frames=pd.read_csv(INTER/"03_handwriting/frames.csv",index_col="layout")
    cuts=dict(np.load(INTER/"04_paragraphs/cuts.npz"))
    display=json.loads((ROOT/"configs/display_v2.json").read_text())
    width,height=display["frame_px"]
    assign,pad,nb_hash=assign_function()
    baseline_dir=ROOT/"data/03_processed/display_v2/paragraphs"
    missing=[sid for sid in keys.id.unique() if not(EXPERIMENT/"candidate/colour"/f"{sid}.png").is_file()]
    if missing:raise SystemExit(f"Candidate page run is incomplete: {len(missing)} pages missing")
    snapshots={str(p):(p.stat().st_size,p.stat().st_mtime_ns) for p in baseline_dir.glob("*.png")}
    logs=[];manifest=[]
    for number,(sid,group) in enumerate(keys.groupby("id"),1):
        edit=cv2.imread(str(EXPERIMENT/"candidate/edit_maps"/f"{sid}.png"),0)
        page_rows=[]
        if not edit.any():
            for key in group.itertuples():
                shutil.copy2(baseline_dir/f"{key.sample_id}.png",OUTPUT/f"{key.sample_id}.png")
                logs.append({"id":sid,"sample_id":key.sample_id,"paragraph":int(key.paragraph),"changed_pixels":0,"copied_exactly":True})
                manifest.append(key.sample_id)
            if number%20==0:print(f"PARAGRAPHS {number}/200",flush=True)
            continue
        old_mask=cv2.imread(str(INTER/"03_handwriting/masks"/f"{sid}.png"),0)
        colour=cv2.imread(str(EXPERIMENT/"candidate/colour"/f"{sid}.png"))
        side,cut_count=assign(old_mask,cuts[sid])
        assert cut_count==int(splits.loc[sid,"strokes_cut"]),(sid,"changed original cut assignment")
        yy,xx=np.nonzero(edit)
        assigned=side[yy,xx].copy();ties=0;no_seed=0
        for i in np.flatnonzero(edit[yy,xx]==2):
            y,x=yy[i],xx[i]
            r0,r1=max(0,y-5),min(old_mask.shape[0],y+6)
            c0,c1=max(0,x-5),min(old_mask.shape[1],x+6)
            rr,cc=np.nonzero(old_mask[r0:r1,c0:c1]>51)
            if len(rr):
                rr+=r0;cc+=c0;distance=(rr-y)**2+(cc-x)**2
                nearest=side[rr[distance==distance.min()],cc[distance==distance.min()]]
                nearest=nearest[nearest>0]
                if len(nearest):
                    assigned[i]=int(np.bincount(nearest).argmax())
                    ties+=int(len(np.unique(nearest))>1)
                    continue
            no_seed+=1
            cut=np.repeat(cuts[sid]*4+2,4)
            assigned[i]=1 if y<cut[min(x,len(cut)-1)] else 2
        frame=frames.loc[splits.loc[sid,"layout"]]
        box_centre=(float(frame.x0)+float(frame.x1))/2-float(frame.cx0)
        xoff=width//2-int(round(box_centre))
        for key in group.itertuples():
            k=int(key.paragraph);top=int(splits.loc[sid,f"p{k}_top"]);bottom=int(splits.loc[sid,f"p{k}_bottom"])
            indices=np.flatnonzero(assigned==k)
            desired=[];positions=[];outside_crop=0;dropped=0
            drops=far[(far.id==sid)&(far.paragraph==k)&(far.verdict=="drop")]
            for i in indices:
                y,x=int(yy[i]),int(xx[i]);kind=int(edit[y,x])
                if any(int(f.r0)<=y<=int(f.r1) for f in drops.itertuples()):dropped+=int(kind==2);continue
                if not(top-(3 if kind==2 else 0)<=y<=bottom+(3 if kind==2 else 0)):
                    outside_crop+=int(kind==2);continue
                dy,dx=pad+y-top,xoff+x
                if not(0<=dy<height and 0<=dx<width):
                    if kind==2:raise AssertionError((sid,k,"restored ink outside display frame"))
                    continue
                positions.append((dy,dx))
                desired.append(np.array([255,255,255],np.uint8) if kind==1 else colour[y,x])
            path=baseline_dir/f"{key.sample_id}.png"
            if not positions:
                shutil.copy2(path,OUTPUT/path.name);changed=0
            else:
                image=cv2.imread(str(path))
                assert image.shape==(height,width,3)
                before_hash=hashlib.sha256(image.tobytes()).digest()
                pp=np.array(positions);rr,cc=pp[:,0],pp[:,1]
                old_values=image[rr,cc].copy();values=np.asarray(desired,np.uint8)
                changed=int((old_values!=values).any(axis=1).sum())
                image[rr,cc]=values
                if changed:cv2.imwrite(str(OUTPUT/path.name),image,[cv2.IMWRITE_PNG_COMPRESSION,3])
                else:shutil.copy2(path,OUTPUT/path.name)
                # Restoring the indexed old pixels must restore the entire
                # original buffer, proving unaffected display pixels stayed exact.
                image[rr,cc]=old_values
                assert hashlib.sha256(image.tobytes()).digest()==before_hash
            logs.append({"id":sid,"sample_id":key.sample_id,"paragraph":k,"changed_pixels":changed,
                         "mapped_edit_positions":len(positions),"restored_outside_old_crop":outside_crop,
                         "restored_in_prior_drop_zone":dropped,"assignment_ties_on_page":ties,
                         "assignment_no_seed_on_page":no_seed,"original_placement_kept":True})
            manifest.append(key.sample_id)
        if number%20==0:print(f"PARAGRAPHS {number}/200",flush=True)
    assert snapshots=={str(p):(p.stat().st_size,p.stat().st_mtime_ns) for p in baseline_dir.glob("*.png")}
    assert len(manifest)==400 and len(set(manifest))==400
    assert set(manifest)==set(keys.sample_id)
    save(OUTPUT/"manifest.json",{"sample_ids":sorted(manifest)})
    save(EXPERIMENT/"paragraph_export_log.json",logs)
    save(EXPERIMENT/"paragraph_export_verification.json",{"images":400,"frame_px":[width,height],"sample_ids_unchanged":True,
         "source_paragraphs_unchanged":True,"unaffected_display_pixels_exact":True,"paragraph_cuts_and_placement_unchanged":True,
         "changed_paragraphs":sum(r["changed_pixels"]>0 for r in logs),"changed_pixels":sum(r["changed_pixels"] for r in logs),
         "restored_outside_old_crop":sum(r.get("restored_outside_old_crop",0) for r in logs),"source_notebook_sha256":nb_hash})
    cards=''.join(f'<figure data-id="{s}"><figcaption>{s}</figcaption><a href="{s}.png"><img loading="lazy" src="{s}.png" alt="{s}"></a></figure>' for s in sorted(manifest))
    page=f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Two-pass paragraph review</title><style>body{{font:16px system-ui;background:#f2f6f8;color:#173043;margin:24px}}section{{display:grid;grid-template-columns:repeat(auto-fit,minmax(400px,1fr));gap:16px}}figure{{margin:0;padding:12px;background:white}}img{{width:100%;height:auto}}input{{font:inherit;padding:10px}}</style><h1>Two-pass paragraph review copies</h1><p>400 anonymous paragraph views. Existing IDs, cuts, frame dimensions, placement and all unaffected display pixels are preserved. This is an experimental review set; production rating images are unchanged. Click an image for its full 5100 × 2550 view.</p><p><a href="../../index.html">Full pass-by-pass report</a> | <a href="manifest.json">Sample-only manifest</a></p><input id="find" placeholder="Sample ID" aria-label="Find sample"><section>{cards}</section><script>document.getElementById('find').addEventListener('input',e=>document.querySelectorAll('figure').forEach(c=>c.hidden=!c.dataset.id.toLowerCase().includes(e.target.value.toLowerCase().trim())));</script></html>'''
    (OUTPUT/"index.html").write_text(page,encoding="utf-8")
    report=EXPERIMENT/"index.html"
    if report.exists():
        body=report.read_text(encoding="utf-8")
        marker='<h2 id="paragraph-review">Paragraph review copies</h2>'
        if marker not in body:
            body=body.replace('</main>',marker+'<p><a href="candidate/paragraphs/index.html">Open all 400 anonymous paragraph review images</a>. Existing cuts, IDs and placement are preserved; the production dataset is unchanged.</p></main>')
            report.write_text(body,encoding="utf-8")
    refresh_report_summary()
    print("PARAGRAPH REVIEW",OUTPUT/"index.html",flush=True)


def refresh_report_summary():
    """Attach the selected outcome and native-coordinate examples to the report."""
    from PIL import Image,ImageDraw,ImageFont,ImageOps
    selected=json.loads((EXPERIMENT/"selected_policy.json").read_text())
    summary=json.loads((EXPERIMENT/"test_summary.json").read_text())
    name=f"{selected['policy']}_pass{selected['passes']}"
    result=summary[name];current=summary['current'];previous=summary['selective_previous']
    reduction=100*(1-result['line_residue_pct']/current['line_residue_pct'])
    compared=100*(1-result['line_residue_pct']/previous['line_residue_pct'])
    save(EXPERIMENT/"final_result.json",{"selected_policy":selected['policy'],"passes":selected['passes'],
         "audit_cases":result['cases'],"audit_writers":result['writers'],"line_residue_pct":result['line_residue_pct'],
         "reduction_vs_current_residue_pct":reduction,"reduction_vs_previous_mixed_residue_pct":compared,
         "new_damage_in_test_band_pct":result['new_damage_pct'],"total_lost_target_ink_in_test_band_pct":result['handwriting_loss_pct'],
         "recovered_known_ink_pixels":result['recovered_handwriting'],"scope":"synthetic contact bands; not whole-page or guaranteed real-image loss"})
    ext=pd.read_csv(INTER/"03_handwriting/extraction_log.csv",index_col="id")
    frames=pd.read_csv(INTER/"03_handwriting/frames.csv",index_col="layout")
    examples=[('SIN_009',(4432,2957,4612,3137)),('SIN_014',(4429,2159,4609,2339)),('SIN_133',(4543,1066,4723,1266))]
    sheet=Image.new('RGB',(792,3*306),'#edf1f4');draw=ImageDraw.Draw(sheet)
    f=ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf',17);small=ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf',14)
    for row,(sid,box) in enumerate(examples):
        fr=frames.loc[ext.loc[sid,'layout']];x,y=int(fr.cx0),int(fr.cy0)
        with Image.open(INTER/'02_registered'/f'{sid}.png') as im:scan=im.crop((box[0]+x,box[1]+y,box[2]+x,box[3]+y)).convert('RGB')
        ims=[scan]
        for folder in [INTER/'03_handwriting/colour',EXPERIMENT/'candidate/colour']:
            with Image.open(folder/f'{sid}.png') as im:ims.append(im.crop(box).convert('RGB'))
        draw.text((8,row*306+3),f"{sid} | {ext.loc[sid,'pen_colour']} pen",fill='#173043',font=f)
        for col,(im,label) in enumerate(zip(ims,['Scan','Current',f'Selected {selected["passes"]} passes'])):
            draw.text((8+264*col,row*306+29),label,fill='#173043',font=small)
            tile=ImageOps.contain(im,(252,245),Image.Resampling.NEAREST)
            sheet.paste(tile,(8+264*col,row*306+53))
    sheet.save(EXPERIMENT/'overview.png')
    report=EXPERIMENT/'index.html'
    if report.exists():
        body=report.read_text(encoding='utf-8')
        marker='<h2 id="selected-outcome">Selected outcome</h2>'
        if marker not in body:
            block=(marker+f'<p><strong>{selected["passes"]} passes exported.</strong> On the fresh audit, this removes {reduction:.1f}% of the line pixels left by the current eraser, '
                   f'with {result["new_damage_pct"]:.3f} percentage points of new handwriting loss inside the tested bands. '
                   f'It leaves {compared:.1f}% fewer residual line pixels than the previous mixed candidate on the same cases. '
                   'The stronger third pass exceeds the new-damage target and is excluded. Some ambiguous contact marks remain.</p>'
                   '<p><a href="candidate/paragraphs/index.html">Open all 400 paragraph review copies</a> | <a href="final_result.json">Selected result data</a></p>'
                   '<img src="overview.png" alt="Original, current and selected-pass border-contact examples">')
            body=body.replace('<h2>Fresh-crop stress test</h2>',block+'<h2>Fresh-crop stress test</h2>')
            report.write_text(body,encoding='utf-8')


if __name__=="__main__":main()
