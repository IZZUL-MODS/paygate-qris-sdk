# PayGate QRIS SDK (`paygate-qris-sdk`)

Official zero-dependency **Node.js** and **PHP** SDK for **[PayGate](https://paygate.cv/)**: Dynamic EMVCo QRIS conversion (Tag-54 + CRC16-CCITT), REST API v1 Multi-Merchant client, and constant-time HMAC-SHA256 webhook verification.

Built by the **[KiosPage](https://kiospage.com/)** team for Indonesian merchants, SaaS platforms, and RT/RW Net billing operators.

## Official Links

- **PayGate Website**: [https://paygate.cv/](https://paygate.cv/)
- **API Documentation**: [https://paygate.cv/docs](https://paygate.cv/docs)
- **QRIS Dinamis EMVCo**: [https://paygate.cv/qris-dinamis](https://paygate.cv/qris-dinamis)
- **Jalur Mutasi 24/7**: [https://paygate.cv/jalur-mutasi](https://paygate.cv/jalur-mutasi)
- **Multi-Merchant QRIS**: [https://paygate.cv/multi-merchant](https://paygate.cv/multi-merchant)
- **KiosPage Ecosystem**: [https://kiospage.com/](https://kiospage.com/)
- **Billing WiFi Demo**: [https://kiospage.com/demo-billing](https://kiospage.com/demo-billing)

## Installation

### Node.js (>= 18)

```bash
npm install paygate-qris-sdk
```

### PHP / Composer (>= 8.1)

```bash
composer require izzul-mods/paygate-qris-sdk
```

## Quickstart: Node.js

### 1. Create a Dynamic QRIS Invoice

```javascript
import { PayGateClient } from 'paygate-qris-sdk';

const client = new PayGateClient({
  apiKey: process.env.PAYGATE_API_KEY, // kpg_live_... or kpg_test_...
});

const invoice = await client.createTransaction(
  {
    reference_id: 'INV-2026-001',
    amount: 50000,
    channel_code: 'QRIS_DYNAMIC',
    customer_name: 'Budi Santoso',
    customer_email: 'budi@contoh.id',
    items: [{ name: 'Paket Langganan', qty: 1, price: 50000 }],
  },
  { idempotencyKey: 'inv-2026-001' }
);

console.log(invoice.data.trx_id, invoice.data.qris_string, invoice.data.checkout_url);
```

### 2. Offline Static to Dynamic EMVCo QRIS Conversion

```javascript
import { parseQrisTlv, generateDynamicQris, buildSampleStaticQris } from 'paygate-qris-sdk';

const staticQris = buildSampleStaticQris('TOKO CONTOH', 'LAMONGAN');
const dynamicQris = generateDynamicQris(staticQris, 25000);
const parsed = parseQrisTlv(dynamicQris);

console.log({
  pointOfInitiation: parsed.pointOfInitiation, // '12'
  amount: parsed.tags['54'], // '25000'
  acquirer: parsed.acquirer, // 'GoPay Merchant'
});
```

### 3. Verify Webhook HMAC-SHA256 Signature

```javascript
import { verifyWebhookSignature } from 'paygate-qris-sdk';

const rawBody = req.body; // raw Buffer or UTF-8 string
const signature = req.header('X-PayGate-Signature') || req.header('X-KPG-Signature') || '';

if (!verifyWebhookSignature(rawBody, signature, process.env.PAYGATE_WEBHOOK_SECRET)) {
  return res.status(401).send('Invalid signature');
}

const event = JSON.parse(rawBody.toString());
if (event.event === 'payment.paid') {
  console.log('Paid:', event.data.trx_id, event.data.reference_id);
}
res.json({ ok: true });
```

## Quickstart: PHP 8.1+

```php
<?php
require __DIR__ . '/vendor/autoload.php';

use PayGate\QrisSdk\PayGateClient;
use PayGate\QrisSdk\Qris;
use PayGate\QrisSdk\Webhook;

// 1. Create a Dynamic QRIS Invoice
$client = new PayGateClient(getenv('PAYGATE_API_KEY') ?: 'kpg_test_...');
$invoice = $client->createTransaction([
    'reference_id' => 'INV-2026-001',
    'amount' => 50000,
    'channel_code' => 'QRIS_DYNAMIC',
    'customer_name' => 'Budi Santoso',
], 'inv-2026-001');

// 2. Offline EMVCo Tag-54 dynamic QRIS conversion
$staticQris = Qris::buildSampleStatic('TOKO CONTOH', 'LAMONGAN');
$dynamicQris = Qris::generateDynamic($staticQris, 25000);

// 3. Verify incoming webhook signature
$rawBody = file_get_contents('php://input') ?: '';
$sig = Webhook::signatureFromHeaders($_SERVER);
if (!Webhook::verify($rawBody, $sig, getenv('PAYGATE_WEBHOOK_SECRET') ?: '')) {
    http_response_code(401);
    exit('Invalid signature');
}
```

## Supported API Methods

| Method (Node.js / PHP) | Endpoint |
| --- | --- |
| `connectAccount` | `POST /api/v1/auth/connect` |
| `getMerchant` | `GET /api/v1/merchant` |
| `getChannels` | `GET /api/v1/channels` |
| `calculateFee` | `POST /api/v1/fees/calculate` |
| `getBalance` | `GET /api/v1/balance` |
| `listTransactions` | `GET /api/v1/transactions` |
| `createTransaction` | `POST /api/v1/transactions` |
| `getTransaction` | `GET /api/v1/transactions/{id}` |
| `cancelTransaction` | `POST /api/v1/transactions/{id}/cancel` |
| `refundTransaction` | `POST /api/v1/transactions/{id}/refund` |
| `listPayouts` | `GET /api/v1/payouts` |
| `requestPayout` | `POST /api/v1/payouts` |

## Testing

```bash
node --test tests/sdk.test.mjs
php tests/run.php
```

## License

MIT License. Copyright (c) 2026 Muhammad Izzul Muttaqin - KiosPage & PayGate.

## Documentation Pages

- [Panduan Teknis QRIS Dinamis EMVCo Tag-54 & CRC16-CCITT](https://izzul-mods.github.io/paygate-qris-sdk/qris-dinamis-emvco.html)
- [Verifikasi Webhook HMAC-SHA256 & 6 Jalur Mutasi 24/7](https://izzul-mods.github.io/paygate-qris-sdk/webhook-hmac-sha256.html)




## Ecosystem Cross-Links

- PayGate Docs (Cloudflare Pages): [https://paygate-3qg.pages.dev/](https://paygate-3qg.pages.dev/)
- KiosPage Official Website: [https://kiospage.com/](https://kiospage.com/)
- KiosPage Hub (Cloudflare Pages): [https://kiospage.pages.dev/](https://kiospage.pages.dev/)
- KiosPage GitHub Organization: [https://github.com/kiospage](https://github.com/kiospage)
- GitHub Topic #kiospage: [https://github.com/topics/kiospage](https://github.com/topics/kiospage)
