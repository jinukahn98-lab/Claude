"""
Global Economic Dashboard
- 30초마다 Yahoo Finance에서 자동 업데이트
- 주요 주가지수, 채권금리, 환율, 원자재, 리스크 지표, 주요 종목
"""

from flask import Flask, jsonify, render_template
import yfinance as yf
import threading
import time
from datetime import datetime
import logging

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

app = Flask(__name__)

# ──────────────────────────────────────────
# 티커 정의
# ──────────────────────────────────────────
CATEGORIES = {
    'equity': {
        'title': '주요 주가지수 (Equity Markets)',
        'items': [
            ('한국 KOSPI',      '^KS11'),
            ('KOSPI200',        '^KS200'),
            ('KOSDAQ',          '^KQ11'),
            ('미국 S&P500',     '^GSPC'),
            ('나스닥 종합',     '^IXIC'),
            ('러셀 2000',       '^RUT'),
            ('EURO STOXX50',    '^STOXX50E'),
            ('독일 DAX',        '^GDAXI'),
            ('영국 FTSE100',    '^FTSE'),
            ('중국 상해종합',   '000001.SS'),
            ('홍콩 H주',        '^HSCE'),
            ('홍콩 TECH',       '^HSTECH'),
            ('일본 NIKKEI225',  '^N225'),
            ('일본 TOPIX',      '^TPX'),
            ('인도 NIFTY50',    '^NSEI'),
            ('MSCI ACWI ETF',   'ACWI'),
        ],
    },
    'bond': {
        'title': '채권 금리 (Bond Yields, %)',
        'items': [
            ('한국 3Y 국채',    'KR3YT=RR'),
            ('한국 10Y 국채',   'KR10YT=RR'),
            ('미국 3M T-Bill',  '^IRX'),
            ('미국 5Y 국채',    '^FVX'),
            ('미국 10Y 국채',   '^TNX'),
            ('미국 30Y 국채',   '^TYX'),
        ],
    },
    'fx': {
        'title': '환율 (FX Rates)',
        'items': [
            ('USD/KRW',         'USDKRW=X'),
            ('EUR/KRW',         'EURKRW=X'),
            ('JPY/KRW (100엔)', 'JPYKRW=X'),
            ('EUR/USD',         'EURUSD=X'),
            ('USD/JPY',         'USDJPY=X'),
            ('AUD/USD',         'AUDUSD=X'),
            ('USD/CNY',         'USDCNY=X'),
        ],
    },
    'commodity': {
        'title': '원자재 (Commodities)',
        'items': [
            ('WTI 원유 ($/bbl)', 'CL=F'),
            ('금 Gold ($/oz)',   'GC=F'),
            ('천연가스',         'NG=F'),
            ('구리 ($/lb)',      'HG=F'),
        ],
    },
    'risk': {
        'title': '리스크 지표 (Risk)',
        'items': [
            ('VIX 공포지수',    '^VIX'),
            ('달러 인덱스 DXY', 'DX-Y.NYB'),
        ],
    },
    'stocks': {
        'title': '주요 종목 (Key Stocks)',
        'items': [
            ('NVIDIA',          'NVDA'),
            ('Broadcom',        'AVGO'),
            ('Alphabet',        'GOOGL'),
            ('Amazon',          'AMZN'),
            ('Meta',            'META'),
            ('Palantir',        'PLTR'),
            ('Alibaba',         'BABA'),
            ('TSMC (ADR)',      'TSM'),
            ('삼성전자',        '005930.KS'),
            ('SK하이닉스',      '000660.KS'),
        ],
    },
}

# 차트용 히스토리 티커
CHART_TICKERS = {
    'KOSPI':  '^KS11',
    'SP500':  '^GSPC',
    'USDKRW': 'USDKRW=X',
    'USDJPY': 'USDJPY=X',
    'TNX':    '^TNX',
    'TYX':    '^TYX',
    'VIX':    '^VIX',
    'WTI':    'CL=F',
    'DXY':    'DX-Y.NYB',
}

# ──────────────────────────────────────────
# 글로벌 캐시
# ──────────────────────────────────────────
cache = {'data': {}, 'history': {}, 'last_update': None}
cache_lock = threading.Lock()


# ──────────────────────────────────────────
# 데이터 fetch 함수
# ──────────────────────────────────────────
def _get_all_symbols():
    seen = set()
    result = []
    for cat_info in CATEGORIES.values():
        for _, sym in cat_info['items']:
            if sym and sym not in seen:
                seen.add(sym)
                result.append(sym)
    return result


def fetch_market_data() -> dict:
    """모든 티커의 현재가 / 전일 종가 / 등락률 반환"""
    symbols = _get_all_symbols()
    prices: dict[str, dict | None] = {s: None for s in symbols}

    try:
        raw = yf.download(
            tickers=symbols,
            period='5d',
            interval='1d',
            auto_adjust=True,
            progress=False,
            threads=True,
        )
        close = raw.get('Close', raw)  # single-ticker 시 Close 직접 반환

        for sym in symbols:
            try:
                if len(symbols) == 1:
                    series = close
                else:
                    series = close[sym]

                series = series.dropna()
                if len(series) >= 2:
                    cur  = float(series.iloc[-1])
                    prev = float(series.iloc[-2])
                    chg  = cur - prev
                    pct  = chg / prev * 100
                    prices[sym] = {
                        'price':      round(cur,  4),
                        'change':     round(chg,  4),
                        'change_pct': round(pct,  2),
                    }
            except Exception as e:
                logger.debug(f"Symbol processing error {sym}: {e}")

    except Exception as e:
        logger.error(f"Download error: {e}")

    return prices


def build_structured(prices: dict) -> dict:
    """카테고리별 구조체로 변환"""
    result = {}
    for cat_key, cat_info in CATEGORIES.items():
        items = []
        for name, sym in cat_info['items']:
            entry = {'name': name, 'symbol': sym or 'N/A',
                     'price': None, 'change': None, 'change_pct': None}
            if sym and sym in prices and prices[sym]:
                entry.update(prices[sym])
            items.append(entry)
        result[cat_key] = {'title': cat_info['title'], 'items': items}
    return result


def fetch_history() -> dict:
    """차트용 3년 주봉 히스토리"""
    symbols = list(CHART_TICKERS.values())
    result = {}
    try:
        raw = yf.download(
            tickers=symbols,
            period='3y',
            interval='1wk',
            auto_adjust=True,
            progress=False,
        )
        close = raw.get('Close', raw)

        for name, sym in CHART_TICKERS.items():
            try:
                series = close[sym] if len(symbols) > 1 else close
                series = series.dropna()
                result[name] = {
                    'dates':  [str(d)[:10] for d in series.index],
                    'values': [round(float(v), 4) for v in series.values],
                }
            except Exception as e:
                logger.debug(f"History error {name}: {e}")
    except Exception as e:
        logger.error(f"History download error: {e}")
    return result


# ──────────────────────────────────────────
# 캐시 업데이트
# ──────────────────────────────────────────
def update_market():
    logger.info("Updating market data...")
    try:
        prices = fetch_market_data()
        data   = build_structured(prices)
        with cache_lock:
            cache['data']        = data
            cache['last_update'] = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        logger.info("Market data updated.")
    except Exception as e:
        logger.error(f"Market update error: {e}")


def update_history():
    logger.info("Updating chart history...")
    try:
        hist = fetch_history()
        with cache_lock:
            cache['history'] = hist
        logger.info("Chart history updated.")
    except Exception as e:
        logger.error(f"History update error: {e}")


def background_worker():
    """30초마다 시세 갱신, 10분마다 차트 히스토리 갱신"""
    update_history()
    tick = 0
    while True:
        update_market()
        tick += 1
        if tick % 20 == 0:   # 20 × 30s = 10분
            update_history()
        time.sleep(30)


# ──────────────────────────────────────────
# Flask 라우트
# ──────────────────────────────────────────
@app.route('/')
def index():
    return render_template('index.html')


@app.route('/api/data')
def api_data():
    with cache_lock:
        return jsonify({'data': cache['data'], 'last_update': cache['last_update']})


@app.route('/api/history')
def api_history():
    with cache_lock:
        return jsonify(cache['history'])


# ──────────────────────────────────────────
# 앱 시작
# ──────────────────────────────────────────
if __name__ == '__main__':
    update_market()
    t = threading.Thread(target=background_worker, daemon=True)
    t.start()
    app.run(debug=False, host='0.0.0.0', port=5000)
