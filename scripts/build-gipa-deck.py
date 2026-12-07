#!/usr/bin/env python3
"""Build the exact issue #11 handout and matching standalone review page.

Setup: python3 -m pip install python-pptx==1.0.2
Build/check: python3 scripts/build-gipa-deck.py
Only the two named deliverables are written; no network access is needed.
"""
from html import escape
from pathlib import Path
import json
from zipfile import ZipFile

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, MSO_AUTO_SIZE, PP_ALIGN
from pptx.util import Inches, Pt

ROOT = Path(__file__).resolve().parents[1]
WIDTH, HEIGHT = 13.333, 7.5
FONT = "맑은 고딕"  # Malgun Gothic ships with Windows, so Windows PowerPoint keeps the layout.
CREAM, INK, BRASS, GRAY, PALE = "FBF8F3", "1D1A17", "8A5A2B", "4A423B", "F3EAE0"
FORBIDDEN = ["딥플랜트", "DeepPlant", "deeplant", "18년차", "31년", "약 20년", "국가보훈", "특허"]

# All visible copy is verbatim from Ronkoai/pickle-hq#11. Line wrapping is layout only.
SLIDES = [
    dict(title="회의록·메일·보고서, AI에게 맡기는 첫 3단계", kicker="고양산업진흥원 · K-하이테크플랫폼 | 2027 AI 강사 모집 · 15분 시연", body=[
        "AI를 처음 쓰는 재직자를 위한 기초 실습 (ChatGPT · Gemini)",
        "강사 고용재 — 부처·그릴마스터 / 푸드테크 스타트업 제품총괄", "2026. 12."]),
    dict(title="이 15분이 끝나면, 세 가지를 갖고 나갑니다", kicker="오늘의 학습 목표", body=[
        "① 좋은 질문의 3요소로 내 업무 지시문을 직접 쓴다", "② 실제 메일·보고서 초안을 5분 안에 뽑는다", "③ 회의 메모를 3줄 요약과 할 일 목록으로 바꾼다", "시연 8분 · 따라하기 5분 · 정리 2분"]),
    dict(title="AI는 도구입니다. 일을 아는 사람이 이깁니다", kicker="비개발자에게 AI가 유리한 이유", body=[
        "내 업무 맥락(고객·현장·규칙)을 가진 사람이 지시를 잘 쓸 수 있다", "① 말로 시킨다 ② 초안은 AI, 판단은 사람 ③ 작게 시작해 매일 쓴다", "현장 ERP · 공정/HACCP 앱 · 업무 자동화 · 개인 앱 — 엔지니어 없이 직접 만들어 매일 쓰는 중",
        "2025. 12 → 지금", "2025년 12월에는 저도 ChatGPT에 질문만 하는 단계였지만, 지금은 필요한 도구를 직접 만들어 실제 업무에 활용하고 있습니다."]),
    dict(title='"메일 써줘"는 결과가 없습니다', kicker="1단계 · 질문 구체화", table=[
        ["이렇게 묻기", "이렇게 바꾸기", "달라지는 것"],
        ["협력사에 메일 써줘", "너는 10년차 구매 담당자다. 납기가 3일 밀린 협력사에, 관계는 유지하면서 새 납기와 대안을 요청하는 메일을 300자로 써라", "바로 보낼 수 있는 초안"],
        ["이 보고서 요약해줘", "아래 보고서를 임원 보고용으로 3줄 요약하고, 결정이 필요한 항목을 따로 뽑아라", "보고에 쓰는 형태"],
        ["회의록 정리해줘", "아래 메모에서 결정된 것·보류된 것·할 일(담당·기한)을 표로 정리해라", "할 일이 남는 회의록"]]),
    dict(title="질문 3요소만 채우면 됩니다", kicker="1단계 · 실습", body=[
        "역할 — 누구로서 답할지", "맥락 — 상황·자료·제약", "형식 — 분량·표·말투", "너는 (역할)이다. (맥락: 상황·자료·제약). (형식: 분량·표·말투)로 정리해라.", "자료를 붙였는가 · 원하는 형식을 말했는가 · 누가 읽을지 말했는가", "지금 내 책상 위 업무 하나를 이 틀로 다시 써 보세요 (3분)"]),
    dict(title="실제 업무 사례 — 납기 지연 회신 메일", kicker="2단계 · 메일·보고서 초안", body=[
        "협력사가 원료 납기를 3일 미뤘다. 거래는 유지해야 하고, 생산 일정은 이미 짜여 있다.", "너는 식품 제조사 구매 담당자다. 협력사 담당자에게 ① 새 납기 확정 ② 대체 원료 또는 분할 납품 제안 ③ 이번 주 안 회신 요청을 담아, 정중하지만 분명한 300자 메일로 써라.", "제목 1줄 + 본문 3문단(사과 수용·대안 요청·회신 기한)", '수정 지시는 "더 짧게, 3문장으로"처럼 한 번에 하나씩', "사람이 하는 일 = 사실 확인과 서명"]),
    dict(title="회의 메모 → 3줄 요약 + 할 일 표", kicker="3단계 · 회의록 요약과 할 일", body=[
        "신제품 시식 결과 양호 / 포장 단가 재견적 필요 / 다음 주 화요일까지 견적 2곳 비교", "아래 회의 메모를 ① 결정된 것 3줄 ② 보류된 것 ③ 할 일 표(항목·담당·기한)로 정리해라. 메모에 없는 내용은 쓰지 마라.", '"메모에 없는 내용은 쓰지 마라"가 환각을 줄이는 한 문장'], table=[
        ["항목", "담당", "기한"], ["포장 단가 재견적", "구매", "12/9"], ["견적 2곳 비교", "구매", "12/12"], ["시식 결과 공유", "품질", "12/8"]]),
    dict(title="비개발자가 현장에서 만든 것들", kicker="실제 업무 적용 사례", body=[
        "문제를 한 문장으로 → 화면 하나만 → 매일 쓰며 고치기", "현장 ERP(원료·수율·재고·배치 원가)", "공정·HACCP 기록 앱(온도·세척·위생 체크)", "업무 자동화(견적·정산·문서 초안)", "종이에 적고 손으로 계산하던 기록이, 입력 즉시 대시보드로", "기계가 코드를 씁니다. 무엇이 있어야 하고, 무엇은 절대 안 되는지는 제가 정합니다."]),
    dict(title="이 세 가지만 피하면 사고는 안 납니다", kicker="자주 하는 실수와 안전 수칙", body=[
        "① 그럴듯한 거짓말(환각) — 숫자·법규·인용은 원문에서 확인", "② 개인정보·기밀 — 이름·연락처·단가를 지우고 물어보기(masking)", "③ 회사 규칙 — 외부 AI에 올려도 되는 자료인지 먼저 확인", 'AI 결과물은 "초안"입니다. 서명은 사람이 합니다.']),
    dict(title="오늘 가져갈 세 문장", kicker="정리와 연락", body=[
        "① 역할·맥락·형식을 적으면 답이 달라진다", "② 초안은 AI, 판단과 서명은 나", "③ 하루 한 번, 진짜 업무로 연습한다", "rhdydwo@gmail.com", "ronkoai.github.io/ron-butchery-place", "감사합니다. — 고용재"]),
]


def text(value, x, y, w, h, size=22, color=INK, bold=False, fill=None, align="left"):
    return dict(kind="text", value=value, x=x, y=y, w=w, h=h, size=size,
                color=color, bold=bold, fill=fill, align=align)


def table(values, x, y, widths, heights, size=18):
    return dict(kind="table", values=values, x=x, y=y, w=sum(widths), h=sum(heights),
                widths=widths, heights=heights, size=size)


def layout(number, data):
    """One geometry model drives both editable PPTX and HTML (inches/points)."""
    b = data.get("body", [])
    items = [text(data["kicker"], .6, .35, 12.13, .4, 16, BRASS, True)]
    if number == 1:
        items += [text(data["title"], .6, 1.7, 11.9, 1.65, 44, bold=True),
                  text(b[0], .6, 3.6, 12, .65, 24, GRAY),
                  text(b[1], .6, 5.55, 12, .65, 20), text(b[2], .6, 6.25, 3, .4, 18, GRAY)]
    else:
        items.append(text(data["title"], .6, .95, 12.13, 1.25, 40, bold=True))
    if number == 2:
        items += [text(v, .8, 2.55 + i * .9, 11.7, .7, 25) for i, v in enumerate(b[:3])]
        items.append(text(b[3], .6, 5.85, 12.13, .65, 22, BRASS, True, PALE, "center"))
    elif number == 3:
        # The owner's own 2025.12 -> now story sits as a full-width band under the 3 principles.
        items += [text(b[0], .6, 2.35, 7, 1.05, 26, bold=True),
                  text(b[1], .6, 3.5, 7, 1.35, 24),
                  text(b[2], 8.05, 2.35, 4.68, 2.5, 24, BRASS, False, PALE),
                  text(b[3], .6, 4.98, 6, .4, 16, BRASS, True),
                  text(b[4], .6, 5.42, 12.13, 1.25, 22, INK, False, PALE)]
    elif number == 4:
        items.append(table(data["table"], .6, 2.25, [2.35, 7.33, 2.45], [.55, 1.6, 1.15, 1.15]))
    elif number == 5:
        items += [text(v, .6 + i * 4.12, 2.4, 3.89, 1, 22, BRASS, True, PALE, "center") for i, v in enumerate(b[:3])]
        items += [text(b[3], .6, 3.85, 12.13, 1.1, 26, bold=True),
                  text(b[4], .6, 5.2, 12.13, .6, 20, GRAY),
                  text(b[5], .6, 6.03, 12.13, .65, 22, BRASS, True)]
    elif number == 6:
        items += [text(b[0], .6, 2.3, 12.13, .9, 22),
                  text(b[1], .6, 3.35, 12.13, 1.55, 24, fill=PALE),
                  text(b[2], .6, 5.15, 12.13, .5, 22),
                  text(b[3], .6, 5.8, 12.13, .5, 20, GRAY),
                  text(b[4], .6, 6.4, 12.13, .45, 22, BRASS, True)]
    elif number == 7:
        items += [text(b[0], .6, 2.2, 12.13, .9, 22, fill=PALE),
                  text(b[1], .6, 3.3, 12.13, 1.1, 24),
                  table(data["table"], .6, 4.7, [4.1, 1.5, 1.5], [.45, .5, .5, .5]),
                  text(b[2], 8.15, 4.7, 4.58, 1.8, 24, BRASS, True)]
    elif number == 8:
        items += [text(b[0], .6, 2.25, 12.13, .6, 24, BRASS, True)]
        items += [text(v, .8, 3.12 + i * .58, 11.7, .5, 22) for i, v in enumerate(b[1:4])]
        items += [text(b[4], .6, 5.08, 12.13, .6, 22, GRAY),
                  text(b[5], .6, 5.95, 12.13, .85, 24, BRASS, True, PALE)]
    elif number == 9:
        items += [text(v, .6, 2.45 + i * .95, 12.13, .8, 24) for i, v in enumerate(b[:3])]
        items.append(text(b[3], .6, 5.85, 12.13, .8, 25, BRASS, True, PALE))
    elif number == 10:
        items += [text(v, .6, 2.35 + i * .7, 12.13, .55, 27) for i, v in enumerate(b[:3])]
        items += [text(b[3], .6, 4.9, 12.13, .45, 22, GRAY),
                  text(b[4], .6, 5.5, 12.13, .45, 22, GRAY),
                  text(b[5], .6, 6.2, 12.13, .5, 26, BRASS, True)]
    items.append(text(f"고용재 · 2027 AI 강사 모집 | {number}/10", 7.1, 6.97, 5.63, .4, 16, GRAY, align="right"))
    return items


def rgb(value):
    return RGBColor.from_string(value)


def style_frame(frame, value, size, color, bold=False, align="left", padding=.08):
    frame.clear()
    frame.word_wrap = True
    frame.auto_size = MSO_AUTO_SIZE.NONE  # Never silently shrink below the print minimum.
    frame.vertical_anchor = MSO_ANCHOR.MIDDLE
    frame.margin_left = frame.margin_right = Inches(padding)
    frame.margin_top = frame.margin_bottom = Inches(.035)
    p = frame.paragraphs[0]
    p.text = value
    p.alignment = {"left": PP_ALIGN.LEFT, "center": PP_ALIGN.CENTER, "right": PP_ALIGN.RIGHT}[align]
    p.line_spacing = 1.15
    p.space_before = p.space_after = Pt(0)
    p.font.name, p.font.size, p.font.bold = FONT, Pt(size), bold
    p.font.color.rgb = rgb(color)
    # Explicit East Asian family prevents Korean glyphs from using a theme font.
    from pptx.oxml.xmlchemy import OxmlElement
    for props in [p._p.get_or_add_pPr().get_or_add_defRPr()] + [r._r.get_or_add_rPr() for r in p.runs]:
        ea = OxmlElement("a:ea")
        ea.set("typeface", FONT)
        props.append(ea)


def build_pptx(models, output):
    prs = Presentation()
    prs.slide_width, prs.slide_height = Inches(WIDTH), Inches(HEIGHT)
    prs.core_properties.title = SLIDES[0]["title"]
    prs.core_properties.author = "고용재"
    for items in models:
        slide = prs.slides.add_slide(prs.slide_layouts[6])
        slide.background.fill.solid()
        slide.background.fill.fore_color.rgb = rgb(CREAM)
        for e in items:
            if e["kind"] == "text":
                shape = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, *[Inches(e[k]) for k in ("x", "y", "w", "h")])
                # python-pptx's default rectangle style includes a theme shadow.
                # Remove it so the editable shapes match the flat HTML composition.
                style = shape._element.find("{http://schemas.openxmlformats.org/presentationml/2006/main}style")
                if style is not None:
                    shape._element.remove(style)
                shape.name = e["value"][:80]
                shape.line.fill.background()
                if e["fill"]:
                    shape.fill.solid()
                    shape.fill.fore_color.rgb = rgb(e["fill"])
                else:
                    shape.fill.background()
                style_frame(shape.text_frame, e["value"], e["size"], e["color"], e["bold"], e["align"], .15 if e["fill"] else 0)
            else:
                t = slide.shapes.add_table(len(e["values"]), len(e["widths"]), *[Inches(e[k]) for k in ("x", "y", "w", "h")]).table
                t.first_row, t.horz_banding = False, False
                for c, width in zip(t.columns, e["widths"]):
                    c.width = Inches(width)
                for i, (row, values) in enumerate(zip(t.rows, e["values"])):
                    row.height = Inches(e["heights"][i])
                    for cell, value in zip(row.cells, values):
                        cell.fill.solid()
                        cell.fill.fore_color.rgb = rgb(BRASS if i == 0 else PALE if i % 2 else CREAM)
                        style_frame(cell.text_frame, value, e["size"], "FFFFFF" if i == 0 else INK, i == 0, padding=.13)
    output.parent.mkdir(parents=True, exist_ok=True)
    prs.save(output)


def build_html(models, output):
    cards = []
    for n, (data, items) in enumerate(zip(SLIDES, models), 1):
        elements = []
        for e in items:
            pos = ";".join(f"{prop}:{e[key] * 96:.3f}px" for prop, key in [("left", "x"), ("top", "y"), ("width", "w"), ("height", "h")])
            if e["kind"] == "text":
                pad = 14.4 if e["fill"] else 0
                style = f'{pos};font-size:{e["size"]}pt;color:#{e["color"]};font-weight:{700 if e["bold"] else 400};text-align:{e["align"]};padding:3.36px {pad}px;background:#{e["fill"] or CREAM}'
                elements.append(f'<div class="text" style="{style}"><span>{escape(e["value"])}</span></div>')
            else:
                cols = "".join(f'<col style="width:{w * 96:.3f}px">' for w in e["widths"])
                rows = []
                for i, values in enumerate(e["values"]):
                    tag = "th" if i == 0 else "td"
                    cells = "".join(f'<{tag}>{escape(v)}</{tag}>' for v in values)
                    rows.append(f'<tr style="height:{e["heights"][i] * 96:.3f}px">{cells}</tr>')
                elements.append(f'<table style="{pos};font-size:{e["size"]}pt"><colgroup>{cols}</colgroup><tbody>{"".join(rows)}</tbody></table>')
        cards.append(f'<section class="review"><h2>S{n} · {escape(data["title"])}</h2><div class="viewport"><article class="slide" aria-label="S{n}">{"".join(elements)}</article></div></section>')
    html = '''<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>회의록·메일·보고서, AI에게 맡기는 첫 3단계</title>
<style>
:root{color-scheme:light}*{box-sizing:border-box}body{margin:0;background:#F3EAE0;color:#1D1A17;font-family:"Malgun Gothic","맑은 고딕","Apple SD Gothic Neo",sans-serif}
header{position:sticky;top:0;z-index:2;padding:16px 24px;background:#FBF8F3;border-bottom:2px solid #8A5A2B;font-size:20px;font-weight:700}
header[data-valid="false"]{color:#a12020}main{max-width:1336px;margin:auto;padding:24px}.review{margin-bottom:40px}h2{font-size:20px;margin:0 0 12px;color:#4A423B}
.viewport{width:100%;aspect-ratio:13.333/7.5;position:relative;overflow:hidden;box-shadow:0 6px 24px #1d1a1715}.slide{position:absolute;width:1279.968px;height:720px;background:#FBF8F3;transform-origin:top left}
.text{position:absolute;display:flex;align-items:center;line-height:1.15;white-space:normal;word-break:keep-all;overflow-wrap:normal}.text span{width:100%}
table{position:absolute;border-collapse:collapse;table-layout:fixed;line-height:1.15}th,td{text-align:left;vertical-align:middle;padding:3.36px 12.48px;font-weight:400;border:none;word-break:keep-all;overflow-wrap:normal}th{background:#8A5A2B;color:#fff;font-weight:700}tr:nth-child(even){background:#F3EAE0}tr:nth-child(odd):not(:first-child){background:#FBF8F3}
.slide[aria-label="S2"]>.text:nth-child(n+3):nth-child(-n+5)::before{content:"";position:absolute;left:-16px;top:10px;bottom:10px;width:4px;background:#8A5A2B}
.slide[aria-label="S2"]>.text:nth-child(6){border-top:2px solid #8A5A2B;border-bottom:2px solid #8A5A2B}
.slide[aria-label="S5"]>.text:nth-child(n+3):nth-child(-n+5){border:1px solid #8A5A2B;border-top-width:4px}
.slide[aria-label="S5"]::before{content:"";position:absolute;left:435px;top:277px;width:410px;height:2px;background:#8A5A2B}
.slide[aria-label="S5"]::after{content:"";position:absolute;left:50%;top:336px;width:2px;height:24px;margin-left:-1px;background:#8A5A2B}
@media print{header,h2{display:none}main{padding:0}.review{margin:0;break-after:page}.viewport{box-shadow:none}@page{size:13.333in 7.5in;margin:0}}
</style></head><body>
<header id="summary" role="status" aria-live="polite">검사 중…</header>
<noscript>장수·금지 표기 검사를 위해 JavaScript가 필요합니다.</noscript>
<main>''' + "\n".join(cards) + '''</main>
<script>
const forbidden = ''' + json.dumps(FORBIDDEN, ensure_ascii=False) + ''';
function validateSlides() {
  const slides = [...document.querySelectorAll('.slide')];
  // Scan rendered slide copy only: the scanner's own term list is not content.
  const content = slides.map(slide => slide.textContent).join('\\n');
  const hits = forbidden.reduce((sum, term) => sum + content.split(term).length - 1, 0);
  const summary = document.getElementById('summary');
  summary.textContent = `총 ${slides.length}장(표지 포함) · 금지 표기 ${hits}건`;
  summary.dataset.valid = String(slides.length === 10 && hits === 0);
  return {count: slides.length, forbidden: hits, valid: slides.length === 10 && hits === 0};
}
function fitSlides() {
  document.querySelectorAll('.viewport').forEach(viewport => {
    viewport.firstElementChild.style.transform = `scale(${viewport.clientWidth / 1279.968})`;
  });
}
new MutationObserver(validateSlides).observe(document.querySelector('main'), {childList:true,subtree:true,characterData:true});
new ResizeObserver(fitSlides).observe(document.querySelector('main'));
window.addEventListener('resize', fitSlides);
validateSlides(); fitSlides();
</script></body></html>'''
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(html, encoding="utf-8")


def check(models, pptx_path, html_path):
    prs = Presentation(pptx_path)
    assert len(prs.slides) == len(models) == 10
    assert prs.slide_width == Inches(WIDTH) and prs.slide_height == Inches(HEIGHT)
    all_text = []
    for n, (slide, items) in enumerate(zip(prs.slides, models), 1):
        expected, actual = [], []
        for e in items:
            assert e["size"] >= 16
            assert e["x"] >= 0 and e["y"] >= 0
            assert e["x"] + e["w"] <= WIDTH and e["y"] + e["h"] <= HEIGHT
            expected.extend([e["value"]] if e["kind"] == "text" else [v for row in e["values"] for v in row])
        for shape in slide.shapes:
            frames = ([shape.text_frame] if shape.has_text_frame else
                      [cell.text_frame for row in shape.table.rows for cell in row.cells] if shape.has_table else [])
            for frame in frames:
                actual.append(frame.text)
                for p in frame.paragraphs:
                    assert p.font.size and p.font.size.pt >= 16
                    assert p.font.name == FONT, "every run must use the Windows-safe font"
        assert actual == expected, f"Slide {n}: saved text mismatch"
        assert actual[-1] == f"고용재 · 2027 AI 강사 모집 | {n}/10"
        all_text.extend(actual)
    joined = "\n".join(all_text)
    assert not any(term in joined for term in FORBIDDEN)
    assert SLIDES[2]["body"][4] in joined, "S3 story sentence missing"
    with ZipFile(pptx_path) as package:
        assert not any(name.startswith("ppt/media/") for name in package.namelist())
    html = html_path.read_text(encoding="utf-8")
    assert html.count('class="slide"') == 10
    for value in all_text:
        assert escape(value) in html, f"HTML missing {value}"
    print("PASS: 10 slides including cover; 13.333 × 7.5 in; all text ≥16pt; exact saved text; 10 footers; no images; forbidden terms 0; S3 story present; one Windows-safe font; matching HTML content.")


def main():
    models = [layout(n, data) for n, data in enumerate(SLIDES, 1)]
    pptx_path = ROOT / "presentations/2027-gipa-ai-basic.pptx"
    html_path = ROOT / "previews/2027-gipa-ai-basic.html"
    build_pptx(models, pptx_path)
    build_html(models, html_path)
    check(models, pptx_path, html_path)


if __name__ == "__main__":
    main()
