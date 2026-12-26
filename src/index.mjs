import crypto from 'node:crypto';

export const DEFAULT_BASE_URL = 'https://paygate.cv';

export function crc16Ccitt(payload) {
  const input = String(payload ?? '');
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 0x8000) !== 0
        ? ((crc << 1) ^ 0x1021) & 0xffff
        : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function formatTlv(tag, value) {
  const val = String(value);
  return `${tag}${String(val.length).padStart(2, '0')}${val}`;
}

function parseSubTlv(raw) {
  const sub = {};
  let off = 0;
  while (off + 4 <= raw.length) {
    const t = raw.slice(off, off + 2);
    const lStr = raw.slice(off + 2, off + 4);
    if (!/^\d{2}$/.test(t) || !/^\d{2}$/.test(lStr)) {
      break;
    }
    const len = Number.parseInt(lStr, 10);
    if (off + 4 + len > raw.length) {
      break;
    }
    sub[t] = raw.slice(off + 4, off + 4 + len);
    off += 4 + len;
  }
  return sub;
}

export function detectAcquirerFromDomain(gui) {
  const g = String(gui ?? '').trim().toUpperCase();
  if (!g) return 'QRIS Nasional';
  if (g.includes('GOPAY') || g.includes('GOJEK') || g.includes('GO-PAY')) return 'GoPay Merchant';
  if (g.includes('BRI')) return 'BRI QRIS';
  if (g.includes('BCA')) return 'BCA Merchant';
  if (g.includes('MANDIRI')) return 'Mandiri QRIS';
  if (g.includes('BNI')) return 'BNI QRIS';
  if (g.includes('DANA')) return 'DANA Bisnis';
  if (g.includes('SHOPEE') || g.includes('AIRPAY')) return 'ShopeePay';
  if (g.includes('OVO')) return 'OVO Merchant';
  if (g.includes('NOBU') || g.includes('ORDERKUOTA')) return 'Nobu / OrderKuota';
  if (g.includes('BSI') || g.includes('SYARIAH')) return 'BSI QRIS';
  if (g.includes('SEABANK')) return 'SeaBank';
  return 'QRIS Nasional';
}

export function parseQrisTlv(raw) {
  const clean = String(raw ?? '').replace(/[\r\n\t]+/g, '').trim();
  if (clean.length < 20 || !clean.startsWith('000201')) {
    return null;
  }
  const tags = {};
  const order = [];
  let offset = 0;
  while (offset + 4 <= clean.length) {
    const tag = clean.slice(offset, offset + 2);
    const lenStr = clean.slice(offset + 2, offset + 4);
    if (!/^\d{2}$/.test(tag) || !/^\d{2}$/.test(lenStr)) {
      return null;
    }
    const len = Number.parseInt(lenStr, 10);
    const valStart = offset + 4;
    if (valStart + len > clean.length) {
      return null;
    }
    tags[tag] = clean.slice(valStart, valStart + len);
    order.push(tag);
    offset = valStart + len;
  }
  if (offset !== clean.length || !tags['58'] || !tags['63']) {
    return null;
  }
  const crcPos = clean.lastIndexOf('6304');
  if (crcPos === -1 || crcPos + 8 !== clean.length) {
    return null;
  }
  const expected = crc16Ccitt(clean.slice(0, crcPos + 4));
  const actual = clean.slice(crcPos + 4, crcPos + 8).toUpperCase();
  if (expected !== actual) {
    return null;
  }
  let nmid = '';
  if (tags['51']) {
    const sub51 = parseSubTlv(tags['51']);
    nmid = String(sub51['02'] ?? '').trim();
  }
  let acquirer = 'QRIS Nasional';
  for (let t = 26; t <= 45; t++) {
    const tk = String(t).padStart(2, '0');
    if (tags[tk]) {
      const subM = parseSubTlv(tags[tk]);
      if (subM['00']) {
        acquirer = detectAcquirerFromDomain(subM['00']);
        break;
      }
    }
  }
  return {
    raw: clean,
    tags,
    order,
    merchantName: String(tags['59'] ?? 'Merchant QRIS').trim(),
    merchantCity: String(tags['60'] ?? '').trim(),
    nmid,
    acquirer,
    pointOfInitiation: String(tags['01'] ?? '11'),
  };
}

export function generateDynamicQris(staticRaw, amount) {
  const parsed = parseQrisTlv(staticRaw);
  if (!parsed) {
    return null;
  }
  const numAmount = Math.trunc(Number(amount));
  if (!Number.isFinite(numAmount)) {
    return null;
  }
  const tags = { ...parsed.tags };
  tags['01'] = '12';
  tags['53'] = '360';
  tags['54'] = String(Math.max(1, numAmount));
  tags['58'] = 'ID';
  delete tags['63'];

  const keys = Object.keys(tags).sort();
  let body = '';
  for (const tag of keys) {
    body += formatTlv(tag, tags[tag]);
  }
  const withoutCrc = `${body}6304`;
  return `${withoutCrc}${crc16Ccitt(withoutCrc)}`;
}

export function buildSampleStaticQris(merchantName = 'PAYGATE OFFICIAL', city = 'LAMONGAN') {
  const cleanName = (String(merchantName).replace(/[^A-Za-z0-9 ]/g, '').trim() || 'PAYGATE')
    .slice(0, 25)
    .toUpperCase();
  const cleanCity = (String(city).replace(/[^A-Za-z0-9 ]/g, '').trim() || 'LAMONGAN')
    .slice(0, 15)
    .toUpperCase();

  const sub26 = formatTlv('00', 'ID.CO.GOPAY.WWW')
    + formatTlv('01', '936008980268421000')
    + formatTlv('02', 'ID1025368421009')
    + formatTlv('03', 'UMI');
  const sub51 = formatTlv('00', 'ID.CO.QRIS.WWW')
    + formatTlv('02', 'ID1025368421009')
    + formatTlv('03', 'UMI');

  const tags = {
    '00': '01',
    '01': '11',
    '26': sub26,
    '51': sub51,
    '52': '5812',
    '53': '360',
    '58': 'ID',
    '59': cleanName,
    '60': cleanCity,
    '61': '62261',
    '62': formatTlv('07', 'KPG01'),
  };
  const keys = Object.keys(tags).sort();
  let body = '';
  for (const tag of keys) {
    body += formatTlv(tag, tags[tag]);
  }
  const withoutCrc = `${body}6304`;
  return `${withoutCrc}${crc16Ccitt(withoutCrc)}`;
}

export function signWebhookPayload(rawBody, webhookSecret) {
  const secret = String(webhookSecret ?? '');
  if (!secret) {
    throw new Error('webhookSecret is required to sign payload');
  }
  const digest = crypto
    .createHmac('sha256', secret)
    .update(Buffer.isBuffer(rawBody) ? rawBody : String(rawBody ?? ''))
    .digest('hex');
  return `sha256=${digest}`;
}

export function verifyWebhookSignature(rawBody, signatureHeader, webhookSecret) {
  const secret = String(webhookSecret ?? '');
  const sentRaw = String(signatureHeader ?? '').trim();
  if (!secret || !sentRaw) {
    return false;
  }
  const normalized = sentRaw.toLowerCase().startsWith('sha256=')
    ? sentRaw.slice(7).trim().toLowerCase()
    : sentRaw.toLowerCase();
  const expected = crypto
    .createHmac('sha256', secret)
    .update(Buffer.isBuffer(rawBody) ? rawBody : String(rawBody ?? ''))
    .digest('hex')
    .toLowerCase();
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(normalized, 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

export class PayGateError extends Error {
  constructor(message, { status = 0, errorCode = '', response = null } = {}) {
    super(message);
    this.name = 'PayGateError';
    this.status = status;
    this.errorCode = errorCode;
    this.response = response;
  }
}

export class PayGateClient {
  constructor({ apiKey, baseUrl = DEFAULT_BASE_URL, fetchImpl = globalThis.fetch, timeoutMs = 15000 } = {}) {
    if (!apiKey || !String(apiKey).trim()) {
      throw new Error('apiKey is required');
    }
    if (typeof fetchImpl !== 'function') {
      throw new Error('fetch implementation is required (Node >=18 or pass fetchImpl)');
    }
    this.apiKey = String(apiKey).trim();
    this.baseUrl = String(baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.fetchImpl = fetchImpl;
    this.timeoutMs = Number(timeoutMs) > 0 ? Number(timeoutMs) : 15000;
  }

  static async connectAccount({
    email,
    password,
    environment,
    webhook_url,
    baseUrl = DEFAULT_BASE_URL,
    fetchImpl = globalThis.fetch,
    timeoutMs = 15000,
  } = {}) {
    const cleanBase = String(baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
    const body = { email, password };
    if (environment) body.environment = environment;
    if (webhook_url) body.webhook_url = webhook_url;
    return requestJson({
      url: `${cleanBase}/api/v1/auth/connect`,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      fetchImpl,
      timeoutMs,
    });
  }

  async _request(method, path, { query = null, body = null, idempotencyKey = '' } = {}) {
    let url = `${this.baseUrl}${path}`;
    if (query) {
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== null && String(v) !== '') {
          qs.set(k, String(v));
        }
      }
      const encoded = qs.toString();
      if (encoded) url += `?${encoded}`;
    }
    const headers = {
      Authorization: `Bearer ${this.apiKey}`,
      Accept: 'application/json',
    };
    if (idempotencyKey && String(idempotencyKey).trim()) {
      headers['Idempotency-Key'] = String(idempotencyKey).trim();
    }
    let rawBody;
    if (body !== null && body !== undefined) {
      headers['Content-Type'] = 'application/json';
      rawBody = JSON.stringify(body);
    }
    return requestJson({
      url,
      method,
      headers,
      body: rawBody,
      fetchImpl: this.fetchImpl,
      timeoutMs: this.timeoutMs,
    });
  }

  getMerchant() {
    return this._request('GET', '/api/v1/merchant');
  }

  getChannels() {
    return this._request('GET', '/api/v1/channels');
  }

  calculateFee({ channel_code = 'QRIS_DYNAMIC', amount, fee_bearer } = {}) {
    const body = { channel_code, amount };
    if (fee_bearer) body.fee_bearer = fee_bearer;
    return this._request('POST', '/api/v1/fees/calculate', { body });
  }

  getBalance() {
    return this._request('GET', '/api/v1/balance');
  }

  listTransactions({ status, limit } = {}) {
    return this._request('GET', '/api/v1/transactions', { query: { status, limit } });
  }

  createTransaction(payload, { idempotencyKey = '' } = {}) {
    return this._request('POST', '/api/v1/transactions', { body: payload, idempotencyKey });
  }

  getTransaction(trxOrRefId) {
    return this._request('GET', `/api/v1/transactions/${encodeURIComponent(String(trxOrRefId))}`);
  }

  cancelTransaction(trxId) {
    return this._request('POST', `/api/v1/transactions/${encodeURIComponent(String(trxId))}/cancel`);
  }

  refundTransaction(trxId, { amount, reason } = {}) {
    const body = {};
    if (amount !== undefined && amount !== null) body.amount = amount;
    if (reason !== undefined && reason !== null) body.reason = reason;
    return this._request('POST', `/api/v1/transactions/${encodeURIComponent(String(trxId))}/refund`, { body });
  }

  listPayouts() {
    return this._request('GET', '/api/v1/payouts');
  }

  requestPayout(payload) {
    return this._request('POST', '/api/v1/payouts', { body: payload });
  }
}

async function requestJson({ url, method, headers, body, fetchImpl, timeoutMs }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { method, headers, body, signal: controller.signal });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      json = { raw: text };
    }
    if (!res.ok || json?.success === false) {
      throw new PayGateError(
        json?.error || `PayGate API error (HTTP ${res.status})`,
        {
          status: res.status,
          errorCode: String(json?.error_code ?? ''),
          response: json,
        }
      );
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}
