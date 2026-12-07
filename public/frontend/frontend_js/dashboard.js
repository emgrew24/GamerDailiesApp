// There is still placeholder data for all reminder related sections
// All list related sections should work with their indended purpose

// Storing reminder data [PLACEHOLDER]
const reminders = [
  { title: "Game event!", icon: "bi-gift-fill", color: "yellow",
    when: "Mon, Oct 1 - Sat, Oct 31, 2026", time: "All day" },
  { title: "Do tasks", icon: "bi-star-fill", color: "orange",
    when: "Every Wednesday", time: "3:00 pm" },
];

// Keep track of list data
const RECENT_LIMIT = 8;  // limit the num of lists that show up
let recentLists = [];
let listsState = "loading"

// Create elements with the html tag, class list, and content (if there is any)
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;   // textContent keeps user-entered text safe
  return node;
}

// Display upcomming reminders  [PLACEHOLDER]
function renderReminders() {
  const container = document.getElementById("upcomingReminders");
  container.replaceChildren();

  if (reminders.length === 0) {
    container.append(el("p", "text-muted small", "No upcoming reminders."));
    return;
  }

  reminders.forEach(r => {
    const card = el("div", `reminder-card reminder-${r.color}`);

    const icon = el("div", "reminder-icon");
    icon.append(el("i", `bi ${r.icon}`));

    const meta = el("div", "reminder-meta");
    meta.append(el("div", "", r.when), el("div", "", r.time));

    card.append(icon, el("div", "reminder-title", r.title), meta);
    container.append(card);
  });
}

// Display recently created/opened lists
function renderRecentLists() {
  const container = document.getElementById("recentLists");
  container.replaceChildren();

  if(listsState === "loading") {
    container.append(el("p", "text-muted small", "Loading your lists..."));
    return;
  };

  if(listsState === "error"){
    container.append(el("p", "text-danger small", "Couldn't load your lists. Please try again."));
  };

  // Check if there area any recent lists to display
  if (recentLists.length === 0) {
    container.append(el("p", "text-muted small", "No recent activity yet."));
    return;
  }

  // Display each list thats available
  // Note - add a limit to how many lists can show up on the dashboard. 
  // ex. if there are more than 10 or 12 lists, only display the 8 most recent
  recentLists.forEach(list => {
    const col = el("div", "col");

    const link = el("a", "list-tile");        // the tile itself is the link
    link.href = `list.html?id=${list.id}`;
    link.setAttribute("aria-label", list.title);
    link.append(el("i", "bi bi-card-checklist"));

    col.append(link, el("small", "fw-bold d-block mt-2 text-truncate", list.title));
    container.append(col);
  });
};

// -- Load Recent Lists --------------------------------------
async function loadRecentLists(){
  try {
    const res = await apiFetch(`/api/lists?limit=${RECENT_LIMIT}`);
    if(res.status === 401) { logout(); return; }
    if(!res.ok) throw new Error(`Load failed (${res.status})`);

    recentLists = await res.json();
    listsState = "ready";
  } catch (err) {
    console.error("Load recent lists failed: ", err);
    listsState = "error";
  };
  renderRecentLists();
};


renderReminders();
renderRecentLists();
loadRecentLists();