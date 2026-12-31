/** The polynomial of the CRC-32 of IEEE 802.3, the low bit first. */
const POLYNOMIAL = 0xedb88320;

/** What each value of a byte does to the checksum. */
const TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
  let value = byte;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? (value >>> 1) ^ POLYNOMIAL : value >>> 1;
  }
  return value;
});

/** The CRC-32 of these bytes, the low byte first, as EBML stores it (RFC 8794). */
export function crc32(bytes: Uint8Array): Uint8Array {
  let value = 0xffffffff;
  for (const byte of bytes) {
    value = (value >>> 8) ^ TABLE[(value ^ byte) & 0xff]!;
  }
  return Uint8Array.from([0, 8, 16, 24], (shift) => ~value >>> shift);
}
