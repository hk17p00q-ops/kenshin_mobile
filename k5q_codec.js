(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.K5QCodec = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const START_PREFIX = 'K5START1:';
  const ANSWER_PREFIX = 'K5Q1:';
  const ANSWER_PREFIX_V2 = 'K5Q2:';
  const MAX_NOTE_CHARS = 40;
  const MAX_NOTE_BYTES = 120;
  const MAX_ID_BYTES = 32;

  const te = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
  const td = typeof TextDecoder !== 'undefined' ? new TextDecoder() : null;

  function utf8Encode(s) {
    if (te) return te.encode(s);
    return Uint8Array.from(Buffer.from(s, 'utf8'));
  }
  function utf8Decode(b) {
    if (td) return td.decode(b);
    return Buffer.from(b).toString('utf8');
  }
  function b64urlDecode(text) {
    const s = text.replace(/-/g, '+').replace(/_/g, '/');
    const padded = s + '='.repeat((4 - s.length % 4) % 4);
    if (typeof Buffer !== 'undefined') return Uint8Array.from(Buffer.from(padded, 'base64'));
    const raw = atob(padded);
    return Uint8Array.from(raw, c => c.charCodeAt(0));
  }
  function b64urlEncode(bytes) {
    let s;
    if (typeof Buffer !== 'undefined') s = Buffer.from(bytes).toString('base64');
    else {
      let raw = '';
      bytes.forEach(b => raw += String.fromCharCode(b));
      s = btoa(raw);
    }
    return s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }
  function validateId(value, name) {
    if (!value) throw new Error(name + ' is required');
    const n = utf8Encode(value).length;
    if (n > MAX_ID_BYTES) throw new Error(name + ' exceeds ' + MAX_ID_BYTES + ' UTF-8 bytes');
  }

  function decodeStartPayload(text) {
    let token = text;
    if (/^https?:\/\//.test(text)) {
      const u = new URL(text);
      const all = u.searchParams.getAll('start');
      if (all.length !== 1) throw new Error('K5START1 URL requires exactly one start parameter');
      token = all[0];
    }
    if (!token.startsWith(START_PREFIX)) throw new Error('invalid K5START1 prefix');
    let body;
    try {
      body = JSON.parse(utf8Decode(b64urlDecode(token.slice(START_PREFIX.length))));
    } catch (e) {
      throw new Error('invalid K5START1 payload');
    }
    if (body.v !== 1) throw new Error('unsupported K5START1 version');
    validateId(body.e || '', 'event_id');
    validateId(body.c || '', 'child_id');
    return {event_id: body.e, child_id: body.c, metadata: body.m || {}};
  }

  function schemaDefs(questions) {
    return questions.map(q => {
      if (q.type === 'check') return {...q, bits: 2, _options: []};
      if (q.type === 'select') {
        const opts = q.options.filter(v => v !== '');
        return {...q, bits: Math.ceil(Math.log2(1 + opts.length)), _options: opts};
      }
      if (q.type === 'multi') return {...q, bits: q.options.length, _options: q.options.slice()};
      throw new Error('unsupported question type: ' + q.type);
    });
  }

  function packAnswers(answers, questions) {
    const bits = [];
    for (const q of schemaDefs(questions)) {
      const value = answers[q.no] == null ? null : answers[q.no];
      if (q.type === 'check') {
        let code = 0;
        if (value === 'left') code = 1;
        else if (value === 'right') code = 2;
        else if (value !== null) throw new Error('Q' + q.no + ': invalid check value');
        bits.push((code >> 1) & 1, code & 1);
      } else if (q.type === 'select') {
        let code = 0;
        if (value !== null) {
          const idx = q._options.indexOf(value);
          if (idx < 0) throw new Error('Q' + q.no + ': invalid select value');
          code = idx + 1;
        }
        for (let shift = q.bits - 1; shift >= 0; shift--) bits.push((code >> shift) & 1);
      } else {
        const selected = value == null ? [] : Array.from(value);
        if (q.no === '44' && selected.includes('いずれも該当しない') && selected.length > 1) {
          throw new Error("Q44: 'いずれも該当しない' cannot coexist with other choices");
        }
        const unknown = selected.filter(v => !q._options.includes(v));
        if (unknown.length) throw new Error('Q' + q.no + ': invalid multi value');
        q._options.forEach(opt => bits.push(selected.includes(opt) ? 1 : 0));
      }
    }
    if (bits.length !== 96) throw new Error('schema bit length mismatch: ' + bits.length);
    const out = new Uint8Array(12);
    for (let i = 0; i < 96; i++) out[Math.floor(i / 8)] |= bits[i] << (7 - (i % 8));
    return out;
  }

  function unpackAnswers(payload, questions) {
    if (!(payload instanceof Uint8Array)) payload = Uint8Array.from(payload);
    if (payload.length !== 12) throw new Error('invalid answer payload length');
    const bits = [];
    for (const b of payload) for (let shift = 7; shift >= 0; shift--) bits.push((b >> shift) & 1);
    let pos = 0;
    const out = {};
    for (const q of schemaDefs(questions)) {
      const chunk = bits.slice(pos, pos + q.bits); pos += q.bits;
      if (q.type === 'check') {
        const code = (chunk[0] << 1) | chunk[1];
        if (code === 0) out[q.no] = null;
        else if (code === 1) out[q.no] = 'left';
        else if (code === 2) out[q.no] = 'right';
        else throw new Error('Q' + q.no + ': reserved check code');
      } else if (q.type === 'select') {
        let code = 0; chunk.forEach(bit => code = (code << 1) | bit);
        if (code === 0) out[q.no] = null;
        else if (code <= q._options.length) out[q.no] = q._options[code - 1];
        else throw new Error('Q' + q.no + ': reserved select code');
      } else {
        const selected = q._options.filter((_, i) => chunk[i]);
        if (q.no === '44' && selected.includes('いずれも該当しない') && selected.length > 1) throw new Error('Q44: invalid mutually exclusive selection');
        out[q.no] = selected.length ? selected : null;
      }
    }
    return out;
  }

  function crc32(bytes) {
    let crc = 0xFFFFFFFF;
    for (const b of bytes) {
      crc ^= b;
      for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xEDB88320 : 0);
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function writeU32BE(arr, offset, value) {
    arr[offset] = (value >>> 24) & 255; arr[offset+1] = (value >>> 16) & 255;
    arr[offset+2] = (value >>> 8) & 255; arr[offset+3] = value & 255;
  }
  function readU32BE(arr, offset) {
    return (((arr[offset] << 24) >>> 0) + (arr[offset+1] << 16) + (arr[offset+2] << 8) + arr[offset+3]) >>> 0;
  }

  function normalizeNote(note) {
    const text = String(note || '').replace(/[\r\n]+/g, ' ').trim();
    const chars = Array.from(text);
    if (chars.length > MAX_NOTE_CHARS) throw new Error('note exceeds 40 characters');
    const bytes = utf8Encode(text);
    if (bytes.length > MAX_NOTE_BYTES) throw new Error('note exceeds 120 UTF-8 bytes');
    return text;
  }

  function encodeAnswerQr({event_id, child_id, completed_at, answers, questions, note=''}) {
    validateId(event_id, 'event_id'); validateId(child_id, 'child_id');
    const cleanNote = normalizeNote(note);
    const eb = utf8Encode(event_id), cb = utf8Encode(child_id), ab = packAnswers(answers, questions);
    const nb = utf8Encode(cleanNote);
    const isV2 = nb.length > 0;
    const body = new Uint8Array(1 + 1 + eb.length + 1 + cb.length + 4 + 12 + (isV2 ? 1 + nb.length : 0));
    let p = 0; body[p++] = isV2 ? 2 : 1; body[p++] = eb.length; body.set(eb, p); p += eb.length;
    body[p++] = cb.length; body.set(cb, p); p += cb.length;
    const minutes = Math.floor(Number(completed_at) / 60) >>> 0;
    writeU32BE(body, p, minutes); p += 4; body.set(ab, p); p += 12;
    if (isV2) { body[p++] = nb.length; body.set(nb, p); }
    const all = new Uint8Array(body.length + 4); all.set(body, 0); writeU32BE(all, body.length, crc32(body));
    return (isV2 ? ANSWER_PREFIX_V2 : ANSWER_PREFIX) + b64urlEncode(all);
  }

  function decodeAnswerQr(text, questions) {
    const isV2Prefix = text.startsWith(ANSWER_PREFIX_V2);
    const isV1Prefix = text.startsWith(ANSWER_PREFIX);
    if (!isV1Prefix && !isV2Prefix) throw new Error('invalid K5Q answer prefix');
    const prefix = isV2Prefix ? ANSWER_PREFIX_V2 : ANSWER_PREFIX;
    let all;
    try { all = b64urlDecode(text.slice(prefix.length)); } catch (_) { throw new Error('invalid K5Q base64 payload'); }
    if (all.length < 1 + 1 + 1 + 4 + 12 + 4) throw new Error('invalid K5Q payload length');
    const body = all.slice(0, -4), expected = readU32BE(all, all.length - 4), actual = crc32(body);
    if (expected !== actual) throw new Error('K5Q CRC mismatch');
    let p = 0; const version = body[p++];
    if ((isV1Prefix && version !== 1) || (isV2Prefix && version !== 2)) throw new Error('unsupported K5Q version');
    const elen = body[p++]; if (elen < 1 || elen > MAX_ID_BYTES || p + elen > body.length) throw new Error('invalid event_id length');
    const event_id = utf8Decode(body.slice(p, p + elen)); p += elen;
    const clen = body[p++]; if (clen < 1 || clen > MAX_ID_BYTES || p + clen > body.length) throw new Error('invalid child_id length');
    const child_id = utf8Decode(body.slice(p, p + clen)); p += clen;
    if (p + 4 + 12 > body.length) throw new Error('invalid K5Q payload layout');
    const completed_at_minutes = readU32BE(body, p); p += 4;
    const answers = unpackAnswers(body.slice(p, p + 12), questions); p += 12;
    let note = '';
    if (version === 1) {
      if (p !== body.length) throw new Error('invalid K5Q1 payload layout');
    } else {
      if (p >= body.length) throw new Error('invalid K5Q2 note length');
      const nlen = body[p++];
      if (nlen < 1 || nlen > MAX_NOTE_BYTES || p + nlen !== body.length) throw new Error('invalid K5Q2 note layout');
      note = normalizeNote(utf8Decode(body.slice(p, p + nlen)));
    }
    return {version, event_id, child_id, completed_at: completed_at_minutes * 60, completed_at_minutes, answers, note};
  }

  function isQuestionRequired(no, answers) {
    no = String(no);
    if (no === '2') return answers['1'] === 'right';
    if (no === '38') return answers['37'] !== '感じない' && answers['37'] != null;
    return true;
  }

  function validateCompletion(answers, questions) {
    const missing = [];
    for (const q of questions) {
      if (!isQuestionRequired(q.no, answers)) continue;
      const v = answers[q.no];
      if (q.type === 'multi') { if (!Array.isArray(v) || v.length === 0) missing.push(q.no); }
      else if (v == null || v === '') missing.push(q.no);
    }
    try { packAnswers(answers, questions); } catch (e) { return {ok:false, missing, error:e.message}; }
    return {ok: missing.length === 0, missing, error:null};
  }

  return {START_PREFIX, ANSWER_PREFIX, ANSWER_PREFIX_V2, MAX_NOTE_CHARS, MAX_NOTE_BYTES, decodeStartPayload, packAnswers, unpackAnswers, encodeAnswerQr, decodeAnswerQr, normalizeNote, crc32, isQuestionRequired, validateCompletion};
});
