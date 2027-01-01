import { PDFDocument, PDFHexString, PDFName, PDFString, StandardFonts, degrees, popGraphicsState, pushGraphicsState, rgb } from 'pdf-lib'

// Tiny embedded Type 3 font: handwritten strokes and a real ToUnicode map, no system fonts or network.
function glyphs(doc: PDFDocument) {
  const ctx = doc.context
  const strokes = [
    '70 420 m 930 420 l', '160 720 m 840 720 l 70 140 m 930 140 l',
    '120 780 m 880 780 l 190 440 m 810 440 l 50 100 m 950 100 l',
    '480 890 m 480 90 l 480 560 m 840 560 l 60 90 m 940 90 l',
    '80 790 m 920 790 l 470 790 m 470 20 l 520 550 m 830 300 l',
    '70 620 m 930 620 l 500 900 m 500 450 400 240 70 20 c 490 620 m 540 410 680 140 920 20 c',
    '500 890 m 500 50 l 340 50 l 250 650 m 90 200 l 750 650 m 930 220 l',
  ]
  const chars = [...'一二三上下大小']
  const names = chars.map((_, i) => `g${i}`)
  const cmap = `/CIDInit /ProcSet findresource begin 12 dict begin begincmap
/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def
/CMapName /Reader def /CMapType 2 def
1 begincodespacerange <00> <ff> endcodespacerange
${chars.length} beginbfchar
${chars.map((s, i) => `<0${i + 1}> <${s.charCodeAt(0).toString(16)}>`).join('\n')}
endbfchar endcmap CMapName currentdict /CMap defineresource pop end end`
  return ctx.register(ctx.obj({ Type: 'Font', Subtype: 'Type3', Name: 'Study', FontBBox: [0, 0, 1000, 1000],
    FontMatrix: [0.001, 0, 0, 0.001, 0, 0], FirstChar: 1, LastChar: chars.length, Widths: chars.map(() => 1000),
    CharProcs: Object.fromEntries(names.map((name, i) => [name, ctx.register(ctx.flateStream(`1000 0 0 0 1000 1000 d1 52 w ${strokes[i]} S`))])),
    Encoding: { Type: 'Encoding', Differences: [1, ...names] }, Resources: {}, ToUnicode: ctx.register(ctx.flateStream(cmap)) }))
}

/** Reproducible synthetic study book with rotated/cropped paper, CJK, scan, labels and bookmarks. */
export async function book(count = 1000): Promise<Uint8Array> {
  const doc = await PDFDocument.create({ updateMetadata: false })
  const ctx = doc.context
  const serif = await doc.embedFont(StandardFonts.TimesRoman)
  const heading = await doc.embedFont(StandardFonts.HelveticaBold)
  const font = glyphs(doc)
  const png = await doc.embedPng('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=')
  for (let i = 1; i <= count; i++) {
    const page = doc.addPage(i % 13 === 0 ? [595, 842] : [612, 792])
    if (i === 4) {
      page.drawImage(png, { x: 70, y: 300, width: 360, height: 200 })
      continue
    }
    if (i === 3) {
      page.setRotation(degrees(90)); page.setCropBox(12, 12, 588, 768)
      page.node.set(PDFName.of('UserUnit'), ctx.obj(1.25))
    }
    page.drawText(`Field notes  /  ${i}`, { x: 44, y: 734, font: heading, size: 21 })
    // Nothing but a running head: the reader asks PDF.js for the operator list, to tell a scan from a divider.
    if (i === 500) continue
    if (i === 2) {
      page.node.setFontDictionary(PDFName.of('Study'), font)
      // No ToUnicode map: both projection engines must use the pinned Adobe CMaps.
      const cid = ctx.register(ctx.obj({ Type: 'Font', Subtype: 'CIDFontType0', BaseFont: 'STSong-Light',
        CIDSystemInfo: { Registry: PDFString.of('Adobe'), Ordering: PDFString.of('GB1'), Supplement: 4 }, DW: 1000 }))
      page.node.setFontDictionary(PDFName.of('CJK'), ctx.register(ctx.obj({
        Type: 'Font', Subtype: 'Type0', BaseFont: 'STSong-Light', Encoding: 'UniGB-UCS2-H', DescendantFonts: [cid],
      })))
      page.pushOperators(pushGraphicsState())
      page.node.addContentStream(ctx.register(ctx.flateStream('BT /Study 34 Tf 52 630 Td <01020304050607> Tj ET BT /CJK 22 Tf 52 570 Td <4E2D658765596750> Tj ET')))
      page.pushOperators(popGraphicsState())
      continue
    }
    for (const [col, x] of [44, 328].entries()) {
      page.drawText(col ? '2   Derivation' : '1   Experiment', { x, y: 674, size: 15, font: heading })
      const lines = ['We measure the period of a simple oscillator.', 'Assume a small displacement from equilibrium.',
        'At a turning point the velocity vanishes.', 'A restoring force returns the mass to zero.', '', 'F = -k x      (1)', '',
        'The sign of the force matters. Compare the', 'result with the solution for circular motion.', '', 'E = (m v^2 + k x^2) / 2      (2)', '',
        'The total energy remains unchanged.', `Sample ${i}   /   Column ${col + 1}`, '', 'Repeat the experiment with a new spring.']
      page.drawText(lines.join('\n'), { x, y: 640, lineHeight: 19, size: 12, font: serif })
    }
    page.drawRectangle({ x: 60, y: 180, width: 180, height: 90, color: rgb(0.2, 0.4, 0.6) })
    page.drawText('Figure 1   Calibration patch', { x: 60, y: 158, font: serif, size: 11 })
    // Distinct sampled traces keep a long book larger than a couple of range windows.
    const path = Array.from({ length: 500 }, (_, j) => {
      const y = 225 + 35 * Math.sin(j / (12 + i % 9)) * Math.cos(j / (150 + i % 25))
      return `${(328 + j * 0.46).toFixed(2)} ${y.toFixed(2)} ${j === 0 ? 'm' : 'l'}`
    })
    page.node.addContentStream(ctx.register(ctx.flateStream(`q 0.8 w ${path.join(' ')} S Q`)))
  }
  const tree = ctx.nextRef(), a = ctx.nextRef(), b = ctx.nextRef()
  ctx.assign(tree, ctx.obj({ Type: 'Outlines', First: a, Last: b, Count: 2 }))
  ctx.assign(a, ctx.obj({ Parent: tree, Next: b, Title: PDFHexString.fromText('Experiment'), Dest: [doc.getPage(0).ref, 'Fit'] }))
  ctx.assign(b, ctx.obj({ Parent: tree, Prev: a, Title: PDFHexString.fromText('Appendix'), Dest: PDFString.of('appendix') }))
  doc.catalog.set(PDFName.of('Outlines'), tree)
  doc.catalog.set(PDFName.of('Names'), ctx.obj({ Dests: { Names: [PDFString.of('appendix'), [doc.getPage(Math.max(0, count - 4)).ref, 'Fit']] } }))
  doc.catalog.set(PDFName.of('PageLabels'), ctx.obj({ Nums: [0, { S: 'r' }, 2, { S: 'D', St: 1 }] }))
  return doc.save({ objectsPerTick: 1000 })
}
