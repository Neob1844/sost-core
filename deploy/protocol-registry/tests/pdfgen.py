"""Deterministic PDF builders for the registry tests (lab data only).

valid(text)            a real one-page PDF with a correct xref table
escaped_js()           JavaScript OpenAction written with #xx-escaped names (invisible to a byte scan)
objstm_js()            JavaScript action hidden inside a Flate-compressed object stream (PDF 1.5 xref stream)
"""
import zlib


def _assemble(objs, header=b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n", root=1):
    out = bytearray(header)
    offs = []
    for i, body in enumerate(objs, start=1):
        offs.append(len(out))
        out += b"%d 0 obj\n" % i + body + b"\nendobj\n"
    x = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1)
    for o in offs:
        out += b"%010d 00000 n \n" % o
    out += b"trailer\n<< /Size %d /Root %d 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objs) + 1, root, x)
    return bytes(out)


def _page_objs(text, catalog_extra=b""):
    t = text.replace(b"\\", b"").replace(b"(", b"").replace(b")", b"")
    content = b"BT /F1 12 Tf 72 720 Td (" + t + b") Tj ET"
    return [b"<< /Type /Catalog /Pages 2 0 R " + catalog_extra + b">>",
            b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
            b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
            b"<< /Length %d >>\nstream\n" % len(content) + content + b"\nendstream",
            b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]


def valid(text=b"hello registry"):
    return _assemble(_page_objs(text))


def escaped_js():
    objs = _page_objs(b"looks harmless", catalog_extra=b"/OpenAction 6 0 R ")
    objs.append(b"<< /Type /Action /S /J#61vaScript /J#53 (app.alert\\(1\\)) >>")
    return _assemble(objs)


def objstm_js():
    """Objects 1-5 plain; object 6 (a JavaScript action) lives compressed in object stream 7; xref stream 8."""
    base = _page_objs(b"hidden action", catalog_extra=b"/OpenAction 6 0 R ")
    out = bytearray(b"%PDF-1.5\n%\xe2\xe3\xcf\xd3\n")
    offs = {}
    for i, body in enumerate(base, start=1):
        offs[i] = len(out)
        out += b"%d 0 obj\n" % i + body + b"\nendobj\n"
    inner = b"<< /Type /Action /S /JavaScript /JS (app.alert\\(1\\)) >>"
    head = b"6 0 "
    raw = head + inner
    comp = zlib.compress(raw)
    offs[7] = len(out)
    out += (b"7 0 obj\n<< /Type /ObjStm /N 1 /First %d /Filter /FlateDecode /Length %d >>\nstream\n" % (len(head), len(comp))
            + comp + b"\nendstream\nendobj\n")
    offs[8] = len(out)
    rows = [b"\x00" + (0).to_bytes(4, "big") + (65535).to_bytes(2, "big")]
    for i in range(1, 9):
        if i == 6:
            rows.append(b"\x02" + (7).to_bytes(4, "big") + (0).to_bytes(2, "big"))
        else:
            rows.append(b"\x01" + offs[i].to_bytes(4, "big") + (0).to_bytes(2, "big"))
    xs = b"".join(rows)
    out += (b"8 0 obj\n<< /Type /XRef /Size 9 /W [1 4 2] /Root 1 0 R /Length %d >>\nstream\n" % len(xs) + xs
            + b"\nendstream\nendobj\nstartxref\n%d\n%%%%EOF\n" % offs[8])
    return bytes(out)
