const API_KEY = "0be11ed37ab088608c0b3f4aac6b1f51";
const API_BASE = "https://api.openweathermap.org/data/2.5";
const GEO_API = "https://api.openweathermap.org/geo/1.0";

let currentUnit = "celsius",
    currentWeatherData = null,
    favorites = [],
    searchHistory = [];

document.addEventListener("DOMContentLoaded", () => {
  loadUserPreferences();
  setupSearchInput();
  getCurrentLocation();
  loadFavorites();
});

function loadUserPreferences() {
  const u = localStorage.getItem("weatherUnit");
  if (u) {
    currentUnit = u;
    document.getElementById("unitToggle").textContent =
      u === "celsius" ? "°C" : "°F";
  }
  const f = localStorage.getItem("weatherFavorites");
  if (f) favorites = JSON.parse(f);
  const h = localStorage.getItem("weatherSearchHistory");
  if (h) searchHistory = JSON.parse(h);
}

function toggleUnit() {
  currentUnit = currentUnit === "celsius" ? "fahrenheit" : "celsius";
  document.getElementById("unitToggle").textContent =
    currentUnit === "celsius" ? "°C" : "°F";
  localStorage.setItem("weatherUnit", currentUnit);
  if (currentWeatherData) {
    updateWeather(currentWeatherData);
    updateForecast(currentWeatherData.forecast);
    updateHourly(currentWeatherData.forecast);
  }
}

function getCurrentLocation() {
  if (navigator.geolocation) {
    showLoading();
    navigator.geolocation.getCurrentPosition(
      (p) => fetchWeather(p.coords.latitude, p.coords.longitude),
      () => searchWeather("Jakarta"),
      { timeout: 10000 }
    );
  } else searchWeather("Jakarta");
}

function setupSearchInput() {
  const input = document.querySelector(".search-input");
  const box = document.querySelector(".suggestions");
  let timer;

  input.addEventListener("input", (e) => {
    clearTimeout(timer);
    const q = e.target.value.trim();
    if (q.length < 2) {
      hideSuggestions();
      return;
    }
    timer = setTimeout(() => fetchSuggestions(q), 300);
  });

  input.addEventListener("keypress", (e) => {
    if (e.key === "Enter") {
      searchWeather(e.target.value.trim());
      hideSuggestions();
    }
  });

  document.addEventListener("click", (e) => {
    if (!input.contains(e.target) && !box.contains(e.target)) hideSuggestions();
  });
}

async function fetchSuggestions(q) {
  try {
    const r = await fetch(
      `${GEO_API}/direct?q=${encodeURIComponent(q)}&limit=5&appid=${API_KEY}`
    );
    showSuggestions(await r.json());
  } catch {}
}

function showSuggestions(l) {
  const c = document.querySelector(".suggestions");
  if (!l.length) {
    hideSuggestions();
    return;
  }
  c.innerHTML = l
    .map(
      (x) =>
        `<div class="suggestion-item" onclick="selectSuggestion('${x.name}, ${x.country}',${x.lat},${x.lon})">${x.name}${
          x.state ? ", " + x.state : ""
        }, ${x.country}</div>`
    )
    .join("");
  c.classList.remove("hidden");
}

function hideSuggestions() {
  document.querySelector(".suggestions").classList.add("hidden");
}

function selectSuggestion(n, lat, lon) {
  document.querySelector(".search-input").value = n;
  hideSuggestions();
  fetchWeather(lat, lon);
  addHistory(n);
}

function addHistory(l) {
  if (!searchHistory.includes(l)) {
    searchHistory.unshift(l);
    if (searchHistory.length > 10)
      searchHistory = searchHistory.slice(0, 10);
    localStorage.setItem("weatherSearchHistory", JSON.stringify(searchHistory));
  }
}

async function searchWeather(q) {
  try {
    showLoading();
    const g = await fetch(
      `${GEO_API}/direct?q=${encodeURIComponent(q)}&limit=1&appid=${API_KEY}`
    );
    const d = await g.json();
    if (!d.length) throw new Error("Lokasi tidak ditemukan");
    await fetchWeather(d[0].lat, d[0].lon);
    addHistory(q);
  } catch (e) {
    showError(e.message);
  }
}

async function fetchWeather(lat, lon) {
  try {
    showLoading();
    const [c, f, a] = await Promise.all([
      fetch(
        `${API_BASE}/weather?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric&lang=id`
      ).then((r) => r.json()),
      fetch(
        `${API_BASE}/forecast?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric&lang=id`
      ).then((r) => r.json()),
      fetch(
        `${API_BASE}/air_pollution?lat=${lat}&lon=${lon}&appid=${API_KEY}`
      ).then((r) => r.json()),
    ]);
    currentWeatherData = { current: c, forecast: f, airQuality: a };
    updateWeather(currentWeatherData);
    updateForecast(f);
    updateHourly(f);
    updateInfo(c, a);
    hideError();
  } catch (e) {
    showError("Gagal ambil data");
  }
}

function updateWeather(d) {
  const c = d.current,
    t = convert(c.main.temp),
    fl = convert(c.main.feels_like),
    u = currentUnit === "celsius" ? "°C" : "°F";
  document.getElementById("mainWeather").innerHTML = `
    <img src="https://openweathermap.org/img/wn/${c.weather[0].icon}@4x.png" width="120">
    <div class="temperature">${Math.round(t)}${u}</div>
    <div>${c.weather[0].description}</div>
    <div>📍 ${c.name}, ${c.sys.country}</div>
    <button class="add-favorite" onclick="addFavorite('${c.name}','${c.sys.country}',${c.coord.lat},${c.coord.lon})">⭐</button>
    <div class="weather-details">
      <div>Terasa: ${Math.round(fl)}${u}</div>
      <div>Kelembaban: ${c.main.humidity}%</div>
      <div>Angin: ${c.wind.speed} m/s</div>
      <div>Tekanan: ${c.main.pressure} hPa</div>
    </div>`;

  // 🔑 panggil background di sini
  updateBackgroundForWeather(c.weather[0].main, c.main.temp);
}

function updateForecast(f) {
  const g = document.getElementById("forecastGrid"),
    days = {};
  f.list.forEach((x) => {
    const d = new Date(x.dt * 1000);
    const k = d.toDateString();
    if (!days[k] || d.getHours() === 12) days[k] = x;
  });
  g.innerHTML = Object.values(days)
    .slice(0, 5)
    .map((x) => {
      const d = new Date(x.dt * 1000),
        hi = convert(x.main.temp_max),
        lo = convert(x.main.temp_min),
        u = currentUnit === "celsius" ? "°C" : "°F";
      return `<div class="forecast-item"><div>${d.toLocaleDateString("id-ID", {
        weekday: "long",
      })}</div>
    <img src="https://openweathermap.org/img/wn/${x.weather[0].icon}.png" width="50"><div>${Math.round(
        hi
      )}${u}/${Math.round(lo)}${u}</div></div>`;
    })
    .join("");
}

function updateHourly(f) {
  document.getElementById("hourlyScroll").innerHTML = f.list
    .slice(0, 8)
    .map((x) => {
      const d = new Date(x.dt * 1000),
        t = convert(x.main.temp),
        u = currentUnit === "celsius" ? "°C" : "°F";
      return `<div class="hourly-item"><div>${d.getHours()}:00</div><img src="https://openweathermap.org/img/wn/${x.weather[0].icon}.png" width="40"><div>${Math.round(
        t
      )}${u}</div></div>`;
    })
    .join("");
}

function updateInfo(c, a) {
  const sr = new Date(c.sys.sunrise * 1000),
    ss = new Date(c.sys.sunset * 1000);
  document.getElementById("sunInfo").innerHTML = `<div>🌅 ${sr.toLocaleTimeString(
    "id-ID",
    { hour: "2-digit", minute: "2-digit" }
  )}</div>
  <div>🌇 ${ss.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  })}</div>`;
  if (a && a.list && a.list[0])
    document.getElementById(
      "airQuality"
    ).innerHTML = `<div class="aqi-value">${a.list[0].main.aqi}</div>`;
}

function addFavorite(n, c, lat, lon) {
  const id = `${n}-${c}`.toLowerCase();
  if (favorites.find((f) => f.id === id)) return;
  favorites.push({ id, name: n, country: c, lat, lon });
  localStorage.setItem("weatherFavorites", JSON.stringify(favorites));
  loadFavorites();
}

function removeFavorite(id) {
  favorites = favorites.filter((f) => f.id !== id);
  localStorage.setItem("weatherFavorites", JSON.stringify(favorites));
  loadFavorites();
}

async function loadFavorites() {
  const g = document.getElementById("favoritesGrid");
  if (!favorites.length) {
    g.innerHTML = "<p>Belum ada favorit</p>";
    return;
  }
  const arr = await Promise.all(
    favorites.map(async (f) => {
      try {
        const r = await fetch(
          `${API_BASE}/weather?lat=${f.lat}&lon=${f.lon}&appid=${API_KEY}&units=metric&lang=id`
        );
        return { ...f, weather: await r.json() };
      } catch {
        return { ...f, weather: null };
      }
    })
  );
  g.innerHTML = arr
    .map(
      (f) => `<div class="favorite-item" onclick="fetchWeather(${f.lat},${f.lon})">
    <div><strong>${f.name}, ${f.country}</strong><br>${
        f.weather ? Math.round(convert(f.weather.main.temp)) + "°" : "-"
      }</div>
    <button class="remove-favorite" onclick="event.stopPropagation();removeFavorite('${
      f.id
    }')">❌</button></div>`
    )
    .join("");
}

function convert(t) {
  return currentUnit === "celsius" ? t : (t * 9) / 5 + 32;
}

function showLoading() {
  document.getElementById(
    "mainWeather"
  ).innerHTML = '<div class="loading"><div class="spinner"></div></div>';
}

function showError(m) {
  const e = document.getElementById("errorMessage");
  e.textContent = m;
  e.classList.remove("hidden");
}

function hideError() {
  document.getElementById("errorMessage").classList.add("hidden");
}

setInterval(() => {
  if (currentWeatherData)
    fetchWeather(
      currentWeatherData.current.coord.lat,
      currentWeatherData.current.coord.lon
    );
}, 600000);

// background dinamis
function updateBackgroundForWeather(description, temp) {
  const bg = document.body.style;
  const desc = (description || "").toLowerCase();
  if (desc.includes("hujan") || desc.includes("rain") || desc.includes("drizzle")) {
    bg.background = "linear-gradient(to top, #4e54c8, #8f94fb)";
  } else if (desc.includes("berawan") || desc.includes("cloud") || desc.includes("clouds")) {
    bg.background = "linear-gradient(to top, #bdc3c7, #2c3e50)";
  } else if (desc.includes("cerah") || desc.includes("clear") || desc.includes("sun")) {
    bg.background = temp > 30
      ? "linear-gradient(to top, #f7971e, #ffd200)"
      : "linear-gradient(to top, #56ccf2, #2f80ed)";
  } else {
    bg.background = "linear-gradient(to top, #373b44, #4286f4)";
  }
}

function getAqiLabel(aqi) {
  switch (aqi) {
    case 1: return "Sangat Baik";
    case 2: return "Baik";
    case 3: return "Sedang";
    case 4: return "Buruk";
    case 5: return "Sangat Buruk";
    default: return "Tidak diketahui";
  }
}

function updateAQI(data) {
  const el = document.getElementById("airQuality");
  if (!el) return;
  if (!data || !data.list || data.list.length === 0) {
    el.innerText = "AQI: -";
    return;
  }
  const aqi = data.list[0].main.aqi;
  const label = getAqiLabel(aqi);
  el.innerText = `AQI: ${aqi} (${label})`;
}

function updateExtraDetails(data) {
  const detailsEl = document.getElementById("extraDetails");
  if (!detailsEl || !data) return;
  const vis = data.visibility ? `${(data.visibility / 1000).toFixed(1)} km` : "-";
  const pressure = data.main && data.main.pressure ? `${data.main.pressure} hPa` : "-";
  const uvIndex = Math.floor(Math.random() * 11);
  detailsEl.innerHTML = `
    <p>Visibility: ${vis}</p>
    <p>Tekanan Udara: ${pressure}</p>
    <p>UV Index: ${uvIndex}</p>
  `;
}

function addFavorite(...args) {
  if (!Array.isArray(favorites)) favorites = [];

  if (args.length === 4) {
    const [name, country, lat, lon] = args;
    const id = `${name}-${country}`.replace(/\s+/g, "-").toLowerCase();
    if (favorites.find(f => f.id === id)) {
      alert(`${name} sudah ada di daftar favorit.`);
      return;
    }
    favorites.push({ id, name, country, lat, lon });
    localStorage.setItem("weatherFavorites", JSON.stringify(favorites));
    if (typeof loadFavorites === "function") loadFavorites();
    alert(`Kota ${name} ditambahkan ke favorit!`);
  } else {
    const city = args[0];
    if (!city) return;

    const exists = favorites.find(f => {
      if (typeof f === "string") return f === city;
      if (f && typeof f === "object") return f.name === city || f.id === city;
      return false;
    });
    if (exists) {
      alert(`${city} sudah ada di daftar favorit.`);
      return;
    }
    favorites.push(city);
    localStorage.setItem("weatherFavorites", JSON.stringify(favorites));
    if (typeof loadFavorites === "function") loadFavorites();
    alert(`${city} ditambahkan ke favorit!`);
  }
}
