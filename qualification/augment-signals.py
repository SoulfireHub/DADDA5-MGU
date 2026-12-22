#!/usr/bin/env python3
"""Reproducibly add an optional observer to the exact pinned watch implementation.
No new native method, getter, setter, proxy, signal or permission is added.
"""
import hashlib
import pathlib
import sys

p=pathlib.Path(sys.argv[1])
base=p.read_bytes()
assert hashlib.sha1(b"blob "+str(len(base)).encode()+b"\0"+base).hexdigest()=="de05b5c51f0460fc682aeff37a4ba74199bc2cec", "unexpected upstream signals.js; do not patch"
s=base.decode()
def replace(old,new):
    global s
    assert s.count(old)==1, "watch patch context changed"
    s=s.replace(old,new)
replace("let poll = null, down = false;", """let poll = null, down = false, generation = 0;
        // DADDA 5: expose actual availability notifications to the local export
        // gate, including transitions that happen between screen refreshes.
        // Initial isAvailable() is not proof of notification support.
        const reportAvailability = (a) => {
            generation++;
            res.available = a === true;
            if (opts && typeof opts.onAvailability === 'function') {
                try { opts.onAvailability(a === true); } catch (e) { if (log) log.warn('availability observer: ' + e); }
            }
            if (res.available && !down) setImmediate(fetchAll);
        };""")
replace("down = true; uncount();", "down = true; generation++; res.available = false; if (opts && typeof opts.onAvailability === 'function') { try { opts.onAvailability(false); } catch (e) {} } uncount();")
replace("""p.getValue(f, 3000).then((v) => handlers[f](v)).catch(() => {});""", """const gen = generation;
                p.getValue(f, 3000).then((v) => { if (!down && res.available && gen === generation) handlers[f](v); }).catch(() => {});""")
replace("if (cfg.fields && cfg.fields[f] && cfg.fields[f].getter)", "if (!down && res.available && cfg.fields && cfg.fields[f] && cfg.fields[f].getter)")
replace("p.subscribeToAvailability((a) => { res.available = !!a; if (a) setImmediate(fetchAll); })", "p.subscribeToAvailability((a) => { if (!down) reportAvailability(a); })")
replace("try { handlers[f](v); } catch (e)", "try { if (!down && res.available) handlers[f](v); } catch (e)")
p.write_text(s,encoding="utf-8")
print("Applied reviewed availability-observer patch to exactly pinned signals.js")
