"""Read-only descriptive screening assets for all 400 paragraph images.

These image measurements are not handwriting-quality scores. Overview sheets
preserve a common display scale and original colour; formal rubric labels are
left to the study's raters. No images or official annotations are changed.
"""
from __future__ import annotations
import argparse
import html
import json
import os
from pathlib import Path

import cv2
import numpy as np
import pandas as pd
from PIL import Image,ImageDraw,ImageFont

ROOT=Path(__file__).resolve().parents[2]
SOURCE=ROOT/"data/paragraph-images"
OUT=ROOT/"data/02_intermediate/handwriting_variation_review_2026-12-06"


def font(size):
    return ImageFont.truetype("C:/Windows/Fonts/arial.ttf",size)


def measures(bgr):
    value=bgr.min(axis=2)
    ink=value<235;solid=value<180
    yy,xx=np.nonzero(ink)
    assert len(yy)>0,"Blank paragraph image"
    x0,x1=np.percentile(xx,[.5,99.5]);y0,y1=np.percentile(yy,[.5,99.5])
    small=cv2.resize(value,None,fx=.25,fy=.25,interpolation=cv2.INTER_AREA)
    n,_,stats,_=cv2.connectedComponentsWithStats((small<220).astype(np.uint8),connectivity=8)
    substantial=stats[1:][stats[1:,cv2.CC_STAT_AREA]>=5]
    heights=substantial[:,cv2.CC_STAT_HEIGHT]*4
    outer=np.r_[ink[:5].ravel(),ink[-5:].ravel(),ink[:,:5].ravel(),ink[:,-5:].ravel()]
    return {"ink_pixels":int(ink.sum()),"solid_ink_pixels":int(solid.sum()),"frame_ink_fraction":float(ink.mean()),
            "ink_width_px":float(x1-x0+1),"ink_height_px":float(y1-y0+1),
            "body_ink_fraction":float(ink.sum()/max((x1-x0+1)*(y1-y0+1),1)),
            "ink_value_median":float(np.median(value[ink])),
            "faint_edge_pixel_share":float((ink&~solid).sum()/ink.sum()),
            "substantial_component_count":len(substantial),
            "component_height_median_px":float(np.median(heights)) if len(heights) else 0.,
            "component_height_iqr_px":float(np.ptp(np.percentile(heights,[25,75]))) if len(heights) else 0.,
            "outer_frame_ink_pixels":int(outer.sum())}


def build():
    OUT.mkdir(parents=True,exist_ok=True)
    sheets=OUT/"overviews";sheets.mkdir(exist_ok=True)
    key=pd.read_csv(ROOT/"data/02_intermediate/04_paragraphs/sample_key.csv")
    writers=sorted(key.id.unique());assert len(writers)==200 and len(key)==400
    files=[SOURCE/f"{r.id}-{int(r.paragraph)}.png" for r in key.itertuples()]
    assert {p.name for p in files}=={p.name for p in SOURCE.glob('*.png')}
    before={str(p):(p.stat().st_size,p.stat().st_mtime_ns) for p in files}
    rows=[];assets=[]
    cell_w,cell_h,gap,top=640,354,12,60
    for batch in range(25):
        group=writers[batch*8:(batch+1)*8]
        sheet=Image.new("RGB",(4*cell_w+5*gap,4*cell_h+top+gap),(242,245,247));draw=ImageDraw.Draw(sheet)
        draw.text((gap,12),f"Overview {batch+1:02d}/25 | {group[0]} to {group[-1]} | common display scale",font=font(23),fill=(20,43,58))
        for wi,sid in enumerate(group):
            for k in (1,2):
                item=key[(key.id==sid)&(key.paragraph==k)].iloc[0]
                path=SOURCE/f"{sid}-{k}.png";bgr=cv2.imread(str(path));assert bgr.shape==(2550,5100,3)
                record={"writer_id":sid,"paragraph":k,"sample_id":item.sample_id,"layout":item.layout,"pen_colour":item.pen_colour,
                        "filename":path.name,**measures(bgr)}
                rows.append(record)
                im=Image.fromarray(cv2.cvtColor(bgr,cv2.COLOR_BGR2RGB));im=im.resize((640,320),Image.Resampling.LANCZOS)
                index=wi*2+k-1;col=index%4;row=index//4;x=gap+col*(cell_w+gap);y=top+row*cell_h
                draw.text((x,y),f"{sid}-{k}",font=font(22),fill=(20,43,58));sheet.paste(im,(x,y+28))
        name=f"overview_{batch+1:02d}.png";sheet.save(sheets/name,optimize=True)
        assets.append({"sheet":f"overviews/{name}","writers":group,"paragraphs":16})
        print(f"AUDIT {8*(batch+1)}/200 writers | {16*(batch+1)}/400 images",flush=True)
    assert before=={str(p):(p.stat().st_size,p.stat().st_mtime_ns) for p in files}
    df=pd.DataFrame(rows);df.to_csv(OUT/"descriptive_image_measures.csv",index=False)
    columns=["ink_width_px","ink_height_px","body_ink_fraction","component_height_median_px","faint_edge_pixel_share"]
    summary={"paragraph_images":400,"writers":200,"paragraphs_per_writer":2,"blank_images":int((df.ink_pixels==0).sum()),
        "images_with_ink_on_outer_5px":int((df.outer_frame_ink_pixels>0).sum()),
        "pen_images":df.pen_colour.value_counts().to_dict(),"layout_images":df.layout.value_counts().to_dict(),
        "descriptive_ranges":{c:{"min":float(df[c].min()),"p10":float(df[c].quantile(.1)),"median":float(df[c].median()),"p90":float(df[c].quantile(.9)),"max":float(df[c].max())} for c in columns},
        "quality_labels_assigned":False,"official_annotations_unchanged":True,"source_images_unchanged":True,
        "interpretation":"Appearance descriptors only; density, size, ink colour and consistent slant are not quality grades"}
    (OUT/"summary.json").write_text(json.dumps(summary,indent=2),encoding="utf-8")
    (OUT/"overview_manifest.json").write_text(json.dumps(assets,indent=2),encoding="utf-8")
    print(json.dumps(summary,indent=2),flush=True)


EXAMPLES = [
    ("SIN_038-1", "More variable", "Uneven letter heights, changing forms and irregular spacing across the paragraph."),
    ("SIN_118-1", "More variable", "Large differences in proportions, extended signs and an uneven line rhythm."),
    ("SIN_190-1", "More variable", "Pronounced contrasts between large loops and small bodies, with variable spacing. Distinctive style also contributes."),
    ("SIN_081-1", "Intermediate consistency", "An established writing rhythm, with visible changes in height, form and spacing."),
    ("SIN_107-1", "Intermediate consistency", "Generally orderly lines, with some variation in proportions and gaps."),
    ("SIN_173-1", "Intermediate consistency", "Separated words and an overall rhythm, with local variation in size and spacing."),
    ("SIN_033-1", "More consistent", "Compact forms and comparatively stable proportions and line alignment; the slant is consistent."),
    ("SIN_109-1", "More consistent", "Regular rounded forms, stable proportions and relatively even spacing and lines."),
    ("SIN_200-1", "More consistent", "A repeated rounded style, with stable body sizes and comparatively steady line rhythm."),
]


def make_report():
    """Build illustrative assets after a recorded visual review, without scoring writers."""
    assert (OUT/"summary.json").is_file(), "Run the full screen first"
    details=OUT/"details";details.mkdir(exist_ok=True)
    examples=[]
    for stem,group,note in EXAMPLES:
        path=SOURCE/f"{stem}.png"
        with Image.open(path) as image:
            rgb=image.convert("RGB")
            yy,_=np.nonzero(np.asarray(rgb).min(axis=2)<220)
            lo=max(0,int(yy.min())-45);hi=min(rgb.height,int(yy.max())+46)
            crop=rgb.crop((0,lo,rgb.width,hi))
            crop.resize((1600,round(crop.height*1600/5100)),Image.Resampling.LANCZOS).save(details/f"{stem}.png")
        examples.append({"filename":path.name,"observation_group":group,"note":note,
                         "preview_crop_xyxy":[0,lo,5100,hi],"preview_width":1600})
    review={"review_date":"2026-12-06","review_type":"Exploratory assistant visual screening, not independent human ratings",
            "overview_sheets_inspected":list(range(1,26)),"paragraphs_screened_at_overview":400,
            "writers_screened":200,"paragraphs_inspected_in_larger_previews":len(examples),
            "finding":"Visible variation from irregular and uneven writing to orderly and consistent writing",
            "distribution_impression":"Average-to-good neatness appears more common; the very weak end appears less represented. This is an uncounted visual impression.",
            "balanced_quality_classes_established":False,"formal_rubric_scores_assigned":False,
            "legibility_scores_assigned":False,"examples":examples,
            "limitations":["Overview screening uses uniformly reduced images, not a full-resolution reading of every word.",
                           "Nine examples are purposively chosen illustrations, not a representative random sample or benchmark labels.",
                           "Small or large writing, consistent slant, ink darkness and pen colour do not alone indicate poor quality.",
                           "Neatness and Sinhala legibility must be rated separately under the current rubric.",
                           "Two paragraphs share each writer: there are 200 writer units, not 400 independent writers.",
                           "No completeness, balance, population representativeness or downstream model accuracy claim follows from this screen."]}
    (OUT/"visual_review.json").write_text(json.dumps(review,indent=2),encoding="utf-8")

    # Same horizontal scale for every preview; only empty vertical margins are cropped.
    panels=["SIN_038-1","SIN_081-1","SIN_033-1","SIN_118-1","SIN_107-1","SIN_109-1"]
    canvas=Image.new("RGB",(2472,790),(242,245,247));draw=ImageDraw.Draw(canvas)
    draw.text((20,14),"Handwriting variation | illustrative observations, not rubric grades",font=font(28),fill=(20,43,58))
    for col,title in enumerate(["More variable","Intermediate consistency","More consistent"]):
        draw.text((20+col*824,62),title,font=font(25),fill=(20,43,58))
    for i,stem in enumerate(panels):
        col=i%3;row=i//3;x=20+col*824;y=105+row*335
        draw.text((x,y),stem,font=font(22),fill=(20,43,58))
        with Image.open(details/f"{stem}.png") as im:
            preview=im.resize((800,round(im.height/2)),Image.Resampling.LANCZOS)
            canvas.paste(preview,(x,y+32))
    draw.text((20,754),"Common pixel scale and original colour. These six examples do not show class frequencies.",font=font(21),fill=(20,43,58))
    canvas.save(OUT/"illustrative_range.png")
    h=html.escape
    def rel(path):return Path(os.path.relpath(path,OUT)).as_posix()
    cards=[]
    for group in ["More variable","Intermediate consistency","More consistent"]:
        figures=[]
        for stem,g,note in EXAMPLES:
            if g!=group:continue
            figures.append(f'<figure><h3>{h(stem)}</h3><a href="{h(rel(SOURCE/f"{stem}.png"))}"><img src="details/{h(stem)}.png" alt="{h(stem)} paragraph, original ink colour"></a><figcaption>{h(note)} <a href="{h(rel(SOURCE/f"{stem}.png"))}">Open original</a></figcaption></figure>')
        cards.append(f'<section><h2>{h(group)} — illustrative only</h2>{"".join(figures)}</section>')
    overviews=[]
    for i in range(1,26):
        start=(i-1)*8+1;end=i*8
        originals=[]
        for writer in range(start,end+1):
            sid=f"SIN_{writer:03d}"
            links=" · ".join(f'<a href="{h(rel(SOURCE/f"{sid}-{p}.png"))}">paragraph {p}</a>' for p in (1,2))
            originals.append(f'<span>{sid}: {links}</span>')
        overviews.append(f'<details><summary>Sheet {i:02d} · SIN_{start:03d}–SIN_{end:03d} · 16 paragraphs</summary><a href="overviews/overview_{i:02d}.png"><img loading="lazy" src="overviews/overview_{i:02d}.png" alt="Overview sheet {i}"></a><div class="originals">{"".join(originals)}</div></details>')
    page='''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Sinhala handwriting variation review</title><style>
    *{box-sizing:border-box}body{font:17px/1.55 system-ui,sans-serif;color:#173145;background:#f3f6f8;margin:0}main{max-width:1400px;padding:28px;margin:auto}h1{font-size:32px;line-height:1.2}h2{font-size:23px}h3{font-size:17px}a{color:#0758a0}p{max-width:1000px}.notice{padding:18px;background:#e5eef6;border-left:4px solid #2973a8}.examples{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}figure{margin:0 0 18px;padding:14px;background:white;border:1px solid #d6e0e7;border-radius:8px}figure img{width:100%;height:auto}figcaption{font-size:15px}details{margin:12px 0;padding:14px;background:#fff;border:1px solid #d6e0e7;border-radius:6px}summary{cursor:pointer;font-weight:600}details img{width:100%;height:auto;margin-top:12px}.originals{display:flex;flex-wrap:wrap;gap:10px 24px;font-size:14px}li{margin:7px 0}@media(max-width:850px){.examples{grid-template-columns:1fr}main{padding:16px}}
    </style></head><body><main><h1>Handwriting variation across the 400 images</h1>
    <p>Exploratory visual review · 6 December 2026 · 400 paragraphs from 200 writers</p>
    <div class="notice"><strong>There is a useful visible range.</strong> The images include irregular, uneven writing, intermediate examples and orderly, consistent writing. Average-to-good neatness appears more common; the very weak end appears less represented. This is an uncounted visual impression, not a validated distribution.</div>
    <h2>What was checked</h2><p>All 25 overview sheets were visually screened, covering both paragraphs from all 200 writers. Nine selected paragraphs were examined in larger previews. File checks found all 400 expected images, each 5100 × 2550 pixels and nonblank, with no detected ink on the outer five-pixel frame. These checks do not establish legibility or complete absence of residual internal box marks.</p>
    <p>The visible range includes differences in letter proportions, word spacing, line alignment, form consistency, compactness and writing style. The current project rubric separates overall visual neatness from reading ease; a consistent slant, large/small lettering, dark ink or pen colour is not a quality grade.</p>
    <h2>Illustrative comparisons</h2><p>These are selected examples, not assigned weak/average/good classes or a ranking of writers. Previews use the same pixel scale and original colour. Only empty top and bottom space is cropped; click an image to open the unchanged original.</p><div class="examples">'''+"".join(cards)+'''</div>
    <h2>What the screen cannot establish</h2><ul><li>It does not establish balanced quality classes or how many samples belong in each rubric band.</li><li>Most images were reviewed at overview scale. This is not a full-resolution reading or a fluent human assessment of all 400 paragraphs.</li><li>Use independent rubric ratings to measure overall neatness and legibility separately, then inspect their score distributions, especially the lowest bands.</li><li>The two paragraphs share a writer. Report 200 writers and keep each writer’s paragraphs together when creating training and evaluation splits.</li></ul>
    <p><strong>Research wording supported by this screen:</strong> “Exploratory visual screening indicated variation in handwriting neatness and style across the dataset. The distribution across quality levels remains to be established by independent rubric ratings.”</p>
    <h2>All 400 images</h2><p>Expand a sheet to see eight writers and both paragraphs at a common display scale. Original image links are provided under every sheet.</p>'''+"".join(overviews)+f'''<h2>Audit files</h2><p><a href="visual_review.json">Visual review record</a> · <a href="summary.json">File-check summary</a> · <a href="descriptive_image_measures.csv">Descriptive measures (not grades)</a> · <a href="illustrative_range.png">Six-example comparison</a> · <a href="{h(rel(ROOT.parents[1]/'Registry/lib/rubric/si.ts'))}">Current project rubric source</a></p><p>No source image or official annotation was changed. Descriptive measurements are not automatic handwriting-quality scores.</p></main></body></html>'''
    (OUT/"index.html").write_text(page,encoding="utf-8")
    print(f"Report: {OUT/'index.html'}")


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--report-only",action="store_true",help="Use existing screen and build the exploratory visual report")
    args=parser.parse_args()
    if args.report_only:make_report()
    else:build()
