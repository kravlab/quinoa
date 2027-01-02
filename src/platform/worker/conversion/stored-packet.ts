// A packet of the file outside WASM, with its times in seconds.
import {
  timestampOf,
  type LibAv,
  type PacketData,
  type Pointer,
} from "./libav.ts";

/** A packet that is only repackaged. Times count from the start of the video. */
export interface StoredPacket {
  readonly data: Uint8Array<ArrayBuffer>;
  readonly isKey: boolean;
  /** When it is shown or heard, and when decoded; null when the file does not tell. */
  readonly shownAt: number | null;
  readonly decodedAt: number | null;
  /** How long it is shown or heard; 0 when the file does not tell. */
  readonly length: number;
}

/** A packet of libav.js with its times, which count from `origin` in the file. */
export function storedPacket(
  libav: LibAv,
  packet: PacketData,
  origin: number,
): StoredPacket {
  const unit = packet.time_base_num / packet.time_base_den;
  /** A timestamp as a time; null when it is none. */
  const timeOf = (low: number, high: number) => {
    const stamp = timestampOf(libav, low, high);
    return stamp === null ? null : stamp * unit - origin;
  };
  return {
    data: packet.data,
    isKey: (packet.flags & libav.AV_PKT_FLAG_KEY) !== 0,
    shownAt: timeOf(packet.pts, packet.ptshi),
    decodedAt: timeOf(packet.dts, packet.dtshi),
    length: packet.duration * unit,
  };
}

/** Takes `packets` out of WASM, and frees them there. */
export async function takeOut(
  libav: LibAv,
  packets: readonly Pointer[],
  origin: number,
): Promise<StoredPacket[]> {
  const stored: StoredPacket[] = [];
  for (const packet of packets) {
    const copy = await libav.ff_copyout_packet(packet);
    await libav.av_packet_free_js(packet);
    stored.push(storedPacket(libav, copy, origin));
  }
  return stored;
}
