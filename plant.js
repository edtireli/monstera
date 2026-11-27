(() => {
  "use strict";

  const refreshInterval = 60_000;
  const maximumReadingAge = 125 * 60_000;
  const healthyPhrases = ["moist :)", "im good"];
  const liveStates = new Set(["fine", "water", "uncalibrated"]);
  const descriptions = {
    fine: "The Monstera has enough water.",
    water: "The Monstera needs watering.",
    uncalibrated: "The moisture sensor needs calibration.",
    stale: "The last moisture reading is out of date.",
    unavailable: "The moisture reading is unavailable.",
  };

  const plant = document.querySelector(".plant");
  const phrase = document.querySelector(".plant__phrase");
  const status = document.querySelector('[role="status"]');
  let state = plant.dataset.state;
  let phraseTimer;

  function show(nextState) {
    if (state === nextState) return;

    clearInterval(phraseTimer);
    state = nextState;
    plant.dataset.state = state;
    status.textContent = descriptions[state];

    if (state === "fine") {
      let index = 0;
      phrase.textContent = healthyPhrases[index];
      phraseTimer = setInterval(() => {
        index = 1 - index;
        phrase.textContent = healthyPhrases[index];
      }, 26_000);
    } else {
      phrase.textContent = state === "water" ? "water me!" : "";
    }
  }

  const preview = new URLSearchParams(window.location.search).get("preview");
  if (liveStates.has(preview) || preview === "stale") {
    show(preview);
    return;
  }

  if (!window.monsteraConfig?.statusUrl) return;
  const endpoint = new URL(window.monsteraConfig.statusUrl);
  let latestReading;
  let pending = false;
  let lastRequest = -Infinity;

  function showLatestReading() {
    if (!latestReading) {
      show("unavailable");
      return;
    }

    const age = Date.now() - latestReading.time;
    if (age > maximumReadingAge) {
      show("stale");
    } else {
      show(latestReading.state);
    }
  }

  async function refresh() {
    showLatestReading();
    const now = Date.now();
    if (pending || now - lastRequest < refreshInterval) return;

    pending = true;
    lastRequest = now;
    endpoint.searchParams.set("v", Math.floor(now / refreshInterval));
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(endpoint.href, { cache: "no-store", signal: controller.signal });
      if (!response.ok) return;

      const data = await response.json();
      const time = Date.parse(data?.created_at);
      if (liveStates.has(data?.field1) && Number.isFinite(time) && time <= Date.now() + 60_000
          && (!latestReading || time >= latestReading.time)) {
        latestReading = { state: data.field1, time };
      }
    } catch {
      // A recent reading can still be displayed while a refresh is unavailable.
    } finally {
      clearTimeout(timeout);
      pending = false;
      showLatestReading();
    }
  }

  refresh();
  setInterval(refresh, refreshInterval);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refresh();
  });
})();
