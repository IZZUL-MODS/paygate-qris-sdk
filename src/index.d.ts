export const DEFAULT_BASE_URL: string;

export interface ParsedQris {
  raw: string;
  tags: Record<string, string>;
  order: string[];
  merchantName: string;
  merchantCity: string;
  nmid: string;
  acquirer: string;
  pointOfInitiation: string;
}

export function crc16Ccitt(payload: string): string;
export function detectAcquirerFromDomain(gui: string): string;
export function parseQrisTlv(raw: string): ParsedQris | null;
export function generateDynamicQris(staticRaw: string, amount: number): string | null;
export function buildSampleStaticQris(merchantName?: string, city?: string): string;
export function signWebhookPayload(rawBody: string | Buffer, webhookSecret: string): string;
export function verifyWebhookSignature(
  rawBody: string | Buffer,
  signatureHeader: string,
  webhookSecret: string
): boolean;

export class PayGateError extends Error {
  status: number;
  errorCode: string;
  response: unknown;
  constructor(message: string, opts?: { status?: number; errorCode?: string; response?: unknown });
}

export interface PayGateClientOptions {
  apiKey: string;
  baseUrl?: string;
  fetchImpl?: typeof globalThis.fetch;
  timeoutMs?: number;
}

export interface ApiResponse<T = any> {
  success: boolean;
  environment?: 'sandbox' | 'live';
  count?: number;
  data: T;
}

export interface CreateTransactionInput {
  amount: number;
  channel_code?: string;
  reference_id?: string;
  customer_name?: string;
  customer_email?: string;
  customer_phone?: string;
  fee_bearer?: 'customer' | 'merchant';
  expiry_minutes?: number;
  redirect_url?: string;
  items?: Array<{ name: string; qty: number; price: number }>;
  [key: string]: unknown;
}

export class PayGateClient {
  constructor(options: PayGateClientOptions);
  static connectAccount(options: {
    email: string;
    password: string;
    environment?: 'sandbox' | 'live';
    webhook_url?: string;
    baseUrl?: string;
    fetchImpl?: typeof globalThis.fetch;
    timeoutMs?: number;
  }): Promise<ApiResponse>;
  getMerchant(): Promise<ApiResponse>;
  getChannels(): Promise<ApiResponse>;
  calculateFee(input: {
    channel_code?: string;
    amount: number;
    fee_bearer?: 'customer' | 'merchant';
  }): Promise<ApiResponse>;
  getBalance(): Promise<ApiResponse>;
  listTransactions(input?: { status?: string; limit?: number }): Promise<ApiResponse>;
  createTransaction(
    payload: CreateTransactionInput,
    options?: { idempotencyKey?: string }
  ): Promise<ApiResponse>;
  getTransaction(trxOrRefId: string): Promise<ApiResponse>;
  cancelTransaction(trxId: string): Promise<ApiResponse>;
  refundTransaction(
    trxId: string,
    input?: { amount?: number; reason?: string }
  ): Promise<ApiResponse>;
  listPayouts(): Promise<ApiResponse>;
  requestPayout(payload: Record<string, unknown>): Promise<ApiResponse>;
}
