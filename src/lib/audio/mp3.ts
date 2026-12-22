import "server-only";

/**
 * Küçük MP3 yardımcıları: parça başlıklarını (ID3, Xing/Info) atar, çerçeveleri sayarak
 * süreyi hesaplar ve parçaları tek bir akışta birleştirir. Yeniden kodlama yapılmaz.
 */

const BITRATES = {
  v1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  v2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};
const SAMPLE_RATES: Record<number, number[]> = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

type Frame = { length: number; samples: number; sampleRate: number };

function readFrame(buf: Buffer, i: number): Frame | null {
  if (i + 4 > buf.length || buf[i] !== 0xff || (buf[i + 1] & 0xe0) !== 0xe0) return null;
  const version = (buf[i + 1] >> 3) & 3; // 3: MPEG1, 2: MPEG2, 0: MPEG2.5
  const layer = (buf[i + 1] >> 1) & 3; // 1: Layer III
  if (version === 1 || layer !== 1) return null;
  const brIdx = buf[i + 2] >> 4;
  const srIdx = (buf[i + 2] >> 2) & 3;
  if (brIdx === 0 || brIdx === 15 || srIdx === 3) return null;
  const bitrate = (version === 3 ? BITRATES.v1 : BITRATES.v2)[brIdx] * 1000;
  const sampleRate = SAMPLE_RATES[version][srIdx];
  const padding = (buf[i + 2] >> 1) & 1;
  const length = Math.floor(((version === 3 ? 144 : 72) * bitrate) / sampleRate) + padding;
  return { length, samples: version === 3 ? 1152 : 576, sampleRate };
}

function id3Length(buf: Buffer) {
  if (buf.length < 10 || buf.toString("latin1", 0, 3) !== "ID3") return 0;
  const size = ((buf[6] & 0x7f) << 21) | ((buf[7] & 0x7f) << 14) | ((buf[8] & 0x7f) << 7) | (buf[9] & 0x7f);
  const footer = buf[5] & 0x10 ? 10 : 0;
  return 10 + size + footer;
}

/** Yalnızca ses çerçevelerini döndürür (ID3 etiketleri ve Xing/Info başlık çerçevesi atılır). */
export function audioFrames(buf: Buffer): { data: Buffer; seconds: number } {
  let i = id3Length(buf);
  const parts: Buffer[] = [];
  let seconds = 0;
  let first = true;
  while (i < buf.length) {
    const f = readFrame(buf, i);
    if (!f || f.length < 4 || i + f.length > buf.length) {
      i++; // bozuk bayt: bir sonraki senkron işaretini ara
      continue;
    }
    const frame = buf.subarray(i, i + f.length);
    const isInfo = first && (frame.includes("Xing", 0, "latin1") || frame.includes("Info", 0, "latin1"));
    first = false;
    if (!isInfo) {
      parts.push(frame);
      seconds += f.samples / f.sampleRate;
    }
    i += f.length;
  }
  return { data: Buffer.concat(parts), seconds };
}

/** Parçaları uç uca ekler; her parçanın başlangıç saniyesini de döndürür. */
export function concatMp3(chunks: Buffer[]) {
  const offsets: number[] = [];
  const parts: Buffer[] = [];
  let total = 0;
  for (const c of chunks) {
    const { data, seconds } = audioFrames(c);
    offsets.push(total);
    parts.push(data);
    total += seconds;
  }
  return { data: Buffer.concat(parts), seconds: total, offsets };
}
