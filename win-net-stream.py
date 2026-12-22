"""Stream cumulative, physical Windows NIC counters (no polling PowerShell process)."""
import ctypes as c
import json
import sys
import threading
import time

U32, U64 = c.c_uint32, c.c_uint64
GUID = c.c_byte * 16


class Row(c.Structure):
    # MIB_IF_ROW2, netioapi.h. Keep native alignment including the 64-bit tail.
    _fields_ = [
        ("luid", U64), ("index", U32), ("guid", GUID),
        ("alias", c.c_wchar * 257), ("description", c.c_wchar * 257),
        ("addr_len", U32), ("addr", c.c_byte * 32), ("permanent", c.c_byte * 32),
        ("mtu", U32), ("Type", U32), ("tunnel", U32), ("media", U32),
        ("medium", U32), ("access", U32), ("direction", U32),
        ("InterfaceAndOperStatusFlags", c.c_ubyte), ("OperStatus", U32),
        ("admin", U32), ("media_state", U32), ("network", GUID), ("connection", U32),
        ("tx_speed", U64), ("rx_speed", U64),
        ("InOctets", U64), ("in_stats", U64 * 8),
        ("OutOctets", U64), ("out_stats", U64 * 8),
    ]


class Table(c.Structure):
    _fields_ = [("count", U32), ("first", Row)]


api = c.WinDLL("iphlpapi")
api.GetIfTable2.argtypes = [c.POINTER(c.POINTER(Table))]
api.GetIfTable2.restype = U32
api.FreeMibTable.argtypes = [c.c_void_p]
api.FreeMibTable.restype = None


def sample():
    table = c.POINTER(Table)()
    code = api.GetIfTable2(c.byref(table))
    if code:
        raise c.WinError(code)
    try:
        rows = (Row * table.contents.count).from_address(c.addressof(table.contents.first))
        nics, rx, tx = [], 0, 0
        for row in rows:
            if ((row.InterfaceAndOperStatusFlags & 0x03) == 1 and
                    row.OperStatus == 1 and row.Type in (6, 71)):
                nics.append(row.alias)
                rx += row.InOctets
                tx += row.OutOctets
        # Decimal strings preserve all 64 bits through JSON.parse.
        return dict(ts=time.time_ns() // 1000000, rx=str(rx), tx=str(tx), nics=sorted(nics))
    finally:
        api.FreeMibTable(table)


def read_intervals():
    global interval
    for line in sys.stdin:
        value = line.strip()
        if value.isdecimal() and 1 <= int(value) <= 300:
            interval = int(value)
            changed.set()
    interval = None  # EOF: the parent closed the control pipe.
    changed.set()


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    interval = max(1, int(sys.argv[1]))
    changed = threading.Event()
    threading.Thread(target=read_intervals, daemon=True).start()
    while interval is not None:
        print(json.dumps(sample(), ensure_ascii=False), flush=True)
        changed.wait(interval)
        changed.clear()
