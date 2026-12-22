#!/usr/bin/env python3
"""Exercise archive generation without real BMW code; never retain or publish the stub archives."""
import json, pathlib, shutil, subprocess, sys, tarfile, tempfile, xml.etree.ElementTree as ET

candidate = pathlib.Path(sys.argv[1]).resolve()
with tempfile.TemporaryDirectory(prefix="d5-nonfunctional-") as scratch:
    root = pathlib.Path(scratch) / "candidate"
    shutil.copytree(candidate, root, ignore=shutil.ignore_patterns("dist", "__pycache__"))
    sdk = root / "oap-sdk"
    sdk.mkdir()
    (sdk / "index.js").write_text("throw new Error('TEST STUB - NEVER INSTALL');\n")
    (sdk / "package.json").write_text('{"name":"oap-sdk","version":"0.0.0-test","main":"index.js"}')
    subprocess.run([sys.executable, "kit/tools/build.py", "dadda5"], cwd=root, check=True)
    version = json.loads((root / "apps/dadda5/app.json").read_text())["version"]
    file = root / "dist" / ("dadda5@" + version + ".tgz")
    with tarfile.open(file, "r:gz") as archive:
        def read(name):
            return archive.extractfile("package/" + name).read()
        pkg = json.loads(read("package.json"))
        assert pkg["name"] == "dadda5" and pkg["version"] == version
        assert "mguAppStartType" not in pkg and not pkg.get("mguInternet")
        rhmi = json.loads(read("rhmiData/application.json"))["application"]
        assert any("ID7" in x["hmi"] for x in rhmi["uiDescriptions"])
        ET.fromstring(read("rhmiData/uiDescriptions/ID7/application.xml"))
        assert read("rhmiData/variantGroups/Common/images/dadda5_icon.png")[:8] == b"\x89PNG\r\n\x1a\n"
        spec = json.loads((root / "apps/dadda5/app.json").read_text())
        proxies = json.loads(read("manifest.json"))["proxies"]
        for interface, flags in spec["signals"].items():
            assert all(x in ("r", "s", "rs", "sr") for k,x in flags.items() if not k.startswith("_"))
            actual = proxies[interface]
            assert "methods" not in actual
            assert all("w" not in x for x in actual["attributes"].values())
        assert b"NEVER INSTALL" in read("node_modules/oap-sdk/index.js")
        assert read("javascript/telemetry.js") and read("javascript/garage-batch.js") and read("javascript/garage-screen.js")
        assert {"MAIN","GARAGE","FAULTS","SETTINGS"}.issubset(json.loads(read("javascript/kit/app-spec.json"))["stateIds"])
        assert all(read("javascript/"+f) for f in ("fault-decode.js","fault-collection.js","fault-screen.js"))
        assert not any("tasu" in i.lower() or "diagnostic" in i.lower() for i in spec["signals"])
        assert not any("tasu" in i.lower() or "diagnostic" in i.lower() for i in proxies)
        assert not any("sendTasuRequest" in str(i) for i in proxies.values())
        assert not any(x.startswith("package/javascript/qualification") for x in archive.getnames())
        assert read("javascript/NOTICE")
print("Structural archive, manifest, ID7 XML, icon and embedded app modules passed; test stub archives deleted.")
