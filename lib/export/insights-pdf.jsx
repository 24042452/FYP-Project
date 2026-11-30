// Feature: Reports & downloads | builds the Insights PDF (React-PDF)
import { Document, Page, Rect, StyleSheet, Svg, Text, View, renderToBuffer } from '@react-pdf/renderer'
import { formatSGD } from '../money.js'
import { insightsSections } from './insights-content.js'

// Insights as a PDF: a heading, then for each tab its charts drawn as labelled bars with the "how to read this"
// line, and the suggestions. A full report adds a cover and a one-page summary (see renderInsightsPdf).

// Section: PDF colours and styles
const BLUE = '#0B4DB8'
const GREY = '#CBD5E1'
const LEVELS = ['#F1F4F8', '#DCE6F7', '#A8C3F0', '#4F7FD6', '#0B4DB8']
/** Hours that have not happened yet. */
const NOT_YET = '#D5DAE1'

const s = StyleSheet.create({
  page: { padding: 40, paddingBottom: 56, fontFamily: 'Helvetica', fontSize: 10, color: '#0F1B2D' },
  name: { fontSize: 18, fontFamily: 'Helvetica-Bold' },
  muted: { color: '#5B6778', marginTop: 2 },
  tab: { fontSize: 15, fontFamily: 'Helvetica-Bold', color: BLUE, marginTop: 6, marginBottom: 4 },
  chart: { marginTop: 14 },
  title: { fontSize: 12, fontFamily: 'Helvetica-Bold' },
  how: { color: '#5B6778', marginTop: 2, marginBottom: 6 },
  barRow: { flexDirection: 'row', alignItems: 'center', marginTop: 3 },
  barLabel: { width: 110, fontSize: 9 },
  barText: { width: 120, fontSize: 9, textAlign: 'right' },
  row: { flexDirection: 'row', paddingVertical: 3, borderBottomWidth: 1, borderBottomColor: '#E2E7EE' },
  cell: { flexGrow: 1, flexBasis: 0, fontSize: 9, paddingRight: 4 },
  head: { fontFamily: 'Helvetica-Bold' },
  legend: { flexDirection: 'row', marginBottom: 4, fontSize: 9 },
  footer: { position: 'absolute', bottom: 24, left: 40, right: 40, fontSize: 8, color: '#5B6778', textAlign: 'center' },
  cover: { marginTop: 220 },
  big: { fontSize: 28, fontFamily: 'Helvetica-Bold', color: BLUE },
})

const BAR_W = 250

// Section: PDF-safe text | ▲ and ▼ become + and -
/**
 * The PDF's built-in font cannot draw ▲ or ▼, so changes read "+8.7%" and "-2.3%" in the PDF (Excel keeps the arrows).
 * @param {unknown} t
 * @returns {string}
 */
export function pdfSafe(t) {
  return String(t ?? '').replace(/▲ ?/g, '+').replace(/▼ ?/g, '-').replace(/−/g, '-')
}

// Section: Bar chart drawing
/** @param {{items: {label: string, value: number, text: string}[]}} props */
function Bars({ items }) {
  const max = Math.max(1, ...items.map((i) => i.value))
  return items.map((i) => (
    <View key={i.label} style={s.barRow} wrap={false}>
      <Text style={s.barLabel}>{i.label}</Text>
      <Svg width={BAR_W} height={10}>
        <Rect x={0} y={1} width={BAR_W} height={8} fill="#F1F4F8" />
        <Rect x={0} y={1} width={Math.max(1, (i.value / max) * BAR_W)} height={8} fill={BLUE} />
      </Svg>
      <Text style={s.barText}>{pdfSafe(i.text)}</Text>
    </View>
  ))
}

// Section: This vs before bars drawing
/** @param {{labels: {this: string, before: string}, items: {label: string, a: number, b: number}[]}} props */
function Pairs({ labels, items }) {
  const max = Math.max(1, ...items.flatMap((i) => [i.a, i.b]))
  return (
    <View>
      <View style={s.legend}>
        <Svg width={10} height={10}><Rect x={0} y={1} width={8} height={8} fill={BLUE} /></Svg>
        <Text style={{ marginRight: 12 }}>{labels.this}</Text>
        <Svg width={10} height={10}><Rect x={0} y={1} width={8} height={8} fill={GREY} /></Svg>
        <Text>{labels.before}</Text>
      </View>
      {items.map((i) => (
        <View key={i.label} style={s.barRow} wrap={false}>
          <Text style={s.barLabel}>{i.label}</Text>
          <Svg width={BAR_W} height={16}>
            <Rect x={0} y={1} width={Math.max(0.5, (i.a / max) * BAR_W)} height={6} fill={BLUE} />
            <Rect x={0} y={9} width={Math.max(0.5, (i.b / max) * BAR_W)} height={6} fill={GREY} />
          </Svg>
          <Text style={s.barText}>
            {formatSGD(i.a)} / {formatSGD(i.b)}
          </Text>
        </View>
      ))}
    </View>
  )
}

// Section: Sales by hour grid drawing
/** @param {{hours: string[], rows: {label: string, levels: number[]}[]}} props */
function Heat({ hours, rows }) {
  const cell = Math.min(22, Math.floor(400 / Math.max(1, hours.length)))
  return (
    <View>
      <View style={{ flexDirection: 'row', marginLeft: 34 }}>
        {hours.map((h) => (
          <Text key={h} style={{ width: cell, fontSize: 7, textAlign: 'center' }}>
            {h}
          </Text>
        ))}
      </View>
      {rows.map((r) => (
        <View key={r.label} style={{ flexDirection: 'row', alignItems: 'center' }} wrap={false}>
          <Text style={{ width: 34, fontSize: 8 }}>{r.label}</Text>
          <Svg width={cell * hours.length} height={cell - 2}>
            {r.levels.map((l, i) => (
              <Rect key={i} x={i * cell + 1} y={0} width={cell - 2} height={cell - 4} fill={l < 0 ? NOT_YET : LEVELS[l]} />
            ))}
          </Svg>
        </View>
      ))}
      <Text style={[s.muted, { fontSize: 8 }]}>Palest: no sales. Darker blue: more sales in that hour. Grey: not yet.</Text>
    </View>
  )
}

// Section: Figures table
/** A table of the figures behind a chart (money columns formatted). @param {{chart: import('./insights-content.js').Chart}} props */
function Table({ chart }) {
  return (
    <View style={{ marginTop: 6 }}>
      <View style={[s.row, s.head]} wrap={false}>
        {chart.columns.map((c, i) => (
          <Text key={i} style={s.cell}>
            {c.header}
          </Text>
        ))}
      </View>
      {chart.rows.map((r, ri) => (
        <View key={ri} style={s.row} wrap={false}>
          {r.map((v, i) => (
            <Text key={i} style={s.cell}>
              {v === null ? '' : chart.columns[i]?.money && typeof v === 'number' ? formatSGD(v) : pdfSafe(v)}
            </Text>
          ))}
        </View>
      ))}
    </View>
  )
}

// Section: One chart | title, how to read it, drawing and figures
/** @param {{chart: import('./insights-content.js').Chart}} props */
function Chart({ chart }) {
  const v = chart.viz
  return (
    <View style={s.chart}>
      <Text style={s.title} minPresenceAhead={60}>
        {pdfSafe(chart.title)}
      </Text>
      {chart.how ? <Text style={s.how}>{pdfSafe(chart.how)}</Text> : null}
      {v?.kind === 'bars' ? <Bars items={v.items} /> : null}
      {v?.kind === 'pairs' ? <Pairs labels={v.labels} items={v.items} /> : null}
      {v?.kind === 'heat' ? <Heat hours={v.hours} rows={v.rows} /> : null}
      {v?.kind === 'heat' || !v || chart.columns.length > 3 ? <Table chart={chart} /> : null}
    </View>
  )
}

/** @param {{header: import('./insights-xlsx.js').Header}} props */
function Heading({ header }) {
  return (
    <View>
      <Text style={s.name}>{header.business}</Text>
      <Text style={s.muted}>
        Insights · {header.outlet ?? 'All outlets'} · {header.period}
      </Text>
    </View>
  )
}

/**
 * @param {{loaded: Record<string, any>, tabs: string[], header: import('./insights-xlsx.js').Header, full: boolean}} props
 */
export function InsightsPdf({ loaded, tabs, header, full }) {
  const sections = insightsSections(loaded, tabs)
  const footer = (
    <Text style={s.footer} fixed render={({ pageNumber, totalPages }) => `Sample report from the Merchant Portal prototype, not a real NETS document. Page ${pageNumber} of ${totalPages}. Generated ${header.generatedAt}.`} />
  )
  return (
    <Document title={`Insights · ${header.business}`}>
      {/* Section: Cover page (full report) */}
      {full ? (
        <Page size="A4" style={s.page}>
          <View style={s.cover}>
            <Text style={s.big}>Insights report</Text>
            <Text style={[s.name, { marginTop: 12 }]}>{header.business}</Text>
            <Text style={s.muted}>{header.outlet ?? 'All outlets'}</Text>
            <Text style={[s.muted, { marginTop: 8 }]}>{header.period}</Text>
            <Text style={[s.muted, { marginTop: 24 }]}>Contains: {sections.map((x) => x.title).join(', ')}</Text>
          </View>
          {footer}
        </Page>
      ) : null}
      {/* Section: Summary page (full report) */}
      {full ? (
        <Page size="A4" style={s.page}>
          <Heading header={header} />
          <Text style={s.tab}>Summary</Text>
          {loaded.overview ? (
            <View style={{ marginTop: 6 }}>
              {[
                ['Sales', loaded.overview.compare.tiles.sales],
                ['Average spend', loaded.overview.compare.tiles.avgSpend],
                ['NETS fees', loaded.overview.compare.tiles.fees],
              ].map(([label, t]) => (
                <View key={label} style={s.row}>
                  <Text style={s.cell}>{label}</Text>
                  <Text style={s.cell}>{formatSGD(t.cents)}</Text>
                  <Text style={s.cell}>
                    {pdfSafe(t.change.text)} vs {loaded.overview.compare.labels.before.replace(/^Last /, 'last ')}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          {/* Section: Top suggestions */}
          <Text style={[s.title, { marginTop: 16 }]}>Top suggestions</Text>
          {(loaded.overviewSuggestions ?? loaded.suggestions ?? []).slice(0, 3).map((x) => (
            <View key={x.id + x.title} style={{ marginTop: 6 }} wrap={false}>
              <Text style={{ fontFamily: 'Helvetica-Bold' }}>{pdfSafe(x.title)}</Text>
              <Text style={s.muted}>{pdfSafe(x.text)}</Text>
            </View>
          ))}
          {(loaded.overviewSuggestions ?? loaded.suggestions ?? []).length === 0 ? <Text style={s.muted}>Nothing needs your attention right now.</Text> : null}
          {footer}
        </Page>
      ) : null}
      {/* Section: One page per tab */}
      {sections.map((sec) => (
        <Page key={sec.tab} size="A4" style={s.page}>
          <Heading header={header} />
          <Text style={s.tab}>{sec.title}</Text>
          {sec.charts.map((c) => (
            <Chart key={c.sheet} chart={c} />
          ))}
          {footer}
        </Page>
      ))}
    </Document>
  )
}

/**
 * @param {Record<string, any>} loaded from loadInsights
 * @param {{tabs: string[], header: import('./insights-xlsx.js').Header, full?: boolean}} p
 * @returns {Promise<Buffer>}
 */
export async function renderInsightsPdf(loaded, { tabs, header, full = false }) {
  return Buffer.from(await renderToBuffer(<InsightsPdf loaded={loaded} tabs={tabs} header={header} full={full} />))
}
