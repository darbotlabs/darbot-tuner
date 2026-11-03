/** Offline, fixed-layout interchange records. No GPU allocation or zero-copy guarantee. */
export const SAMPLE_LAYOUT = {
  schema_version: 'darbot-tuner.simulation-binary/1.0',
  provenance: 'simulated',
  byte_order: 'little_endian',
  record_stride_bytes: 96,
  header_bytes: 64,
  magic_utf8: 'OBDBSIM\\0',
  header_fields: [
    { name: 'magic', offset: 0, type: 'byte[8]', value_hex: '4f42444253494d00' },
    { name: 'major', offset: 8, type: 'uint16', value: 1 },
    { name: 'minor', offset: 10, type: 'uint16', value: 0 },
    { name: 'header_bytes', offset: 12, type: 'uint32', value: 64 },
    { name: 'record_stride_bytes', offset: 16, type: 'uint32', value: 96 },
    { name: 'provenance_flags', offset: 20, type: 'uint32', value: 1, meaning: 'bit 0 set means simulated' },
    { name: 'sample_count', offset: 24, type: 'uint64' },
    { name: 'sample_rate_hz', offset: 32, type: 'uint32' },
    { name: 'reserved_0', offset: 36, type: 'uint32', value: 0 },
    { name: 'epoch_unix_ms', offset: 40, type: 'int64', unit: 'millisecond' },
    { name: 'initial_monotonic_ns', offset: 48, type: 'uint64', value: 0 },
    { name: 'reserved_1', offset: 56, type: 'uint64', value: 0 },
  ],
  invalid_float_encoding: 'IEEE754 quiet NaN with corresponding validity bit',
  fields: [
    { name: 'monotonic_ns', offset: 0, type: 'uint64', unit: 'nanosecond' },
    { name: 'sequence', offset: 8, type: 'uint64' },
    { name: 'x_m', offset: 16, type: 'float64', unit: 'meter' },
    { name: 'y_m', offset: 24, type: 'float64', unit: 'meter' },
    { name: 'heading_rad', offset: 32, type: 'float64', unit: 'radian' },
    { name: 'speed_mps', offset: 40, type: 'float64', unit: 'meter_per_second' },
    { name: 'acceleration_mps2', offset: 48, type: 'float64', unit: 'meter_per_second_squared' },
    { name: 'yaw_rate_rps', offset: 56, type: 'float64', unit: 'radian_per_second' },
    { name: 'steering_rad', offset: 64, type: 'float64', unit: 'radian' },
    { name: 'engine_speed_rpm', offset: 72, type: 'float64', unit: 'revolutions_per_minute', unavailable_mask: 1 },
    { name: 'coolant_temperature_c', offset: 80, type: 'float64', unit: 'degree_Celsius' },
    { name: 'unavailable_flags', offset: 88, type: 'uint32' },
    { name: 'reserved', offset: 92, type: 'uint32', value: 0 },
  ],
  notes: ['Pose and dynamics fields are model ground truth. Engine speed and coolant are synthetic observation values.',
    'This layout is an offline replay interchange example, not the native live acquisition ABI.',
    'Consumers must check provenance, stride, byte order and unavailable_flags before reading values.'],
};

export function encodeBinaryHeader(config, count) {
  const bytes = Buffer.alloc(SAMPLE_LAYOUT.header_bytes);
  bytes.write('OBDBSIM\0', 0, 'ascii');
  bytes.writeUInt16LE(1, 8);
  bytes.writeUInt16LE(0, 10);
  bytes.writeUInt32LE(SAMPLE_LAYOUT.header_bytes, 12);
  bytes.writeUInt32LE(SAMPLE_LAYOUT.record_stride_bytes, 16);
  bytes.writeUInt32LE(1, 20);
  bytes.writeBigUInt64LE(BigInt(count), 24);
  bytes.writeUInt32LE(config.hz, 32);
  bytes.writeBigInt64LE(BigInt(Date.parse(config.epoch)), 40);
  return bytes;
}

export function encodeBinarySample(event) {
  const bytes = Buffer.alloc(SAMPLE_LAYOUT.record_stride_bytes);
  bytes.writeBigUInt64LE(BigInt(event.monotonic_ns), 0);
  bytes.writeBigUInt64LE(BigInt(event.sequence), 8);
  ['x_m', 'y_m', 'heading_rad', 'speed_mps', 'acceleration_mps2', 'yaw_rate_rps', 'steering_rad']
    .forEach((name, index) => bytes.writeDoubleLE(event.ground_truth[name], 16 + index * 8));
  const rpm = event.observations['simulation.engine_speed'].value;
  bytes.writeDoubleLE(rpm ?? NaN, 72);
  bytes.writeDoubleLE(event.observations['simulation.coolant_temperature'].value, 80);
  bytes.writeUInt32LE(rpm === null ? 1 : 0, 88);
  return bytes;
}
