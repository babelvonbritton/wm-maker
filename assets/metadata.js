const SOFTWARE = "Watermark Maker v1.2.0 (wm-maker.bvbritton.bond)";

// Encode a string as UTF-16LE bytes, the encoding Windows XP EXIF fields use.
function utf16le(text) {
  const bytes = new Uint8Array((text.length + 1) * 2);
  for (let i = 0; i < text.length; i++) {
    bytes[i * 2] = text.charCodeAt(i) & 0xff;
    bytes[i * 2 + 1] = text.charCodeAt(i) >> 8;
  }
  return bytes;
}

// Escape a string for safe inclusion in the XMP packet.
function xmlEscape(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Format a date as the EXIF date-time string.
function exifDate(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return (
    `${date.getFullYear()}:${pad(date.getMonth() + 1)}:${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

// Build one TIFF directory (IFD) plus its overflow value area.
function buildIfd(entries, ifdOffset) {
  const encoder = new TextEncoder();
  const prepared = entries
    .map((entry) => {
      const bytes =
        entry.type === 2 ? encoder.encode(entry.value + "\0") : entry.value;
      const count = entry.type === 2 || entry.type === 1 || entry.type === 7
        ? bytes.length
        : entry.count;
      return { ...entry, bytes, count };
    })
    .sort((a, b) => a.tag - b.tag);
  const dataStart = ifdOffset + 2 + prepared.length * 12 + 4;
  let cursor = dataStart;
  const overflow = [];
  const view = new DataView(new ArrayBuffer(2 + prepared.length * 12 + 4));
  view.setUint16(0, prepared.length, true);
  prepared.forEach((entry, i) => {
    const at = 2 + i * 12;
    view.setUint16(at, entry.tag, true);
    view.setUint16(at + 2, entry.type, true);
    view.setUint32(at + 4, entry.count, true);
    if (entry.bytes.length <= 4) {
      new Uint8Array(view.buffer, at + 8, 4).set(entry.bytes);
    } else {
      view.setUint32(at + 8, cursor, true);
      overflow.push(entry.bytes);
      if (entry.bytes.length % 2 === 1) overflow.push(new Uint8Array([0]));
      cursor += entry.bytes.length + (entry.bytes.length % 2);
    }
  });
  view.setUint32(2 + prepared.length * 12, 0, true);
  return { bytes: new Uint8Array(view.buffer), overflow, end: cursor };
}

// Build the EXIF TIFF block carrying the watermark trace.
function buildExif({ text, description, date }) {
  const stamp = exifDate(date);
  const exifEntries = [
    { tag: 0x9003, type: 2, value: stamp },
    { tag: 0x9004, type: 2, value: stamp },
    {
      tag: 0x9286,
      type: 7,
      value: new Uint8Array([
        ...new TextEncoder().encode("ASCII\0\0\0"),
        ...new TextEncoder().encode(description),
      ]),
    },
  ];
  const headerSize = 8;
  const ifd0Entries = [
    { tag: 0x010e, type: 2, value: description },
    { tag: 0x0131, type: 2, value: SOFTWARE },
    { tag: 0x0132, type: 2, value: stamp },
    { tag: 0x013b, type: 2, value: text },
    { tag: 0x8298, type: 2, value: text },
    { tag: 0x8769, type: 4, count: 1, value: new Uint8Array(4) },
    { tag: 0x9c9b, type: 1, value: utf16le(text) },
    { tag: 0x9c9c, type: 1, value: utf16le(description) },
    { tag: 0x9c9d, type: 1, value: utf16le(text) },
    { tag: 0x9c9e, type: 1, value: utf16le(`watermark; ${text}`) },
  ];
  const ifd0 = buildIfd(ifd0Entries, headerSize);
  const exifIfd = buildIfd(exifEntries, ifd0.end);
  const tiff = new Uint8Array(exifIfd.end);
  const view = new DataView(tiff.buffer);
  view.setUint16(0, 0x4949, false);
  view.setUint16(2, 42, true);
  view.setUint32(4, headerSize, true);
  tiff.set(ifd0.bytes, headerSize);
  let at = headerSize + ifd0.bytes.length;
  for (const chunk of ifd0.overflow) {
    tiff.set(chunk, at);
    at += chunk.length;
  }
  tiff.set(exifIfd.bytes, ifd0.end);
  at = ifd0.end + exifIfd.bytes.length;
  for (const chunk of exifIfd.overflow) {
    tiff.set(chunk, at);
    at += chunk.length;
  }
  const pointerAt = headerSize + 2 + 5 * 12 + 8;
  view.setUint32(pointerAt, ifd0.end, true);
  return tiff;
}

// Build the XMP packet carrying the same watermark trace.
function buildXmp({ text, description, date }) {
  const iso = date.toISOString();
  const packet =
    `<x:xmpmeta xmlns:x="adobe:ns:meta/">` +
    `<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">` +
    `<rdf:Description rdf:about=""` +
    ` xmlns:dc="http://purl.org/dc/elements/1.1/"` +
    ` xmlns:xmp="http://ns.adobe.com/xap/1.0/"` +
    ` xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/"` +
    ` xmp:CreatorTool="${xmlEscape(SOFTWARE)}"` +
    ` xmp:CreateDate="${iso}" xmp:ModifyDate="${iso}"` +
    ` photoshop:Credit="${xmlEscape(text)}">` +
    `<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${xmlEscape(text)}</rdf:li></rdf:Alt></dc:title>` +
    `<dc:creator><rdf:Seq><rdf:li>${xmlEscape(text)}</rdf:li></rdf:Seq></dc:creator>` +
    `<dc:description><rdf:Alt><rdf:li xml:lang="x-default">${xmlEscape(description)}</rdf:li></rdf:Alt></dc:description>` +
    `<dc:rights><rdf:Alt><rdf:li xml:lang="x-default">${xmlEscape(text)}</rdf:li></rdf:Alt></dc:rights>` +
    `</rdf:Description></rdf:RDF></x:xmpmeta>`;
  return new TextEncoder().encode(packet);
}

// Wrap payload bytes in a JPEG APP1 segment.
function app1Segment(identifier, payload) {
  const id = new TextEncoder().encode(identifier);
  const segment = new Uint8Array(4 + id.length + payload.length);
  const view = new DataView(segment.buffer);
  view.setUint16(0, 0xffe1, false);
  view.setUint16(2, id.length + payload.length + 2, false);
  segment.set(id, 4);
  segment.set(payload, 4 + id.length);
  return segment;
}

// Embed traceable EXIF and XMP metadata into a watermarked JPEG blob.
export async function embedMetadata(jpegBlob, { text, sourceName, outputName }) {
  const original = new Uint8Array(await jpegBlob.arrayBuffer());
  if (original[0] !== 0xff || original[1] !== 0xd8) return jpegBlob;
  const date = new Date();
  const description =
    `Watermark "${text}" oleh ${SOFTWARE}. ` +
    `Berkas hasil: ${outputName}. Sumber: ${sourceName}. ` +
    `Dibuat: ${exifDate(date)}.`;
  const exif = app1Segment("Exif\0\0", buildExif({ text, description, date }));
  const xmp = app1Segment(
    "http://ns.adobe.com/xap/1.0/\0",
    buildXmp({ text, description, date })
  );
  return new Blob([original.subarray(0, 2), exif, xmp, original.subarray(2)], {
    type: "image/jpeg",
  });
}
