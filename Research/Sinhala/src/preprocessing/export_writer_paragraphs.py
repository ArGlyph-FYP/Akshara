"""Refresh data/paragraph-images from display_v3 as the Registry upload set.

Files keep the dataset IDs (SIN_001-1.png = writer SIN_001, paragraph 1); data/01_raw/trace_index.csv
links each SIN ID to its original SI code. Each PNG is the display_v3 file with a 600 dpi pHYs chunk
added after IHDR, which the Registry requires: the image data chunks are copied unchanged and the
decoded pixels are checked. sample_key.csv is kept as it is.

Validate all 400 mappings and source hashes first. Back up the complete target, stage every
file, then replace. On any failure the target is restored from the backup.
"""
from __future__ import annotations
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import struct
import zlib

import numpy as np
import pandas as pd
from PIL import Image

ROOT=Path(__file__).resolve().parents[2]
SOURCE=ROOT/"data/03_processed/display_v3/paragraphs"
TARGET=ROOT/"data/paragraph-images"
KEY=ROOT/"data/02_intermediate/04_paragraphs/sample_key.csv"
EXPORTS=ROOT/"data/02_intermediate/exports"
DPI=600
PNG_SIG=b"\x89PNG\r\n\x1a\n"


def sha(path):
    digest=hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda:stream.read(4*1024*1024),b""):digest.update(chunk)
    return digest.hexdigest()


def save(path,value):
    path.write_text(json.dumps(value,indent=2,ensure_ascii=False),encoding="utf-8")


def chunks(data):
    assert data[:8]==PNG_SIG,"Not a PNG"
    i=8
    while i<len(data):
        length=struct.unpack(">I",data[i:i+4])[0];kind=data[i+4:i+8]
        yield kind,i,i+12+length
        i+=12+length


def with_dpi(data,dpi=DPI):
    """Insert a pHYs chunk right after IHDR; everything else stays byte-identical."""
    kinds=[(k,a,b) for k,a,b in chunks(data)]
    assert kinds[0][0]==b"IHDR" and b"pHYs" not in {k for k,_,_ in kinds},"Unexpected PNG layout"
    ppm=round(dpi/0.0254)
    body=b"pHYs"+struct.pack(">IIB",ppm,ppm,1)
    phys=struct.pack(">I",9)+body+struct.pack(">I",zlib.crc32(body)&0xffffffff)
    end=kinds[0][2]
    return data[:end]+phys+data[end:]


def read_dpi(data):
    """Same rule as the Registry's readDpi (Registry/lib/final-image.ts)."""
    for kind,a,_ in chunks(data):
        if kind==b"pHYs":
            x,y,unit=struct.unpack(">IIB",data[a+8:a+17])
            return round(x*0.0254) if unit==1 and x==y else None
        if kind in (b"IDAT",b"IEND"):return None
    return None


def main():
    root=ROOT.resolve();target=TARGET.resolve();source=SOURCE.resolve()
    assert target.is_relative_to(root) and source.is_relative_to(root)
    assert target!=source and target.is_dir() and not TARGET.is_symlink()
    keys=pd.read_csv(KEY)
    assert len(keys)==keys.sample_id.nunique()==400 and keys.id.nunique()==200
    assert keys.groupby("id").size().eq(2).all() and set(keys.paragraph)=={1,2}
    local_key=target/"sample_key.csv"
    local=pd.read_csv(local_key)
    # An earlier run added si_code/filename columns; keep only the original key columns.
    local=local.drop(columns=[c for c in ("si_code","filename") if c in local.columns])
    fields=["sample_id","id","paragraph"]
    assert keys[fields].sort_values(fields).reset_index(drop=True).equals(local[fields].sort_values(fields).reset_index(drop=True)),"Target mapping differs from the existing anonymous key"
    checks=pd.read_csv(SOURCE.parent/"checksums.csv").set_index("sample_id")
    assert set(checks.index)==set(keys.sample_id)

    EXPORTS.mkdir(parents=True,exist_ok=True)
    for index in range(1,10000):
        run=(EXPORTS/("writer_paragraphs_registry"+(f"_{index:02d}" if index>1 else ""))).resolve()
        assert run.is_relative_to(EXPORTS.resolve())
        try:run.mkdir();break
        except FileExistsError:continue
    else:raise RuntimeError("No free export record directory")
    backup=run/"backup";staging=run/"staged";backup.mkdir();staging.mkdir()

    plan=[]
    for row in keys.sort_values(["id","paragraph"]).itertuples():
        assert re.fullmatch(r"SIN_\d{3}",str(row.id)) and re.fullmatch(r"S[A-Z2-9]{6}",str(row.sample_id))
        filename=f"{row.id}-{int(row.paragraph)}.png"
        src=(source/f"{row.sample_id}.png").resolve()
        assert src.parent==source
        data=src.read_bytes()
        assert hashlib.sha256(data).hexdigest()==str(checks.loc[row.sample_id,"sha256"]),(row.sample_id,"source checksum mismatch")
        out=with_dpi(data);staged=staging/filename
        staged.write_bytes(out)
        assert read_dpi(out)==DPI
        with Image.open(src) as a,Image.open(staged) as b:
            assert a.size==b.size==(5100,2550) and a.mode==b.mode
            assert np.array_equal(np.asarray(a),np.asarray(b)),(filename,"pixels differ")
        plan.append({"filename":filename,"writer_id":row.id,"paragraph":int(row.paragraph),
                     "sample_id":row.sample_id,"source_version":"display_v3","dpi":DPI,
                     "source_sha256":str(checks.loc[row.sample_id,"sha256"]),"sha256":hashlib.sha256(out).hexdigest()})
    assert len({r["filename"] for r in plan})==400
    pd.DataFrame(plan).to_csv(run/"manifest.csv",index=False)
    local.to_csv(staging/"sample_key.csv",index=False)

    old_files=sorted(p.name for p in target.iterdir())
    for path in target.iterdir():
        assert path.is_file(),f"Unexpected target subdirectory: {path}"
        shutil.copy2(path,backup/path.name)
    for name in old_files:assert sha(backup/name)==sha(target/name)
    print("BACKUP",backup,flush=True)

    try:
        for path in list(target.glob("*.png")):path.unlink()
        for row in plan:os.replace(staging/row["filename"],target/row["filename"])
        os.replace(staging/"sample_key.csv",local_key)
        assert {p.name for p in target.glob("*.png")}=={r["filename"] for r in plan}
        for row in plan:assert sha(target/row["filename"])==row["sha256"]
    except Exception:
        for path in list(target.iterdir()):path.unlink()
        for name in old_files:shutil.copy2(backup/name,target/name)
        save(run/"verification.json",{"complete":False,"rolled_back":True,"backup":str(backup)})
        raise
    for row in plan:assert sha(source/f"{row['sample_id']}.png")==row["source_sha256"],"Anonymous source changed"
    result={"complete":True,"source_version":"display_v3","target":str(target),"images":400,"writers":200,
            "paragraphs_per_writer":2,"filename_pattern":"SIN_001-1.png / SIN_001-2.png (dataset ID; SI code via trace_index.csv)",
            "dpi":DPI,"frame_px":[5100,2550],"pixels_identical_to_display_v3":True,
            "anonymous_display_v3_unchanged":True,"backup":str(backup)}
    save(run/"verification.json",result)
    print(json.dumps(result,indent=2),flush=True)


if __name__=="__main__":main()
