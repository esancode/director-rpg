const maxPixels = 32_000_000;

export function validImageHeader(bytes: Uint8Array, extension: string) {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const text = (offset: number, length: number) => String.fromCharCode(...bytes.subarray(offset, offset + length));
  const dimensions = (width: number, height: number) => width > 0 && height > 0 &&
    width <= 12000 && height <= 12000 && width * height <= maxPixels;
  if (extension === "png") return bytes.length >= 33 && data.getUint32(0) === 0x89504e47 &&
    data.getUint32(4) === 0x0d0a1a0a && data.getUint32(8) === 13 && text(12, 4) === "IHDR" &&
    dimensions(data.getUint32(16), data.getUint32(20));
  if (extension === "jpg" && bytes.length >= 4 && data.getUint16(0) === 0xffd8) {
    for (let i = 2; i + 3 < bytes.length;) {
      if (bytes[i++] !== 0xff) return false;
      while (i < bytes.length && bytes[i] === 0xff) i++;
      const marker = bytes[i++];
      if (i + 2 > bytes.length || marker === 0xda || marker === 0xd9) return false;
      const size = data.getUint16(i);
      if (size < 2 || i + size > bytes.length) return false;
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
        return size >= 8 && dimensions(data.getUint16(i + 5), data.getUint16(i + 3));
      }
      i += size;
    }
  }
  if (extension === "webp" && bytes.length >= 30 && text(0, 4) === "RIFF" && text(8, 4) === "WEBP") {
    const chunk = text(12, 4);
    if (chunk === "VP8X") {
      const size = (offset: number) => 1 + bytes[offset] + (bytes[offset + 1] << 8) + (bytes[offset + 2] << 16);
      return dimensions(size(24), size(27));
    }
    if (chunk === "VP8L" && bytes[20] === 0x2f) {
      return dimensions(1 + (data.getUint16(21, true) & 0x3fff), 1 + ((data.getUint32(21, true) >>> 14) & 0x3fff));
    }
    if (chunk === "VP8 " && text(23, 3) === "\x9d\x01\x2a") {
      return dimensions(data.getUint16(26, true) & 0x3fff, data.getUint16(28, true) & 0x3fff);
    }
  }
  return false;
}

export function validAudioHeader(bytes: Uint8Array, extension: string) {
  if (bytes.length < 12) return false;
  const text = (offset: number, length: number) => String.fromCharCode(...bytes.subarray(offset, offset + length));
  if (extension === "wav") return text(0, 4) === "RIFF" && text(8, 4) === "WAVE";
  if (extension === "ogg") return text(0, 4) === "OggS" && bytes[4] === 0;
  return extension === "mp3" && (text(0, 3) === "ID3" || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0));
}

export function validVideoHeader(bytes: Uint8Array, extension: string) {
  if (bytes.length < 16) return false;
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (extension === "mp4") return data.getUint32(4) === 0x66747970 && data.getUint32(0) >= 16;
  // WebM is an EBML document with a WebM DocType.
  if (extension !== "webm" || data.getUint32(0) !== 0x1a45dfa3) return false;
  for (let i = 4; i + 7 <= bytes.length; i++) {
    if (bytes[i] === 0x42 && bytes[i + 1] === 0x82 && bytes[i + 2] === 0x84 &&
      data.getUint32(i + 3) === 0x7765626d) return true;
  }
  return false;
}
