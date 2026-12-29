/** Extract an editable master or print its replacement. See foley.md. */
import { closeSync, constants, fstatSync, openSync, readFileSync, readSync, writeFileSync } from 'node:fs'
import { brotliCompressSync, brotliDecompressSync, constants as br } from 'node:zlib'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { cuts, readCut } from '../src/audio/cuts.ts'
import { takes, decode } from '../src/audio/field/cuts.ts'
import { inrush, spray } from '../src/audio/voices.ts'
import { encode } from './foley-codec.mjs'

const direct = {inrush, ...Object.fromEntries(spray.map((s, i) => ['spray' + (i + 1), s]))}
const digest = pcm => createHash('sha256').update(pcm).digest('hex')
const usage = 'Use --list or --check, or (--unpack | --pack | --master) name file.wav'
export const keys = [...Object.keys(cuts), ...Object.keys(takes), ...Object.keys(direct)]
if (new Set(keys).size !== keys.length) throw Error('Duplicate audio key')
let masters
export function edits() {
  return masters ??= JSON.parse(readFileSync(new URL('./foley-edits.json', import.meta.url), 'utf8'))
}

export function clip(key) {
  if (!keys.includes(key)) throw Error('Unknown clip. Use --list to see names.')
  const legacy = Object.hasOwn(cuts, key), field = Object.hasOwn(takes, key)
  const text = (legacy ? cuts : field ? takes : direct)[key]
  const channels = key === 'inrush' ? 2 : 1
  const rate = legacy ? 22050 : 24000
  if (typeof text !== 'string' || !text.length || text.length > 12 * 1024 ** 2)
    throw Error('Invalid clip length')
  const raw = Buffer.from(text, 'base64')
  if (raw.toString('base64') !== text || (legacy && raw.length % 3))
    throw Error('Invalid clip encoding')
  const frames = legacy ? text.length / 2 : field ? raw.readUIntLE(0, 3) : raw.length / (2 * channels)
  if (!Number.isInteger(frames) || frames < 1 || frames > (legacy ? 4 : 180) * rate)
    throw Error('Invalid frame count')
  return {key, rate, channels, frames, bytes: 2 * frames * channels, text, raw, legacy, field}
}

function fieldSamples(raw, frames) {
  const samples = decode(raw.toString('latin1'))
  if (!samples || samples.length !== frames) throw Error('Corrupt field data')
  return samples
}

// The band encoder discards fine detail. Save only the small differences
// between decoded playback and the edited PCM. Store all low bytes first
// so the mostly zero high bytes compress well. Check the restored PCM.
export function master(voice, pcm, packed) {
  if (!voice.field) throw Error('Only field recordings need a correction entry')
  const samples = fieldSamples(Buffer.from(packed, 'base64'), voice.frames)
  const difference = Buffer.alloc(voice.bytes)
  for (let i = 0; i < voice.frames; ++i) {
    const delta = pcm.readInt16LE(i * 2) - Math.round(samples[i] * 32768)
    // Wrap to signed 16-bit. Reconstruction adds modulo 65536.
    const d = delta << 16 >> 16
    const value = d << 1 ^ d >> 15
    difference[i] = value & 255
    difference[voice.frames + i] = value >>> 8
  }
  const delta = brotliCompressSync(difference, { params: { [br.BROTLI_PARAM_QUALITY]: 6 } })
  return {sha256: digest(pcm), delta: delta.toString('base64')}
}

export function unpack(voice, row) {
  const {key, bytes, rate, channels, frames, raw, legacy, field} = voice
  const wav = Buffer.alloc(44 + bytes)
  wav.write('RIFF')
  wav.writeUInt32LE(wav.length - 8, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(channels, 22)
  wav.writeUInt32LE(rate, 24)
  wav.writeUInt32LE(2 * channels * rate, 28)
  wav.writeUInt16LE(2 * channels, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(bytes, 40)
  const pcm = wav.subarray(44)
  if (legacy) {
    const samples = new Float32Array(frames)
    if (readCut(key, samples) !== frames) throw Error('Incomplete cut')
    for (let i = 0; i < frames; ++i) pcm.writeInt16LE(Math.round(samples[i] * 32768), i * 2)
  } else if (field) {
    const {delta, sha256} = row ?? edits()[key]
    const difference = brotliDecompressSync(Buffer.from(delta, 'base64'), {maxOutputLength: bytes})
    if (difference.length !== bytes) throw Error('Incorrect master length for ' + key)
    const samples = fieldSamples(raw, frames)
    for (let i = 0; i < frames; ++i) {
      const value = difference[i] | difference[frames + i] << 8
      const d = value >>> 1 ^ -(value & 1)
      pcm.writeUInt16LE((Math.round(samples[i] * 32768) + d) & 0xffff, i * 2)
    }
    if (digest(pcm) !== sha256) throw Error('Master mismatch for ' + key + '. Refresh the correction entry.')
  } else raw.copy(pcm)
  return wav
}

function readWave(path, bytes) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK)
  try {
    const info = fstatSync(fd)
    if (!info.isFile() || info.size < 44 + bytes || info.size > 65536 + bytes)
      throw Error('Expected a regular WAV of the original duration with at most 64 KiB of overhead')
    // Read only the checked length, even if another process appends data.
    const wav = Buffer.alloc(info.size)
    for (let pos = 0; pos < wav.length;) {
      const n = readSync(fd, wav, pos, wav.length - pos, pos)
      if (!n) throw Error('Truncated WAV')
      pos += n
    }
    if (fstatSync(fd).size !== wav.length) throw Error('WAV changed while reading')
    return wav
  } finally {
    closeSync(fd)
  }
}

function pcmData(wav, {bytes, channels, rate}) {
  const tag = pos => wav.toString('latin1', pos, pos + 4)
  if (tag(0) !== 'RIFF' || wav.readUInt32LE(4) !== wav.length - 8 || tag(8) !== 'WAVE')
    throw Error('Invalid RIFF/WAVE header')
  let format = false, data
  for (let pos = 12; pos < wav.length;) {
    if (pos + 8 > wav.length) throw Error('Truncated chunk header')
    const id = tag(pos), size = wav.readUInt32LE(pos + 4)
    const start = pos + 8, end = start + size
    pos = end + (size & 1) // Editors may add odd-length metadata with a pad byte.
    if (pos > wav.length) throw Error('Truncated WAV chunk')
    if (id === 'fmt ') {
      if (format || !(size === 16 || (size === 18 && wav.readUInt16LE(start + 16) === 0)) ||
          wav.readUInt16LE(start) !== 1 || wav.readUInt16LE(start + 2) !== channels ||
          wav.readUInt32LE(start + 4) !== rate || wav.readUInt32LE(start + 8) !== 2 * channels * rate ||
          wav.readUInt16LE(start + 12) !== channels * 2 || wav.readUInt16LE(start + 14) !== 16)
        throw Error('Expected one signed 16-bit PCM format chunk at ' + rate + ' Hz, ' + channels + ' channel(s)')
      format = true
    } else if (id === 'data') {
      if (!format || data || size !== bytes) throw Error('Expected one data chunk of the original duration after fmt')
      data = wav.subarray(start, end)
    }
  }
  if (!data) throw Error('Missing WAV data')
  return data
}

function pack12(pcm) {
  // Divide signed 16-bit PCM by 16 to recover the 12-bit scale.
  const word = pos => Math.max(-2048, Math.min(2047, Math.round(pcm.readInt16LE(pos) / 16))) + 2048
  const packed = Buffer.alloc(pcm.length / 4 * 3)
  for (let i = 0, j = 0; i < pcm.length; i += 4, j += 3) {
    const a = word(i), b = word(i + 2)
    packed[j] = a >>> 4
    packed[j + 1] = ((a & 15) << 4) | (b >>> 8)
    packed[j + 2] = b & 255
  }
  return packed.toString('base64')
}

export function pack(voice, wav) {
  const pcm = pcmData(wav, voice)
  if (voice.legacy) return pack12(pcm)
  if (!voice.field) return pcm.toString('base64')
  const input = new Float32Array(voice.frames)
  for (let i = 0; i < input.length; ++i) input[i] = pcm.readInt16LE(i * 2) / 32768
  return encode(input, voice.key.startsWith('sea') ? 7.5 : 8).toString('base64')
}

function main(args) {
  const [mode, name, path] = args
  if (args.length === 1 && mode === '--list') {
    for (const key of keys) {
      const {rate, channels, frames, field} = clip(key)
      console.log(key, rate, channels === 2 ? 'stereo' : 'mono', frames, 'frames', field ? 'field' : '')
    }
    return
  }
  if (args.length === 1 && mode === '--check') {
    if (Object.keys(edits()).length !== Object.keys(takes).length) throw Error('Mismatched field inventory')
    for (const key of keys) {
      const voice = clip(key)
      if (pack(voice, unpack(voice)) !== voice.text) throw Error('Round trip failed for ' + key)
    }
    console.log('Verified', keys.length, 'audio clips including', Object.keys(takes).length, 'field masters.')
    return
  }
  if (args.length !== 3 || !['--unpack', '--pack', '--master'].includes(mode) || !/\.wav$/i.test(path))
    throw Error(usage)
  const voice = clip(name)
  if (mode === '--unpack') {
    writeFileSync(path, unpack(voice), {flag: 'wx'})
  } else {
    const wav = readWave(path, voice.bytes)
    const packed = pack(voice, wav)
    if (mode === '--pack') process.stdout.write(packed)
    else process.stdout.write(JSON.stringify(master(voice, pcmData(wav, voice), packed)))
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2))
  } catch (err) {
    console.error('foley:', err.code === 'EEXIST' ? 'Choose a fresh WAV path.' : err.code || err.message)
    process.exitCode = 1
  }
}
