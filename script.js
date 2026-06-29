const apiUrl = "https://api.github.com/users/";
const get = (element) => document.getElementById(`${element}`);

// ==================== STATE & CONFIGURATION ====================
let currentUser = null;
let currentRepos = [];
let allRepos = [];
let languageChart = null;
let favorites = JSON.parse(localStorage.getItem("devdetective-favorites")) || [];
let searchHistory = JSON.parse(localStorage.getItem("devdetective-history")) || [];
let collections = JSON.parse(localStorage.getItem("devdetective-collections")) || {};
let currentTheme = localStorage.getItem("devdetective-theme") || "light";
let currentLang = localStorage.getItem("devdetective-lang") || "en";
let darkMode = localStorage.getItem("dark-mode") === "true";
let rateLimit = { limit: 60, remaining: 60, reset: 0 };

const root = document.documentElement.style;

// ==================== TRANSLATIONS ====================
const translations = {
  en: {
    searchPlaceholder: "Enter a Github username...",
    searchResults: "no search results",
    compareWith: "Compare with another user...",
    followers: "Followers",
    following: "Following",
    repos: "Repos",
    language: "Language",
    theme: "Theme",
    export: "Export",
    search: "Search",
  },
  es: {
    searchPlaceholder: "Ingrese un nombre de usuario de Github...",
    searchResults: "sin resultados de búsqueda",
    compareWith: "Comparar con otro usuario...",
    followers: "Seguidores",
    following: "Siguiendo",
    repos: "Repositorios",
  },
  hi: {
    searchPlaceholder: "GitHub यूजरनेम दर्ज करें...",
    searchResults: "कोई परिणाम नहीं",
    compareWith: "दूसरे उपयोगकर्ता के साथ तुलना करें...",
    followers: "अनुयायी",
    following: "अनुसरण कर रहे हैं",
    repos: "भंडार",
  },
};

// ==================== DOM ELEMENTS ====================
const input = get("input");
const btn = get("btn");
const compareInput = get("compareInput");
const compareBtn = get("compareBtn");
const clearCompare = get("clearCompare");
const compareResult = get("compareResult");
const modeBtn = get("modeBtn");
const modeText = get("modeText");
const modeIcon = get("modeIcon");
const noResults = get("noResults");
const favBtn = get("favBtn");
const favoritesModal = get("favoritesModal");
const closeModal = get("closeModal");
const copyBtn = get("copyBtn");
const shareBtn = get("shareBtn");
const favoriteBtn = get("favoriteBtn");
const toast = get("toast");

// New controls
const historyBtn = get("historyBtn");
const collectionsBtn = get("collectionsBtn");
const trendingBtn = get("trendingBtn");
const settingsBtn = get("settingsBtn");
const notificationsBtn = get("notificationsBtn");
const rateLimitDisplay = get("rateLimitDisplay");

// Event Listeners
btn.addEventListener('click', searchUser);
input.addEventListener('keydown', (e) => e.key === 'Enter' && searchUser());
compareBtn.addEventListener('click', compareProfiles);
clearCompare.addEventListener('click', clearComparison);
modeBtn.addEventListener('click', toggleDarkMode);
favBtn.addEventListener('click', showFavorites);
closeModal.addEventListener('click', hideFavorites);
copyBtn.addEventListener('click', copyProfileLink);
shareBtn.addEventListener('click', shareProfile);
favoriteBtn.addEventListener('click', toggleFavorite);

// Add event listeners for repo sorting and searching
get("sortSelect").addEventListener('change', sortRepositories);
get("repoSearch").addEventListener('input', filterRepositories);

// Initialize
window.addEventListener('load', () => {
    initDarkMode();
    getUserData(apiUrl + "ShankarCodeHub");
    updateFavoritesUI();
});

// --- SEARCH & FETCH USER ---
function searchUser() {
    if (input.value !== "") {
        getUserData(apiUrl + input.value);
    }
}

async function getUserData(url) {
    try {
        const response = await fetch(url);
        const data = await response.json();
        
        if (data.message === "Not Found") {
            showError();
            return;
        }
        
        currentUser = data;
        updateProfile(data);
        await fetchUserRepositories(data.login);
        await fetchRecentActivity(data.login);
    } catch (error) {
        console.error("Error fetching user:", error);
        showError();
    }
}

async function fetchUserRepositories(username) {
    try {
        const response = await fetch(`https://api.github.com/users/${username}/repos?sort=stars&per_page=100`);
        currentRepos = await response.json();
        displayRepositories(currentRepos);
        displayLanguageBreakdown();
    } catch (error) {
        console.error("Error fetching repos:", error);
    }
}

async function fetchRecentActivity(username) {
    try {
        const response = await fetch(`https://api.github.com/users/${username}/events/public?per_page=10`);
        const events = await response.json();
        displayRecentActivity(events);
    } catch (error) {
        console.error("Error fetching activity:", error);
    }
}

// --- UPDATE PROFILE ---
function updateProfile(data) {
    noResults.style.scale = 0;
    
    const month = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    
    // Update basic info
    get("userImage").src = data.avatar_url;
    get("name").innerText = data.name || "No Name";
    get("username").innerText = `@${data.login}`;
    get("username").href = data.html_url;
    
    const dateSegment = data.created_at.split("T")[0].split("-");
    get("date").innerText = `Joined ${dateSegment[2]} ${month[dateSegment[1] - 1]} ${dateSegment[0]}`;
    
    get("profileBio").innerText = data.bio || "No Bio Available";
    
    get("repos").innerText = data.public_repos;
    get("repos").href = `${data.html_url}?tab=repositories`;
    get("followers").innerText = data.followers;
    get("followers").href = `${data.html_url}?tab=followers`;
    get("following").innerText = data.following;
    get("following").href = `${data.html_url}?tab=following`;
    
    // Update optional fields
    updateOptionalField("location", data.location, "Not Available");
    updateOptionalField("website", data.blog, "Not Available");
    updateOptionalField("company", data.company, "Not Available");
    
    if (data.twitter_username) {
        get("twitter").innerText = data.twitter_username;
        get("twitter").href = `https://twitter.com/${data.twitter_username}`;
    } else {
        get("twitter").innerText = "Not Available";
        get("twitter").href = "#";
    }
    
    // Update profile completeness
    updateProfileCompleteness(data);
    
    // Update input
    input.value = data.login;
    
    // Update favorite button
    updateFavoriteBtnState();
}

function updateOptionalField(elementId, value, fallback) {
    const element = get(elementId);
    if (elementId === "website") {
        element.innerText = value || fallback;
        element.href = value || "#";
    } else {
        element.innerText = value || fallback;
    }
}

// --- PROFILE COMPLETENESS SCORE ---
function updateProfileCompleteness(data) {
    let score = 0;
    const fields = [
        data.name,
        data.bio,
        data.location,
        data.company,
        data.blog,
        data.twitter_username,
        data.public_repos > 0,
        data.followers > 0
    ];
    
    score = Math.round((fields.filter(Boolean).length / fields.length) * 100);
    
    const scoreProgress = get("scoreProgress");
    scoreProgress.style.width = score + "%";
    get("scoreText").innerText = `Profile Completeness: ${score}%`;
}

// --- REPOSITORIES ---
function displayRepositories(repos) {
    if (repos.length === 0) return;
    
    get("repoSection").style.display = "block";
    const repoList = get("repoList");
    repoList.innerHTML = "";
    
    repos.slice(0, 20).forEach(repo => {
        const repoCard = createRepoCard(repo);
        repoList.appendChild(repoCard);
    });
}

function createRepoCard(repo) {
    const div = document.createElement("div");
    div.className = "repoCard";
    
    const language = repo.language || "Unknown";
    const stars = repo.stargazers_count || 0;
    const forks = repo.forks_count || 0;
    
    div.innerHTML = `
        <div class="repoName">${repo.name}</div>
        <div class="repoDesc">${repo.description || "No description"}</div>
        <div class="repoStats">
            <div class="repoStat">⭐ ${stars}</div>
            <div class="repoStat">🔀 ${forks}</div>
            <div class="repoStat">📝 ${language}</div>
        </div>
    `;
    
    div.addEventListener('click', () => window.open(repo.html_url, '_blank'));
    return div;
}

function sortRepositories() {
    const sortValue = get("sortSelect").value;
    let sorted = [...currentRepos];
    
    switch(sortValue) {
        case "stars":
            sorted.sort((a, b) => b.stargazers_count - a.stargazers_count);
            break;
        case "forks":
            sorted.sort((a, b) => b.forks_count - a.forks_count);
            break;
        case "updated":
            sorted.sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
            break;
        case "name":
            sorted.sort((a, b) => a.name.localeCompare(b.name));
            break;
    }
    
    displayRepositories(sorted);
}

function filterRepositories() {
    const searchTerm = get("repoSearch").value.toLowerCase();
    const filtered = currentRepos.filter(repo => 
        repo.name.toLowerCase().includes(searchTerm) ||
        (repo.description && repo.description.toLowerCase().includes(searchTerm))
    );
    
    displayRepositories(filtered);
}

// --- LANGUAGE BREAKDOWN ---
function displayLanguageBreakdown() {
    const languages = {};
    
    currentRepos.forEach(repo => {
        if (repo.language) {
            languages[repo.language] = (languages[repo.language] || 0) + 1;
        }
    });
    
    if (Object.keys(languages).length === 0) return;
    
    get("languageSection").style.display = "block";
    
    const labels = Object.keys(languages);
    const data = Object.values(languages);
    const colors = generateColors(labels.length);
    
    const ctx = get("languageChart").getContext("2d");
    
    if (languageChart) {
        languageChart.destroy();
    }
    
    languageChart = new Chart(ctx, {
        type: "doughnut",
        data: {
            labels: labels,
            datasets: [{
                data: data,
                backgroundColor: colors,
                borderColor: getComputedStyle(document.documentElement).getPropertyValue('--lm-bg-content').trim(),
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    position: "bottom"
                }
            }
        }
    });
}

function generateColors(count) {
    const colors = [
        "#0079ff", "#60abff", "#ff6b6b", "#4ecdc4", "#95e1d3",
        "#f38181", "#aa96da", "#fcbad3", "#ffffd2", "#a8d8ea"
    ];
    
    let result = [];
    for (let i = 0; i < count; i++) {
        result.push(colors[i % colors.length]);
    }
    return result;
}

// --- RECENT ACTIVITY ---
function displayRecentActivity(events) {
    if (events.length === 0) return;
    
    get("activitySection").style.display = "block";
    const activityList = get("activityList");
    activityList.innerHTML = "";
    
    events.slice(0, 5).forEach(event => {
        const item = document.createElement("div");
        item.className = "activityItem";
        
        const date = new Date(event.created_at).toLocaleDateString();
        const type = event.type.replace(/([A-Z])/g, ' $1').trim();
        const repo = event.repo.name;
        
        item.innerHTML = `<strong>${type}</strong> on ${repo} - ${date}`;
        activityList.appendChild(item);
    });
}

// --- COMPARE PROFILES ---
async function compareProfiles() {
    if (!compareInput.value || !currentUser) {
        showToast("Please enter a username to compare");
        return;
    }
    
    try {
        const response = await fetch(apiUrl + compareInput.value);
        const comparisonUser = await response.json();
        
        if (comparisonUser.message === "Not Found") {
            showToast("User not found");
            return;
        }
        
        displayComparison(currentUser, comparisonUser);
        clearCompare.style.display = "block";
    } catch (error) {
        console.error("Error comparing users:", error);
        showToast("Error comparing users");
    }
}

function displayComparison(user1, user2) {
    compareResult.style.display = "block";
    compareResult.innerHTML = `
        <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; font-size: 12px;">
            <div style="text-align: center;"><strong>${user1.name || user1.login}</strong></div>
            <div style="text-align: center;"><strong>Metric</strong></div>
            <div style="text-align: center;"><strong>${user2.name || user2.login}</strong></div>
            <div>${user1.followers}</div><div>Followers</div><div>${user2.followers}</div>
            <div>${user1.following}</div><div>Following</div><div>${user2.following}</div>
            <div>${user1.public_repos}</div><div>Repos</div><div>${user2.public_repos}</div>
            <div>${user1.location || "N/A"}</div><div>Location</div><div>${user2.location || "N/A"}</div>
        </div>
    `;
}

function clearComparison() {
    compareResult.style.display = "none";
    compareInput.value = "";
    clearCompare.style.display = "none";
}

// --- DARK MODE ---
function toggleDarkMode() {
    if (darkMode) {
        enableLightMode();
    } else {
        enableDarkMode();
    }
}

function enableDarkMode() {
    root.setProperty("--lm-bg", "#141D2F");
    root.setProperty("--lm-bg-content", "#1E2A47");
    root.setProperty("--lm-text", "white");
    root.setProperty("--lm-text-alt", "white");
    modeText.innerText = "LIGHT";
    modeIcon.src = "./Images/sun-icon.svg";
    root.setProperty("--lm-icon-bg", "brightness(1000%)");
    darkMode = true;
    localStorage.setItem("dark-mode", true);
}

function enableLightMode() {
    root.setProperty("--lm-bg", "#F6F8FF");
    root.setProperty("--lm-bg-content", "#FEFEFE");
    root.setProperty("--lm-text", "#4B6A9B");
    root.setProperty("--lm-text-alt", "#2B3442");
    modeText.innerText = "DARK";
    modeIcon.src = "./Images/moon-icon.svg";
    root.setProperty("--lm-icon-bg", "brightness(100%)");
    darkMode = false;
    localStorage.setItem("dark-mode", false);
}

function initDarkMode() {
    const prefersDarkMode = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    
    if (localStorage.getItem("dark-mode") === null) {
        if (prefersDarkMode) {
            enableDarkMode();
        } else {
            enableLightMode();
        }
    } else {
        if (localStorage.getItem("dark-mode") === "true") {
            enableDarkMode();
        } else {
            enableLightMode();
        }
    }
}

// --- FAVORITES ---
function toggleFavorite() {
    if (!currentUser) return;
    
    const isFavorited = favorites.some(fav => fav.login === currentUser.login);
    
    if (isFavorited) {
        favorites = favorites.filter(fav => fav.login !== currentUser.login);
        showToast("Removed from favorites");
    } else {
        favorites.push({
            login: currentUser.login,
            name: currentUser.name,
            avatar_url: currentUser.avatar_url
        });
        showToast("Added to favorites!");
    }
    
    localStorage.setItem("devdetective-favorites", JSON.stringify(favorites));
    updateFavoriteBtnState();
    updateFavoritesUI();
}

function updateFavoriteBtnState() {
    if (!currentUser) return;
    const isFavorited = favorites.some(fav => fav.login === currentUser.login);
    favoriteBtn.style.background = isFavorited ? "#ff6b6b" : "var(--btn)";
}

function showFavorites() {
    favoritesModal.style.display = "flex";
    updateFavoritesUI();
}

function hideFavorites() {
    favoritesModal.style.display = "none";
}

function updateFavoritesUI() {
    const favoritesList = get("favoritesList");
    
    if (favorites.length === 0) {
        favoritesList.innerHTML = "<p>No favorites yet</p>";
        return;
    }
    
    favoritesList.innerHTML = favorites.map(fav => `
        <div class="favoriteItem">
            <div style="display: flex; gap: 10px; align-items: center; flex: 1;">
                <img src="${fav.avatar_url}" style="width: 40px; height: 40px; border-radius: 50%; object-fit: cover;">
                <div>
                    <div style="font-weight: bold;">${fav.name || fav.login}</div>
                    <div style="font-size: 11px; opacity: 0.7;">@${fav.login}</div>
                </div>
            </div>
            <button class="removeBtn" onclick="removeFavorite('${fav.login}')">Remove</button>
        </div>
    `).join("");
}

function removeFavorite(login) {
    favorites = favorites.filter(fav => fav.login !== login);
    localStorage.setItem("devdetective-favorites", JSON.stringify(favorites));
    updateFavoritesUI();
    updateFavoriteBtnState();
    showToast("Removed from favorites");
}

// --- SHARE & COPY ---
function copyProfileLink() {
    if (!currentUser) return;
    
    const link = currentUser.html_url;
    navigator.clipboard.writeText(link).then(() => {
        showToast("Profile link copied!");
    });
}

function shareProfile() {
    if (!currentUser) return;
    
    const text = `Check out ${currentUser.name || currentUser.login}'s GitHub profile! ${currentUser.html_url}`;
    
    if (navigator.share) {
        navigator.share({
            title: "DevDetective Profile",
            text: text
        });
    } else {
        navigator.clipboard.writeText(text);
        showToast("Share text copied!");
    }
}

// --- UTILITY ---
function showError() {
    noResults.style.scale = 1;
    setTimeout(() => {
        noResults.style.scale = 0;
    }, 2500);
}

function showToast(message) {
    toast.innerText = message;
    toast.classList.add("show");
    
    setTimeout(() => {
        toast.classList.remove("show");
    }, 3000);
}

// Prevent modal from closing when clicking inside
favoritesModal.addEventListener('click', hideFavorites);

// ==================== NEW FEATURES ====================

// --- EVENT LISTENERS FOR NEW BUTTONS ---
if (historyBtn) historyBtn.addEventListener('click', showHistory);
if (collectionsBtn) collectionsBtn.addEventListener('click', showCollections);
if (trendingBtn) trendingBtn.addEventListener('click', showTrending);
if (settingsBtn) settingsBtn.addEventListener('click', showSettings);
if (notificationsBtn) notificationsBtn.addEventListener('click', showNotifications);

document.addEventListener('keydown', handleKeyboardShortcuts);

// Close modals when pressing Escape
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        document.querySelectorAll('.modal').forEach(modal => modal.style.display = 'none');
        if (get("notificationsPanel")) get("notificationsPanel").style.display = 'none';
    }
});

// --- SEARCH HISTORY ---
function addToHistory(username) {
    const existing = searchHistory.findIndex(item => item.username === username);
    if (existing !== -1) searchHistory.splice(existing, 1);
    
    searchHistory.unshift({
        username: username,
        timestamp: new Date().toLocaleString()
    });
    
    if (searchHistory.length > 20) searchHistory.pop();
    localStorage.setItem("devdetective-history", JSON.stringify(searchHistory));
}

function showHistory() {
    get("historyModal").style.display = "flex";
    const historyList = get("historyList");
    
    if (searchHistory.length === 0) {
        historyList.innerHTML = "<p>No history yet</p>";
        return;
    }
    
    historyList.innerHTML = searchHistory.map((item, i) => `
        <div class="historyItem" onclick="loadFromHistory('${item.username}')">
            <span>${item.username}</span>
            <span class="historyTime">${item.timestamp}</span>
        </div>
    `).join("");
}

function loadFromHistory(username) {
    input.value = username;
    getUserData(apiUrl + username);
    get("historyModal").style.display = "none";
}

// --- SETTINGS & THEMES ---
function showSettings() {
    get("settingsModal").style.display = "flex";
    updateThemeButtons();
}

function updateThemeButtons() {
    document.querySelectorAll('.themeBtn').forEach(btn => {
        btn.classList.remove('active');
        if (btn.dataset.theme === currentTheme) btn.classList.add('active');
    });
}

document.querySelectorAll('.themeBtn').forEach(btn => {
    btn.addEventListener('click', () => {
        currentTheme = btn.dataset.theme;
        localStorage.setItem("devdetective-theme", currentTheme);
        applyTheme();
        updateThemeButtons();
    });
});

function applyTheme() {
    document.documentElement.className = currentTheme;
}

if (get("langSelect")) {
    get("langSelect").addEventListener('change', (e) => {
        currentLang = e.target.value;
        localStorage.setItem("devdetective-lang", currentLang);
        showToast("Language changed!");
    });
}

// --- EXPORT PROFILE ---
if (get("exportJSON")) {
    get("exportJSON").addEventListener('click', () => {
        if (!currentUser) return;
        const data = {
            user: currentUser,
            repos: currentRepos,
            favorites: favorites,
            exportDate: new Date().toISOString()
        };
        const json = JSON.stringify(data, null, 2);
        const blob = new Blob([json], { type: 'application/json' });
        downloadFile(blob, `${currentUser.login}-profile.json`);
        showToast("Profile exported as JSON!");
    });
}

if (get("exportPDF")) {
    get("exportPDF").addEventListener('click', () => {
        if (!currentUser) return;
        let pdf = `DevDetective Profile Export\n\n`;
        pdf += `User: ${currentUser.name || currentUser.login}\n`;
        pdf += `GitHub: ${currentUser.html_url}\n`;
        pdf += `Followers: ${currentUser.followers}\n`;
        pdf += `Public Repos: ${currentUser.public_repos}\n`;
        pdf += `Bio: ${currentUser.bio || "N/A"}\n`;
        pdf += `Created: ${currentUser.created_at}\n\n`;
        pdf += `Top Repositories:\n`;
        currentRepos.slice(0, 10).forEach(repo => {
            pdf += `- ${repo.name} (${repo.stargazers_count} stars)\n`;
        });
        const blob = new Blob([pdf], { type: 'text/plain' });
        downloadFile(blob, `${currentUser.login}-profile.pdf`);
        showToast("Profile exported as PDF!");
    });
}

function downloadFile(blob, filename) {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
}

// --- KEYBOARD SHORTCUTS ---
function handleKeyboardShortcuts(e) {
    if (e.code === 'Slash' && e.shiftKey) {
        e.preventDefault();
        get("shortcutsModal").style.display = "flex";
    }
    if (e.key === 'f' || e.key === 'F') get("favBtn").click();
    if (e.key === 't' || e.key === 'T') toggleDarkMode();
    if (e.key === 's' || e.key === 'S') input.focus();
    if (e.key === 'c' || e.key === 'C') get("compareBtn").click();
    if (e.key === 'h' || e.key === 'H') showHistory();
    if (e.key === 'e' || e.key === 'E') get("exportJSON").click();
}

if (get("closeShortcuts")) {
    get("closeShortcuts").addEventListener('click', () => {
        get("shortcutsModal").style.display = "none";
    });
}

// --- COLLECTIONS ---
function showCollections() {
    get("collectionsModal").style.display = "flex";
    updateCollectionsList();
}

if (get("createCollection")) {
    get("createCollection").addEventListener('click', () => {
        const name = get("collectionName").value;
        if (!name) {
            showToast("Enter a collection name");
            return;
        }
        if (!collections[name]) {
            collections[name] = [];
            localStorage.setItem("devdetective-collections", JSON.stringify(collections));
            get("collectionName").value = "";
            updateCollectionsList();
            showToast("Collection created!");
        }
    });
}

function updateCollectionsList() {
    const list = get("collectionsList");
    const collectionNames = Object.keys(collections);
    
    if (collectionNames.length === 0) {
        list.innerHTML = "<p>No collections yet</p>";
        return;
    }
    
    list.innerHTML = collectionNames.map(name => `
        <div class="collectionItem">
            <div class="collectionName">${name}</div>
            <div class="collectionCount">${collections[name].length} users</div>
        </div>
    `).join("");
}

if (get("closeCollections")) {
    get("closeCollections").addEventListener('click', () => {
        get("collectionsModal").style.display = "none";
    });
}

// --- TRENDING ---
function showTrending() {
    get("trendingModal").style.display = "flex";
    loadTrendingData();
}

async function loadTrendingData() {
    try {
        const response = await fetch(`https://api.github.com/search/repositories?q=sort:stars&per_page=5`);
        const data = await response.json();
        const trendingRepos = get("trendingRepos");
        
        trendingRepos.innerHTML = data.items.map(repo => `
            <div class="trendingItem" onclick="window.open('${repo.html_url}', '_blank')">
                <img src="${repo.owner.avatar_url}" alt="">
                <div class="trendingInfo">
                    <div class="trendingName">${repo.name}</div>
                    <div class="trendingStats">⭐ ${repo.stargazers_count}</div>
                </div>
            </div>
        `).join("");
    } catch (error) {
        console.error("Error loading trending:", error);
    }
}

if (get("closeTrending")) {
    get("closeTrending").addEventListener('click', () => {
        get("trendingModal").style.display = "none";
    });
}

// --- ORGANIZATIONS ---
async function fetchOrganizations(username) {
    try {
        const response = await fetch(`https://api.github.com/users/${username}/orgs`);
        const orgs = await response.json();
        displayOrganizations(orgs);
    } catch (error) {
        console.error("Error fetching orgs:", error);
    }
}

function displayOrganizations(orgs) {
    if (orgs.length === 0) return;
    
    get("orgsSection").style.display = "block";
    const orgsList = get("orgsList");
    orgsList.innerHTML = orgs.map(org => `
        <div class="orgItem" onclick="window.open('https://github.com/${org.login}', '_blank')">
            <img src="${org.avatar_url}" alt="${org.login}">
            <div>${org.login}</div>
        </div>
    `).join("");
}

// --- GISTS ---
async function fetchGists(username) {
    try {
        const response = await fetch(`https://api.github.com/users/${username}/gists`);
        const gists = await response.json();
        displayGists(gists);
    } catch (error) {
        console.error("Error fetching gists:", error);
    }
}

function displayGists(gists) {
    if (gists.length === 0) return;
    
    get("gistsSection").style.display = "block";
    const gistsList = get("gistsList");
    gistsList.innerHTML = gists.slice(0, 5).map(gist => `
        <div class="gistItem" onclick="window.open('${gist.html_url}', '_blank')">
            <div class="gistName">${Object.keys(gist.files)[0]}</div>
            <div class="gistDesc">Updated: ${new Date(gist.updated_at).toLocaleDateString()}</div>
        </div>
    `).join("");
}

// --- FOLLOWERS/FOLLOWING ---
function showSocialList(type) {
    if (!currentUser) return;
    
    get("socialSection").style.display = "block";
    get("followersTab").classList.toggle("active", type === "followers");
    get("followingTab").classList.toggle("active", type === "following");
    
    const url = type === "followers" 
        ? `https://api.github.com/users/${currentUser.login}/followers?per_page=20`
        : `https://api.github.com/users/${currentUser.login}/following?per_page=20`;
    
    fetch(url)
        .then(r => r.json())
        .then(data => {
            const socialList = get("socialList");
            socialList.innerHTML = data.map(user => `
                <div class="socialItem" onclick="searchUser(); input.value='${user.login}'; getUserData('${apiUrl}${user.login}')">
                    <img src="${user.avatar_url}" alt="">
                    <div class="socialInfo">
                        <div class="socialName">${user.login}</div>
                        <div class="socialLogin">@${user.login}</div>
                    </div>
                </div>
            `).join("");
        });
}

if (get("followersTab")) get("followersTab").addEventListener('click', () => showSocialList("followers"));
if (get("followingTab")) get("followingTab").addEventListener('click', () => showSocialList("following"));

// --- ADVANCED STATISTICS ---
function displayAdvancedStats() {
    if (!currentUser || currentRepos.length === 0) return;
    
    get("statsSection").style.display = "block";
    
    const totalStars = currentRepos.reduce((sum, repo) => sum + repo.stargazers_count, 0);
    const avgStars = Math.round(totalStars / currentRepos.length);
    const langs = {};
    
    currentRepos.forEach(repo => {
        if (repo.language) langs[repo.language] = (langs[repo.language] || 0) + 1;
    });
    
    const mostUsed = Object.entries(langs).sort((a, b) => b[1] - a[1])[0]?.[0] || "N/A";
    
    get("totalRepos").innerText = currentRepos.length;
    get("avgStars").innerText = avgStars;
    get("mostUsedLang").innerText = mostUsed;
}

// --- DEVELOPER INSIGHTS ---
function displayDeveloperInsights() {
    if (!currentUser) return;
    
    get("insightsSection").style.display = "block";
    const tags = [];
    
    if (currentUser.followers > 1000) tags.push("Popular");
    if (currentRepos.length > 50) tags.push("Prolific");
    if (currentUser.company) tags.push("Professional");
    if (currentUser.bio && currentUser.bio.includes("open source")) tags.push("Open Source");
    if (currentRepos.some(r => r.stargazers_count > 100)) tags.push("Influential");
    
    get("insightsTags").innerHTML = tags.map(tag => `<span class="insightTag">${tag}</span>`).join("");
}

// --- API RATE LIMIT ---
function updateRateLimit() {
    fetch('https://api.github.com/rate_limit')
        .then(r => r.json())
        .then(data => {
            rateLimit = data.rate_limit;
            if (rateLimitDisplay) {
                rateLimitDisplay.style.display = "block";
                get("rateInfo").innerText = `API: ${rateLimit.remaining}/${rateLimit.limit}`;
            }
        })
        .catch(e => console.error("Rate limit error:", e));
}

// --- NOTIFICATIONS ---
function showNotifications() {
    get("notificationsPanel").style.display = "block";
}

function addNotification(message) {
    const list = get("notificationsList");
    const item = document.createElement("div");
    item.className = "notificationItem";
    item.innerText = message;
    list.insertBefore(item, list.firstChild);
    if (list.children.length > 5) list.removeChild(list.lastChild);
}

if (get("closeNotifications")) {
    get("closeNotifications").addEventListener('click', () => {
        get("notificationsPanel").style.display = "none";
    });
}

// --- MODIFY EXISTING FUNCTIONS TO USE NEW FEATURES ---
const originalSearchUser = searchUser;
function searchUser() {
    if (input.value !== "") {
        addToHistory(input.value);
        getUserData(apiUrl + input.value);
    }
}

// Override getUserData to fetch additional info
const originalGetUserData = getUserData;
async function getUserData(url) {
    try {
        const response = await fetch(url);
        const data = await response.json();
        
        if (data.message === "Not Found") {
            showError();
            return;
        }
        
        currentUser = data;
        updateProfile(data);
        await fetchUserRepositories(data.login);
        await fetchRecentActivity(data.login);
        await fetchOrganizations(data.login);
        await fetchGists(data.login);
        
        displayAdvancedStats();
        displayDeveloperInsights();
        updateRateLimit();
        addNotification(`Loaded profile: ${data.login}`);
    } catch (error) {
        console.error("Error fetching user:", error);
        showError();
    }
}

// --- INITIALIZATION ---
window.addEventListener('load', () => {
    initDarkMode();
    applyTheme();
    get("langSelect").value = currentLang;
    getUserData(apiUrl + "ShankarCodeHub");
    updateFavoritesUI();
    updateRateLimit();
    
    // Register Service Worker for PWA
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('./sw.js').then(reg => {
            console.log('Service Worker registered');
            showToast("App is ready to work offline!");
        }).catch(err => console.error('SW registration failed:', err));
    }
});

// Close any modal when clicking outside
document.querySelectorAll('.modal').forEach(modal => {
    modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.style.display = 'none';
    });
});

// Close settings and other modals
if (get("closeSettings")) get("closeSettings").addEventListener('click', () => get("settingsModal").style.display = "none");
if (get("closeHistory")) get("closeHistory").addEventListener('click', () => get("historyModal").style.display = "none");
