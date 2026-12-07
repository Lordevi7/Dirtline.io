import { MAX_PLAYERS, NETWORK_VERSION, packInput, unpackInput } from './multiplayer-rules.js';

const MAGIC = 0x444c, STATE = 1, INPUT = 2;
export const SNAPSHOT_HEADER_BYTES = 24;
export const CAR_PACKET_BYTES = 95;
export const MAX_INPUT_COMMANDS = 24;
const INPUT_HEADER_BYTES = 13, COMMAND_BYTES = 13;
const u8 = (value, scale = 1) => Math.max(0, Math.min(255, Math.round(value * scale)));
const u16 = (value, scale = 1) => Math.max(0, Math.min(65535, Math.round(value * scale)));
const i16 = (value, scale = 1) => Math.max(-32768, Math.min(32767, Math.round(value * scale)));
const nullable = (value) => value === null ? NaN : value;
export function packetBytes(value) {
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  return null;
}
function header(view, type, round, sequence) {
  view.setUint16(0, MAGIC); view.setUint8(2, NETWORK_VERSION); view.setUint8(3, type);
  view.setUint32(4, round); view.setUint32(8, sequence);
}

// One encoding is reused for every recipient. A ten-car snapshot fits in 974 B.
export function encodeSnapshot(snapshot) {
  const buffer = new ArrayBuffer(SNAPSHOT_HEADER_BYTES + CAR_PACKET_BYTES * snapshot.cars.length);
  const view = new DataView(buffer); header(view, STATE, snapshot.round, snapshot.sequence);
  view.setFloat32(12, snapshot.simTime); view.setFloat32(16, snapshot.time);
  view.setUint16(20, u16(snapshot.countdown, 1000)); view.setUint8(22, u8(snapshot.wetness, 255));
  view.setUint8(23, snapshot.cars.length);
  let offset = SNAPSHOT_HEADER_BYTES;
  for (const state of snapshot.cars) {
    const prediction = snapshot.prediction?.find((item) => item[0] === state[0]) ?? [state[0], 0, 0, 0, 0, 0, 0, 0, 1];
    const byte = (value) => { view.setUint8(offset, value); offset++; };
    const int = (value) => { view.setInt16(offset, value); offset += 2; };
    const word = (value) => { view.setUint16(offset, value); offset += 2; };
    const float = (value) => { view.setFloat32(offset, value); offset += 4; };
    byte(state[0]); word(state[13]); byte(state[11]); byte(state[19]);
    view.setInt8(offset++, Math.round(state[10] * 127)); byte(u8(state[20], 255)); byte(u8(state[21], 255));
    float(state[1]); float(state[2]); int(i16(Math.atan2(Math.sin(state[3]), Math.cos(state[3])), 32767 / Math.PI));
    int(i16(state[4], 100)); int(i16(state[5], 100)); float(state[6]); int(i16(state[7], 100));
    float(state[8]); int(i16(state[9], 100)); view.setFloat64(offset, nullable(state[12])); offset += 8;
    word(u16(state[14], 1000)); byte(u8(state[15], 255)); byte(u8(state[16], 255)); byte(u8(state[17], 64));
    word(u16(state[18])); float(state[22]); float(nullable(state[23]));
    for (let index = 24; index < 32; index++) int(i16(state[index], 100));
    int(i16(state[32], 100)); byte(u8(state[33], 255));
    view.setUint32(offset, prediction[1]); offset += 4; view.setUint32(offset, prediction[2]); offset += 4;
    int(i16(prediction[3], 1000)); int(i16(prediction[4], 100));
    word(u16(prediction[5], 1000)); word(u16(prediction[6], 1000)); word(u16(prediction[7], 1000)); byte(u8(prediction[8], 255));
  }
  return buffer;
}

export function encodeInput(round, sequence, input, commands = []) {
  const batch = commands.length ? commands.slice(-MAX_INPUT_COMMANDS) : [{ sequence: 0, input }];
  const view = new DataView(new ArrayBuffer(INPUT_HEADER_BYTES + batch.length * COMMAND_BYTES));
  header(view, INPUT, round, sequence); view.setUint8(12, batch.length);
  let offset = INPUT_HEADER_BYTES;
  for (const command of batch) {
    const value = packInput(command.input);
    view.setUint32(offset, command.sequence); offset += 4;
    view.setUint8(offset++, u8(value[0], 255)); view.setUint8(offset++, u8(value[1], 255));
    view.setInt8(offset++, Math.round(value[2] * 127)); view.setUint8(offset++, u8(value[3], 255));
    view.setUint8(offset++, value[4]); view.setUint32(offset, value[5]); offset += 4;
  }
  return view.buffer;
}

export function decodeRacePacket(value) {
  const bytes = packetBytes(value);
  if (!bytes || bytes.byteLength < 12) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint16(0) !== MAGIC || view.getUint8(2) !== NETWORK_VERSION) return null;
  const round = view.getUint32(4), sequence = view.getUint32(8), type = view.getUint8(3);
  if (type === INPUT) {
    if (bytes.byteLength < INPUT_HEADER_BYTES) return null;
    const count = view.getUint8(12);
    if (!count || count > MAX_INPUT_COMMANDS || bytes.byteLength !== INPUT_HEADER_BYTES + count * COMMAND_BYTES) return null;
    let offset = INPUT_HEADER_BYTES;
    const commands = [];
    for (let index = 0; index < count; index++) {
      const commandSequence = view.getUint32(offset); offset += 4;
      const input = unpackInput([view.getUint8(offset++) / 255, view.getUint8(offset++) / 255,
        view.getInt8(offset++) / 127, view.getUint8(offset++) / 255, view.getUint8(offset++), view.getUint32(offset)]); offset += 4;
      if (index && commandSequence <= commands.at(-1).sequence) return null;
      commands.push({ sequence: commandSequence, input });
    }
    return { type: 'INPUT', round, sequence, input: commands.at(-1).input, commands: commands[0].sequence ? commands : [] };
  }
  if (type !== STATE || bytes.byteLength < SNAPSHOT_HEADER_BYTES) return null;
  const count = view.getUint8(23);
  if (!count || count > MAX_PLAYERS || bytes.byteLength !== SNAPSHOT_HEADER_BYTES + count * CAR_PACKET_BYTES) return null;
  const snapshot = { type: 'STATE', round, sequence, simTime: view.getFloat32(12), time: view.getFloat32(16),
    countdown: view.getUint16(20) / 1000, wetness: view.getUint8(22) / 255, cars: [], prediction: [] };
  if (![snapshot.simTime, snapshot.time].every(Number.isFinite)) return null;
  let offset = SNAPSHOT_HEADER_BYTES;
  const slots = new Set();
  for (let index = 0; index < count; index++) {
    const byte = () => view.getUint8(offset++);
    const int = () => { const number = view.getInt16(offset); offset += 2; return number; };
    const word = () => { const number = view.getUint16(offset); offset += 2; return number; };
    const float = () => { const number = view.getFloat32(offset); offset += 4; return number; };
    const state = new Array(34);
    state[0] = byte(); state[13] = word(); state[11] = byte(); state[19] = byte(); state[10] = view.getInt8(offset++) / 127;
    state[20] = byte() / 255; state[21] = byte() / 255;
    state[1] = float(); state[2] = float(); state[3] = int() * Math.PI / 32767;
    state[4] = int() / 100; state[5] = int() / 100; state[6] = float(); state[7] = int() / 100;
    state[8] = float(); state[9] = int() / 100; const finish = view.getFloat64(offset); offset += 8; state[12] = Number.isNaN(finish) ? null : finish;
    state[14] = word() / 1000; state[15] = byte() / 255; state[16] = byte() / 255; state[17] = byte() / 64;
    state[18] = word(); state[22] = float(); const bestLap = float(); state[23] = Number.isNaN(bestLap) ? null : bestLap;
    for (let field = 24; field < 32; field++) state[field] = int() / 100;
    state[32] = int() / 100; state[33] = byte() / 255;
    const ack = view.getUint32(offset); offset += 4; const shift = view.getUint32(offset); offset += 4;
    snapshot.prediction.push([state[0], ack, shift, int() / 1000, int() / 100, word() / 1000, word() / 1000, word() / 1000, byte() / 255]);
    if (slots.has(state[0]) || state[0] < 1 || state[0] > MAX_PLAYERS || state[19] < 1 || state[19] > 8
      || !state.every((number, field) => Number.isFinite(number) || (number === null && (field === 12 || field === 23)))) return null;
    slots.add(state[0]); snapshot.cars.push(state);
  }
  return snapshot;
}
