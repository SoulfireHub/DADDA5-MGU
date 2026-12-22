#!/usr/bin/env python3
"""Fail closed on candidate scope drift; output a local integrity inventory only."""
import hashlib
import json
import os
import pathlib
import re
import subprocess
import sys

root=pathlib.Path(sys.argv[1]).resolve()
output=pathlib.Path(sys.argv[2]).resolve()
assert root not in output.parents, "inventory must be outside candidate"
repo=json.loads((root/"mgu-repo.json").read_text())
assert set(repo)=={"schema","apps"} and repo["schema"]==1
apps=repo["apps"]
assert apps["path"]=="apps/*" and apps["manifest"]=="app.json"
assert apps["mguHmi"]==["ID7"] and apps["needs"]==["renderer"]
build=apps["build"]
assert build["python"]=="kit/tools/build.py" and build["args"]==["{id}"]
assert build["sdk"]=="oap-sdk" and build["output"]=="dist/{id}@{version}.tgz" and build["network"] is False
assert set(build)=={"python","args","sdk","output","shared","network"}
assert set(build["shared"])=={"kit/runtime","kit/platform","kit/localization","kit/tools","LICENSE"}
app=root/"apps/dadda5"
assert [p.name for p in (root/"apps").iterdir()]==["dadda5"]
spec=json.loads((app/"app.json").read_text())
assert spec["id"]=="dadda5" and re.fullmatch(r"\d+\.\d+\.\d+",spec["version"])
assert not spec.get("autostart") and not spec.get("assets") and not spec.get("internet")
for iface,fields in spec["signals"].items():
    assert not re.search("tasu|diagnostic",iface,re.I)
    assert all(re.fullmatch("[rs]+",flag) for name,flag in fields.items() if not name.startswith("_"))
assert {p.name for p in app.glob("*.js")}=={"main.js","telemetry.js","garage-batch.js","garage-screen.js","obd-read.js","fault-decode.js","fault-collection.js","fault-screen.js"}
def git_blob(path):
    data=path.read_bytes()
    return hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest()
assert git_blob(root/"kit/runtime/signals.js")=="ce63472a51093d29a4cbd395090b860ce62aac38"
assert git_blob(root/"kit/runtime/readonly-diag.js")=="1e84cc2ab045d3a810a323fb8a4882b977b03376"
assert git_blob(root/"kit/runtime/diag.js")=="a34f33c5a35d308e2e3c6abd0ae66fb5a9643177"
assert not (root/"dist").exists(), "remove generated previews before inventory"
assert {p.name for p in root.iterdir()}=={"apps","kit","mgu-repo.json","README.md","LICENSE"}
inventory=[]
for file in sorted(root.rglob("*")):
    assert not file.is_symlink()
    rel=file.relative_to(root)
    assert not any(part in {"oap-sdk",".git","__pycache__","qualification","tests","native"} for part in rel.parts)
    if file.is_file():
        assert file.suffix not in {".tgz",".mgu",".zip",".so",".deb",".key",".pem"}
        data=file.read_bytes()
        inventory.append({"path":rel.as_posix(),"size":len(data),"sha256":hashlib.sha256(data).hexdigest()})
assert inventory
report={"version":spec["version"],"kind":"source-candidate-not-installable","headUnitTested":False,"approvalGranted":False,
        "diagnosticsEnabled":False,"githubCommit":os.environ.get("GITHUB_SHA"),"nodeUsedForInventory":subprocess.check_output(["node","--version"],text=True).strip(),
        "upstreamKit":"c54e9009ea4962d6dc0abc8b695da93594d66a8a","reviewedStoreSource":"5b367ff8b33caca82a00715eb9af537aa19e228d","files":inventory}
output.parent.mkdir(parents=True,exist_ok=True)
output.write_text(json.dumps(report,indent=2)+"\n")
print(f"Candidate integrity checked: {len(inventory)} files, SDK-free ID7 listing, renderer required; NO installation approval.")
