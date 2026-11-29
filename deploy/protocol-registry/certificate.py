"""Blockchain Timestamp Certificate (PDF) for a confirmed Protocol Registry entry.

Built only from the on-chain index (txid, block, time, signer, capsule) plus, in a separate and clearly labelled
section, the off-chain public card when a moderator approved one. Never claims a patent, ownership, legal authorship
or scientific validity.
"""
import io
import time

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas

import reglib as R

INK = colors.HexColor("#0f172a")
MUTED = colors.HexColor("#475569")
GOLD = colors.HexColor("#b8860b")
PINK = colors.HexColor("#c026d3")
LINE = colors.HexColor("#cbd5e1")


def _utc(ts):
    return time.strftime("%Y-%m-%d %H:%M:%S UTC", time.gmtime(ts)) if ts else "-"


def _qr(c, data, x, y, size):
    import qrcode
    q = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=0)
    q.add_data(data)
    q.make(fit=True)
    m = q.get_matrix()
    n = len(m)
    cell = size / n
    c.setFillColor(colors.white); c.rect(x - 2 * mm, y - 2 * mm, size + 4 * mm, size + 4 * mm, stroke=0, fill=1)
    c.setFillColor(INK)
    for r, row in enumerate(m):
        for col, v in enumerate(row):
            if v:
                c.rect(x + col * cell, y + size - (r + 1) * cell, cell + 0.05, cell + 0.05, stroke=0, fill=1)


def _wrap(c, text, font, size, width):
    words, lines, cur = (text or "").split(), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if c.stringWidth(t, font, size) <= width:
            cur = t
        else:
            if cur:
                lines.append(cur)
            while c.stringWidth(w, font, size) > width:        # long tokens (hashes) break anywhere
                k = len(w)
                while k > 1 and c.stringWidth(w[:k], font, size) > width:
                    k -= 1
                lines.append(w[:k]); w = w[k:]
            cur = w
    if cur:
        lines.append(cur)
    return lines


def render(d, tip=None):
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4, invariant=1)
    W, H = A4
    c.setTitle("SOST Blockchain Timestamp Certificate - %s" % d["record"])
    c.setAuthor("Sovereign Stock Token - SOST · Protocol Registry")
    c.setSubject("txid %s" % d["txid"])
    x0, x1 = 18 * mm, W - 18 * mm
    # frame
    c.setStrokeColor(GOLD); c.setLineWidth(1.4); c.rect(10 * mm, 10 * mm, W - 20 * mm, H - 20 * mm)
    c.setStrokeColor(PINK); c.setLineWidth(0.5); c.rect(12 * mm, 12 * mm, W - 24 * mm, H - 24 * mm)
    y = H - 28 * mm
    c.setFillColor(GOLD); c.setFont("Helvetica-Bold", 10)
    c.drawString(x0, y, "SOVEREIGN STOCK TOKEN - SOST  ·  PROTOCOL REGISTRY")
    y -= 11 * mm
    c.setFillColor(INK); c.setFont("Helvetica-Bold", 22)
    c.drawString(x0, y, "Blockchain Timestamp Certificate")
    y -= 7 * mm
    c.setFont("Helvetica", 9.5); c.setFillColor(MUTED)
    c.drawString(x0, y, "Evidence that the record below was anchored in a confirmed block of the SOST mainnet.")
    # QR (verification link)
    qs = 34 * mm
    _qr(c, d["permalink"], x1 - qs, H - 30 * mm - qs, qs)
    c.setFont("Helvetica", 6.5); c.setFillColor(MUTED)
    c.drawCentredString(x1 - qs / 2, H - 30 * mm - qs - 5 * mm, "scan to verify online")
    y = H - 74 * mm
    c.setFillColor(PINK); c.setFont("Helvetica-Bold", 16)
    c.drawString(x0, y, d["record"])
    y -= 6 * mm
    c.setFont("Helvetica", 8.5); c.setFillColor(MUTED)
    reg_id = "SOST-REG-%d-%s" % (d["height"], d["txid"][:8])
    c.drawString(x0, y, "Registry ID %s   ·   Status CONFIRMED   ·   %s registry" % (reg_id, d["class"].capitalize()))
    y -= 8 * mm

    def section(title):
        nonlocal y
        c.setStrokeColor(LINE); c.setLineWidth(0.6); c.line(x0, y + 2 * mm, x1, y + 2 * mm)
        c.setFillColor(GOLD); c.setFont("Helvetica-Bold", 9.5); c.drawString(x0, y - 2 * mm, title)
        y -= 8 * mm

    def row(k, v, mono=False, color=INK):
        nonlocal y
        c.setFont("Helvetica", 8); c.setFillColor(MUTED); c.drawString(x0, y, k)
        f = "Courier" if mono else "Helvetica"
        lines = _wrap(c, str(v), f, 8.5, x1 - x0 - 48 * mm)
        c.setFillColor(color); c.setFont(f, 8.5)
        for i, ln in enumerate(lines):
            c.drawString(x0 + 48 * mm, y - i * 4 * mm, ln)
        y -= max(1, len(lines)) * 4 * mm + 1.6 * mm

    conf = (tip - d["height"] + 1) if tip else d.get("confirmations")
    section("1 · ON-CHAIN EVIDENCE  (immutable, verifiable on the SOST blockchain)")
    row("Network", "SOST mainnet")
    row("Transaction ID (TXID)", d["txid"], mono=True)
    row("Block", "#{:,}".format(d["height"]))
    row("Block hash", d["block_hash"], mono=True)
    row("Block time (UTC)", _utc(d["time"]))
    row("Confirmations", "%s at %s" % (conf, _utc(int(time.time()))))
    row("Signing address", d["signer"], mono=True)
    row("Exact capsule text", d["capsule"], mono=True, color=PINK)
    full = len(d["anchor"]) == 64
    if full:
        row("On-chain anchor", "%s  (the FULL SHA-256, 256 bits, written in the capsule in base64url form)" % d["anchor"], mono=True)
    else:
        row("On-chain anchor", "%s  (first 16 hex = 64 bits of a SHA-256 digest; legacy v1 capsule)" % d["anchor"], mono=True)
    y -= 2 * mm
    section("2 · OFF-CHAIN INFORMATION  (held by the registry archive, not stored on the blockchain)")
    card = d.get("card")
    if card:
        row("Title", card["title"])
        row("Category / version", "%s%s" % (card["category"], (" · " + card["version"]) if card["version"] else ""))
        if card["author"]:
            row("Declared author / entity", card["author"] + "  (declared by the signer, not verified)")
        row("Public description", card["short_description"])
        if card.get("full_sha256") and not full:
            how = ("verified: the registered document was supplied and hashed" if card["full_sha256_verified"]
                   else "declared by the signer; its first 16 hex match the on-chain anchor")
            row("Full SHA-256", card["full_sha256"], mono=True)
            row("", how)
        for doc in card["documents"]:
            row("Public document", "%s  (%s, %s bytes)" % (doc["name"], doc["role"].replace("_", " "), doc["size"]))
            row("", R.CFG["public_base"] + doc["url"], mono=True)
        if card.get("curated"):
            row("Card provenance", "curated by the registry operator (not signed by the registering address); published %s"
                % _utc(card["approved_at"]))
        else:
            row("Card provenance", "signed by the signing address on %s; %s on %s"
                % (_utc(card["signed_at"]), "published automatically after the automatic checks"
                   if card.get("published_automatically") else "approved by a moderator", _utc(card["approved_at"])))
    else:
        row("Public card", "none published. The registered document is not held or published by SOST.")
        if not full:
            row("Full SHA-256", "not provided off-chain. Only the 64-bit on-chain anchor above is certified.")
    y -= 2 * mm
    section("3 · HOW TO VERIFY INDEPENDENTLY")
    for ln in ["1. Compute the SHA-256 of your copy of the document (sha256sum / Get-FileHash / certutil).",
               ("2. It must equal the on-chain anchor %s (all 64 hex characters)." % d["anchor"]) if full else
               ("2. Its first 16 hex characters must equal the on-chain anchor %s." % d["anchor"]),
               "3. Open the TXID in the SOST Explorer and check the block, time, signer and capsule text above.",
               "4. Online check: %s" % d["permalink"]]:
        for i, part in enumerate(_wrap(c, ln, "Helvetica", 8.3, x1 - x0)):
            c.setFont("Helvetica", 8.3); c.setFillColor(INK); c.drawString(x0, y, part); y -= 4.2 * mm
    y -= 3 * mm
    section("SCOPE")
    disc = ("This certificate attests only that the capsule above was included in the stated block of the SOST "
            "blockchain at the stated time, signed by the stated address. It is not a patent, trademark, copyright or "
            "title of ownership, and it does not establish legal authorship, novelty or scientific validity. "
            "Sovereign Stock Token - SOST grants no rights. Off-chain information in section 2 is supplied by the "
            "signer and is not part of the blockchain record.")
    for part in _wrap(c, disc, "Helvetica", 7.8, x1 - x0):
        c.setFont("Helvetica", 7.8); c.setFillColor(MUTED); c.drawString(x0, y, part); y -= 3.8 * mm
    c.setFont("Helvetica", 6.5); c.setFillColor(MUTED)
    c.drawString(x0, 15 * mm, "Generated %s from the Protocol Registry index of Sovereign Stock Token - SOST (chain tip #%s). Status is re-checked "
                 "against the chain on every download." % (_utc(int(time.time())), tip if tip else "-"))
    c.showPage()
    c.save()
    return buf.getvalue()
