import "server-only";
import {
  AlignmentType, BorderStyle, Document, Footer, Header, HeadingLevel, Packer, PageBreak, PageNumber, Paragraph, ShadingType,
  Table, TableCell, TableRow, TextRun, WidthType,
} from "docx";
import type { ReportBlock, ReportContent } from "./types";
import { REPORT_FORMATS } from "./types";

const border = { style: BorderStyle.SINGLE, size: 4, color: "E2E8F0" };
const cell = (text: string, bold = false, shade = false) => new TableCell({
  children: [new Paragraph({ children: [new TextRun({ text, bold, size: 18 })] })],
  shading: shade ? { type: ShadingType.CLEAR, color: "auto", fill: "F8FAFC" } : undefined,
  borders: { top: border, bottom: border, left: border, right: border },
  margins: { top: 60, bottom: 60, left: 80, right: 80 },
});

function blockToDocx(b: ReportBlock): (Paragraph | Table)[] {
  switch (b.type) {
    case "p": return [new Paragraph({ children: [new TextRun(b.text)], spacing: { after: 120 } })];
    case "missing": return [new Paragraph({ children: [new TextRun({ text: `Not available: ${b.text}`, color: "B45309", italics: true })], spacing: { after: 120 } })];
    case "list": return b.items.map((t) => new Paragraph({ text: t, bullet: { level: 0 } }));
    case "kv": return [new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: b.rows.map(([k, v]) => new TableRow({ children: [cell(k, true, true), cell(v)] })) }), new Paragraph("")];
    case "table": return [new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [
      new TableRow({ tableHeader: true, children: b.head.map((h) => cell(h, true, true)) }),
      ...b.rows.map((r) => new TableRow({ children: r.map((v) => cell(v)) })),
    ] }), new Paragraph("")];
    case "bars": return [new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: b.items.map((it) => new TableRow({ children: [
      cell(it.label), cell(`${"█".repeat(Math.max(1, Math.round((it.value / (it.max || 1)) * 20)))} ${it.value}${it.suffix ?? ""}`),
    ] })) }), new Paragraph("")];
  }
}

export async function renderReportDocx(content: ReportContent): Promise<Buffer> {
  const m = content.meta;
  const body: (Paragraph | Table)[] = [];
  content.sections.filter((s) => !s.hidden).forEach((sec, i) => {
    body.push(new Paragraph({ text: `${i + 1}. ${sec.title}`, heading: HeadingLevel.HEADING_1, spacing: { before: 280, after: 120 } }));
    if (sec.edited_text) sec.edited_text.split(/\n{2,}/).forEach((t) => body.push(new Paragraph({ children: [new TextRun(t)], spacing: { after: 120 } })));
    else sec.blocks.forEach((b) => body.push(...blockToDocx(b)));
  });
  const doc = new Document({
    creator: m.author, title: m.title, description: `${REPORT_FORMATS[m.format].label} — ${m.project_name}`,
    styles: { default: { document: { run: { font: "Calibri", size: 21 } } } },
    sections: [{
      headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: `${m.company_name ?? m.organization ?? "SolveFlow AI"} · ${m.title}`, size: 16, color: "64748B" })] })] }) },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: ["Page ", PageNumber.CURRENT, " of ", PageNumber.TOTAL_PAGES], size: 16, color: "64748B" })] })] }) },
      children: [
        new Paragraph({ children: [new TextRun({ text: REPORT_FORMATS[m.format].label.toUpperCase(), color: "7C3AED", size: 18 })], spacing: { before: 2400 } }),
        new Paragraph({ children: [new TextRun({ text: m.title, bold: true, size: 52 })], spacing: { after: 200 } }),
        new Paragraph({ children: [new TextRun({ text: `${m.project_name} · ${m.project_code}`, color: "64748B", size: 24 })] }),
        new Paragraph({ children: [new TextRun({ text: m.company_name ?? m.organization ?? "", size: 22 })], spacing: { before: 600 } }),
        new Paragraph({ children: [new TextRun({ text: `Prepared by ${m.author} · ${m.report_date} · Version ${m.version}`, color: "64748B" })] }),
        ...(m.approval ? [new Paragraph({ children: [new TextRun({ text: m.approval, color: "64748B" })] })] : []),
        new Paragraph({ children: [new PageBreak()] }),
        ...body,
        new Paragraph({ children: [new TextRun({ text: "Generated from recorded project data. Items marked “Not available” have not been recorded.", italics: true, size: 16, color: "64748B" })], spacing: { before: 400 } }),
      ],
    }],
  });
  return Packer.toBuffer(doc);
}
