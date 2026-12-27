const fs = require("node:fs");
const path = require("node:path");

// One backend process on persistent storage. Reserve before any network I/O.
// An interrupted or unsuccessful refresh stays charged for the entire day.
function createDailyGuard(directory, day, pause = ms => new Promise(r => setTimeout(r, ms))) {
    const file = path.join(directory, "refresh-budget.json");
    const maxSymbols = 5;
    let queue = Promise.resolve();
    const pending = new Map();

    function reserve(symbol, today) {
        fs.mkdirSync(directory, { recursive: true });
        const budget = fs.existsSync(file)
            ? JSON.parse(fs.readFileSync(file, "utf8"))
            : { day: today, symbols: [] };
        if (!Array.isArray(budget.symbols) || !/^\d{4}-\d{2}-\d{2}$/.test(budget.day) || budget.day > today) {
            throw new Error("Invalid refresh ledger");
        }
        const symbols = budget.day === today ? budget.symbols : [];
        if (symbols.includes(symbol) || symbols.length >= maxSymbols) {
            throw Object.assign(new Error("Daily refresh already used for this ticker or five-symbol limit reached. Try tomorrow ET."), { status: 429 });
        }
        fs.writeFileSync(file + ".tmp", JSON.stringify({ day: today, symbols: [...symbols, symbol] }));
        fs.renameSync(file + ".tmp", file);
    }

    function refresh(symbol, today, load) {
        const key = today + ":" + symbol;
        if (pending.has(key)) return pending.get(key);
        reserve(symbol, today);
        const job = queue.then(async () => {
            function checkDay() {
                if (day() !== today) throw new Error("Refresh window ended");
            }
            checkDay();
            return load(checkDay);
        }).finally(() => pending.delete(key));
        pending.set(key, job);
        queue = job.then(() => pause(1500), () => pause(1500));
        return job;
    }
    return refresh;
}
module.exports = createDailyGuard;
