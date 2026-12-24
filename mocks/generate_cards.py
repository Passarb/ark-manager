import os
from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 675

FONT_OUTFIT = "/usr/share/fonts/truetype/sand-box/google/Outfit/Outfit-VariableFont_wght.ttf"
FONT_INTER = "/usr/share/fonts/truetype/sand-box/google/Inter/Inter-VariableFont_opsz,wght.ttf"
FONT_MONO = "/usr/share/fonts/truetype/sand-box/google/Roboto Mono/RobotoMono-VariableFont_wght.ttf"
FONT_BOLD_FB = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"
FONT_REG_FB = "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"

def load_font(path, size, weight=None):
    try:
        f = ImageFont.truetype(path, size)
        if weight is not None:
            try:
                axes = f.get_variation_axes()
                vals = []
                for ax in axes:
                    tag = ax.get("name", b"").decode("utf-8", "ignore").lower()
                    if "weight" in tag:
                        vals.append(weight)
                    else:
                        vals.append(ax.get("default", 14))
                if vals:
                    f.set_variation_by_axes(vals)
            except Exception:
                pass
        return f
    except Exception:
        return ImageFont.truetype(FONT_BOLD_FB if (weight and weight >= 600) else FONT_REG_FB, size)

def make_bg(accent_rgb):
    img = Image.new("RGBA", (W, H), (11, 17, 26, 255))
    draw = ImageDraw.Draw(img)
    # Subtle vertical gradient
    for y in range(H):
        t = y / H
        r = int(11 + (17 - 11) * t)
        g = int(17 + (25 - 17) * t)
        b = int(26 + (39 - 26) * t)
        draw.line([(0, y), (W, y)], fill=(r, g, b, 255))

    # Soft accent glow in top-left
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(glow)
    ar, ag, ab = accent_rgb
    for rad in range(360, 0, -12):
        alpha = int(26 * (1 - rad / 360) ** 2)
        gdraw.ellipse((40 - rad, -40 - rad, 40 + rad, -40 + rad), fill=(ar, ag, ab, alpha))
    img = Image.alpha_composite(img, glow)

    # Outer card frame
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle([24, 24, W - 24, H - 24], radius=24, fill=(16, 24, 37, 235), outline=(41, 59, 86, 255), width=2)
    # Top accent bar
    draw.rounded_rectangle([48, 24, 320, 30], radius=3, fill=(ar, ag, ab, 255))
    return img

def draw_pill(draw, x, y, text, font, bg_rgba, fg_rgba, outline_rgba=None, pad_x=16, pad_y=8):
    bbox = draw.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    pw, ph = tw + pad_x * 2, th + pad_y * 2
    draw.rounded_rectangle([x, y, x + pw, y + ph], radius=ph // 2, fill=bg_rgba, outline=outline_rgba, width=1 if outline_rgba else 0)
    draw.text((x + pad_x, y + pad_y - bbox[1]), text, font=font, fill=fg_rgba)
    return pw, ph

def draw_dino_card(out_path):
    accent = (46, 230, 166)  # emerald teal
    img = make_bg(accent)
    draw = ImageDraw.Draw(img)

    f_eyebrow = load_font(FONT_MONO, 16, 600)
    f_title = load_font(FONT_OUTFIT, 48, 700)
    f_sub = load_font(FONT_INTER, 20, 500)
    f_pill = load_font(FONT_MONO, 15, 600)
    f_label = load_font(FONT_INTER, 16, 600)
    f_val = load_font(FONT_OUTFIT, 24, 700)
    f_pts = load_font(FONT_MONO, 14, 500)
    f_sec = load_font(FONT_MONO, 14, 700)
    f_foot = load_font(FONT_INTER, 15, 500)

    # Top pills row
    px = 56
    py = 52
    pw, _ = draw_pill(draw, px, py, "OFFICIAL PvE", f_pill, (20, 62, 54, 255), (82, 242, 184, 255), (46, 230, 166, 140))
    px += pw + 12
    pw, _ = draw_pill(draw, px, py, "VERIFIED SCAN", f_pill, (22, 46, 74, 255), (125, 211, 252, 255), (56, 189, 248, 120))
    px += pw + 12
    pw, _ = draw_pill(draw, px, py, "DINO · TEK BINOCULARS", f_pill, (30, 41, 59, 255), (186, 202, 224, 255), (71, 85, 105, 140))

    # Leaderboard badge top-right
    lb_text = "#4 OFFICIAL PvE · MELEE"
    bbox = draw.textbbox((0, 0), lb_text, font=f_pill)
    lb_w = (bbox[2] - bbox[0]) + 32
    draw_pill(draw, W - 56 - lb_w, py, lb_text, f_pill, (68, 49, 16, 255), (251, 191, 36, 255), (245, 158, 11, 160))

    # Title block
    draw.text((56, 106), "Rex", font=f_title, fill=(244, 248, 255, 255))
    draw.text((156, 123), "Lv. 298  ·  Female  ·  100% Imprint", font=f_sub, fill=(148, 168, 196, 255))

    # Left panel: Stat bars (6 stats in 2x3 or 1 column? Let's do a crisp 2-column grid of 6 stat rows)
    draw.text((56, 182), "FINAL STATS  &  WILD / MUTATED POINTS", font=f_sec, fill=(116, 140, 172, 255))

    stats = [
        ("Health",  "42,800",  "54W  +18M", 0.86, (46, 230, 166)),
        ("Melee",   "1,185%",  "58W  +24M", 0.94, (251, 191, 36)),
        ("Stamina", "2,140",   "38W",       0.62, (56, 189, 248)),
        ("Weight",  "1,420",   "41W",       0.68, (56, 189, 248)),
        ("Food",    "11,400",  "32W",       0.48, (148, 163, 184)),
        ("Oxygen",  "615",     "29W",       0.42, (148, 163, 184)),
    ]

    col_w = 355
    gap_x = 24
    start_y = 214
    row_h = 104

    for idx, (name, val, pts, fill_ratio, bar_col) in enumerate(stats):
        col = idx % 2
        row = idx // 2
        x = 56 + col * (col_w + gap_x)
        y = start_y + row * (row_h + 14)

        draw.rounded_rectangle([x, y, x + col_w, y + row_h], radius=14, fill=(22, 33, 50, 255), outline=(38, 55, 80, 255), width=1)
        draw.text((x + 18, y + 14), name, font=f_label, fill=(156, 176, 204, 255))
        # Points tag on right
        pb = draw.textbbox((0, 0), pts, font=f_pts)
        draw.text((x + col_w - 18 - (pb[2] - pb[0]), y + 16), pts, font=f_pts, fill=(125, 211, 252, 255) if "+" in pts else (126, 147, 175, 255))
        # Value
        draw.text((x + 18, y + 40), val, font=f_val, fill=(244, 248, 255, 255))
        # Progress bar
        bx1, by1, bx2, by2 = x + 18, y + 80, x + col_w - 18, y + 88
        draw.rounded_rectangle([bx1, by1, bx2, by2], radius=4, fill=(13, 21, 33, 255))
        fw = max(12, int((bx2 - bx1) * fill_ratio))
        draw.rounded_rectangle([bx1, by1, bx1 + fw, by2], radius=4, fill=bar_col + (255,))

    # Right sidebar: Traits + Scan Proof Preview
    rx = 56 + 2 * col_w + gap_x + 28
    rw = W - 56 - rx
    draw.text((rx, 182), "TRAITS  &  PROOF", font=f_sec, fill=(116, 140, 172, 255))

    # Traits box
    draw.rounded_rectangle([rx, 214, rx + rw, 366], radius=14, fill=(22, 33, 50, 255), outline=(38, 55, 80, 255), width=1)
    draw.text((rx + 18, 228), "Active Traits", font=f_label, fill=(156, 176, 204, 255))
    draw_pill(draw, rx + 18, 262, "Vampiric II", f_pill, (38, 28, 58, 255), (216, 180, 254, 255), (168, 85, 247, 140), pad_x=14, pad_y=7)
    draw_pill(draw, rx + 18, 308, "Heavy Hitter I", f_pill, (54, 34, 24, 255), (253, 186, 116, 255), (249, 115, 22, 140), pad_x=14, pad_y=7)

    # Scan proof box
    draw.rounded_rectangle([rx, 384, rx + rw, 554], radius=14, fill=(18, 28, 43, 255), outline=(38, 55, 80, 255), width=1)
    draw.text((rx + 18, 398), "Scan Proof Attached", font=f_label, fill=(156, 176, 204, 255))
    # Mock thumbnail placeholder inside proof box
    tx1, ty1, tx2, ty2 = rx + 18, 430, rx + rw - 18, 514
    draw.rounded_rectangle([tx1, ty1, tx2, ty2], radius=10, fill=(11, 18, 29, 255), outline=(46, 230, 166, 90), width=1)
    # Subtle stylized HUD lines inside mock thumbnail
    draw.line([(tx1 + 14, ty1 + 22), (tx1 + 110, ty1 + 22)], fill=(46, 230, 166, 140), width=3)
    draw.line([(tx1 + 14, ty1 + 40), (tx2 - 34, ty1 + 40)], fill=(71, 96, 130, 150), width=2)
    draw.line([(tx1 + 14, ty1 + 56), (tx2 - 64, ty1 + 56)], fill=(71, 96, 130, 150), width=2)
    draw.text((tx1 + 14, ty1 + 64), "raw_scan_rex298.jpg", font=load_font(FONT_MONO, 12, 500), fill=(116, 140, 172, 255))
    draw.text((rx + 18, 524), "Vision-parsed · 0 manual edits", font=load_font(FONT_INTER, 13, 500), fill=(82, 242, 184, 255))

    # Footer divider & metadata
    draw.line([(56, 588), (W - 56, 588)], fill=(36, 52, 76, 255), width=1)
    draw.text((56, 604), "@ExamplePlayer  ·  Tribe: Ironfang  ·  Public Showcase", font=f_foot, fill=(148, 168, 196, 255))
    rtxt = "EXAMPLE DATA  ·  ARK MANAGER"
    rb = draw.textbbox((0, 0), rtxt, font=f_sec)
    draw.text((W - 56 - (rb[2] - rb[0]), 606), rtxt, font=f_sec, fill=(100, 120, 148, 255))

    img.convert("RGB").save(out_path, "PNG")


def draw_blueprint_card(out_path):
    accent = (56, 232, 255)  # Ascendant cyan
    img = make_bg(accent)
    draw = ImageDraw.Draw(img)

    f_title = load_font(FONT_OUTFIT, 44, 700)
    f_sub = load_font(FONT_INTER, 20, 500)
    f_pill = load_font(FONT_MONO, 15, 600)
    f_label = load_font(FONT_INTER, 16, 600)
    f_big = load_font(FONT_OUTFIT, 46, 700)
    f_val = load_font(FONT_OUTFIT, 24, 700)
    f_sec = load_font(FONT_MONO, 14, 700)
    f_foot = load_font(FONT_INTER, 15, 500)

    # Top pills row
    px = 56
    py = 52
    pw, _ = draw_pill(draw, px, py, "ASCENDANT", f_pill, (14, 58, 72, 255), (56, 232, 255, 255), (56, 232, 255, 180))
    px += pw + 12
    pw, _ = draw_pill(draw, px, py, "OFFICIAL PvP", f_pill, (68, 26, 36, 255), (253, 164, 175, 255), (244, 63, 94, 140))
    px += pw + 12
    pw, _ = draw_pill(draw, px, py, "VERIFIED SCAN", f_pill, (22, 46, 74, 255), (125, 211, 252, 255), (56, 189, 248, 120))

    # Leaderboard badge top-right
    lb_text = "#2 OFFICIAL PvP · ARMOR"
    bbox = draw.textbbox((0, 0), lb_text, font=f_pill)
    lb_w = (bbox[2] - bbox[0]) + 32
    draw_pill(draw, W - 56 - lb_w, py, lb_text, f_pill, (68, 49, 16, 255), (251, 191, 36, 255), (245, 158, 11, 160))

    # Title block
    draw.text((56, 108), "Rex Saddle", font=f_title, fill=(244, 248, 255, 255))
    draw.text((294, 124), "Blueprint  ·  Class: Saddle", font=f_sub, fill=(148, 168, 196, 255))

    # Left panel: Hero Stat + Secondary Specs
    draw.text((56, 182), "ITEM STATS", font=f_sec, fill=(116, 140, 172, 255))

    # Hero Armor Card
    draw.rounded_rectangle([56, 214, 520, 404], radius=16, fill=(22, 33, 50, 255), outline=(56, 232, 255, 120), width=2)
    draw.text((80, 234), "ARMOR RATING", font=f_sec, fill=(125, 211, 252, 255))
    draw.text((80, 260), "124.0", font=f_big, fill=(244, 248, 255, 255))
    draw.text((224, 278), "Official cap (124.0)", font=f_label, fill=(56, 232, 255, 255))
    # Cap bar
    draw.rounded_rectangle([80, 340, 496, 354], radius=7, fill=(13, 21, 33, 255))
    draw.rounded_rectangle([80, 340, 496, 354], radius=7, fill=(56, 232, 255, 255))
    draw.text((80, 366), "Top 0.5% among Official PvP Rex Saddle blueprints", font=load_font(FONT_INTER, 14, 500), fill=(148, 168, 196, 255))

    # Two smaller spec cards below Hero
    specs = [("DURABILITY", "N/A (Saddle)"), ("INSULATION", "—")]
    sw = 222
    for i, (slbl, sval) in enumerate(specs):
        sx = 56 + i * (sw + 20)
        draw.rounded_rectangle([sx, 422, sx + sw, 554], radius=14, fill=(22, 33, 50, 255), outline=(38, 55, 80, 255), width=1)
        draw.text((sx + 18, 440), slbl, font=f_sec, fill=(116, 140, 172, 255))
        draw.text((sx + 18, 474), sval, font=f_val, fill=(226, 236, 248, 255))
        draw.text((sx + 18, 514), "Structured by class", font=load_font(FONT_INTER, 13, 500), fill=(106, 128, 156, 255))

    # Right panel: Crafting Costs + Scan Proof
    rx = 556
    rw = W - 56 - rx
    draw.text((rx, 182), "CRAFTING COSTS  &  PROOF", font=f_sec, fill=(116, 140, 172, 255))

    # Crafting costs box
    draw.rounded_rectangle([rx, 214, rx + rw, 404], radius=16, fill=(22, 33, 50, 255), outline=(38, 55, 80, 255), width=1)
    costs = [
        ("Hide",        "18,420", (245, 158, 11)),
        ("Fiber",       "9,850",  (74, 222, 128)),
        ("Metal Ingot", "2,640",  (148, 163, 184)),
    ]
    cy = 236
    for mat, qty, dot_col in costs:
        draw.ellipse([rx + 22, cy + 9, rx + 34, cy + 21], fill=dot_col + (255,))
        draw.text((rx + 48, cy + 3), mat, font=load_font(FONT_INTER, 19, 600), fill=(220, 232, 246, 255))
        qb = draw.textbbox((0, 0), qty, font=f_val)
        draw.text((rx + rw - 24 - (qb[2] - qb[0]), cy), qty, font=f_val, fill=(244, 248, 255, 255))
        if mat != "Metal Ingot":
            draw.line([(rx + 22, cy + 44), (rx + rw - 22, cy + 44)], fill=(34, 49, 72, 255), width=1)
        cy += 56

    # Scan proof bar below crafting costs
    draw.rounded_rectangle([rx, 422, rx + rw, 554], radius=14, fill=(18, 28, 43, 255), outline=(38, 55, 80, 255), width=1)
    draw.text((rx + 20, 440), "SCAN PROOF ATTACHED", font=f_sec, fill=(116, 140, 172, 255))
    # Mini proof preview left + metadata right
    draw.rounded_rectangle([rx + 20, 470, rx + 180, 536], radius=10, fill=(11, 18, 29, 255), outline=(56, 232, 255, 110), width=1)
    draw.line([(rx + 32, 488), (rx + 124, 488)], fill=(56, 232, 255, 180), width=3)
    draw.line([(rx + 32, 504), (rx + 162, 504)], fill=(71, 96, 130, 160), width=2)
    draw.line([(rx + 32, 518), (rx + 140, 518)], fill=(71, 96, 130, 160), width=2)

    draw.text((rx + 198, 474), "raw_bp_rexsaddle.jpg", font=load_font(FONT_MONO, 15, 600), fill=(226, 236, 248, 255))
    draw.text((rx + 198, 500), "Vision-parsed · 1 cost field confirmed", font=load_font(FONT_INTER, 14, 500), fill=(125, 211, 252, 255))

    # Footer
    draw.line([(56, 588), (W - 56, 588)], fill=(36, 52, 76, 255), width=1)
    draw.text((56, 604), "@ExamplePlayer  ·  Solo Vault (Public)  ·  Public Showcase", font=f_foot, fill=(148, 168, 196, 255))
    rtxt = "EXAMPLE DATA  ·  ARK MANAGER"
    rb = draw.textbbox((0, 0), rtxt, font=f_sec)
    draw.text((W - 56 - (rb[2] - rb[0]), 606), rtxt, font=f_sec, fill=(100, 120, 148, 255))

    img.convert("RGB").save(out_path, "PNG")


if __name__ == "__main__":
    draw_dino_card("/workspace/ark-manager/mocks/dino-stat-card-mock.png")
    draw_blueprint_card("/workspace/ark-manager/mocks/blueprint-stat-card-mock.png")
    print("OK")
