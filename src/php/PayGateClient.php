<?php
declare(strict_types=1);

namespace PayGate\QrisSdk;

final class PayGateClient
{
    public const DEFAULT_BASE_URL = 'https://paygate.cv';

    private string $apiKey;
    private string $baseUrl;
    private int $timeoutSeconds;

    public function __construct(string $apiKey, string $baseUrl = self::DEFAULT_BASE_URL, int $timeoutSeconds = 15)
    {
        $cleanKey = trim($apiKey);
        if ($cleanKey === '') {
            throw new \InvalidArgumentException('apiKey is required.');
        }
        $this->apiKey = $cleanKey;
        $this->baseUrl = rtrim($baseUrl !== '' ? $baseUrl : self::DEFAULT_BASE_URL, '/');
        $this->timeoutSeconds = max(1, $timeoutSeconds);
    }

    public static function connectAccount(
        string $email,
        string $password,
        string $environment = '',
        string $webhookUrl = '',
        string $baseUrl = self::DEFAULT_BASE_URL,
        int $timeoutSeconds = 15
    ): array {
        $payload = ['email' => $email, 'password' => $password];
        if ($environment !== '') {
            $payload['environment'] = $environment;
        }
        if ($webhookUrl !== '') {
            $payload['webhook_url'] = $webhookUrl;
        }
        return self::sendJson(
            'POST',
            rtrim($baseUrl !== '' ? $baseUrl : self::DEFAULT_BASE_URL, '/') . '/api/v1/auth/connect',
            ['Content-Type: application/json', 'Accept: application/json'],
            $payload,
            $timeoutSeconds
        );
    }

    public function getMerchant(): array
    {
        return $this->request('GET', '/api/v1/merchant');
    }

    public function getChannels(): array
    {
        return $this->request('GET', '/api/v1/channels');
    }

    public function calculateFee(int $amount, string $channelCode = 'QRIS_DYNAMIC', string $feeBearer = ''): array
    {
        $body = ['channel_code' => $channelCode, 'amount' => $amount];
        if ($feeBearer !== '') {
            $body['fee_bearer'] = $feeBearer;
        }
        return $this->request('POST', '/api/v1/fees/calculate', $body);
    }

    public function getBalance(): array
    {
        return $this->request('GET', '/api/v1/balance');
    }

    public function listTransactions(string $status = '', int $limit = 0): array
    {
        $query = [];
        if ($status !== '') {
            $query['status'] = $status;
        }
        if ($limit > 0) {
            $query['limit'] = $limit;
        }
        $path = '/api/v1/transactions' . ($query !== [] ? '?' . http_build_query($query) : '');
        return $this->request('GET', $path);
    }

    public function createTransaction(array $payload, string $idempotencyKey = ''): array
    {
        return $this->request('POST', '/api/v1/transactions', $payload, $idempotencyKey);
    }

    public function getTransaction(string $trxOrRefId): array
    {
        return $this->request('GET', '/api/v1/transactions/' . rawurlencode($trxOrRefId));
    }

    public function cancelTransaction(string $trxId): array
    {
        return $this->request('POST', '/api/v1/transactions/' . rawurlencode($trxId) . '/cancel');
    }

    public function refundTransaction(string $trxId, ?int $amount = null, string $reason = ''): array
    {
        $body = [];
        if ($amount !== null) {
            $body['amount'] = $amount;
        }
        if ($reason !== '') {
            $body['reason'] = $reason;
        }
        return $this->request('POST', '/api/v1/transactions/' . rawurlencode($trxId) . '/refund', $body);
    }

    public function listPayouts(): array
    {
        return $this->request('GET', '/api/v1/payouts');
    }

    public function requestPayout(array $payload): array
    {
        return $this->request('POST', '/api/v1/payouts', $payload);
    }

    private function request(string $method, string $path, ?array $body = null, string $idempotencyKey = ''): array
    {
        $headers = [
            'Authorization: Bearer ' . $this->apiKey,
            'Accept: application/json',
        ];
        if (trim($idempotencyKey) !== '') {
            $headers[] = 'Idempotency-Key: ' . trim($idempotencyKey);
        }
        if ($body !== null) {
            $headers[] = 'Content-Type: application/json';
        }
        return self::sendJson($method, $this->baseUrl . $path, $headers, $body, $this->timeoutSeconds);
    }

    private static function sendJson(string $method, string $url, array $headers, ?array $body, int $timeoutSeconds): array
    {
        $ch = curl_init($url);
        if ($ch === false) {
            throw new \RuntimeException('Failed to initialize cURL.');
        }
        $opts = [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_TIMEOUT => $timeoutSeconds,
            CURLOPT_CONNECTTIMEOUT => min(10, $timeoutSeconds),
        ];
        if ($body !== null) {
            $encoded = json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            if ($encoded === false) {
                curl_close($ch);
                throw new \RuntimeException('Failed to encode request payload as JSON.');
            }
            $opts[CURLOPT_POSTFIELDS] = $encoded;
        }
        curl_setopt_array($ch, $opts);
        $raw = curl_exec($ch);
        $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);

        if ($raw === false) {
            throw new \RuntimeException('PayGate request failed: ' . $err);
        }
        $decoded = json_decode((string)$raw, true);
        if (!is_array($decoded)) {
            $decoded = ['raw' => (string)$raw];
        }
        if ($httpCode < 200 || $httpCode >= 300 || ($decoded['success'] ?? true) === false) {
            $msg = (string)($decoded['error'] ?? ('PayGate API error (HTTP ' . $httpCode . ')'));
            throw new \RuntimeException($msg, $httpCode);
        }
        return $decoded;
    }
}
