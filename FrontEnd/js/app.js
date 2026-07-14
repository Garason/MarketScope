async function loadDashboard() {
    try {
        const response = await fetch("data/dashboard.json");

        if (!response.ok) {
            throw new Error("Dashboard data could not be loaded.");
        }

        const data = await response.json();

        document.querySelector("#today-take").textContent =
            data.todayTake;

        document.querySelector("#market-climate").textContent =
            data.marketClimate;

        document.querySelector("#market-direction").textContent =
            data.marketDirection;

        document.querySelector("#market-volatility").textContent =
            data.marketVolatility;

        document.querySelector("#investor-mood").textContent =
            data.investorMood;
    } catch (error) {
        console.error(error);

        document.querySelector("#today-take").textContent =
            "Today’s market overview is temporarily unavailable.";
    }
}

loadDashboard();