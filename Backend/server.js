require("dotenv").config();

const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");

const app = express();
const port = process.env.PORT || 3000;
const apiKey = process.env.ALPHA_VANTAGE_API_KEY;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "../FrontEnd")));

const cacheDirectory = path.join(__dirname, "cache");
const cacheFile = path.join(
    cacheDirectory,
    "research-cache.json"
);

function delay(milliseconds) {
    return new Promise((resolve) => {
        setTimeout(resolve, milliseconds);
    });
}

function getEasternDateKey() {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date());

    const values = {};

    parts.forEach((part) => {
        values[part.type] = part.value;
    });

    return `${values.year}-${values.month}-${values.day}`;
}

function loadDailyCache() {
    try {
        if (!fs.existsSync(cacheFile)) {
            return {};
        }

        return JSON.parse(
            fs.readFileSync(cacheFile, "utf8")
        );
    } catch (error) {
        console.error(
            "MarketScope could not read its cache:",
            error.message
        );

        return {};
    }
}

function saveDailyCache(cache) {
    try {
        fs.mkdirSync(cacheDirectory, {
            recursive: true
        });

        fs.writeFileSync(
            cacheFile,
            JSON.stringify(cache, null, 2),
            "utf8"
        );
    } catch (error) {
        console.error(
            "MarketScope could not save its cache:",
            error.message
        );
    }
}

function removeExpiredCache(cache, currentDate) {
    Object.keys(cache).forEach((symbol) => {
        if (cache[symbol].date !== currentDate) {
            delete cache[symbol];
        }
    });
}

const dailyCache = loadDailyCache();
const refresh = require("./daily-guard")(cacheDirectory, getEasternDateKey);

function buildUrl(parameters) {
    const url = new URL(
        "https://www.alphavantage.co/query"
    );

    Object.entries(parameters).forEach(
        ([key, value]) => {
            url.searchParams.set(key, value);
        }
    );

    url.searchParams.set("apikey", apiKey);

    return url;
}

async function requestAlphaVantage(parameters) {
    const response = await fetch(
        buildUrl(parameters), { signal: AbortSignal.timeout(10000), redirect: "error" }
    );

    if (!response.ok) {
        throw new Error(
            `Market data request failed with status ${response.status}.`
        );
    }

    const data = await response.json();

    if (data.Note || data.Information) {
        throw new Error(
            data.Note || data.Information
        );
    }

    if (data["Error Message"]) {
        throw new Error(
            "The requested ticker could not be found."
        );
    }

    return data;
}

function toNumber(value) {
    const number = Number.parseFloat(value);

    return Number.isFinite(number)
        ? number
        : null;
}

function calculateAverage(values) {
    if (values.length === 0) {
        return null;
    }

    return (
        values.reduce(
            (total, value) => total + value,
            0
        ) / values.length
    );
}

function calculateRsi(closingPrices, period = 14) {
    if (closingPrices.length <= period) {
        return null;
    }

    const chronologicalPrices = closingPrices
        .slice(0, period + 1)
        .reverse();

    let gains = 0;
    let losses = 0;

    for (
        let index = 1;
        index < chronologicalPrices.length;
        index += 1
    ) {
        const change =
            chronologicalPrices[index] -
            chronologicalPrices[index - 1];

        if (change >= 0) {
            gains += change;
        } else {
            losses += Math.abs(change);
        }
    }

    const averageGain = gains / period;
    const averageLoss = losses / period;

    if (averageLoss === 0) {
        return 100;
    }

    const relativeStrength =
        averageGain / averageLoss;

    return (
        100 -
        100 / (1 + relativeStrength)
    );
}

function normalizeHistory(timeSeriesData) {
    const series =
        timeSeriesData["Time Series (Daily)"] || {};

    return Object.entries(series)
        .map(([date, values]) => ({
            date,
            open: toNumber(
                values["1. open"]
            ),
            high: toNumber(
                values["2. high"]
            ),
            low: toNumber(
                values["3. low"]
            ),
            close: toNumber(
                values["4. close"]
            ),
            volume: toNumber(
                values["5. volume"]
            )
        }))
        .sort((first, second) =>
            second.date.localeCompare(first.date)
        );
}

app.get("/api/health", (request, response) => {
    const currentDate = getEasternDateKey();

    removeExpiredCache(
        dailyCache,
        currentDate
    );

    response.json({
        status: "ok",
        service: "MarketScope API",
        apiKeyConfigured: Boolean(apiKey),
        refreshPolicy: "Manual only, once per ticker per Eastern day, up to 5 tickers",
        cacheDate: currentDate,
        cachedTickers: Object.keys(dailyCache)
    });
});

app.get(
    "/api/research/:symbol",
    async (request, response) => {
        const symbol = request.params.symbol
            .trim()
            .toUpperCase();

        if (!/^[A-Z0-9.-]{1,10}$/.test(symbol)) {
            return response.status(400).json({
                error:
                    "Enter a valid ticker symbol."
            });
        }

        if (!apiKey) {
            return response.status(500).json({
                error:
                    "The Alpha Vantage API key is not configured."
            });
        }

        const currentDate =
            getEasternDateKey();

        removeExpiredCache(
            dailyCache,
            currentDate
        );

        const cachedResult =
            dailyCache[symbol];

        if (
            cachedResult &&
            cachedResult.date === currentDate
        ) {
            return response.json({
                ...cachedResult.data,
                cached: true,
                cacheDate: currentDate
            });
        }

        try {
            const data = await refresh(symbol, currentDate, async (checkDay) => {
                /*
                 * Each new ticker uses two Alpha Vantage
                 * requests per calendar day.
                 */

                const overviewData =
                    await requestAlphaVantage({
                        function: "OVERVIEW",
                        symbol
                    });

                await delay(1500);
                checkDay();

                const historyData =
                    await requestAlphaVantage({
                        function: "TIME_SERIES_DAILY",
                        symbol,
                        outputsize: "compact"
                    });

                const history =
                    normalizeHistory(historyData);

                if (history.length === 0) {
                    throw new Error(
                        "No price history was returned for this ticker."
                    );
                }

                const latestDay =
                    history[0] || {};

                const previousDay =
                    history[1] || {};

                const priceChange =
                    Number.isFinite(latestDay.close) &&
                    Number.isFinite(previousDay.close)
                        ? latestDay.close -
                          previousDay.close
                        : null;

                const priceChangePercent =
                    Number.isFinite(priceChange) &&
                    Number.isFinite(
                        previousDay.close
                    ) &&
                    previousDay.close !== 0
                        ? (
                              priceChange /
                              previousDay.close
                          ) * 100
                        : null;

                const closingPrices = history
                    .map((day) => day.close)
                    .filter(Number.isFinite);

                const result = {
                    symbol,

                    company: {
                        name:
                            overviewData.Name ||
                            symbol,

                        description:
                            overviewData.Description ||
                            "",

                        exchange:
                            overviewData.Exchange ||
                            "",

                        currency:
                            overviewData.Currency ||
                            "USD",

                        country:
                            overviewData.Country ||
                            "",

                        sector:
                            overviewData.Sector ||
                            "",

                        industry:
                            overviewData.Industry ||
                            ""
                    },

                    quote: {
                        price:
                            latestDay.close ?? null,

                        change:
                            priceChange,

                        changePercent:
                            priceChangePercent,

                        previousClose:
                            previousDay.close ?? null,

                        open:
                            latestDay.open ?? null,

                        high:
                            latestDay.high ?? null,

                        low:
                            latestDay.low ?? null,

                        volume:
                            latestDay.volume ?? null,

                        latestTradingDay:
                            latestDay.date ?? null
                    },

                    fundamentals: {
                        marketCapitalization:
                            toNumber(
                                overviewData
                                    .MarketCapitalization
                            ),

                        peRatio:
                            toNumber(
                                overviewData.PERatio
                            ),

                        pegRatio:
                            toNumber(
                                overviewData.PEGRatio
                            ),

                        bookValue:
                            toNumber(
                                overviewData.BookValue
                            ),

                        dividendYield:
                            toNumber(
                                overviewData
                                    .DividendYield
                            ),

                        eps:
                            toNumber(
                                overviewData.EPS
                            ),

                        profitMargin:
                            toNumber(
                                overviewData
                                    .ProfitMargin
                            ),

                        revenueTrailingTwelveMonths:
                            toNumber(
                                overviewData
                                    .RevenueTTM
                            ),

                        grossProfitTrailingTwelveMonths:
                            toNumber(
                                overviewData
                                    .GrossProfitTTM
                            ),

                        analystTargetPrice:
                            toNumber(
                                overviewData
                                    .AnalystTargetPrice
                            ),

                        week52High:
                            toNumber(
                                overviewData[
                                    "52WeekHigh"
                                ]
                            ),

                        week52Low:
                            toNumber(
                                overviewData[
                                    "52WeekLow"
                                ]
                            ),

                        movingAverage50Day:
                            toNumber(
                                overviewData[
                                    "50DayMovingAverage"
                                ]
                            ),

                        movingAverage200Day:
                            toNumber(
                                overviewData[
                                    "200DayMovingAverage"
                                ]
                            )
                    },

                    technicals: {
                        calculatedSma20:
                            calculateAverage(
                                closingPrices.slice(
                                    0,
                                    20
                                )
                            ),

                        calculatedSma50:
                            calculateAverage(
                                closingPrices.slice(
                                    0,
                                    50
                                )
                            ),

                        calculatedRsi14:
                            calculateRsi(
                                closingPrices
                            )
                    },

                    history,

                    /*
                     * News is temporarily excluded to
                     * preserve the free daily API limit.
                     */
                    news: [],

                    generatedAt:
                        new Date().toISOString(),

                    cached: false,
                    cacheDate: currentDate
                };

                dailyCache[symbol] = {
                    date: currentDate,
                    data: result
                };

                saveDailyCache(dailyCache);

                return result;
            });
            return response.json(data);
        } catch (error) {
            if (error.status === 429) return response.status(429).json({ error: error.message });
            return response.status(502).json({
                error: "Research unavailable. Check provider access and daily refresh limits."
            });
        }
    }
);

app.listen(port, "127.0.0.1", () => {
    console.log(
        `MarketScope API running at http://localhost:${port}`
    );
});