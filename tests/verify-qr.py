#!/usr/bin/env python3
"""Independently scan rendered fixture pixels using system libzbar, never car data."""
import ctypes as C
import ctypes.util
import json
import pathlib
import re
import sys
from PIL import Image

lib = C.CDLL(ctypes.util.find_library("zbar") or "libzbar.so.0")
def bind(name, restype, *args):
    func = getattr(lib, name)
    func.restype, func.argtypes = restype, list(args)
    return func
ptr = C.c_void_p
new_scanner = bind("zbar_image_scanner_create", ptr)
del_scanner = bind("zbar_image_scanner_destroy", None, ptr)
new_image = bind("zbar_image_create", ptr)
del_image = bind("zbar_image_destroy", None, ptr)
config = bind("zbar_image_scanner_set_config", C.c_int, ptr, C.c_int, C.c_int, C.c_int)
set_format = bind("zbar_image_set_format", None, ptr, C.c_ulong)
set_size = bind("zbar_image_set_size", None, ptr, C.c_uint, C.c_uint)
set_data = bind("zbar_image_set_data", None, ptr, ptr, C.c_ulong, ptr)
scan = bind("zbar_scan_image", C.c_int, ptr, ptr)
first = bind("zbar_image_first_symbol", ptr, ptr)
symbol_type = bind("zbar_symbol_get_type", C.c_int, ptr)
symbol_data = bind("zbar_symbol_get_data", ptr, ptr)
symbol_length = bind("zbar_symbol_get_data_length", C.c_uint, ptr)
next_symbol = bind("zbar_symbol_next", ptr, ptr)
def decode(file):
    with Image.open(file) as png:
        pixels = png.convert("L")
        w,h = pixels.size
        raw = pixels.tobytes()
    buf = C.create_string_buffer(raw)
    scanner, image = new_scanner(), new_image()
    assert scanner and image
    try:
        assert config(scanner, 0, 0, 0) == 0 # all symbologies off
        assert config(scanner, 64, 0, 1) == 0 # QR only
        set_format(image,int.from_bytes(b"Y800","little"))
        set_size(image,w,h)
        set_data(image,C.cast(buf,ptr),len(raw),None)
        count=scan(scanner,image)
        assert count>=0, f"scan error: {file.name}"
        out=[]
        sym=first(image)
        while sym:
            assert symbol_type(sym)==64
            out.append(C.string_at(symbol_data(sym),symbol_length(sym)).decode("utf-8"))
            sym=next_symbol(sym)
        assert len(out)==count
        return out
    finally:
        del_image(image)
        del_scanner(scanner)

folder=pathlib.Path(sys.argv[1])
for name in ("garage-preview-qr","faults-preview-qr"):
    codes=decode(folder/(name+".png"))
    assert len(codes)==1, f"{name}: need exactly one independently decodable QR"
    batch=json.loads(codes[0])
    assert batch["schemaVersion"]==1 and batch["mode"]=="preview"
    assert batch["source"]=="DADDA 5 Garage"
    if name.startswith("garage"):
        assert batch["odometer"]=={"unit":"km","value":12345} and "faults" not in batch
        assert re.fullmatch(r"d5-[a-f0-9]{32}",batch["batchId"])
    else:
        assert "odometer" not in batch and len(batch["faults"])==2
        assert all(row["module"].startswith("TEST ") for row in batch["faults"])
        assert {row["status"] for row in batch["faults"]}=={"Active","Stored"}
        assert re.fullmatch(r"test-d5-[a-f0-9]{32}",batch["batchId"])
    print(name+": independently decoded from PNG; preview-only schema verified")
for name in ("garage-blocked","garage-review","faults-locked","faults-preview-partial","faults-preview-review"):
    assert not decode(folder/(name+".png")), f"{name}: unexpectedly contains QR"
print("All locked/review-only screenshots contain no decodable QR.")
