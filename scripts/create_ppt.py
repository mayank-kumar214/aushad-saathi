"""
Generate a professional SIH-level PowerPoint presentation for Aushadhi Setu.
"""

from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE

# ── Brand Colors ─────────────────────────────────────────────────────────────
NAVY        = RGBColor(0x0F, 0x3A, 0x5F)   # --accent-primary
NAVY_DARK   = RGBColor(0x0C, 0x2F, 0x4D)   # --accent-primary-strong
TEAL        = RGBColor(0x0E, 0x7C, 0x86)   # --accent-secondary
WHITE       = RGBColor(0xFF, 0xFF, 0xFF)
OFF_WHITE   = RGBColor(0xF4, 0xF6, 0xF8)   # --bg-base
LIGHT_GREY  = RGBColor(0xE2, 0xE6, 0xEB)   # --border-default
DARK_TEXT    = RGBColor(0x0D, 0x1B, 0x2A)   # --text-primary
MUTED_TEXT  = RGBColor(0x55, 0x60, 0x6E)   # --text-muted
GREEN       = RGBColor(0x1A, 0x7F, 0x4B)   # --state-success
AMBER       = RGBColor(0xC7, 0x77, 0x00)   # --state-warning
RED         = RGBColor(0xC0, 0x39, 0x2B)   # --state-danger
INFO_TEAL   = RGBColor(0x0E, 0x74, 0x90)   # --state-info
GOLD        = RGBColor(0xD4, 0xA5, 0x37)


# ── Helper Functions ─────────────────────────────────────────────────────────

def add_bg_rect(slide, color=NAVY):
    """Full-slide background rectangle."""
    shape = slide.shapes.add_shape(
        MSO_SHAPE.RECTANGLE, Emu(0), Emu(0),
        Emu(12192000), Emu(6858000)  # 16:9
    )
    shape.fill.solid()
    shape.fill.fore_color.rgb = color
    shape.line.fill.background()
    shape.rotation = 0.0
    return shape


def add_accent_bar(slide, top=Emu(0), height=Emu(120000), color=TEAL):
    """Thin horizontal accent bar."""
    shape = slide.shapes.add_shape(
        MSO_SHAPE.RECTANGLE, Emu(0), top,
        Emu(12192000), height
    )
    shape.fill.solid()
    shape.fill.fore_color.rgb = color
    shape.line.fill.background()
    return shape


def add_side_bar(slide, width=Emu(400000), color=TEAL):
    """Vertical left accent bar."""
    shape = slide.shapes.add_shape(
        MSO_SHAPE.RECTANGLE, Emu(0), Emu(0),
        width, Emu(6858000)
    )
    shape.fill.solid()
    shape.fill.fore_color.rgb = color
    shape.line.fill.background()
    return shape


def add_text_box(slide, text, left, top, width, height,
                 font_size=18, bold=False, color=DARK_TEXT,
                 alignment=PP_ALIGN.LEFT, font_name="Calibri",
                 line_spacing=1.2):
    """Add a text box with formatted text."""
    txBox = slide.shapes.add_textbox(left, top, width, height)
    tf = txBox.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.text = text
    p.font.size = Pt(font_size)
    p.font.bold = bold
    p.font.color.rgb = color
    p.font.name = font_name
    p.alignment = alignment
    p.space_after = Pt(0)
    if line_spacing != 1.0:
        p.line_spacing = Pt(font_size * line_spacing)
    return txBox


def add_bullet_list(slide, items, left, top, width, height,
                    font_size=14, color=DARK_TEXT, bullet_color=TEAL,
                    font_name="Calibri", spacing=8):
    """Add a bulleted list."""
    txBox = slide.shapes.add_textbox(left, top, width, height)
    tf = txBox.text_frame
    tf.word_wrap = True

    for i, item in enumerate(items):
        if i == 0:
            p = tf.paragraphs[0]
        else:
            p = tf.add_paragraph()
        p.text = item
        p.font.size = Pt(font_size)
        p.font.color.rgb = color
        p.font.name = font_name
        p.space_after = Pt(spacing)
        p.level = 0
        # Bullet character
        pPr = p._pPr
        if pPr is None:
            from pptx.oxml.ns import qn
            pPr = p._p.get_or_add_pPr()
        from pptx.oxml.ns import qn
        buNone = pPr.findall(qn('a:buNone'))
        for b in buNone:
            pPr.remove(b)
        buChar = pPr.find(qn('a:buChar'))
        if buChar is None:
            from lxml import etree
            buChar = etree.SubElement(pPr, qn('a:buChar'))
        buChar.set('char', '▸')
        # Bullet color
        buClr = pPr.find(qn('a:buClr'))
        if buClr is None:
            from lxml import etree
            buClr = etree.SubElement(pPr, qn('a:buClr'))
        srgbClr = buClr.find(qn('a:srgbClr'))
        if srgbClr is None:
            from lxml import etree
            srgbClr = etree.SubElement(buClr, qn('a:srgbClr'))
        srgbClr.set('val', f'{bullet_color[0]:02X}{bullet_color[1]:02X}{bullet_color[2]:02X}')

    return txBox


def add_card(slide, left, top, width, height, title, body,
             accent_color=TEAL, bg_color=WHITE):
    """Add a card-style box with title and body."""
    # Card background
    card = slide.shapes.add_shape(
        MSO_SHAPE.ROUNDED_RECTANGLE, left, top, width, height
    )
    card.fill.solid()
    card.fill.fore_color.rgb = bg_color
    card.line.color.rgb = LIGHT_GREY
    card.line.width = Pt(1)
    # Adjustments attr
    card.adjustments[0] = 0.02  # corner radius

    # Top accent line
    accent = slide.shapes.add_shape(
        MSO_SHAPE.RECTANGLE,
        left + Emu(30000), top + Emu(30000),
        Emu(60000), height - Emu(60000)
    )
    accent.fill.solid()
    accent.fill.fore_color.rgb = accent_color
    accent.line.fill.background()

    # Title
    add_text_box(slide, title,
                 left + Emu(130000), top + Emu(50000),
                 width - Emu(160000), Emu(350000),
                 font_size=13, bold=True, color=NAVY)

    # Body
    add_text_box(slide, body,
                 left + Emu(130000), top + Emu(380000),
                 width - Emu(160000), height - Emu(430000),
                 font_size=11, color=MUTED_TEXT, line_spacing=1.3)

    return card


def add_section_header(slide, number, title, subtitle=""):
    """Add a section divider slide layout."""
    add_bg_rect(slide, NAVY)
    add_accent_bar(slide, Emu(3200000), Emu(80000), TEAL)

    # Section number
    add_text_box(slide, f"0{number}", Inches(1), Inches(1.5),
                 Inches(2), Inches(1),
                 font_size=60, bold=True, color=TEAL, font_name="Calibri Light")

    # Title
    add_text_box(slide, title, Inches(1), Inches(2.8),
                 Inches(8), Inches(1),
                 font_size=36, bold=True, color=WHITE, font_name="Calibri Light")

    # Subtitle
    if subtitle:
        add_text_box(slide, subtitle, Inches(1), Inches(3.8),
                     Inches(8), Inches(0.8),
                     font_size=16, color=RGBColor(0xA0, 0xB8, 0xCC))


def slide_number_footer(slide, num):
    """Add slide number at bottom right."""
    add_text_box(slide, str(num),
                 Emu(11300000), Emu(6500000),
                 Emu(700000), Emu(300000),
                 font_size=10, color=MUTED_TEXT, alignment=PP_ALIGN.RIGHT)


# ── Presentation ─────────────────────────────────────────────────────────────

prs = Presentation()
prs.slide_width = Emu(12192000)   # 16:9
prs.slide_height = Emu(6858000)
blank_layout = prs.slide_layouts[6]  # blank


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 1 — TITLE
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_bg_rect(slide, NAVY)
add_accent_bar(slide, Emu(4600000), Emu(100000), TEAL)

# Title
add_text_box(slide, "AUSHADHI SETU", Inches(1), Inches(1.2),
             Inches(8), Inches(1.2),
             font_size=48, bold=True, color=WHITE, font_name="Calibri Light")

# Subtitle
add_text_box(slide, "औषधि सेतु — The Medicine Bridge", Inches(1), Inches(2.2),
             Inches(8), Inches(0.6),
             font_size=22, color=GOLD, font_name="Calibri")

# Tagline
add_text_box(slide, "Federated AI Platform for National-Scale Health Resource\n& Supply Chain Management",
             Inches(1), Inches(3.0), Inches(8), Inches(1),
             font_size=18, color=RGBColor(0xB0, 0xC4, 0xD8))

# Bottom info
add_text_box(slide, "Smart India Hackathon 2024  |  Problem Statement: SIH-XXXX  |  Team Name",
             Inches(1), Inches(5.3), Inches(10), Inches(0.4),
             font_size=12, color=RGBColor(0x80, 0x90, 0xA0), alignment=PP_ALIGN.LEFT)

add_text_box(slide, "Ministry of Health & Family Welfare  •  National Health Mission",
             Inches(1), Inches(5.7), Inches(10), Inches(0.4),
             font_size=11, color=RGBColor(0x60, 0x75, 0x85))


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 2 — PROBLEM STATEMENT
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_side_bar(slide, Emu(200000), NAVY)
slide_number_footer(slide, 2)

add_text_box(slide, "THE PROBLEM", Inches(0.7), Inches(0.3),
             Inches(4), Inches(0.5),
             font_size=12, bold=True, color=TEAL, font_name="Calibri")

add_text_box(slide, "Why India's PHC Supply Chain\nis Failing", Inches(0.7), Inches(0.7),
             Inches(5), Inches(1),
             font_size=28, bold=True, color=NAVY, font_name="Calibri Light")

# Problem stats cards
stats = [
    ("1,56,000+", "Primary Health Centres\nacross India", RED),
    ("30-40%", "Essential medicines face\nstock-outs annually", AMBER),
    ("Zero", "Real-time visibility across\nthe supply chain", NAVY),
    ("72 hrs+", "Average delay in\nstock-out detection", RED),
]

card_w = Emu(2600000)
card_h = Emu(1600000)
start_x = Emu(700000)
gap = Emu(180000)

for i, (stat, label, color) in enumerate(stats):
    x = start_x + i * (card_w + gap)
    y = Emu(2000000)

    card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, y, card_w, card_h)
    card.fill.solid()
    card.fill.fore_color.rgb = OFF_WHITE
    card.line.color.rgb = LIGHT_GREY
    card.line.width = Pt(1)
    card.adjustments[0] = 0.04

    # Top accent
    acc = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, x, y, card_w, Emu(60000))
    acc.fill.solid()
    acc.fill.fore_color.rgb = color
    acc.line.fill.background()

    add_text_box(slide, stat, x + Emu(120000), y + Emu(200000),
                 card_w - Emu(240000), Emu(500000),
                 font_size=30, bold=True, color=color, font_name="Calibri Light")

    add_text_box(slide, label, x + Emu(120000), y + Emu(750000),
                 card_w - Emu(240000), Emu(700000),
                 font_size=12, color=MUTED_TEXT)

# Bottom quote
add_text_box(slide,
    "\"The inability to track medicines, patient footfall, and resource utilisation in real time\n"
    "across vast networks of PHCs limits the country's capacity to respond when it matters most.\"",
    Inches(0.7), Inches(4.2), Inches(9), Inches(1),
    font_size=13, color=MUTED_TEXT, font_name="Calibri")


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 3 — OUR SOLUTION
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_side_bar(slide, Emu(200000), NAVY)
slide_number_footer(slide, 3)

add_text_box(slide, "OUR SOLUTION", Inches(0.7), Inches(0.3),
             Inches(4), Inches(0.5),
             font_size=12, bold=True, color=TEAL)

add_text_box(slide, "Aushadhi Setu — The Medicine Bridge",
             Inches(0.7), Inches(0.7), Inches(8), Inches(0.7),
             font_size=28, bold=True, color=NAVY, font_name="Calibri Light")

add_text_box(slide, "A predictive intelligence layer that sits ABOVE existing systems (e-Aushadhi/DVDMS),\nbringing AI-powered forecasting, real-time visibility, and automated redistribution to India's entire PHC network.",
             Inches(0.7), Inches(1.4), Inches(9), Inches(0.8),
             font_size=14, color=MUTED_TEXT)

# Four capability cards
capabilities = [
    ("🎙️ Voice-First Reporting",
     "PHC workers report stock by voice in Hindi/Marathi/English — AI extracts, validates & saves automatically.",
     TEAL),
    ("🧠 Predictive Intelligence",
     "AutoARIMA/AutoETS forecasting per PHC×medicine. Predict stock-outs days before they happen with risk scoring.",
     NAVY),
    ("🔄 Smart Redistribution",
     "OR-Tools optimization engine finds surplus sources, recommends cross-facility transfers with distance & urgency.",
     GREEN),
    ("🌐 Federated Learning",
     "States improve a shared model without sharing raw data — privacy-preserving AI across India's health network.",
     INFO_TEAL),
]

for i, (title, body, color) in enumerate(capabilities):
    row = i // 2
    col = i % 2
    x = Emu(700000) + col * Emu(5400000)
    y = Emu(2600000) + row * Emu(1800000)
    add_card(slide, x, y, Emu(5000000), Emu(1500000), title, body, color)


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 4 — SECTION: ARCHITECTURE
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_section_header(slide, 1, "System Architecture",
                   "Microservices • Federated • Event-Driven")


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 5 — HIGH-LEVEL ARCHITECTURE
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_side_bar(slide, Emu(200000), NAVY)
slide_number_footer(slide, 5)

add_text_box(slide, "HIGH-LEVEL ARCHITECTURE", Inches(0.7), Inches(0.3),
             Inches(6), Inches(0.5),
             font_size=12, bold=True, color=TEAL)

add_text_box(slide, "Four-Service Microservice Architecture",
             Inches(0.7), Inches(0.7), Inches(8), Inches(0.6),
             font_size=24, bold=True, color=NAVY, font_name="Calibri Light")

# Architecture boxes
services = [
    ("Frontend\nNext.js 16 + TypeScript", "App Router • shadcn/ui\nTailwind v4 • Recharts\nLeaflet Maps • WebSocket",
     Inches(0.7), Inches(1.8), TEAL),
    ("Backend API\nPython 3.12 + FastAPI", "REST /api/v1/* • JWT RBAC\nStock Ledger • WebSocket\nAudit • Orchestration",
     Inches(3.35), Inches(1.8), NAVY),
    ("AI Engine\nStatsForecast + OR-Tools", "Forecasting • Anomaly\nOR-Tools Optimizer\nFederated (Flower)\nModel Versioning",
     Inches(6.0), Inches(1.8), GREEN),
    ("Voice Engine\nfaster-whisper + Gemini", "STT (Hindi/Marathi/EN)\nGemini NLU Extraction\nedge-tts Confirmation\nRule-based Fallback",
     Inches(8.65), Inches(1.8), AMBER),
]

for title, body, x, y, color in services:
    box_w = Emu(2900000)
    box_h = Emu(2200000)
    card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, y, box_w, box_h)
    card.fill.solid()
    card.fill.fore_color.rgb = OFF_WHITE
    card.line.color.rgb = color
    card.line.width = Pt(2)
    card.adjustments[0] = 0.03

    acc = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, x, y, box_w, Emu(80000))
    acc.fill.solid()
    acc.fill.fore_color.rgb = color
    acc.line.fill.background()

    add_text_box(slide, title, x + Emu(100000), y + Emu(180000),
                 box_w - Emu(200000), Emu(550000),
                 font_size=13, bold=True, color=NAVY)
    add_text_box(slide, body, x + Emu(100000), y + Emu(750000),
                 box_w - Emu(200000), Emu(1400000),
                 font_size=11, color=MUTED_TEXT)

# Data layer
data_y = Emu(4300000)
data_services = [
    ("PostgreSQL (Supabase)", "Source of truth • 28 tables\nAppend-only ledger", NAVY),
    ("Redis (Upstash)", "WebSocket pub/sub\nEphemeral cache • TLS", TEAL),
    ("GitHub Actions", "Nightly retrain cron\nCI/CD pipeline", MUTED_TEXT),
]

for i, (title, body, color) in enumerate(data_services):
    x = Emu(700000) + i * Emu(3800000)
    box_w = Emu(3500000)
    box_h = Emu(1200000)

    card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, data_y, box_w, box_h)
    card.fill.solid()
    card.fill.fore_color.rgb = WHITE
    card.line.color.rgb = LIGHT_GREY
    card.line.width = Pt(1)
    card.adjustments[0] = 0.04

    add_text_box(slide, title, x + Emu(120000), data_y + Emu(100000),
                 box_w - Emu(240000), Emu(350000),
                 font_size=13, bold=True, color=color)
    add_text_box(slide, body, x + Emu(120000), data_y + Emu(450000),
                 box_w - Emu(240000), Emu(600000),
                 font_size=11, color=MUTED_TEXT)


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 6 — TECH STACK
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_side_bar(slide, Emu(200000), NAVY)
slide_number_footer(slide, 6)

add_text_box(slide, "TECHNOLOGY STACK", Inches(0.7), Inches(0.3),
             Inches(4), Inches(0.5),
             font_size=12, bold=True, color=TEAL)

add_text_box(slide, "Built for Scale, Designed for Simplicity",
             Inches(0.7), Inches(0.7), Inches(8), Inches(0.6),
             font_size=24, bold=True, color=NAVY, font_name="Calibri Light")

stack_items = [
    ("Frontend", "Next.js 16, TypeScript, Tailwind CSS v4, shadcn/ui (Radix), Recharts, Leaflet, TanStack Query, Zustand"),
    ("Backend", "Python 3.12, FastAPI, SQLAlchemy 2.0, Alembic, JWT (PyJWT), PBKDF2 Auth, WebSockets"),
    ("AI / ML", "StatsForecast (AutoARIMA, AutoETS, SeasonalNaive), scikit-learn (IsolationForest), OR-Tools (MIP Solver)"),
    ("Voice", "faster-whisper (STT), Google Gemini 2.5 (NLU Extraction), edge-tts + gTTS (Text-to-Speech)"),
    ("Federated", "Flower (flwr) — FedAvg simulation, pure-NumPy linear model, 3+ state clients"),
    ("Database", "PostgreSQL 15+ on Supabase (free tier, PgBouncer), Redis on Upstash (TLS pub/sub)"),
    ("DevOps", "GitHub Actions (nightly retrain cron), Makefile orchestration, Vercel (frontend deploy)"),
]

for i, (category, tech) in enumerate(stack_items):
    y = Emu(1700000) + i * Emu(660000)

    # Category label
    cat_box = slide.shapes.add_shape(
        MSO_SHAPE.ROUNDED_RECTANGLE,
        Emu(700000), y, Emu(1600000), Emu(500000)
    )
    cat_box.fill.solid()
    cat_box.fill.fore_color.rgb = NAVY
    cat_box.line.fill.background()
    cat_box.adjustments[0] = 0.1

    add_text_box(slide, category,
                 Emu(750000), y + Emu(100000),
                 Emu(1500000), Emu(300000),
                 font_size=12, bold=True, color=WHITE, alignment=PP_ALIGN.CENTER)

    # Tech details
    add_text_box(slide, tech,
                 Emu(2500000), y + Emu(100000),
                 Emu(8800000), Emu(400000),
                 font_size=12, color=DARK_TEXT)


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 7 — SECTION: CORE FEATURES
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_section_header(slide, 2, "Core Features",
                   "Voice • Forecast • Optimize • Federate")


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 8 — VOICE REPORTING PIPELINE
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_side_bar(slide, Emu(200000), NAVY)
slide_number_footer(slide, 8)

add_text_box(slide, "VOICE-FIRST REPORTING", Inches(0.7), Inches(0.3),
             Inches(4), Inches(0.5),
             font_size=12, bold=True, color=TEAL)

add_text_box(slide, "Multilingual Voice Pipeline",
             Inches(0.7), Inches(0.7), Inches(8), Inches(0.6),
             font_size=24, bold=True, color=NAVY, font_name="Calibri Light")

add_text_box(slide,
    "\"Paracetamol 50 bache hain, insulin khatam hai, aaj 120 patients aaye\"",
    Inches(0.7), Inches(1.4), Inches(9), Inches(0.5),
    font_size=14, color=MUTED_TEXT, font_name="Calibri")

# Pipeline steps
pipeline_steps = [
    ("1", "Speech-to-Text", "faster-whisper\nHindi / Marathi / EN\nOffline, int8 CPU", TEAL),
    ("2", "NLU Extraction", "Gemini 2.5 Flash\nStructured entities\n+ Rule fallback", NAVY),
    ("3", "Validation", "Deterministic rules\nRange checks\nUser confirmation", AMBER),
    ("4", "Ledger Update", "Append-only stock\nForecast re-train\nWebSocket broadcast", GREEN),
    ("5", "TTS Confirm", "edge-tts response\nIndian voices\ngTTS fallback", INFO_TEAL),
]

step_w = Emu(2050000)
step_h = Emu(2000000)
start_x = Emu(500000)
gap = Emu(130000)

for i, (num, title, body, color) in enumerate(pipeline_steps):
    x = start_x + i * (step_w + gap)
    y = Emu(2400000)

    card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, y, step_w, step_h)
    card.fill.solid()
    card.fill.fore_color.rgb = OFF_WHITE
    card.line.color.rgb = color
    card.line.width = Pt(2)
    card.adjustments[0] = 0.04

    # Step number circle
    circle = slide.shapes.add_shape(MSO_SHAPE.OVAL,
                                     x + Emu(750000), y - Emu(250000),
                                     Emu(500000), Emu(500000))
    circle.fill.solid()
    circle.fill.fore_color.rgb = color
    circle.line.fill.background()
    add_text_box(slide, num, x + Emu(750000), y - Emu(180000),
                 Emu(500000), Emu(400000),
                 font_size=18, bold=True, color=WHITE, alignment=PP_ALIGN.CENTER)

    add_text_box(slide, title, x + Emu(100000), y + Emu(350000),
                 step_w - Emu(200000), Emu(370000),
                 font_size=13, bold=True, color=NAVY, alignment=PP_ALIGN.CENTER)

    add_text_box(slide, body, x + Emu(100000), y + Emu(750000),
                 step_w - Emu(200000), Emu(1000000),
                 font_size=11, color=MUTED_TEXT, alignment=PP_ALIGN.CENTER)

# Bottom note
add_text_box(slide,
    "Key: Gemini only extracts entities — never invents numbers or makes clinical decisions.\n"
    "Every extraction has a deterministic rule-based fallback if API is unreachable.",
    Inches(0.7), Inches(5.1), Inches(9), Inches(0.6),
    font_size=11, color=MUTED_TEXT)


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 9 — PREDICTIVE INTELLIGENCE
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_side_bar(slide, Emu(200000), NAVY)
slide_number_footer(slide, 9)

add_text_box(slide, "PREDICTIVE INTELLIGENCE", Inches(0.7), Inches(0.3),
             Inches(6), Inches(0.5),
             font_size=12, bold=True, color=TEAL)

add_text_box(slide, "Forecast → Detect → Redistribute",
             Inches(0.7), Inches(0.7), Inches(8), Inches(0.6),
             font_size=24, bold=True, color=NAVY, font_name="Calibri Light")

# Three pillars
pillars = [
    ("Demand Forecasting",
     "▸ StatsForecast ensemble:\n   AutoARIMA + AutoETS + SeasonalNaive\n▸ Per PHC × medicine series\n▸ q10/q50/q90 confidence bands\n▸ Stock-out date prediction\n▸ Risk scoring: CRITICAL / HIGH /\n   MEDIUM / LOW\n▸ Continuous + nightly retraining\n▸ Model version tracking",
     TEAL),
    ("Anomaly Detection",
     "▸ IsolationForest on consumption\n   time series\n▸ Z-score based severity\n▸ Types: spike, drop, pattern_shift\n▸ Confidence scoring\n▸ Seasonal adjustment\n▸ Auto-alerts generation\n▸ Historical anomaly tracking",
     AMBER),
    ("Smart Redistribution",
     "▸ OR-Tools MIP solver\n▸ Haversine distance matrix\n▸ Safety buffer constraints\n▸ Urgency + criticality penalties\n▸ Capacity-aware routing\n▸ Gemini explains decisions\n   (never invents numbers)\n▸ e-Aushadhi indent export",
     GREEN),
]

for i, (title, body, color) in enumerate(pillars):
    x = Emu(700000) + i * Emu(3700000)
    y = Emu(1700000)
    w = Emu(3400000)
    h = Emu(4500000)

    card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, y, w, h)
    card.fill.solid()
    card.fill.fore_color.rgb = OFF_WHITE
    card.line.color.rgb = LIGHT_GREY
    card.line.width = Pt(1)
    card.adjustments[0] = 0.02

    acc = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, x, y, w, Emu(80000))
    acc.fill.solid()
    acc.fill.fore_color.rgb = color
    acc.line.fill.background()

    add_text_box(slide, title, x + Emu(150000), y + Emu(200000),
                 w - Emu(300000), Emu(400000),
                 font_size=16, bold=True, color=NAVY)

    add_text_box(slide, body, x + Emu(150000), y + Emu(650000),
                 w - Emu(300000), Emu(3600000),
                 font_size=12, color=DARK_TEXT, line_spacing=1.5)


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 10 — FEDERATED LEARNING
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_side_bar(slide, Emu(200000), NAVY)
slide_number_footer(slide, 10)

add_text_box(slide, "FEDERATED LEARNING", Inches(0.7), Inches(0.3),
             Inches(4), Inches(0.5),
             font_size=12, bold=True, color=TEAL)

add_text_box(slide, "Privacy-Preserving Shared Intelligence",
             Inches(0.7), Inches(0.7), Inches(8), Inches(0.6),
             font_size=24, bold=True, color=NAVY, font_name="Calibri Light")

add_text_box(slide,
    "States improve a shared predictive model without ever sending raw patient or stock data\n"
    "to a central server — only model weights are aggregated.",
    Inches(0.7), Inches(1.4), Inches(9), Inches(0.6),
    font_size=14, color=MUTED_TEXT)

# Fed learning diagram - simplified
# Central server
center_x = Emu(5200000)
center_y = Emu(2800000)
server = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE,
                                 center_x, center_y,
                                 Emu(2200000), Emu(1200000))
server.fill.solid()
server.fill.fore_color.rgb = NAVY
server.line.fill.background()
server.adjustments[0] = 0.06
add_text_box(slide, "Central Aggregator\nFedAvg Server\n(Flower)", center_x + Emu(100000), center_y + Emu(150000),
             Emu(2000000), Emu(900000),
             font_size=12, bold=True, color=WHITE, alignment=PP_ALIGN.CENTER)

# State clients
states = [
    ("Maharashtra\nClient", Emu(1000000), Emu(2200000)),
    ("Karnataka\nClient", Emu(1000000), Emu(4200000)),
    ("Tamil Nadu\nClient", Emu(8600000), Emu(2200000)),
    ("Gujarat\nClient", Emu(8600000), Emu(4200000)),
]

for name, sx, sy in states:
    state_box = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE,
                                        sx, sy, Emu(2000000), Emu(900000))
    state_box.fill.solid()
    state_box.fill.fore_color.rgb = TEAL
    state_box.line.fill.background()
    state_box.adjustments[0] = 0.08
    add_text_box(slide, name, sx + Emu(100000), sy + Emu(150000),
                 Emu(1800000), Emu(600000),
                 font_size=11, bold=True, color=WHITE, alignment=PP_ALIGN.CENTER)

# Key points
fed_points = [
    "Pure-NumPy linear model — no PyTorch dependency, fast CPU simulation",
    "FedAvg aggregation — weighted averaging of model parameters",
    "Per-round MAE/MSE metrics stored in database for transparency",
    "3+ state clients with local training on state-scoped data only",
    "Compliant with data sovereignty — raw data never leaves the state",
]
add_bullet_list(slide, fed_points, Inches(0.7), Inches(5.5),
                Inches(9), Inches(1.5),
                font_size=11, color=DARK_TEXT, spacing=4)


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 11 — SECTION: DATA FLOW
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_section_header(slide, 3, "Data Flow & User Journey",
                   "End-to-End Pipeline • Real-Time Operations")


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 12 — USER FLOW
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_side_bar(slide, Emu(200000), NAVY)
slide_number_footer(slide, 12)

add_text_box(slide, "END-TO-END USER FLOW", Inches(0.7), Inches(0.3),
             Inches(6), Inches(0.5),
             font_size=12, bold=True, color=TEAL)

add_text_box(slide, "From Voice Report to Automated Transfer",
             Inches(0.7), Inches(0.7), Inches(8), Inches(0.6),
             font_size=24, bold=True, color=NAVY, font_name="Calibri Light")

flow_steps = [
    ("1", "PHC Worker\nreports stock\nby voice", TEAL),
    ("2", "AI extracts\nentities,\nvalidates", NAVY),
    ("3", "Stock ledger\nupdates,\nauto re-train", GREEN),
    ("4", "Risk scored,\nalert created\n/ updated", AMBER),
    ("5", "Dashboard\nupdates via\nWebSocket", INFO_TEAL),
    ("6", "Optimizer\nfinds surplus,\nrecommends", NAVY),
    ("7", "Officer\napproves\ntransfer", GREEN),
    ("8", "Transfer\nexecuted,\nlifecycle tracked", TEAL),
]

step_w = Emu(1250000)
step_h = Emu(1500000)
gap = Emu(120000)
start_x = Emu(350000)
y = Emu(1800000)

for i, (num, text, color) in enumerate(flow_steps):
    x = start_x + i * (step_w + gap)

    # Box
    box = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, y, step_w, step_h)
    box.fill.solid()
    box.fill.fore_color.rgb = OFF_WHITE
    box.line.color.rgb = color
    box.line.width = Pt(2)
    box.adjustments[0] = 0.06

    # Number badge
    badge = slide.shapes.add_shape(MSO_SHAPE.OVAL,
                                    x + Emu(425000), y - Emu(200000),
                                    Emu(400000), Emu(400000))
    badge.fill.solid()
    badge.fill.fore_color.rgb = color
    badge.line.fill.background()
    add_text_box(slide, num, x + Emu(425000), y - Emu(140000),
                 Emu(400000), Emu(300000),
                 font_size=14, bold=True, color=WHITE, alignment=PP_ALIGN.CENTER)

    add_text_box(slide, text, x + Emu(60000), y + Emu(350000),
                 step_w - Emu(120000), Emu(1000000),
                 font_size=11, color=DARK_TEXT, alignment=PP_ALIGN.CENTER, line_spacing=1.4)

# Arrows between steps
for i in range(7):
    x = start_x + (i + 1) * (step_w + gap) - gap
    arrow = slide.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW,
                                    x, y + Emu(700000),
                                    gap, Emu(150000))
    arrow.fill.solid()
    arrow.fill.fore_color.rgb = LIGHT_GREY
    arrow.line.fill.background()

# Bottom callout
add_text_box(slide,
    "Every step is real: computed forecasts, observed stock, tracked transfers.\n"
    "No fabricated numbers anywhere in the pipeline — simulated data is explicitly labelled.",
    Inches(0.7), Inches(4.5), Inches(9), Inches(0.8),
    font_size=13, bold=True, color=NAVY)


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 13 — DATA MODEL
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_side_bar(slide, Emu(200000), NAVY)
slide_number_footer(slide, 13)

add_text_box(slide, "DATA MODEL & PROVENANCE", Inches(0.7), Inches(0.3),
             Inches(6), Inches(0.5),
             font_size=12, bold=True, color=TEAL)

add_text_box(slide, "28 Tables • Append-Only Ledger • Full Audit Trail",
             Inches(0.7), Inches(0.7), Inches(8), Inches(0.6),
             font_size=24, bold=True, color=NAVY, font_name="Calibri Light")

# Domain groups
domains = [
    ("Hierarchy", "States → Districts →\nBlocks → Facilities\n(258 PHCs + 17 DWs)"),
    ("Inventory", "Stock Ledger (append-only)\nStock Snapshots\n21 NLEM Medicines"),
    ("Intelligence", "Forecasts, Predictions\nModel Versions\nAnomalies, Alerts"),
    ("Operations", "Transfers + Events\nFootfall, Beds, Staff\nVoice Submissions"),
    ("Auth & Audit", "Users, Roles (RBAC)\nAudit Log, Sessions\nNotifications"),
    ("Federated", "FL Rounds, Clients\nLocal/Global Metrics\nWeight Snapshots"),
]

for i, (title, body) in enumerate(domains):
    row = i // 3
    col = i % 3
    x = Emu(700000) + col * Emu(3600000)
    y = Emu(1700000) + row * Emu(2200000)
    colors = [NAVY, TEAL, GREEN, AMBER, INFO_TEAL, NAVY]
    add_card(slide, x, y, Emu(3300000), Emu(1800000), title, body, colors[i])

# Provenance note
add_text_box(slide,
    "Data honesty invariant: OFFICIAL / DERIVED / OPERATIONAL / SIMULATED clearly labelled in API, DB & UI",
    Inches(0.7), Inches(6.0), Inches(9), Inches(0.4),
    font_size=11, bold=True, color=TEAL)


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 14 — REAL-TIME OPERATIONS
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_side_bar(slide, Emu(200000), NAVY)
slide_number_footer(slide, 14)

add_text_box(slide, "REAL-TIME OPERATIONS", Inches(0.7), Inches(0.3),
             Inches(4), Inches(0.5),
             font_size=12, bold=True, color=TEAL)

add_text_box(slide, "WebSocket Event Bus + Command Centre",
             Inches(0.7), Inches(0.7), Inches(8), Inches(0.6),
             font_size=24, bold=True, color=NAVY, font_name="Calibri Light")

# Event types
events = [
    "stock.updated — new stock report received, ledger appended",
    "forecast.retrained — model re-fitted for PHC×medicine pair",
    "alert.created — stock-out risk threshold breached",
    "alert.resolved — stock replenished above safe threshold",
    "transfer.proposed — optimizer recommends redistribution",
    "transfer.approved — district officer authorizes transfer",
    "anomaly.detected — unusual consumption pattern flagged",
    "federated.round_complete — FL aggregation finished",
]

add_bullet_list(slide, events, Inches(0.7), Inches(1.5),
                Inches(5.5), Inches(4),
                font_size=13, color=DARK_TEXT, spacing=10)

# Right side — dashboard levels
dashboards = [
    ("PHC Dashboard", "Mobile-first • Voice CTA\nStock status • Alerts\nToday's footfall", TEAL),
    ("District Command Centre", "Map view • Alert feed\nAll PHC status • Transfers\nModel console events", NAVY),
    ("State Dashboard", "Aggregate metrics\nCross-district view\nFederated round status", AMBER),
    ("National Overview", "Pan-India choropleth\nEmergency response\nPolicy insights", RED),
]

for i, (title, body, color) in enumerate(dashboards):
    x = Emu(6600000)
    y = Emu(1500000) + i * Emu(1250000)
    w = Emu(5000000)
    h = Emu(1080000)

    card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, y, w, h)
    card.fill.solid()
    card.fill.fore_color.rgb = OFF_WHITE
    card.line.color.rgb = color
    card.line.width = Pt(2)
    card.adjustments[0] = 0.04

    add_text_box(slide, title, x + Emu(120000), y + Emu(80000),
                 w - Emu(240000), Emu(300000),
                 font_size=12, bold=True, color=color)
    add_text_box(slide, body, x + Emu(120000), y + Emu(380000),
                 w - Emu(240000), Emu(600000),
                 font_size=10, color=MUTED_TEXT)


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 15 — SECTION: INNOVATION
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_section_header(slide, 4, "Innovation & Differentiators",
                   "What sets Aushadhi Setu apart")


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 16 — UNIQUE SELLING POINTS
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_side_bar(slide, Emu(200000), NAVY)
slide_number_footer(slide, 16)

add_text_box(slide, "WHY AUSHADHI SETU IS DIFFERENT", Inches(0.7), Inches(0.3),
             Inches(6), Inches(0.5),
             font_size=12, bold=True, color=TEAL)

add_text_box(slide, "Innovation & Differentiators",
             Inches(0.7), Inches(0.7), Inches(8), Inches(0.6),
             font_size=24, bold=True, color=NAVY, font_name="Calibri Light")

usps = [
    ("Not a Replacement — An Enhancement",
     "Sits above e-Aushadhi/DVDMS. Doesn't fight existing systems — makes them smarter with an AI intelligence layer. Export-compatible with existing indent formats.",
     TEAL),
    ("Voice-First for the Last Mile",
     "PHC workers in rural India can report by speaking Hindi/Marathi — no typing, no complex forms. Works offline with local STT (faster-whisper) and graceful API fallback.",
     NAVY),
    ("Federated, Not Centralized",
     "State health data stays with the state. Only model weights cross boundaries. Full compliance with data sovereignty. Per-round metrics fully transparent.",
     GREEN),
    ("Data Honesty as a Core Invariant",
     "Every value is computed or observed, never faked. Simulated data is explicitly tagged. AI never invents numbers — Gemini only explains structured outputs.",
     AMBER),
    ("Append-Only Stock Ledger",
     "Stock is never overwritten — every change is a ledger entry. Current stock = SUM(deltas). Full audit trail, tamper-evident, government-auditable.",
     RED),
    ("Zero-Cost Infrastructure",
     "Supabase (free tier DB), Upstash (free Redis), GitHub Actions (free CI), Vercel (free frontend). Entire national-scale demo runs on $0/month hosted services.",
     INFO_TEAL),
]

for i, (title, body, color) in enumerate(usps):
    row = i // 2
    col = i % 2
    x = Emu(700000) + col * Emu(5400000)
    y = Emu(1600000) + row * Emu(1600000)
    add_card(slide, x, y, Emu(5100000), Emu(1350000), title, body, color)


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 17 — SECTION: SECURITY & SCALABILITY
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_section_header(slide, 5, "Security & Scalability",
                   "Enterprise-Grade • RBAC • Audit-Ready")


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 18 — SECURITY & RBAC
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_side_bar(slide, Emu(200000), NAVY)
slide_number_footer(slide, 18)

add_text_box(slide, "SECURITY & ACCESS CONTROL", Inches(0.7), Inches(0.3),
             Inches(6), Inches(0.5),
             font_size=12, bold=True, color=TEAL)

add_text_box(slide, "Role-Based Access • JWT • Audit Trail",
             Inches(0.7), Inches(0.7), Inches(8), Inches(0.6),
             font_size=24, bold=True, color=NAVY, font_name="Calibri Light")

# Roles
roles = [
    ("PHC Pharmacist", "Report stock, view alerts\nVoice input, local forecasts", TEAL),
    ("District Officer", "Cross-PHC view, approve\ntransfers, manage alerts", NAVY),
    ("State Officer", "State aggregates, federated\nrounds, policy dashboard", AMBER),
    ("National Policymaker", "Pan-India view, emergency\nresponse, resource planning", RED),
    ("ASHA Worker", "Read-only citizen signals\nCommunity health feedback", GREEN),
]

for i, (role, desc, color) in enumerate(roles):
    x = Emu(700000) + i * Emu(2200000)
    y = Emu(1600000)
    w = Emu(2050000)
    h = Emu(1400000)

    card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, y, w, h)
    card.fill.solid()
    card.fill.fore_color.rgb = color
    card.line.fill.background()
    card.adjustments[0] = 0.06

    add_text_box(slide, role, x + Emu(100000), y + Emu(120000),
                 w - Emu(200000), Emu(350000),
                 font_size=12, bold=True, color=WHITE, alignment=PP_ALIGN.CENTER)
    add_text_box(slide, desc, x + Emu(100000), y + Emu(520000),
                 w - Emu(200000), Emu(700000),
                 font_size=10, color=RGBColor(0xE8, 0xEC, 0xF0), alignment=PP_ALIGN.CENTER)

# Security features
sec_features = [
    "JWT authentication with short-lived tokens and role-scoped claims",
    "PBKDF2 password hashing (stdlib) — no build dependency, OWASP-compliant",
    "RBAC enforced at FastAPI dependency level — every route, every request",
    "Append-only stock ledger — immutable audit trail for government compliance",
    "Full audit logging — every action tracked with user, timestamp, context",
    "TLS everywhere — Supabase (SSL), Upstash (rediss://), HTTPS API endpoints",
    "No public registration — seeded demo users only, invitation-based production",
    "Redis never source of truth — graceful degradation, never wrong data",
]

add_bullet_list(slide, sec_features, Inches(0.7), Inches(3.3),
                Inches(10), Inches(3.5),
                font_size=12, color=DARK_TEXT, spacing=8)


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 19 — SCALABILITY
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_side_bar(slide, Emu(200000), NAVY)
slide_number_footer(slide, 19)

add_text_box(slide, "SCALABILITY ROADMAP", Inches(0.7), Inches(0.3),
             Inches(4), Inches(0.5),
             font_size=12, bold=True, color=TEAL)

add_text_box(slide, "From Demo to National Scale",
             Inches(0.7), Inches(0.7), Inches(8), Inches(0.6),
             font_size=24, bold=True, color=NAVY, font_name="Calibri Light")

scales = [
    ("DEMO\n(Current)",
     "▸ 258 PHCs, 17 districts, 8 states\n▸ 21 NLEM medicines\n▸ Free-tier Supabase + Upstash\n▸ Single-process services",
     "PROVEN", TEAL),
    ("PILOT\n(Phase 2)",
     "▸ 2-3 states, ~5,000 PHCs\n▸ Managed PostgreSQL + Redis\n▸ Kubernetes (3-node)\n▸ Celery workers for retraining",
     "DESIGNED", NAVY),
    ("NATIONAL\n(Phase 3)",
     "▸ 1,56,000+ PHCs, 36 states/UTs\n▸ Sharded DB, read replicas\n▸ Auto-scaling K8s\n▸ Full federated deployment\n▸ IVR/WhatsApp channels",
     "PLANNED", AMBER),
]

for i, (title, body, status, color) in enumerate(scales):
    x = Emu(700000) + i * Emu(3700000)
    y = Emu(1700000)
    w = Emu(3400000)
    h = Emu(3800000)

    card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, y, w, h)
    card.fill.solid()
    card.fill.fore_color.rgb = OFF_WHITE
    card.line.color.rgb = color
    card.line.width = Pt(2)
    card.adjustments[0] = 0.03

    acc = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, x, y, w, Emu(80000))
    acc.fill.solid()
    acc.fill.fore_color.rgb = color
    acc.line.fill.background()

    add_text_box(slide, title, x + Emu(150000), y + Emu(200000),
                 w - Emu(300000), Emu(600000),
                 font_size=18, bold=True, color=NAVY, alignment=PP_ALIGN.CENTER)

    add_text_box(slide, body, x + Emu(150000), y + Emu(900000),
                 w - Emu(300000), Emu(2200000),
                 font_size=12, color=DARK_TEXT, line_spacing=1.5)

    # Status badge
    badge = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE,
                                    x + Emu(900000), y + h - Emu(500000),
                                    Emu(1600000), Emu(350000))
    badge.fill.solid()
    badge.fill.fore_color.rgb = color
    badge.line.fill.background()
    badge.adjustments[0] = 0.2
    add_text_box(slide, status, x + Emu(900000), y + h - Emu(450000),
                 Emu(1600000), Emu(300000),
                 font_size=11, bold=True, color=WHITE, alignment=PP_ALIGN.CENTER)


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 20 — SECTION: DEMO
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_section_header(slide, 6, "Live Demo Scenario",
                   "Nagpur Dengue Outbreak — July 2026")


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 21 — DEMO SCENARIO
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_side_bar(slide, Emu(200000), NAVY)
slide_number_footer(slide, 21)

add_text_box(slide, "LIVE DEMO: NAGPUR DENGUE SCENARIO", Inches(0.7), Inches(0.3),
             Inches(8), Inches(0.5),
             font_size=12, bold=True, color=TEAL)

add_text_box(slide, "12-Month Simulation → Real AI Response",
             Inches(0.7), Inches(0.7), Inches(8), Inches(0.6),
             font_size=24, bold=True, color=NAVY, font_name="Calibri Light")

demo_steps = [
    ("📊 Historical Seeding",
     "12 months of synthetic stock/footfall data seeded for PHC Kheda & PHC Malhar in Nagpur district. Seasonal patterns, consumption baselines, realistic variance.",
     TEAL),
    ("🦟 Dengue Spike (July 2026)",
     "Sudden 3× demand surge for Paracetamol, ORS, anti-malarials. PHC Kheda's insulin stock drops below safety buffer. Footfall spikes to 200+ from baseline 80.",
     RED),
    ("🧠 AI Responds in Real-Time",
     "StatsForecast re-trains → stock-out predicted in 4 days. IsolationForest flags anomalous consumption. CRITICAL alert auto-generated. WebSocket pushes to all dashboards.",
     NAVY),
    ("🔄 Optimizer Recommends",
     "OR-Tools finds PHC Malhar has surplus insulin (12km away). Proposes transfer with urgency score. Gemini generates human-readable explanation. District officer approves.",
     GREEN),
]

for i, (title, body, color) in enumerate(demo_steps):
    row = i // 2
    col = i % 2
    x = Emu(700000) + col * Emu(5400000)
    y = Emu(1600000) + row * Emu(2300000)
    add_card(slide, x, y, Emu(5100000), Emu(2000000), title, body, color)


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 22 — SECTION: IMPACT
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_section_header(slide, 7, "Impact & Business Model",
                   "Social Impact • Cost Savings • Sustainability")


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 23 — IMPACT METRICS
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_side_bar(slide, Emu(200000), NAVY)
slide_number_footer(slide, 23)

add_text_box(slide, "PROJECTED IMPACT", Inches(0.7), Inches(0.3),
             Inches(4), Inches(0.5),
             font_size=12, bold=True, color=TEAL)

add_text_box(slide, "Measurable Outcomes at Scale",
             Inches(0.7), Inches(0.7), Inches(8), Inches(0.6),
             font_size=24, bold=True, color=NAVY, font_name="Calibri Light")

impacts = [
    ("60-70%", "Reduction in\nstock-out events", "Early detection +\nautomated redistribution", GREEN),
    ("72→4 hrs", "Stock-out detection\ntime reduced", "Real-time WebSocket\nmonitoring + AI alerts", TEAL),
    ("₹500Cr+", "Estimated annual\nsavings on wastage", "Optimized distribution\nprevents expiry waste", NAVY),
    ("3× Faster", "Emergency response\ncapability", "Federated models detect\noutbreak patterns early", RED),
]

for i, (number, label, detail, color) in enumerate(impacts):
    x = Emu(700000) + i * Emu(2800000)
    y = Emu(1600000)
    w = Emu(2550000)
    h = Emu(2600000)

    card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, y, w, h)
    card.fill.solid()
    card.fill.fore_color.rgb = OFF_WHITE
    card.line.color.rgb = color
    card.line.width = Pt(2)
    card.adjustments[0] = 0.04

    acc = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, x, y, w, Emu(80000))
    acc.fill.solid()
    acc.fill.fore_color.rgb = color
    acc.line.fill.background()

    add_text_box(slide, number, x + Emu(100000), y + Emu(250000),
                 w - Emu(200000), Emu(600000),
                 font_size=32, bold=True, color=color, alignment=PP_ALIGN.CENTER,
                 font_name="Calibri Light")

    add_text_box(slide, label, x + Emu(100000), y + Emu(900000),
                 w - Emu(200000), Emu(500000),
                 font_size=14, bold=True, color=NAVY, alignment=PP_ALIGN.CENTER)

    add_text_box(slide, detail, x + Emu(100000), y + Emu(1500000),
                 w - Emu(200000), Emu(800000),
                 font_size=11, color=MUTED_TEXT, alignment=PP_ALIGN.CENTER)

# SDG alignment
add_text_box(slide,
    "UN SDG Alignment:  SDG 3 (Good Health)  •  SDG 9 (Industry & Innovation)  •  SDG 17 (Partnerships)",
    Inches(0.7), Inches(5.5), Inches(9.5), Inches(0.4),
    font_size=13, bold=True, color=NAVY)

add_text_box(slide,
    "Business Model: Open-source core + managed SaaS for state governments | NHM integration partnership | Per-district licensing",
    Inches(0.7), Inches(5.9), Inches(9.5), Inches(0.4),
    font_size=11, color=MUTED_TEXT)


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 24 — FEASIBILITY & VIABILITY
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_side_bar(slide, Emu(200000), NAVY)
slide_number_footer(slide, 24)

add_text_box(slide, "FEASIBILITY & VIABILITY", Inches(0.7), Inches(0.3),
             Inches(6), Inches(0.5),
             font_size=12, bold=True, color=TEAL)

add_text_box(slide, "Why This Works — Today",
             Inches(0.7), Inches(0.7), Inches(8), Inches(0.6),
             font_size=24, bold=True, color=NAVY, font_name="Calibri Light")

feasibility = [
    ("Technical Feasibility",
     [
         "✅ All components built and running (not mockups)",
         "✅ StatsForecast trains in <1s per series (sub-second retrain)",
         "✅ OR-Tools solves redistribution in milliseconds",
         "✅ faster-whisper runs on CPU — no GPU needed",
         "✅ Every API endpoint, WebSocket event, DB model implemented",
         "✅ docker compose / make demo — zero-config startup",
     ], TEAL),
    ("Market Viability",
     [
         "✅ 1,56,000 PHCs — massive addressable market",
         "✅ Existing systems (e-Aushadhi) lack AI layer — gap exists",
         "✅ NHM budget supports digital health infrastructure",
         "✅ NDHM / Ayushman Bharat Digital Mission alignment",
         "✅ Zero-cost demo → low barrier to pilot adoption",
         "✅ State-by-state rollout model — manageable scale-up",
     ], NAVY),
]

for i, (title, items, color) in enumerate(feasibility):
    x = Emu(700000) + i * Emu(5500000)
    y = Emu(1600000)
    w = Emu(5200000)
    h = Emu(4500000)

    card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, y, w, h)
    card.fill.solid()
    card.fill.fore_color.rgb = OFF_WHITE
    card.line.color.rgb = color
    card.line.width = Pt(2)
    card.adjustments[0] = 0.02

    add_text_box(slide, title, x + Emu(150000), y + Emu(150000),
                 w - Emu(300000), Emu(400000),
                 font_size=16, bold=True, color=color)

    for j, item in enumerate(items):
        add_text_box(slide, item,
                     x + Emu(150000), y + Emu(650000) + j * Emu(550000),
                     w - Emu(300000), Emu(450000),
                     font_size=12, color=DARK_TEXT)


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 25 — IMPLEMENTATION TIMELINE
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_side_bar(slide, Emu(200000), NAVY)
slide_number_footer(slide, 25)

add_text_box(slide, "IMPLEMENTATION TIMELINE", Inches(0.7), Inches(0.3),
             Inches(6), Inches(0.5),
             font_size=12, bold=True, color=TEAL)

add_text_box(slide, "From Prototype to National Deployment",
             Inches(0.7), Inches(0.7), Inches(8), Inches(0.6),
             font_size=24, bold=True, color=NAVY, font_name="Calibri Light")

timeline = [
    ("Month 1-2", "MVP Complete", "Data models, backend API, voice pipeline,\nAI engine, frontend — DONE ✅", GREEN),
    ("Month 3-4", "Pilot Ready", "Real PHC integration, field testing,\nUX refinement, NDHM alignment", TEAL),
    ("Month 5-8", "State Pilot", "2-3 states live, federated learning\nactive, IVR/WhatsApp channels", NAVY),
    ("Month 9-12", "National Scale", "All 36 states/UTs, full NHM\nintegration, production infra", AMBER),
]

bar_h = Emu(60000)
for i, (period, title, detail, color) in enumerate(timeline):
    y = Emu(1800000) + i * Emu(1200000)

    # Timeline bar
    bar = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE,
                                  Emu(700000), y, Emu(10500000), bar_h)
    bar.fill.solid()
    bar.fill.fore_color.rgb = LIGHT_GREY
    bar.line.fill.background()

    # Progress fill
    fill_w = Emu(int(10500000 * ((i + 1) / 4)))
    fill = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE,
                                   Emu(700000), y, fill_w, bar_h)
    fill.fill.solid()
    fill.fill.fore_color.rgb = color
    fill.line.fill.background()

    # Dot
    dot = slide.shapes.add_shape(MSO_SHAPE.OVAL,
                                  Emu(700000) + fill_w - Emu(100000),
                                  y - Emu(70000),
                                  Emu(200000), Emu(200000))
    dot.fill.solid()
    dot.fill.fore_color.rgb = color
    dot.line.fill.background()

    # Period
    add_text_box(slide, period, Emu(700000), y + Emu(150000),
                 Emu(1800000), Emu(350000),
                 font_size=12, bold=True, color=color)
    # Title
    add_text_box(slide, title, Emu(2700000), y + Emu(150000),
                 Emu(2500000), Emu(350000),
                 font_size=14, bold=True, color=NAVY)
    # Detail
    add_text_box(slide, detail, Emu(5400000), y + Emu(100000),
                 Emu(5500000), Emu(550000),
                 font_size=11, color=MUTED_TEXT)


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 26 — TEAM
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_side_bar(slide, Emu(200000), NAVY)
slide_number_footer(slide, 26)

add_text_box(slide, "TEAM", Inches(0.7), Inches(0.3),
             Inches(4), Inches(0.5),
             font_size=12, bold=True, color=TEAL)

add_text_box(slide, "The People Behind Aushadhi Setu",
             Inches(0.7), Inches(0.7), Inches(8), Inches(0.6),
             font_size=24, bold=True, color=NAVY, font_name="Calibri Light")

add_text_box(slide,
    "Update this slide with your team members' details",
    Inches(0.7), Inches(1.5), Inches(9), Inches(0.5),
    font_size=14, color=MUTED_TEXT)

# Team member placeholders
for i in range(6):
    row = i // 3
    col = i % 3
    x = Emu(700000) + col * Emu(3600000)
    y = Emu(2300000) + row * Emu(2000000)
    w = Emu(3300000)
    h = Emu(1700000)

    card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, y, w, h)
    card.fill.solid()
    card.fill.fore_color.rgb = OFF_WHITE
    card.line.color.rgb = LIGHT_GREY
    card.line.width = Pt(1)
    card.adjustments[0] = 0.04

    # Avatar circle placeholder
    avatar = slide.shapes.add_shape(MSO_SHAPE.OVAL,
                                     x + Emu(120000), y + Emu(200000),
                                     Emu(800000), Emu(800000))
    avatar.fill.solid()
    avatar.fill.fore_color.rgb = NAVY if i % 2 == 0 else TEAL
    avatar.line.fill.background()
    add_text_box(slide, f"T{i+1}", x + Emu(120000), y + Emu(400000),
                 Emu(800000), Emu(400000),
                 font_size=18, bold=True, color=WHITE, alignment=PP_ALIGN.CENTER)

    add_text_box(slide, f"Team Member {i+1}",
                 x + Emu(1050000), y + Emu(250000),
                 w - Emu(1200000), Emu(400000),
                 font_size=14, bold=True, color=NAVY)
    add_text_box(slide, "Role / Specialization\nCollege / University",
                 x + Emu(1050000), y + Emu(650000),
                 w - Emu(1200000), Emu(600000),
                 font_size=11, color=MUTED_TEXT)


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# SLIDE 27 — THANK YOU
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
slide = prs.slides.add_slide(blank_layout)
add_bg_rect(slide, NAVY)
add_accent_bar(slide, Emu(4200000), Emu(100000), TEAL)

add_text_box(slide, "AUSHADHI SETU", Inches(1), Inches(1.5),
             Inches(8), Inches(0.8),
             font_size=42, bold=True, color=WHITE, font_name="Calibri Light")

add_text_box(slide, "Bridging the Gap in India's Medicine Supply Chain",
             Inches(1), Inches(2.3), Inches(8), Inches(0.6),
             font_size=20, color=GOLD)

add_text_box(slide, "Thank You", Inches(1), Inches(3.8),
             Inches(8), Inches(0.8),
             font_size=36, bold=True, color=WHITE, font_name="Calibri Light")

add_text_box(slide,
    "🔗 GitHub: github.com/your-repo  |  📧 contact@email.com  |  🌐 aushadhi-setu.vercel.app",
    Inches(1), Inches(5.0), Inches(8), Inches(0.4),
    font_size=13, color=RGBColor(0x80, 0x90, 0xA0))

add_text_box(slide, "Questions?", Inches(1), Inches(5.5),
             Inches(8), Inches(0.5),
             font_size=18, color=RGBColor(0xA0, 0xB8, 0xCC))


# ── Save ─────────────────────────────────────────────────────────────────────
import os
presentations_dir = r"D:\Desktop\Aushadhi-Setu-master\presentations"
os.makedirs(presentations_dir, exist_ok=True)
output_path = os.path.join(presentations_dir, "Aushadhi_Setu_SIH_Presentation.pptx")
prs.save(output_path)
print(f"Presentation saved to: {output_path}")
print(f"Total slides: {len(prs.slides)}")
