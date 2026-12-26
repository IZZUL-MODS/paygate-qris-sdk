<?php
declare(strict_types=1);

namespace PayGate\QrisSdk;

final class Qris
{
    public static function crc16Ccitt(string $payload): string
    {
        $crc = 0xFFFF;
        $len = strlen($payload);
        for ($i = 0; $i < $len; $i++) {
            $crc ^= ord($payload[$i]) << 8;
            for ($bit = 0; $bit < 8; $bit++) {
                $crc = (($crc & 0x8000) !== 0)
                    ? ((($crc << 1) ^ 0x1021) & 0xFFFF)
                    : (($crc << 1) & 0xFFFF);
            }
        }
        return strtoupper(str_pad(dechex($crc), 4, '0', STR_PAD_LEFT));
    }

    private static function formatTlv(string $tag, string $value): string
    {
        return $tag . str_pad((string)strlen($value), 2, '0', STR_PAD_LEFT) . $value;
    }

    private static function parseSubTlv(string $raw): array
    {
        $sub = [];
        $off = 0;
        $total = strlen($raw);
        while ($off + 4 <= $total) {
            $t = substr($raw, $off, 2);
            $lStr = substr($raw, $off + 2, 2);
            if (!ctype_digit($t) || !ctype_digit($lStr)) {
                break;
            }
            $l = (int)$lStr;
            if ($off + 4 + $l > $total) {
                break;
            }
            $sub[$t] = substr($raw, $off + 4, $l);
            $off += 4 + $l;
        }
        return $sub;
    }

    public static function detectAcquirerFromDomain(string $gui): string
    {
        $g = strtoupper(trim($gui));
        if ($g === '') return 'QRIS Nasional';
        if (str_contains($g, 'GOPAY') || str_contains($g, 'GOJEK') || str_contains($g, 'GO-PAY')) return 'GoPay Merchant';
        if (str_contains($g, 'BRI')) return 'BRI QRIS';
        if (str_contains($g, 'BCA')) return 'BCA Merchant';
        if (str_contains($g, 'MANDIRI')) return 'Mandiri QRIS';
        if (str_contains($g, 'BNI')) return 'BNI QRIS';
        if (str_contains($g, 'DANA')) return 'DANA Bisnis';
        if (str_contains($g, 'SHOPEE') || str_contains($g, 'AIRPAY')) return 'ShopeePay';
        if (str_contains($g, 'OVO')) return 'OVO Merchant';
        if (str_contains($g, 'NOBU') || str_contains($g, 'ORDERKUOTA')) return 'Nobu / OrderKuota';
        if (str_contains($g, 'BSI') || str_contains($g, 'SYARIAH')) return 'BSI QRIS';
        if (str_contains($g, 'SEABANK')) return 'SeaBank';
        return 'QRIS Nasional';
    }

    public static function parseTlv(string $raw): ?array
    {
        $clean = trim(preg_replace('/[\r\n\t]+/', '', $raw) ?? '');
        if (strlen($clean) < 20 || !str_starts_with($clean, '000201')) {
            return null;
        }
        $tags = [];
        $order = [];
        $offset = 0;
        $lenTotal = strlen($clean);
        while ($offset + 4 <= $lenTotal) {
            $tag = substr($clean, $offset, 2);
            $lenStr = substr($clean, $offset + 2, 2);
            if (!ctype_digit($tag) || !ctype_digit($lenStr)) {
                return null;
            }
            $len = (int)$lenStr;
            $valStart = $offset + 4;
            if ($valStart + $len > $lenTotal) {
                return null;
            }
            $tags[$tag] = substr($clean, $valStart, $len);
            $order[] = $tag;
            $offset = $valStart + $len;
        }
        if ($offset !== $lenTotal || !isset($tags['58'], $tags['63'])) {
            return null;
        }
        $crcPos = strrpos($clean, '6304');
        if ($crcPos === false || $crcPos + 8 !== $lenTotal) {
            return null;
        }
        $expected = self::crc16Ccitt(substr($clean, 0, $crcPos + 4));
        $actual = strtoupper(substr($clean, $crcPos + 4, 4));
        if ($expected !== $actual) {
            return null;
        }
        $nmid = '';
        if (!empty($tags['51'])) {
            $sub51 = self::parseSubTlv((string)$tags['51']);
            $nmid = trim((string)($sub51['02'] ?? ''));
        }
        $acquirer = 'QRIS Nasional';
        for ($t = 26; $t <= 45; $t++) {
            $tk = str_pad((string)$t, 2, '0', STR_PAD_LEFT);
            if (!empty($tags[$tk])) {
                $subM = self::parseSubTlv((string)$tags[$tk]);
                if (!empty($subM['00'])) {
                    $acquirer = self::detectAcquirerFromDomain((string)$subM['00']);
                    break;
                }
            }
        }
        return [
            'raw' => $clean,
            'tags' => $tags,
            'order' => $order,
            'merchant_name' => trim((string)($tags['59'] ?? 'Merchant QRIS')),
            'merchant_city' => trim((string)($tags['60'] ?? '')),
            'nmid' => $nmid,
            'acquirer' => $acquirer,
            'point_of_initiation' => (string)($tags['01'] ?? '11'),
        ];
    }

    public static function generateDynamic(string $staticRaw, int $amount): ?string
    {
        $parsed = self::parseTlv($staticRaw);
        if ($parsed === null) {
            return null;
        }
        $tags = $parsed['tags'];
        $tags['01'] = '12';
        $tags['53'] = '360';
        $tags['54'] = (string)max(1, $amount);
        $tags['58'] = 'ID';
        unset($tags['63']);

        ksort($tags, SORT_STRING);
        $body = '';
        foreach ($tags as $tag => $val) {
            $body .= self::formatTlv((string)$tag, (string)$val);
        }
        $withoutCrc = $body . '6304';
        return $withoutCrc . self::crc16Ccitt($withoutCrc);
    }

    public static function buildSampleStatic(string $merchantName = 'PAYGATE OFFICIAL', string $city = 'LAMONGAN'): string
    {
        $sub26 = self::formatTlv('00', 'ID.CO.GOPAY.WWW')
            . self::formatTlv('01', '936008980268421000')
            . self::formatTlv('02', 'ID1025368421009')
            . self::formatTlv('03', 'UMI');
        $sub51 = self::formatTlv('00', 'ID.CO.QRIS.WWW')
            . self::formatTlv('02', 'ID1025368421009')
            . self::formatTlv('03', 'UMI');
        $tags = [
            '00' => '01',
            '01' => '11',
            '26' => $sub26,
            '51' => $sub51,
            '52' => '5812',
            '53' => '360',
            '58' => 'ID',
            '59' => strtoupper(substr(preg_replace('/[^A-Za-z0-9 ]/', '', $merchantName) ?: 'PAYGATE', 0, 25)),
            '60' => strtoupper(substr(preg_replace('/[^A-Za-z0-9 ]/', '', $city) ?: 'LAMONGAN', 0, 15)),
            '61' => '62261',
            '62' => self::formatTlv('07', 'KPG01'),
        ];
        ksort($tags, SORT_STRING);
        $body = '';
        foreach ($tags as $t => $v) {
            $body .= self::formatTlv((string)$t, (string)$v);
        }
        $noCrc = $body . '6304';
        return $noCrc . self::crc16Ccitt($noCrc);
    }
}
