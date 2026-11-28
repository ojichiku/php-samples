/** @file Unix時刻とUTC・日本時間をミリ秒精度で相互変換する。 */

const millisecondsPerSecond = 1000;
const japanOffset = 9 * 60 * 60 * millisecondsPerSecond;
const firstInstant = Date.parse('0001-01-01T00:00:00.000Z');
const lastInstant = Date.parse('9999-12-31T23:59:59.999Z') - japanOffset;

/**
 * @param {number} milliseconds 1970-01-01 00:00:00 UTCからの経過ミリ秒。
 * @returns {void}
 * @throws {RangeError} UTCと日本時間のどちらかで年0001〜9999に収まらない場合。
 */
function validateInstant(milliseconds) {
    if (milliseconds < firstInstant || milliseconds > lastInstant) {
        throw new RangeError('UTCと日本時間の両方で年0001〜9999に収まる時刻を入力してください。');
    }
}

/**
 * @param {number} milliseconds Unix時刻に表示先の固定オフセットを加えたミリ秒。
 * @returns {string} YYYY-MM-DD HH:mm:ss形式の日時。ミリ秒が0以外の場合は.SSSを付ける。
 */
function formatDateTime(milliseconds) {
    return new Date(milliseconds).toISOString().replace('T', ' ').replace(/(?:\.000)?Z$/, '');
}

/**
 * @param {string} input 半角の符号付き整数、または秒の場合は小数点以下3桁までの数。
 * @param {'seconds'|'milliseconds'} unit 入力が表すUnix時刻の単位。
 * @returns {{utc: string, jst: string}|null} UTC・日本時間の日時。入力が空欄ならnull。
 * @throws {RangeError} 入力の書式または時刻が対応範囲外の場合。
 */
export function unixToDateTimes(input, unit) {
    const value = input.trim();
    if (value === '') return null;

    const parts = /^([+-]?)([0-9]+)(?:\.([0-9]{1,3}))?$/.exec(value);
    if (parts === null || (unit === 'milliseconds' && parts[3] !== undefined)) {
        throw new RangeError(unit === 'milliseconds'
            ? 'Unix時刻はミリ秒の整数で入力してください。'
            : 'Unix時刻は秒の整数、または小数点以下3桁までの数で入力してください。');
    }

    const [, sign, whole, fraction = ''] = parts;
    const magnitude = unit === 'milliseconds'
        ? Number(whole)
        : Number(whole) * millisecondsPerSecond + Number(fraction.padEnd(3, '0'));
    // 単位変換前に小数をNumberにせず、秒からでもミリ秒の整数を組み立てる。
    const milliseconds = sign === '-' ? -magnitude : magnitude;
    validateInstant(milliseconds);

    return { utc: formatDateTime(milliseconds), jst: formatDateTime(milliseconds + japanOffset) };
}

/**
 * @param {number} milliseconds 対応範囲内のUnix時刻（ミリ秒）。
 * @returns {string} 末尾の不要なゼロを省いたUnix時刻（秒）。負の1秒未満も符号を保持する。
 */
function formatSeconds(milliseconds) {
    const absolute = Math.abs(milliseconds);
    const sign = milliseconds < 0 ? '-' : '';
    const whole = Math.floor(absolute / millisecondsPerSecond);
    const remainder = absolute % millisecondsPerSecond;
    const fraction = String(remainder).padStart(3, '0').replace(/0+$/, '');
    return remainder === 0 ? `${sign}${whole}` : `${sign}${whole}.${fraction}`;
}

/**
 * @param {string} input YYYY-MM-DD HH:mm:ss形式の日時。末尾の.SSSは任意。
 * @param {'utc'|'jst'} timezone 入力日時の基準。日本時間は固定UTC+09:00。
 * @returns {{seconds: string, milliseconds: string}|null} Unix時刻の秒とミリ秒。空欄ならnull。
 * @throws {RangeError} 書式に合わない場合、実在しない日時、または対応範囲外の場合。
 */
export function dateTimeToUnix(input, timezone) {
    const value = input.trim();
    if (value === '') return null;

    const parts = /^([0-9]{4})-([0-9]{2})-([0-9]{2}) ([0-9]{2}):([0-9]{2}):([0-9]{2})(?:\.([0-9]{3}))?$/.exec(value);
    if (parts === null) {
        throw new RangeError('日時はYYYY-MM-DD HH:mm:ss形式で入力してください。ミリ秒は末尾に.SSSを付けます。');
    }

    const [, year, month, day, hours, minutes, seconds, fraction = '000'] = parts;
    const date = new Date(0);
    // Date.UTCは0〜99年を1900年代へ補正するため、年を明示して設定する。
    date.setUTCFullYear(Number(year), Number(month) - 1, Number(day));
    date.setUTCHours(Number(hours), Number(minutes), Number(seconds), Number(fraction));
    const wallTime = date.getTime();
    const canonicalInput = fraction === '000' ? value.replace(/\.000$/, '') : value;
    if (formatDateTime(wallTime) !== canonicalInput) {
        throw new RangeError('実在する日付と、00:00:00から23:59:59までの時刻を入力してください。');
    }

    const milliseconds = wallTime - (timezone === 'jst' ? japanOffset : 0);
    validateInstant(milliseconds);
    return { seconds: formatSeconds(milliseconds), milliseconds: String(milliseconds) };
}
