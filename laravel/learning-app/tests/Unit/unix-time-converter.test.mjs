import assert from 'node:assert/strict';
import test from 'node:test';
import { dateTimeToUnix, unixToDateTimes } from '../../resources/js/unix-time-converter-engine.js';

test('空欄は変換結果なし', () => {
    assert.equal(unixToDateTimes(' ', 'seconds'), null);
    assert.equal(dateTimeToUnix(' ', 'jst'), null);
});

test('Unix時刻をUTCと日本時間の日時へ変換する', () => {
    assert.deepEqual(unixToDateTimes(' 0 ', 'seconds'), {
        utc: '1970-01-01 00:00:00', jst: '1970-01-01 09:00:00',
    });
    assert.deepEqual(unixToDateTimes('-1', 'milliseconds'), {
        utc: '1969-12-31 23:59:59.999', jst: '1970-01-01 08:59:59.999',
    });
    assert.deepEqual(unixToDateTimes('+1.01', 'seconds'), {
        utc: '1970-01-01 00:00:01.010', jst: '1970-01-01 09:00:01.010',
    });
    assert.deepEqual(unixToDateTimes('-0.001', 'seconds'), unixToDateTimes('-1', 'milliseconds'));
    assert.deepEqual(unixToDateTimes('1.000', 'seconds'), unixToDateTimes('1000', 'milliseconds'));
});

test('単位に応じて書式を検証する', () => {
    for (const invalid of ['1.1234', '1e3', '1,000', '.1', '１', '--1']) {
        assert.throws(() => unixToDateTimes(invalid, 'seconds'), /小数点以下3桁/);
    }
    for (const invalid of ['1.5', '1.000', 'abc']) {
        assert.throws(() => unixToDateTimes(invalid, 'milliseconds'), /ミリ秒の整数/);
    }
});

test('UTCと日本時間の日時から秒・ミリ秒を整数演算で求める', () => {
    assert.deepEqual(dateTimeToUnix('1970-01-01 09:00:00', 'jst'), { seconds: '0', milliseconds: '0' });
    assert.deepEqual(dateTimeToUnix('1970-01-01 08:59:59.999', 'jst'), { seconds: '-0.001', milliseconds: '-1' });
    assert.deepEqual(dateTimeToUnix('1969-12-31 23:59:59.000', 'utc'), { seconds: '-1', milliseconds: '-1000' });
    assert.deepEqual(dateTimeToUnix(' 2024-02-29 00:00:00.010 ', 'utc'), {
        seconds: '1709164800.01', milliseconds: '1709164800010',
    });
    assert.deepEqual(dateTimeToUnix('0099-12-31 23:59:59', 'utc'), {
        seconds: '-59011459201', milliseconds: '-59011459201000',
    });
});

test('日時の形式と暦を検証する', () => {
    for (const invalid of ['2024-02-29T00:00:00', '2024-02-29 00:00:00.01', '2024-02-29 00:00:00Z']) {
        assert.throws(() => dateTimeToUnix(invalid, 'utc'), /形式/);
    }
    for (const invalid of ['1900-02-29 00:00:00', '2026-02-29 00:00:00', '2026-04-31 00:00:00', '1970-01-01 24:00:00', '1970-01-01 23:60:00', '1970-01-01 23:59:60', '1970-13-01 00:00:00', '1970-01-00 00:00:00']) {
        assert.throws(() => dateTimeToUnix(invalid, 'jst'), /実在する日付/);
    }
    assert.deepEqual(dateTimeToUnix('2000-02-29 00:00:00', 'utc'), {
        seconds: '951782400', milliseconds: '951782400000',
    });
});

test('UTCと日本時間の両方が年0001〜9999に収まる境界を守る', () => {
    const first = '-62135596800000';
    const last = '253402268399999';
    assert.deepEqual(unixToDateTimes(first, 'milliseconds'), {
        utc: '0001-01-01 00:00:00', jst: '0001-01-01 09:00:00',
    });
    assert.deepEqual(unixToDateTimes(last, 'milliseconds'), {
        utc: '9999-12-31 14:59:59.999', jst: '9999-12-31 23:59:59.999',
    });
    assert.equal(dateTimeToUnix('0001-01-01 09:00:00', 'jst').milliseconds, first);
    assert.equal(dateTimeToUnix('9999-12-31 14:59:59.999', 'utc').milliseconds, last);
    for (const invalid of ['-62135596800001', '253402268400000', '9'.repeat(400)]) {
        assert.throws(() => unixToDateTimes(invalid, 'milliseconds'), /0001〜9999/);
    }
    assert.throws(() => dateTimeToUnix('0001-01-01 08:59:59.999', 'jst'), /0001〜9999/);
    assert.throws(() => dateTimeToUnix('9999-12-31 15:00:00', 'utc'), /0001〜9999/);
});
