# PayGate QRIS SDK & API Examples

Official REST API v1, Dynamic EMVCo QRIS & HMAC-SHA256 Webhook examples for **[PayGate](https://paygate.cv/)** — Indonesia Multi-Merchant QRIS Payment Gateway.

## Official Links

- **Website**: [https://paygate.cv/](https://paygate.cv/)
- **API Documentation**: [https://paygate.cv/docs](https://paygate.cv/docs)
- **Multi-Merchant QRIS**: [https://paygate.cv/multi-merchant](https://paygate.cv/multi-merchant)
- **About PayGate**: [https://paygate.cv/tentang](https://paygate.cv/tentang)

## Quickstart: Create Dynamic QRIS Transaction

Endpoint: `POST https://paygate.cv/api/v1/transactions`

### cURL

```bash
curl -X POST https://paygate.cv/api/v1/transactions \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "order_id": "INV-2026-001",
    "amount": 50000,
    "customer_name": "Budi Santoso"
  }'
```

### Node.js (Fetch)

```javascript
const response = await fetch('https://paygate.cv/api/v1/transactions', {
  method: 'POST',
  headers: {
    'Authorization': 'Bearer YOUR_API_KEY',
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    order_id: 'INV-2026-001',
    amount: 50000,
    customer_name: 'Budi Santoso',
  }),
});

const data = await response.json();
console.log(data);
```

### PHP (cURL)

```php
<?php
$ch = curl_init('https://paygate.cv/api/v1/transactions');
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_POST => true,
    CURLOPT_HTTPHEADER => [
        'Authorization: Bearer YOUR_API_KEY',
        'Content-Type: application/json',
    ],
    CURLOPT_POSTFIELDS => json_encode([
        'order_id' => 'INV-2026-001',
        'amount' => 50000,
        'customer_name' => 'Budi Santoso',
    ]),
]);
$response = curl_exec($ch);
curl_close($ch);

$data = json_decode($response, true);
print_r($data);
```

## Webhook Verification (HMAC-SHA256)

Verify incoming PayGate webhook notifications using your webhook secret and the `HMAC-SHA256` signature header as described in the [PayGate Documentation](https://paygate.cv/docs).

```javascript
import crypto from 'node:crypto';

export function verifyWebhookSignature(rawBody, signature, webhookSecret) {
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}
```
