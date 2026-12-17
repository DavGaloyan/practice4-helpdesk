# -*- coding: utf-8 -*-
"""Build a Word report from docs/REPORT.md using python-docx."""
import os
import re
import sys

from docx import Document
from docx.enum.section import WD_ORIENT
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.opc.constants import RELATIONSHIP_TYPE as RT
from docx.shared import Cm, Inches, Pt, RGBColor

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MD_PATH = os.path.join(BASE_DIR, 'REPORT.md')
OUT_PATH = os.path.join(BASE_DIR, 'Отчёт_Практическая_4_Галоян.docx')


def set_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear')
    shd.set(qn('w:color'), 'auto')
    shd.set(qn('w:fill'), fill)
    tc_pr.append(shd)


def set_paragraph_shading(paragraph, fill):
    p_pr = paragraph._p.get_or_add_pPr()
    shd = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear')
    shd.set(qn('w:color'), 'auto')
    shd.set(qn('w:fill'), fill)
    p_pr.append(shd)


def add_hyperlink(paragraph, url, text):
    part = paragraph.part
    r_id = part.relate_to(url, RT.HYPERLINK, is_external=True)
    hyperlink = OxmlElement('w:hyperlink')
    hyperlink.set(qn('r:id'), r_id)
    new_run = OxmlElement('w:r')
    r_pr = OxmlElement('w:rPr')
    color = OxmlElement('w:color')
    color.set(qn('w:val'), '0563C1')
    r_pr.append(color)
    u = OxmlElement('w:u')
    u.set(qn('w:val'), 'single')
    r_pr.append(u)
    new_run.append(r_pr)
    t = OxmlElement('w:t')
    t.text = text
    new_run.append(t)
    hyperlink.append(new_run)
    paragraph._p.append(hyperlink)


TOKEN_RE = re.compile(r'(\*\*[^*]+\*\*|`[^`]+`|https?://[^\s|)]+)')


def add_inline(paragraph, text, base_size=None, bold=False):
    pos = 0
    for match in TOKEN_RE.finditer(text):
        if match.start() > pos:
            run = paragraph.add_run(text[pos:match.start()])
            run.bold = bold
            if base_size:
                run.font.size = Pt(base_size)
        token = match.group(0)
        if token.startswith('**') and token.endswith('**'):
            run = paragraph.add_run(token[2:-2])
            run.bold = True
            if base_size:
                run.font.size = Pt(base_size)
        elif token.startswith('`') and token.endswith('`'):
            run = paragraph.add_run(token[1:-1])
            run.font.name = 'Consolas'
            run._element.rPr.rFonts.set(qn('w:eastAsia'), 'Consolas')
            run.bold = bold
            if base_size:
                run.font.size = Pt((base_size or 10.5) - 1)
        else:
            add_hyperlink(paragraph, token, token)
            if base_size:
                for r in paragraph.runs[-1:]:
                    r.font.size = Pt(base_size)
        pos = match.end()
    if pos < len(text):
        run = paragraph.add_run(text[pos:])
        run.bold = bold
        if base_size:
            run.font.size = Pt(base_size)


def split_row(line):
    line = line.strip()
    if line.startswith('|'):
        line = line[1:]
    if line.endswith('|'):
        line = line[:-1]
    return [cell.strip() for cell in line.split('|')]


def add_table(doc, rows):
    header = split_row(rows[0])
    data_rows = [split_row(r) for r in rows[2:]]
    table = doc.add_table(rows=1, cols=len(header))
    table.style = 'Table Grid'
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = True
    hdr = table.rows[0].cells
    for i, text in enumerate(header):
        hdr[i].text = ''
        p = hdr[i].paragraphs[0]
        add_inline(p, text, base_size=8.5, bold=True)
        set_cell_shading(hdr[i], 'D9E2F3')
    for row in data_rows:
        cells = table.add_row().cells
        for i in range(len(header)):
            value = row[i] if i < len(row) else ''
            cells[i].text = ''
            p = cells[i].paragraphs[0]
            add_inline(p, value, base_size=8)
            p.paragraph_format.space_after = Pt(0)
    # Smaller font if matrix is large
    if len(data_rows) > 15:
        for row in table.rows:
            for cell in row.cells:
                for p in cell.paragraphs:
                    for run in p.runs:
                        run.font.size = Pt(7.2)
    return table


def add_code_block(doc, lines):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Cm(0.3)
    p.paragraph_format.space_before = Pt(3)
    p.paragraph_format.space_after = Pt(6)
    set_paragraph_shading(p, 'F2F2F2')
    for i, line in enumerate(lines):
        run = p.add_run(line)
        run.font.name = 'Consolas'
        run._element.rPr.rFonts.set(qn('w:eastAsia'), 'Consolas')
        run.font.size = Pt(7.8)
        if i < len(lines) - 1:
            run.add_break()


def add_image(doc, alt, path):
    full = os.path.normpath(os.path.join(BASE_DIR, path))
    if not os.path.exists(full):
        p = doc.add_paragraph(f'[изображение не найдено: {path}]')
        return
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run()
    run.add_picture(full, width=Inches(6.2))
    cap = doc.add_paragraph()
    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = cap.add_run(alt)
    r.italic = True
    r.font.size = Pt(8.5)
    r.font.color.rgb = RGBColor(0x55, 0x55, 0x55)


def main():
    with open(MD_PATH, 'r', encoding='utf-8') as f:
        lines = f.read().splitlines()

    doc = Document()
    section = doc.sections[0]
    section.top_margin = Cm(1.8)
    section.bottom_margin = Cm(1.8)
    section.left_margin = Cm(1.8)
    section.right_margin = Cm(1.5)

    styles = doc.styles
    normal = styles['Normal']
    normal.font.name = 'Calibri'
    normal.font.size = Pt(10)
    normal.paragraph_format.space_after = Pt(4)
    normal.paragraph_format.line_spacing = 1.08

    for name, size in [('Title', 18), ('Heading 1', 14), ('Heading 2', 12), ('Heading 3', 10.5)]:
        st = styles[name]
        st.font.name = 'Calibri'
        st.font.color.rgb = RGBColor(0x1F, 0x3B, 0x57)
        st.font.size = Pt(size)

    i = 0
    in_code = False
    code_lines = []
    while i < len(lines):
        line = lines[i]
        stripped = line.strip()

        if stripped.startswith('```'):
            if not in_code:
                in_code = True
                code_lines = []
            else:
                in_code = False
                add_code_block(doc, code_lines)
            i += 1
            continue
        if in_code:
            code_lines.append(line)
            i += 1
            continue

        if not stripped:
            i += 1
            continue

        if stripped.startswith('|'):
            table_lines = []
            while i < len(lines) and lines[i].strip().startswith('|'):
                table_lines.append(lines[i])
                i += 1
            if len(table_lines) >= 2 and re.match(r'^\|[\s:|-]+\|?$', table_lines[1].strip()):
                add_table(doc, table_lines)
            else:
                for tl in table_lines:
                    p = doc.add_paragraph()
                    add_inline(p, tl)
            continue

        image_match = re.match(r'^!\[([^\]]*)\]\(([^)]+)\)$', stripped)
        if image_match:
            add_image(doc, image_match.group(1), image_match.group(2))
            i += 1
            continue

        if stripped.startswith('# '):
            p = doc.add_paragraph(style='Title')
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            add_inline(p, stripped[2:])
        elif stripped.startswith('## '):
            p = doc.add_heading(level=1)
            add_inline(p, stripped[3:])
        elif stripped.startswith('### '):
            p = doc.add_heading(level=2)
            add_inline(p, stripped[4:])
        elif stripped.startswith('- '):
            p = doc.add_paragraph(style='List Bullet')
            add_inline(p, stripped[2:])
        elif re.match(r'^\d+\.\s', stripped):
            p = doc.add_paragraph(style='List Number')
            add_inline(p, re.sub(r'^\d+\.\s+', '', stripped))
        else:
            p = doc.add_paragraph()
            add_inline(p, stripped)
        i += 1

    # footer with page number
    footer_p = section.footer.paragraphs[0]
    footer_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = footer_p.add_run('Практическая работа № 4 — HelpDesk — стр. ')
    run.font.size = Pt(8)
    run.font.color.rgb = RGBColor(0x77, 0x77, 0x77)
    fld_begin = OxmlElement('w:fldChar')
    fld_begin.set(qn('w:fldCharType'), 'begin')
    instr = OxmlElement('w:instrText')
    instr.set(qn('xml:space'), 'preserve')
    instr.text = ' PAGE '
    fld_end = OxmlElement('w:fldChar')
    fld_end.set(qn('w:fldCharType'), 'end')
    run2 = footer_p.add_run()
    run2.font.size = Pt(8)
    run2._r.append(fld_begin)
    run2._r.append(instr)
    run2._r.append(fld_end)

    doc.save(OUT_PATH)
    print('saved:', OUT_PATH)


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
