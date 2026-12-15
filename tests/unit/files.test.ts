import { describe, it, expect } from "vitest";
import { validateFile, safeFileName, csvToText, columnStats } from "@/lib/files/extract";

const bytes = (...b: number[]) => new Uint8Array([...b, 0, 0, 0, 0, 0, 0, 0, 0]);
const text = (s: string) => new TextEncoder().encode(s);

describe("validateFile", () => {
  it("accepts a real PDF", () => expect(validateFile("report.pdf", "application/pdf", bytes(0x25, 0x50, 0x44, 0x46))).toEqual({ ok: true, kind: "document" }));
  it("rejects a PDF whose bytes are not a PDF", () => expect(validateFile("evil.pdf", "application/pdf", bytes(0x4d, 0x5a)).ok).toBe(false));
  it("rejects an executable renamed to .png", () => expect(validateFile("x.png", "image/png", bytes(0x4d, 0x5a, 0x90)).ok).toBe(false));
  it("rejects unsupported types", () => expect(validateFile("x.exe", "application/x-msdownload", bytes(0x4d, 0x5a)).ok).toBe(false));
  it("rejects mismatched extension and MIME", () => expect(validateFile("x.docx", "application/pdf", bytes(0x25, 0x50, 0x44, 0x46)).ok).toBe(false));
  it("accepts DOCX/XLSX zip containers", () => {
    expect(validateFile("a.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", bytes(0x50, 0x4b, 0x03, 0x04)).ok).toBe(true);
    expect(validateFile("a.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", bytes(0x50, 0x4b, 0x03, 0x04)).ok).toBe(true);
  });
  it("accepts text and rejects binary disguised as text", () => {
    expect(validateFile("n.csv", "text/csv", text("a,b\n1,2")).ok).toBe(true);
    expect(validateFile("n.txt", "text/plain", new Uint8Array([0x41, 0x00, 0x42])).ok).toBe(false);
  });
  it("falls back to the extension when the browser sends a generic MIME", () => expect(validateFile("d.csv", "application/octet-stream", text("x,y")).ok).toBe(true));
});

describe("helpers", () => {
  it("safeFileName strips path tricks and odd characters", () => {
    const n = safeFileName("../../etc/pass wd?.pdf");
    expect(n).not.toContain("/");
    expect(n.endsWith(".pdf")).toBe(true);
  });
  it("csvToText reports columns, row count and numeric stats", () => {
    const t = csvToText("region,sales\nNorth,10\nSouth,30\n");
    expect(t).toContain("Columns: region | sales");
    expect(t).toContain("Rows: 2");
    expect(t).toContain("sales: n=2, min=10, max=30, mean=20.00");
  });
  it("columnStats ignores mostly non-numeric columns", () => expect(columnStats([["a"], ["x"], ["y"]])).toBe(""));
});
