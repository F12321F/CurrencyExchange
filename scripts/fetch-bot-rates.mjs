// 從臺灣銀行官網下載今日牌價 CSV，轉成 rates.json（每單位外幣兌新台幣）
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const URL = 'https://rate.bot.com.tw/xrt/flcsv/0/day';
const OUT = new globalThis.URL('../rates.json', import.meta.url);

const res = await fetch(URL, { headers: { 'user-agent': 'Mozilla/5.0 (rates fetcher)' } });
if (!res.ok) throw new Error(`臺銀回應 HTTP ${res.status}`);
const text = (await res.text()).replace(/^\uFEFF/, '');

// 檔名帶有掛牌時間，例如 ExchangeRate@202612221030.csv
const m = (res.headers.get('content-disposition') || '').match(/@(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})/);
const time = m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00+08:00` : new Date().toISOString();

const num = v => { const n = parseFloat(v); return n > 0 ? n : 0; };
const rates = {};
for (const line of text.split(/\r?\n/).slice(1)) {
  const cols = line.split(',').map(s => s.trim());
  const code = (cols[0] || '').match(/[A-Z]{3}/)?.[0];
  const ib = cols.indexOf('本行買入'), is = cols.indexOf('本行賣出');
  if (!code || ib < 0 || is < 0) continue;
  rates[code] = {
    cashBuy: num(cols[ib + 1]), spotBuy: num(cols[ib + 2]),
    cashSell: num(cols[is + 1]), spotSell: num(cols[is + 2])
  };
}
if (!rates.USD || !rates.USD.spotSell) throw new Error('解析失敗，找不到美元牌價：\n' + text.slice(0, 500));

if (existsSync(OUT)) {
  const old = JSON.parse(readFileSync(OUT, 'utf8'));
  if (old.time === time && JSON.stringify(old.rates) === JSON.stringify(rates)) {
    console.log('牌價沒有變動', time);
    process.exit(0);
  }
}
writeFileSync(OUT, JSON.stringify({ source: '臺灣銀行', url: 'https://rate.bot.com.tw/xrt', time, rates }, null, 2) + '\n');
console.log('已更新', time, Object.keys(rates).join(' '));
