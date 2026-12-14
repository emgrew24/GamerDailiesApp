// This is code thats used across multiple pages for consistency and convenience

// -- API Cache -------------------------------------------
// Cache the API URL to avoid multiple asks
let cached;

async function getConfig(){
    if(!cached) cached = await window.config.get();
    return cached;
};

async function apiFetch(path, options = {}) {
    const { apiBase, token } = await getConfig();
    const stored = getStoredUser();

    return fetch(`${apiBase}${path}`, {
        ...options,
        headers: { 
            'x-api-token': token, 
            'Content-Type': 'application/json', 
            ...(stored?.token && { Authorization: `Bearer ${stored.token}` }),
            ...options.headers ,
        },
    });
};
// ----------------------------------------------------------



// -- Username ----------------------------------------------
// Find the logged-in user
function getStoredUser(){
    try{
        return JSON.parse(sessionStorage.getItem('user'));
    } catch {
        return null;
    }
};

// Look up the current user in the database
// Return the username
async function getUser(){
    const stored = getStoredUser();
    if(!stored) return null;

    try {
        const res = await apiFetch(`/api/users/${stored.id}`);

        // If the token is expired or invalid
        if(res.status === 401){
            logout();
            return null;
        };

        // Fall back on the cached name if the database pull doesn't work first try
        if(!res.ok) return stored.username; 

        const fresh = await res.json();
        // Keep cache current
        sessionStorage.setItem('user', JSON.stringify({ ...fresh, token: stored.token }));
        return fresh.username;
    } catch {
        // If the database is asleep or unreachable
        return stored.username;
    }
};


// Username display on pages
async function showUsername(){
    const el = document.getElementById('profileName');
    if(!el) return;

    // Get the username instantly without waiting for the database
    const stored = getStoredUser();
    if(stored) el.textContent = `${stored.username}'s Dashboard`;

    // Afterwards, refresh from the database
    const username = await getUser();
    if(username) el.textContent = `${username}'s Dashboard`;
};

// The function gets called in sidebar.js to load it directly in there

// ----------------------------------------------------------



// -- Logout ---------------------------------------------
// Ensure the user can logout properly
function logout() {
    sessionStorage.removeItem('user');
    stopNotifications();
    window.location.replace('profile_select.html');
};

const logoutBtn = document.getElementById('logoutBtn');
if(logoutBtn){
    logoutBtn.addEventListener('click', logout);
};
// ----------------------------------------------------------


// -- Reminder Notifications ---------------------------------
// Reminder pop-ups are handled by Electron in the background. It just needs to be told who's
// logged in (it checks the login token itself) and when they log out.
// This runs on every page, so notifications start as soon as someone is logged in
// (it does nothing if they're already running)
function startNotifications(){
    const stored = getStoredUser();
    if(!stored?.token || !window.notifications) return;

    window.notifications.start(stored.token).catch(() => {});
};

function stopNotifications(){
    if(window.notifications) window.notifications.stop().catch(() => {});
};

startNotifications();
// ----------------------------------------------------------


