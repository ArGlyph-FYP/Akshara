"""Update data/paragraph-images from display_v3, preserving writer filenames.

Validate all 400 mappings and source hashes first. Back up the complete target,
stage changed PNGs and replace each file atomically so even a pre-existing
hardlink cannot modify an anonymous source image. Keep sample_key.csv intact.
"""
from __future__ import annotations
import hashlib
import json
import os
from pathlib import Path
import re
import shutil

import pandas as pd
from PIL import Image

ROOT=Path(__file__).resolve().parents[2]
SOURCE=ROOT/"data/03_processed/display_v3/paragraphs"
TARGET=ROOT/"data/paragraph-images"
KEY=ROOT/"data/02_intermediate/04_paragraphs/sample_key.csv"
EXPORTS=ROOT/"data/02_intermediate/exports"


def sha(path):
    digest=hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda:stream.read(4*1024*1024),b""):digest.update(chunk)
    return digest.hexdigest()


def save(path,value):
    path.write_text(json.dumps(value,indent=2,ensure_ascii=False),encoding="utf-8")


def main():
    root=ROOT.resolve();target=TARGET.resolve();source=SOURCE.resolve()
    assert target.is_relative_to(root) and source.is_relative_to(root)
    assert target!=source and target.is_dir()
    keys=pd.read_csv(KEY)
    assert len(keys)==keys.sample_id.nunique()==400 and keys.id.nunique()==200
    assert keys.groupby("id").size().eq(2).all() and set(keys.paragraph)=={1,2}
    local_key=target/"sample_key.csv";old_key_hash=sha(local_key)
    local=pd.read_csv(local_key)
    fields=["sample_id","id","paragraph"]
    assert keys[fields].sort_values(fields).reset_index(drop=True).equals(local[fields].sort_values(fields).reset_index(drop=True)),"Target mapping differs from the existing anonymous key"
    checks=pd.read_csv(SOURCE.parent/"checksums.csv").set_index("sample_id")
    assert set(checks.index)==set(keys.sample_id)
    plan=[]
    for row in keys.sort_values(["id","paragraph"]).itertuples():
        assert re.fullmatch(r"SIN_\d{3}",str(row.id)) and re.fullmatch(r"S[A-Z2-9]{6}",str(row.sample_id))
        filename=f"{row.id}-{int(row.paragraph)}.png"
        src=(source/f"{row.sample_id}.png").resolve();dst=(target/filename).resolve()
        assert src.parent==source and dst.parent==target
        expected=str(checks.loc[row.sample_id,"sha256"])
        assert sha(src)==expected,(row.sample_id,"source checksum mismatch")
        with Image.open(src) as im:assert im.size==(5100,2550)
        old_hash=sha(dst)
        plan.append({"filename":filename,"writer_id":row.id,"paragraph":int(row.paragraph),"sample_id":row.sample_id,
                     "source_version":"display_v3","sha256":expected,"previous_sha256":old_hash,"replace":old_hash!=expected})
    assert {p.name for p in target.glob("*.png")}=={r["filename"] for r in plan}
    EXPORTS.mkdir(parents=True,exist_ok=True)
    for index in range(1,10000):
        run=(EXPORTS/("writer_paragraphs_display_v3"+(f"_{index:02d}" if index>1 else ""))).resolve()
        assert run.is_relative_to(EXPORTS.resolve())
        try:run.mkdir();break
        except FileExistsError:continue
    else:raise RuntimeError("No free export record directory")
    pd.DataFrame(plan).to_csv(run/"manifest.csv",index=False)
    changed=[r for r in plan if r["replace"]]
    backup=run/"backup";staging=run/"staged"
    if changed:
        backup.mkdir();staging.mkdir()
        for path in target.iterdir():
            assert path.is_file(),f"Unexpected target subdirectory: {path}"
            shutil.copy2(path,backup/path.name)
        for row in plan:assert sha(backup/row["filename"])==row["previous_sha256"]
        assert sha(backup/"sample_key.csv")==old_key_hash
        print("BACKUP",backup,flush=True)
        for row in changed:
            staged=staging/row["filename"]
            shutil.copy2(source/f"{row['sample_id']}.png",staged)
            assert sha(staged)==row["sha256"]
        replaced=[]
        try:
            for row in changed:
                dst=(target/row["filename"]).resolve();staged=(staging/row["filename"]).resolve()
                assert dst.parent==target and staged.parent==staging.resolve()
                assert sha(dst)==row["previous_sha256"],"Target changed during copy; stopping"
                os.replace(staged,dst);replaced.append(row)
            assert sha(local_key)==old_key_hash
            for row in plan:assert sha(target/row["filename"])==row["sha256"]
        except Exception:
            for row in reversed(replaced):
                staged=staging/("restore_"+row["filename"])
                shutil.copy2(backup/row["filename"],staged)
                os.replace(staged,target/row["filename"])
            save(run/"verification.json",{"complete":False,"rolled_back":True,"backup":str(backup)})
            raise
    for row in plan:
        assert sha(target/row["filename"])==row["sha256"]
        assert sha(source/f"{row['sample_id']}.png")==row["sha256"],"Anonymous source changed"
    assert sha(local_key)==old_key_hash
    result={"complete":True,"source_version":"display_v3","target":str(target),"images":400,"writers":200,
            "paragraphs_per_writer":2,"filename_pattern":"SIN_001-1.png / SIN_001-2.png",
            "files_replaced":len(changed),"already_matching":400-len(changed),"all_400_match_display_v3_byte_for_byte":True,
            "all_dimensions_5100x2550":True,"sample_key_unchanged":True,"anonymous_display_v3_unchanged":True,
            "backup":str(backup) if changed else None}
    save(run/"verification.json",result)
    print(json.dumps(result,indent=2),flush=True)


if __name__=="__main__":main()
