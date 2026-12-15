import "server-only";
import React from "react";
import { Document, Page, Text, View, StyleSheet, Image, renderToBuffer } from "@react-pdf/renderer";
import type { ReportBlock, ReportContent } from "./types";
import { REPORT_FORMATS } from "./types";

const c = { ink: "#0f172a", muted: "#64748b", line: "#e2e8f0", blue: "#2563eb", purple: "#7c3aed", amber: "#b45309", amberBg: "#fffbeb", soft: "#f8fafc" };
const s = StyleSheet.create({
  page: { paddingTop: 56, paddingBottom: 56, paddingHorizontal: 48, fontSize: 10, color: c.ink, fontFamily: "Helvetica", lineHeight: 1.45 },
  header: { position: "absolute", top: 22, left: 48, right: 48, flexDirection: "row", justifyContent: "space-between", fontSize: 8, color: c.muted },
  footer: { position: "absolute", bottom: 22, left: 48, right: 48, flexDirection: "row", justifyContent: "space-between", fontSize: 8, color: c.muted },
  h1: { fontSize: 15, fontFamily: "Helvetica-Bold", marginTop: 14, marginBottom: 6, color: c.ink },
  p: { marginBottom: 6 },
  li: { flexDirection: "row", marginBottom: 3 }, bullet: { width: 10, color: c.blue },
  table: { borderWidth: 1, borderColor: c.line, borderRadius: 4, marginBottom: 8 },
  tr: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: c.line },
  th: { flex: 1, padding: 4, fontFamily: "Helvetica-Bold", backgroundColor: c.soft, fontSize: 8.5 },
  td: { flex: 1, padding: 4, fontSize: 8.5 },
  missing: { backgroundColor: c.amberBg, color: c.amber, padding: 6, borderRadius: 4, marginBottom: 6, fontSize: 9 },
  kvK: { width: 130, color: c.muted }, kvV: { flex: 1 },
  barRow: { flexDirection: "row", alignItems: "center", marginBottom: 3 }, barLabel: { width: 150, fontSize: 8.5 },
  barTrack: { flex: 1, height: 8, backgroundColor: c.soft, borderRadius: 4 }, barFill: { height: 8, backgroundColor: c.blue, borderRadius: 4 },
  cover: { flex: 1, justifyContent: "center" },
});

function Block({ b }: { b: ReportBlock }) {
  switch (b.type) {
    case "p": return <Text style={s.p}>{b.text}</Text>;
    case "missing": return <Text style={s.missing}>Not available: {b.text}</Text>;
    case "list": return <View style={{ marginBottom: 6 }}>{b.items.map((t, i) => <View key={i} style={s.li}><Text style={s.bullet}>•</Text><Text style={{ flex: 1 }}>{t}</Text></View>)}</View>;
    case "kv": return <View style={{ marginBottom: 6 }}>{b.rows.map(([k, v], i) => <View key={i} style={{ flexDirection: "row", marginBottom: 2 }}><Text style={s.kvK}>{k}</Text><Text style={s.kvV}>{v}</Text></View>)}</View>;
    case "table": return (
      <View style={s.table}>
        <View style={s.tr} fixed>{b.head.map((h, i) => <Text key={i} style={s.th}>{h}</Text>)}</View>
        {b.rows.map((r, i) => <View key={i} style={s.tr} wrap={false}>{r.map((cell, j) => <Text key={j} style={s.td}>{cell}</Text>)}</View>)}
      </View>);
    case "bars": return <View style={{ marginBottom: 8 }}>{b.items.map((it, i) => (
      <View key={i} style={s.barRow}><Text style={s.barLabel}>{it.label}</Text>
        <View style={s.barTrack}><View style={[s.barFill, { width: `${Math.max(2, (it.value / (it.max || 1)) * 100)}%` }]} /></View>
        <Text style={{ width: 40, textAlign: "right", fontSize: 8.5 }}>{it.value}{it.suffix ?? ""}</Text></View>))}</View>;
  }
}

export async function renderReportPdf(content: ReportContent): Promise<Buffer> {
  const m = content.meta;
  const doc = (
    <Document title={m.title} author={m.author} creator="SolveFlow AI">
      <Page size="A4" style={s.page}>
        <View style={s.cover}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt prop */}
          {m.logo_url ? <Image src={m.logo_url} style={{ width: 120, marginBottom: 24 }} /> : null}
          <Text style={{ fontSize: 10, color: c.purple, marginBottom: 8 }}>{REPORT_FORMATS[m.format].label.toUpperCase()}</Text>
          <Text style={{ fontSize: 26, fontFamily: "Helvetica-Bold", marginBottom: 10 }}>{m.title}</Text>
          <Text style={{ fontSize: 12, color: c.muted, marginBottom: 30 }}>{m.project_name} · {m.project_code}</Text>
          <Text>{m.company_name ?? m.organization ?? ""}</Text>
          <Text style={{ color: c.muted }}>Prepared by {m.author} · {m.report_date} · Version {m.version}</Text>
          {m.approval ? <Text style={{ color: c.muted, marginTop: 4 }}>{m.approval}</Text> : null}
        </View>
      </Page>
      <Page size="A4" style={s.page}>
        <View style={s.header} fixed><Text>{m.company_name ?? m.organization ?? "SolveFlow AI"}</Text><Text>{m.title}</Text></View>
        {content.sections.filter((x) => !x.hidden).map((sec, i) => (
          <View key={sec.id}>
            <Text style={s.h1} minPresenceAhead={60}>{i + 1}. {sec.title}</Text>
            {sec.edited_text ? sec.edited_text.split(/\n{2,}/).map((para, j) => <Text key={j} style={s.p}>{para}</Text>) : sec.blocks.map((b, j) => <Block key={j} b={b} />)}
          </View>
        ))}
        <View style={s.footer} fixed>
          <Text>Generated from recorded project data. Items marked “Not available” have not been recorded.</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
  return renderToBuffer(doc);
}
