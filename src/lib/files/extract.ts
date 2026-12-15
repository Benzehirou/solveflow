import "server-only";
import Papa from "papaparse";

export const ALLOWED: Record<string, { kind: "document" | "spreadsheet" | "image"; exts: string[] }> = {
  "application/pdf": { kind: "document", exts: ["pdf"] },
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": { kind: "document", exts: ["docx"] },
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": { kind: "spreadsheet", exts: ["xlsx"] },
  "text/csv": { kind: "spreadsheet", exts: ["csv"] },
  "text/plain": { kind: "document", exts: ["txt"] },
  "image/png": { kind: "image", exts: ["png"] },
  "image/jpeg": { kind: "image", exts: ["jpg", "jpeg"] },
};

/** Validate by extension, declared MIME type AND magic bytes (never trust the client's MIME alone). */
export function validateFile(name: string, mime: string, bytes: Uint8Array): { ok: true; kind: "document" | "spreadsheet" | "image" } | { ok: false; error: string } {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  const entry = ALLOWED[mime] ?? Object.values(ALLOWED).find((a) => a.exts.includes(ext));
  const realMime = ALLOWED[mime] ? mime : Object.entries(ALLOWED).find(([, a]) => a.exts.includes(ext))?.[0];
  if (!entry || !realMime || !entry.exts.includes(ext)) return { ok: false, error: "Unsupported file type. Allowed: PDF, DOCX, XLSX, CSV, TXT, PNG, JPG." };
  const head = Array.from(bytes.slice(0, 8));
  const starts = (sig: number[]) => sig.every((b, i) => head[i] === b);
  const magicOk =
    realMime === "application/pdf" ? starts([0x25, 0x50, 0x44, 0x46]) :
    realMime.includes("openxmlformats") ? starts([0x50, 0x4b, 0x03, 0x04]) :
    realMime === "image/png" ? starts([0x89, 0x50, 0x4e, 0x47]) :
    realMime === "image/jpeg" ? starts([0xff, 0xd8, 0xff]) :
    !bytes.slice(0, 4096).includes(0); // text: no NUL bytes
  if (!magicOk) return { ok: false, error: "The file content does not match its type." };
  return { ok: true, kind: entry.kind };
}

export function safeFileName(name: string) {
  return name.normalize("NFKD").replace(/[^\w.\-]+/g, "_").replace(/_+/g, "_").slice(-120) || "file";
}

const MAX_TEXT = 400_000;

/** Extracts text for search and AI analysis. Images are stored; OCR is a documented integration boundary. */
export async function extractText(mime: string, bytes: Uint8Array): Promise<{ text: string; note?: string }> {
  if (mime === "text/plain") return { text: new TextDecoder().decode(bytes).slice(0, MAX_TEXT) };
  if (mime === "text/csv") return { text: csvToText(new TextDecoder().decode(bytes)) };
  if (mime === "application/pdf") {
    const { extractText: pdfText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(bytes);
    const { text } = await pdfText(pdf, { mergePages: true });
    const t = (Array.isArray(text) ? text.join("\n") : text).trim();
    return t.length > 20 ? { text: t.slice(0, MAX_TEXT) } : { text: "", note: "No text layer found — this looks like a scanned PDF. OCR is not configured (see README: OCR integration)." };
  }
  if (mime.includes("wordprocessingml")) {
    const mammoth = await import("mammoth");
    const res = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    return { text: res.value.slice(0, MAX_TEXT) };
  }
  if (mime.includes("spreadsheetml")) {
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(bytes) as unknown as ArrayBuffer);
    const parts: string[] = [];
    wb.eachSheet((ws) => {
      parts.push(`## Sheet: ${ws.name} (${ws.rowCount} rows)`);
      ws.eachRow({ includeEmpty: false }, (row, i) => {
        if (i > 2000) return;
        const vals = (row.values as unknown[]).slice(1).map(cellText);
        parts.push(vals.join(" | "));
      });
    });
    return { text: parts.join("\n").slice(0, MAX_TEXT) };
  }
  if (mime.startsWith("image/")) return { text: "", note: "Image stored. Text recognition (OCR) is not configured; add a description so the AI can use this evidence." };
  return { text: "" };
}

function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    const o = v as { text?: string; result?: unknown; richText?: { text: string }[] };
    if (o.richText) return o.richText.map((r) => r.text).join("");
    if (o.text) return o.text;
    if (o.result !== undefined) return String(o.result);
    if (v instanceof Date) return v.toISOString().slice(0, 10);
  }
  return String(v);
}

export function csvToText(csv: string): string {
  const parsed = Papa.parse<string[]>(csv.slice(0, 5_000_000), { skipEmptyLines: true });
  const rows = parsed.data.slice(0, 2000);
  const header = rows[0] ?? [];
  const stats = columnStats(rows);
  return [`Columns: ${header.join(" | ")}`, `Rows: ${parsed.data.length - 1}`, stats, "", ...rows.map((r) => r.join(" | "))].join("\n").slice(0, MAX_TEXT);
}

/** Simple descriptive statistics for numeric columns (count, min, max, mean). */
export function columnStats(rows: string[][]): string {
  if (rows.length < 2) return "";
  const header = rows[0];
  const out: string[] = [];
  header.forEach((h, ci) => {
    const nums = rows.slice(1).map((r) => Number(String(r[ci] ?? "").replace(/,/g, ""))).filter((n) => Number.isFinite(n));
    if (nums.length >= Math.max(2, (rows.length - 1) * 0.6)) {
      const sum = nums.reduce((a, b) => a + b, 0);
      out.push(`${h}: n=${nums.length}, min=${Math.min(...nums)}, max=${Math.max(...nums)}, mean=${(sum / nums.length).toFixed(2)}`);
    }
  });
  return out.length ? "Numeric column statistics (computed):\n" + out.join("\n") : "";
}
