from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "docs" / "SnapBot_Chatbot_Improvement_Summary.docx"

BLUE = "2E74B5"
DARK_BLUE = "1F4D78"
INK = "0B2545"
MUTED = "595959"
LIGHT_BLUE = "E8EEF5"
LIGHT_GRAY = "F2F4F7"
CALLOUT = "F4F6F9"
WHITE = "FFFFFF"


def set_font(run, name="Calibri", size=None, color=None, bold=None, italic=None):
    run.font.name = name
    run._element.rPr.rFonts.set(qn("w:ascii"), name)
    run._element.rPr.rFonts.set(qn("w:hAnsi"), name)
    if size is not None:
        run.font.size = Pt(size)
    if color is not None:
        run.font.color.rgb = RGBColor.from_string(color)
    if bold is not None:
        run.bold = bold
    if italic is not None:
        run.italic = italic


def set_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)
    shd.set(qn("w:val"), "clear")


def set_cell_margins(cell, top=80, start=120, bottom=80, end=120):
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for side, value in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = tc_mar.find(qn(f"w:{side}"))
        if node is None:
            node = OxmlElement(f"w:{side}")
            tc_mar.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")


def set_cell_border(cell, color="D9E2F3", size="6"):
    tc_pr = cell._tc.get_or_add_tcPr()
    borders = tc_pr.first_child_found_in("w:tcBorders")
    if borders is None:
        borders = OxmlElement("w:tcBorders")
        tc_pr.append(borders)
    for edge in ("top", "left", "bottom", "right"):
        tag = qn(f"w:{edge}")
        element = borders.find(tag)
        if element is None:
            element = OxmlElement(f"w:{edge}")
            borders.append(element)
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), size)
        element.set(qn("w:space"), "0")
        element.set(qn("w:color"), color)


def mark_table_header(row):
    tr_pr = row._tr.get_or_add_trPr()
    header = OxmlElement("w:tblHeader")
    header.set(qn("w:val"), "true")
    tr_pr.append(header)


def set_table_geometry(table, widths_dxa, indent_dxa=120):
    """Apply fixed DOCX table geometry; widths must sum to 9360 DXA."""
    assert sum(widths_dxa) == 9360
    table.autofit = False
    table.alignment = WD_TABLE_ALIGNMENT.LEFT
    tbl_pr = table._tbl.tblPr
    table_width = tbl_pr.first_child_found_in("w:tblW")
    if table_width is None:
        table_width = OxmlElement("w:tblW")
        tbl_pr.append(table_width)
    table_width.set(qn("w:w"), "9360")
    table_width.set(qn("w:type"), "dxa")
    table_indent = tbl_pr.first_child_found_in("w:tblInd")
    if table_indent is None:
        table_indent = OxmlElement("w:tblInd")
        tbl_pr.append(table_indent)
    table_indent.set(qn("w:w"), str(indent_dxa))
    table_indent.set(qn("w:type"), "dxa")
    layout = tbl_pr.first_child_found_in("w:tblLayout")
    if layout is None:
        layout = OxmlElement("w:tblLayout")
        tbl_pr.append(layout)
    layout.set(qn("w:type"), "fixed")

    grid = table._tbl.tblGrid
    for grid_col, width in zip(grid.gridCol_lst, widths_dxa):
        grid_col.set(qn("w:w"), str(width))
    for row in table.rows:
        for cell, width in zip(row.cells, widths_dxa):
            cell.width = Inches(width / 1440)
            tc_pr = cell._tc.get_or_add_tcPr()
            tc_width = tc_pr.find(qn("w:tcW"))
            if tc_width is None:
                tc_width = OxmlElement("w:tcW")
                tc_pr.append(tc_width)
            tc_width.set(qn("w:w"), str(width))
            tc_width.set(qn("w:type"), "dxa")
            set_cell_margins(cell)
            set_cell_border(cell)
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER


def add_page_field(paragraph):
    run = paragraph.add_run("Page ")
    set_font(run, size=8.5, color=MUTED)
    field_char1 = OxmlElement("w:fldChar")
    field_char1.set(qn("w:fldCharType"), "begin")
    instr_text = OxmlElement("w:instrText")
    instr_text.set(qn("xml:space"), "preserve")
    instr_text.text = "PAGE"
    field_char2 = OxmlElement("w:fldChar")
    field_char2.set(qn("w:fldCharType"), "end")
    run._r.append(field_char1)
    run._r.append(instr_text)
    run._r.append(field_char2)


def add_hyperlink(paragraph, text, url):
    part = paragraph.part
    relation_id = part.relate_to(url, "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink", is_external=True)
    hyperlink = OxmlElement("w:hyperlink")
    hyperlink.set(qn("r:id"), relation_id)
    run = OxmlElement("w:r")
    properties = OxmlElement("w:rPr")
    color = OxmlElement("w:color")
    color.set(qn("w:val"), BLUE)
    properties.append(color)
    underline = OxmlElement("w:u")
    underline.set(qn("w:val"), "single")
    properties.append(underline)
    run.append(properties)
    text_node = OxmlElement("w:t")
    text_node.text = text
    run.append(text_node)
    hyperlink.append(run)
    paragraph._p.append(hyperlink)


def add_text_paragraph(doc, text, *, style="Normal", before=0, after=6, keep_with_next=False):
    paragraph = doc.add_paragraph(style=style)
    paragraph.paragraph_format.space_before = Pt(before)
    paragraph.paragraph_format.space_after = Pt(after)
    paragraph.paragraph_format.line_spacing = 1.10
    paragraph.paragraph_format.keep_with_next = keep_with_next
    paragraph.add_run(text)
    return paragraph


def add_heading(doc, text, level=1):
    paragraph = doc.add_paragraph(style=f"Heading {level}")
    paragraph.paragraph_format.keep_with_next = True
    paragraph.add_run(text)
    return paragraph


def add_callout(doc, lead, body):
    # Named callout override: a shaded paragraph with a left rule, not a layout table.
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Inches(0.12)
    p.paragraph_format.right_indent = Inches(0.10)
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.08
    p_pr = p._p.get_or_add_pPr()
    shading = OxmlElement("w:shd")
    shading.set(qn("w:val"), "clear")
    shading.set(qn("w:fill"), CALLOUT)
    p_pr.append(shading)
    borders = OxmlElement("w:pBdr")
    left = OxmlElement("w:left")
    left.set(qn("w:val"), "single")
    left.set(qn("w:sz"), "18")
    left.set(qn("w:space"), "6")
    left.set(qn("w:color"), BLUE)
    borders.append(left)
    p_pr.append(borders)
    label = p.add_run(lead + " ")
    set_font(label, size=10.5, color=INK, bold=True)
    content = p.add_run(body)
    set_font(content, size=10.5, color=INK)


def set_table_header(row):
    mark_table_header(row)
    for cell in row.cells:
        set_cell_shading(cell, LIGHT_BLUE)
        paragraph = cell.paragraphs[0]
        paragraph.paragraph_format.space_after = Pt(0)
        for run in paragraph.runs:
            set_font(run, size=9.5, color=DARK_BLUE, bold=True)


def add_result_table(doc):
    table = doc.add_table(rows=1, cols=4)
    set_table_geometry(table, [3100, 1900, 2100, 2260])
    headers = ["First-visible-text path", "Previous", "Optimized", "Measured change"]
    for cell, text in zip(table.rows[0].cells, headers):
        cell.text = text
    set_table_header(table.rows[0])
    rows = [
        ("Uncached - typical reply", "3.25 s", "1.62 s", "About 50% faster"),
        ("Uncached - p95 sample", "3.48 s", "1.89 s", "About 46% faster"),
        ("Cached - p95 sample", "2.17 s", "0.34 s", "About 84% faster"),
    ]
    for values in rows:
        cells = table.add_row().cells
        for cell, text in zip(cells, values):
            cell.text = text
            p = cell.paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            for run in p.runs:
                set_font(run, size=9.5, color="1F1F1F")
    for row in table.rows:
        for cell in row.cells:
            for p in cell.paragraphs:
                p.paragraph_format.line_spacing = 1.05
    doc.add_paragraph().paragraph_format.space_after = Pt(1)


def add_file_map(doc):
    table = doc.add_table(rows=1, cols=2)
    set_table_geometry(table, [2500, 6860])
    for cell, text in zip(table.rows[0].cells, ["Area", "Key files"]):
        cell.text = text
    set_table_header(table.rows[0])
    rows = [
        ("Public widget chat", "app/api/widget/chat/stream/route.ts\napp/api/widget/chat/route.ts\npublic/widget.js"),
        ("Runtime and Gemini streaming", "lib/chat/runtime-context.ts\nlib/chat/answer.ts\nlib/chat/request-perf.ts\nlib/gemini/chat-stream.ts"),
        ("Cache and background work", "lib/chat/answer-cache.ts\nlib/chat/postprocess.ts\nlib/chat/postprocess-worker.ts"),
        ("Widget security", "lib/api/widget-chat-security.ts\nlib/api/widget-session-token.ts\nlib/api/widget-origin.ts\nlib/api/widget-cors-policy.ts\nlib/api/cors.ts\nmiddleware.ts"),
        ("Database pipeline", "supabase/migrations/20260813131223_secure_hosted_chat_pipeline.sql\nsupabase/migrations/20260813142305_configure_chat_postprocess_cron.sql\nsupabase/migrations/20260813153500_protect_cron_and_bound_recovery.sql\nsupabase/migrations/20260815100000_defer_qualification_postprocess.sql"),
        ("Benchmarking and verification", "scripts/benchmark-chat-architectures.mjs\nscripts/evaluate-widget-stream.mjs\nscripts/verify-benchmark-settlement.mjs\nscripts/verify-secure-chat-integration.mjs"),
    ]
    for index, (area, files) in enumerate(rows):
        cells = table.add_row().cells
        cells[0].text = area
        cells[1].text = files
        if index % 2:
            for cell in cells:
                set_cell_shading(cell, LIGHT_GRAY)
        for cell in cells:
            for p in cell.paragraphs:
                p.paragraph_format.space_after = Pt(0)
                p.paragraph_format.line_spacing = 1.0
                for run in p.runs:
                    set_font(run, size=8.6, color="1F1F1F")
        for run in cells[0].paragraphs[0].runs:
            set_font(run, size=8.8, color=INK, bold=True)


def add_validation_table(doc):
    table = doc.add_table(rows=1, cols=2)
    set_table_geometry(table, [3900, 5460])
    for cell, text in zip(table.rows[0].cells, ["Validation", "Result"]):
        cell.text = text
    set_table_header(table.rows[0])
    rows = [
        ("Automated tests", "152 tests passed."),
        ("Code quality", "Type checking, linting, and production build passed."),
        ("Database and access controls", "Mumbai schema lint and security/integration verification passed."),
        ("Billing and durable work", "Six candidate replies were settled with one reservation, usage record, and charge each; no unavailable responses occurred."),
        ("Provider key", "Validated with both embeddings and Gemini 3.5 Flash Lite chat before encrypted activation."),
    ]
    for index, (label, result) in enumerate(rows):
        cells = table.add_row().cells
        cells[0].text = label
        cells[1].text = result
        if index % 2:
            for cell in cells:
                set_cell_shading(cell, LIGHT_GRAY)
        for cell in cells:
            for p in cell.paragraphs:
                p.paragraph_format.space_after = Pt(0)
                p.paragraph_format.line_spacing = 1.05
                for run in p.runs:
                    set_font(run, size=9.2, color="1F1F1F")
        for run in cells[0].paragraphs[0].runs:
            set_font(run, size=9.2, color=INK, bold=True)


def configure_document(doc):
    section = doc.sections[0]
    section.top_margin = Inches(1)
    section.right_margin = Inches(1)
    section.bottom_margin = Inches(1)
    section.left_margin = Inches(1)
    section.header_distance = Inches(0.492)
    section.footer_distance = Inches(0.492)

    styles = doc.styles
    normal = styles["Normal"]
    normal.font.name = "Calibri"
    normal._element.rPr.rFonts.set(qn("w:ascii"), "Calibri")
    normal._element.rPr.rFonts.set(qn("w:hAnsi"), "Calibri")
    normal.font.size = Pt(11)
    normal.font.color.rgb = RGBColor.from_string("1F1F1F")
    normal.paragraph_format.space_before = Pt(0)
    normal.paragraph_format.space_after = Pt(6)
    normal.paragraph_format.line_spacing = 1.10

    heading_specs = {
        "Heading 1": (16, BLUE, 16, 8),
        "Heading 2": (13, BLUE, 12, 6),
        "Heading 3": (12, DARK_BLUE, 8, 4),
    }
    for name, (size, color, before, after) in heading_specs.items():
        style = styles[name]
        style.font.name = "Calibri"
        style._element.rPr.rFonts.set(qn("w:ascii"), "Calibri")
        style._element.rPr.rFonts.set(qn("w:hAnsi"), "Calibri")
        style.font.size = Pt(size)
        style.font.color.rgb = RGBColor.from_string(color)
        style.font.bold = True
        style.paragraph_format.space_before = Pt(before)
        style.paragraph_format.space_after = Pt(after)
        style.paragraph_format.line_spacing = 1.10

    header_p = section.header.paragraphs[0]
    header_p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    header_p.paragraph_format.space_after = Pt(0)
    header_run = header_p.add_run("SNAPBOT  |  TECHNICAL IMPROVEMENT SUMMARY")
    set_font(header_run, size=8.5, color=MUTED, bold=True)

    footer_p = section.footer.paragraphs[0]
    footer_p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    footer_p.paragraph_format.space_after = Pt(0)
    footer_prefix = footer_p.add_run("Internal colleague review  |  ")
    set_font(footer_prefix, size=8.5, color=MUTED)
    add_page_field(footer_p)


def build_document():
    doc = Document()
    configure_document(doc)

    # Memo masthead title block.
    title = doc.add_paragraph()
    title.paragraph_format.space_before = Pt(16)
    title.paragraph_format.space_after = Pt(4)
    title.paragraph_format.keep_with_next = True
    title_run = title.add_run("SNAPBOT CHATBOT IMPROVEMENT SUMMARY")
    set_font(title_run, size=23, color="000000", bold=True)

    subtitle = doc.add_paragraph()
    subtitle.paragraph_format.space_after = Pt(15)
    subtitle.paragraph_format.keep_with_next = True
    subtitle_run = subtitle.add_run("Hosted latency, architecture changes, and validation results")
    set_font(subtitle_run, size=13.5, color=MUTED)

    metadata = [
        ("Purpose", "Shareable technical summary for colleague review"),
        ("Comparison", "Private Mumbai previews using identical synthetic knowledge"),
        ("Model", "Gemini 3.5 Flash Lite"),
        ("Date", "15 August 2026"),
        ("Status", "Optimized candidate validated; production remains unchanged"),
    ]
    for label, value in metadata:
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(2)
        p.paragraph_format.line_spacing = 1.05
        label_run = p.add_run(f"{label}: ")
        set_font(label_run, size=10.5, color="000000", bold=True)
        value_run = p.add_run(value)
        set_font(value_run, size=10.5, color="000000")

    add_callout(
        doc,
        "Executive takeaway:",
        "The optimized widget consistently delivers a materially faster first visible reply. "
        "The largest repeat-turn gain comes from the revision-aware cache, while streaming removes the need to wait for a complete JSON answer.",
    )

    add_heading(doc, "Measured outcome", 1)
    add_text_paragraph(
        doc,
        "The comparison below used the previous archive implementation and the optimized candidate in aligned Mumbai preview environments. "
        "Both used the same synthetic knowledge and Gemini configuration.",
        after=6,
    )
    add_result_table(doc)
    add_text_paragraph(
        doc,
        "All 12 comparison replies succeeded. The candidate produced no service-unavailable response. Historical production measurements of 9.7-9.8 seconds before text appeared suggest a larger opportunity, but they are not used as a causal comparison because the live deployment had different infrastructure and runtime conditions.",
        after=8,
    )
    add_callout(
        doc,
        "Interpretation:",
        "This is a fast three-question diagnostic, not a statistical release certification. With three samples, p95 is simply the slowest reply. "
        "The candidate meets the absolute latency targets in this sample; the original 60% cold-p95 improvement gate is not claimed.",
    )

    doc.add_page_break()
    add_heading(doc, "What changed to improve latency", 1)

    architecture_sections = [
        (
            "1. One secure preparation step replaces serial database work",
            "Previously, the widget performed verification, rate limiting, billing, model lookup, provider-key lookup, and conversation-state loading as separate operations. The new service-role-only preparation/reservation RPC returns the needed runtime in one transaction and reserves the entitlement before Gemini is called. This removes interactive round trips and prevents concurrent requests from overspending credits or message limits.",
        ),
        (
            "2. The answer is streamed instead of waiting for a full JSON response",
            "The widget now uses a Server-Sent Events endpoint. Gemini control metadata for answer status and citations is buffered first; safe answer text is then displayed progressively. The former JSON endpoint remains as a backward-compatible fallback.",
        ),
        (
            "3. Exact answers are cached with knowledge-revision protection",
            "Cache keys include organization, language, retrieval scope, and knowledge revision. When a verified warm cache entry is available, the request skips embedding, vector search, and Gemini generation, producing the sub-second cached result.",
        ),
        (
            "4. Non-visible work moved to a durable queue",
            "History, qualification, retrieval logging, cache writes, and related post-processing are completed after the answer becomes visible. A Mumbai Supabase queue and one-minute recovery job handle retries, while background qualification receives a lower provider-rate priority than interactive chat.",
        ),
        (
            "5. Public-widget safeguards were strengthened",
            "The hardened path enforces approved origins, signed short-lived widget sessions, layered request limits, reservation-based accounting, generic public errors, sanitized citations, and server-only encrypted provider keys. Cross-tenant upload and organization/profile privilege-escalation paths were also removed.",
        ),
    ]
    for heading, text in architecture_sections:
        add_heading(doc, heading, 2)
        add_text_paragraph(doc, text, after=6)

    doc.add_page_break()
    add_heading(doc, "Key implementation locations", 1)
    add_text_paragraph(doc, "The following files contain the main implementation work. The complete source is available in the project repository.", after=6)
    add_file_map(doc)

    add_heading(doc, "Validation completed", 1)
    add_validation_table(doc)

    add_heading(doc, "Scope and next step", 1)
    add_text_paragraph(
        doc,
        "Only private previews and synthetic Mumbai data were used for these results. Production, the original Seoul Supabase project, and the live hosted bot were not changed. The next practical step is colleague review of this report, followed by a small repeat diagnostic if a fresh latency confirmation is needed.",
        after=5,
    )
    repo = doc.add_paragraph()
    repo.paragraph_format.space_after = Pt(0)
    label = repo.add_run("Repository: ")
    set_font(label, size=10, color=INK, bold=True)
    add_hyperlink(repo, "github.com/KanuTomer/Snapbot-Chatbot", "https://github.com/KanuTomer/Snapbot-Chatbot")

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    doc.core_properties.title = "SnapBot Chatbot Improvement Summary"
    doc.core_properties.subject = "Hosted latency, architecture changes, and validation results"
    doc.core_properties.author = "SnapBot Engineering"
    doc.save(OUTPUT)
    print(OUTPUT)


if __name__ == "__main__":
    build_document()
