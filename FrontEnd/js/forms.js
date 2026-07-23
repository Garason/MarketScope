const decisionForm = document.querySelector("#decision-form");

if (decisionForm) {
    const storageKey = "marketscopeTradeDecisions";

    const tickerInput = document.querySelector("#decision-ticker");
    const companyInput = document.querySelector("#decision-company");
    const stageInput = document.querySelector("#decision-stage");
    const currentInput = document.querySelector("#decision-current");
    const entryInput = document.querySelector("#decision-entry");
    const targetInput = document.querySelector("#decision-target");
    const stopInput = document.querySelector("#decision-stop");
    const sharesInput = document.querySelector("#decision-shares");
    const thesisInput = document.querySelector("#decision-thesis");
    const bullInput = document.querySelector("#decision-bull");
    const bearInput = document.querySelector("#decision-bear");
    const catalystsInput = document.querySelector("#decision-catalysts");
    const risksInput = document.querySelector("#decision-risks");
    const sourcesInput = document.querySelector("#decision-sources");

    const statusElement = document.querySelector("#decision-status");
    const journalElement = document.querySelector("#decision-journal");
    const countElement = document.querySelector("#decision-count");

    function getNumber(input) {
        const value = Number.parseFloat(input.value);
        return Number.isFinite(value) ? value : null;
    }

    function formatCurrency(value) {
        if (!Number.isFinite(value)) {
            return "—";
        }

        return new Intl.NumberFormat("en-US", {
            style: "currency",
            currency: "USD"
        }).format(value);
    }

    function escapeHtml(value) {
        return String(value)
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll('"', "&quot;")
            .replaceAll("'", "&#039;");
    }

    function readDecisions() {
        try {
            return JSON.parse(localStorage.getItem(storageKey)) || [];
        } catch {
            return [];
        }
    }

    function saveDecisions(decisions) {
        localStorage.setItem(storageKey, JSON.stringify(decisions));
    }

    function calculateDecision() {
        const entry = getNumber(entryInput);
        const target = getNumber(targetInput);
        const stop = getNumber(stopInput);
        const shares = getNumber(sharesInput);

        document.querySelector("#decision-summary-ticker").textContent =
            tickerInput.value.trim().toUpperCase() ||
            "No security selected";

        if (entry === null || target === null || stop === null) {
            document.querySelector("#decision-risk").textContent = "—";
            document.querySelector("#decision-reward").textContent = "—";
            document.querySelector("#decision-ratio").textContent = "—";
            document.querySelector("#decision-upside").textContent = "—";
            document.querySelector("#decision-capital").textContent = "—";
            document.querySelector("#decision-total-risk").textContent = "—";

            return null;
        }

        const risk = entry - stop;
        const reward = target - entry;
        const ratio = risk > 0 ? reward / risk : null;
        const upside = entry > 0 ? reward / entry * 100 : null;
        const capital = shares !== null ? entry * shares : null;
        const totalRisk = shares !== null ? risk * shares : null;

        document.querySelector("#decision-risk").textContent =
            formatCurrency(risk);

        document.querySelector("#decision-reward").textContent =
            formatCurrency(reward);

        document.querySelector("#decision-ratio").textContent =
            ratio !== null ? `${ratio.toFixed(2)} : 1` : "Invalid";

        document.querySelector("#decision-upside").textContent =
            upside !== null ? `${upside.toFixed(1)}%` : "—";

        document.querySelector("#decision-capital").textContent =
            formatCurrency(capital);

        document.querySelector("#decision-total-risk").textContent =
            formatCurrency(totalRisk);

        const message = document.querySelector("#decision-message");

        if (risk <= 0) {
            message.textContent =
                "The invalidation price must be below the planned entry.";

            message.className =
                "decision-calculation-message warning";
        } else if (reward <= 0) {
            message.textContent =
                "The target price must be above the planned entry.";

            message.className =
                "decision-calculation-message warning";
        } else {
            message.textContent =
                "The calculation is valid. Now evaluate whether the evidence supports it.";

            message.className =
                "decision-calculation-message valid";
        }

        return {
            entry,
            target,
            stop,
            ratio
        };
    }

    function updateChecklist() {
        document.querySelector("#check-thesis").classList.toggle(
            "complete",
            thesisInput.value.trim().length >= 30
        );

        document.querySelector("#check-bear").classList.toggle(
            "complete",
            bearInput.value.trim().length >= 20
        );

        document.querySelector("#check-stop").classList.toggle(
            "complete",
            getNumber(stopInput) !== null
        );

        document.querySelector("#check-sources").classList.toggle(
            "complete",
            sourcesInput.value.trim().length >= 8
        );
    }

    function renderJournal() {
        const decisions = readDecisions();

        countElement.textContent =
            `${decisions.length} ${
                decisions.length === 1
                    ? "decision"
                    : "decisions"
            }`;

        if (decisions.length === 0) {
            journalElement.innerHTML = `
                <div class="decision-empty-state">
                    <h3>No decisions saved yet</h3>
                    <p>Your completed worksheets will appear here.</p>
                </div>
            `;

            return;
        }

        journalElement.innerHTML = decisions
            .slice()
            .reverse()
            .map((decision) => `
                <article class="decision-journal-card">

                    <div class="decision-journal-header">
                        <div>
                            <strong>${escapeHtml(decision.ticker)}</strong>
                            <p>${escapeHtml(decision.company || "")}</p>
                        </div>

                        <span class="decision-journal-stage">
                            ${escapeHtml(decision.stage)}
                        </span>
                    </div>

                    <p class="decision-journal-thesis">
                        ${escapeHtml(decision.thesis)}
                    </p>

                    <div class="decision-journal-metrics">

                        <div>
                            <span>Entry</span>
                            <strong>${formatCurrency(decision.entry)}</strong>
                        </div>

                        <div>
                            <span>Target</span>
                            <strong>${formatCurrency(decision.target)}</strong>
                        </div>

                        <div>
                            <span>Reward/Risk</span>
                            <strong>
                                ${
                                    Number.isFinite(decision.ratio)
                                        ? `${decision.ratio.toFixed(2)} : 1`
                                        : "—"
                                }
                            </strong>
                        </div>

                    </div>

                    <button
                        type="button"
                        class="decision-delete"
                        data-decision-id="${decision.id}"
                    >
                        Delete
                    </button>

                </article>
            `)
            .join("");
    }

    decisionForm.addEventListener("input", () => {
        tickerInput.value =
            tickerInput.value.toUpperCase();

        statusElement.textContent =
            "Unsaved changes";

        calculateDecision();
        updateChecklist();
    });

    decisionForm.addEventListener("submit", (event) => {
        event.preventDefault();

        const calculation = calculateDecision();

        if (
            calculation === null ||
            calculation.entry <= calculation.stop ||
            calculation.target <= calculation.entry
        ) {
            return;
        }

        const decisions = readDecisions();

        decisions.push({
            id: Date.now().toString(),
            ticker: tickerInput.value.trim().toUpperCase(),
            company: companyInput.value.trim(),
            stage: stageInput.value,
            currentPrice: getNumber(currentInput),
            entry: calculation.entry,
            target: calculation.target,
            stop: calculation.stop,
            shares: getNumber(sharesInput),
            ratio: calculation.ratio,
            thesis: thesisInput.value.trim(),
            bullCase: bullInput.value.trim(),
            bearCase: bearInput.value.trim(),
            catalysts: catalystsInput.value.trim(),
            risks: risksInput.value.trim(),
            sources: sourcesInput.value.trim(),
            createdAt: new Date().toISOString()
        });

        saveDecisions(decisions);
        decisionForm.reset();

        statusElement.textContent =
            "Decision saved";

        calculateDecision();
        updateChecklist();
        renderJournal();
    });

    document
        .querySelector("#decision-clear")
        .addEventListener("click", () => {
            decisionForm.reset();

            statusElement.textContent =
                "New worksheet";

            calculateDecision();
            updateChecklist();
        });

    journalElement.addEventListener("click", (event) => {
        const deleteButton =
            event.target.closest("[data-decision-id]");

        if (!deleteButton) {
            return;
        }

        const updatedDecisions = readDecisions().filter(
            (decision) =>
                decision.id !== deleteButton.dataset.decisionId
        );

        saveDecisions(updatedDecisions);
        renderJournal();
    });

    calculateDecision();
    updateChecklist();
    renderJournal();
}