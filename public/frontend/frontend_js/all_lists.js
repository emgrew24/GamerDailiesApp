// This is where a user can view all of their lists and edit a few things
// The user can open an existing list from here as well as create a new list

let lists = [];
let loadState = "loading"; 

let sortMode = "newest";
let manageMode = false;
const selectedIds = new Set();

// Element references
const allListsEl = document.getElementById("allLists");
const normalActions = document.getElementById("normalActions");
const manageActions = document.getElementById("manageActions");
const selectedCountEl = document.getElementById("selectedCount");
const duplicateSelectedBtn = document.getElementById("duplicateSelectedBtn");
const deleteSelectedBtn = document.getElementById("deleteSelectedBtn");
const deleteModal = new bootstrap.Modal(document.getElementById("deleteModal"));


// -- API -----------------------------------------------------
async function api(path, options) {
  const res = await apiFetch(path, options);

  if(res.status === 401) {
    logout();
    throw new Error("Not authorized");
  };

  if(!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || "Request failed");
  };

  return res;

};


// -- Load Lists -----------------------------------------------------
async function loadLists() {
  try{
    const res = await api("/api/lists");
    lists = await res.json();
    loadState = "ready";

    // Drop any IDs that no longer exist
    for (const id of selectedIds){
      if(!lists.some(l => l.id === id)) selectedIds.delete(id);
    }
  } catch (err) {
    console.error("Load lists failed: ", err);
    loadState = "error";
  };
  renderLists();
};


// Re-fetches so the page always matches the database
async function runAction(fn) {
  try{
    await fn();
  } catch (err) {
    console.error(err);
    alert(err.message || "Something went wrong")
  };
  await loadLists();
};


// Create an element with a specified class and text content
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

// Sort lists
function sortedLists() {
  const copy = [...lists];
  switch (sortMode) {
    case "name-asc":  return copy.sort((a, b) => a.title.localeCompare(b.title));
    case "name-desc": return copy.sort((a, b) => b.title.localeCompare(a.title));
    case "oldest":    return copy.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    default:          return copy.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}

// Create the dropdown edit menu on each list for quick edits
function buildMenuItem(action, label, extraClass = "") {
  const li = el("li");
  const btn = el("button", `dropdown-item ${extraClass}`.trim(), label);
  btn.type = "button";
  btn.dataset.action = action;
  li.append(btn);
  return li;
}

// Show the right toolbar and update the "N selected" count
function updateToolbar() {
  const count = selectedIds.size;
  normalActions.classList.toggle("d-none", manageMode);
  manageActions.classList.toggle("d-none", !manageMode);
  allListsEl.classList.toggle("manage-mode", manageMode);

  selectedCountEl.textContent = `${count} selected`;
  duplicateSelectedBtn.disabled = count === 0;
  deleteSelectedBtn.disabled = count === 0;
}

// Display all lists on the page
function renderLists() {
  updateToolbar();
  allListsEl.replaceChildren();

  // -- Load States ---------
  if(loadState === "loading"){
    allListsEl.append(el("p", "text-muted", "Loading your lists..."));
    return;
  };

  if(loadState === "error"){
    allListsEl.append(el("p", "text-danger", "Couldn't load your lists. Please try again."));
    return;
  };



  // If the user hasn't made any lists yet show placeholder text
  if (lists.length === 0) {
    allListsEl.append(el("p", "text-muted", "You haven't made any lists yet. Click “+ Add New” to get started!"));
    return;
  }

  sortedLists().forEach(list => {
    const isSelected = selectedIds.has(list.id);

    const col = el("div", "col");
    const item = el("div", "list-item");
    item.dataset.id = list.id;

    // Tile (link) & Selection Circle
    const wrap = el("div", "tile-wrap");

    const tile = el("a", "list-tile");
    tile.href = `list.html?id=${list.id}`;
    tile.setAttribute("aria-label", list.title);
    if (manageMode) {
      tile.setAttribute("role", "checkbox");
      tile.setAttribute("aria-checked", String(isSelected));
    }
    tile.append(el("i", "bi bi-card-checklist"));

    // Check if a list is selected
    const circle = el("span", `select-circle${isSelected ? " selected" : ""}`);
    circle.setAttribute("aria-hidden", "true");

    wrap.append(tile, circle);

    // Title & kebab menu
    const caption = el("div", "d-flex justify-content-between align-items-center mt-2");
    caption.append(el("small", "fw-bold text-truncate", list.title));

    const dropdown = el("div", "dropdown");
    const toggle = el("button", "btn btn-link p-0 kebab-btn");
    toggle.type = "button";
    toggle.dataset.bsToggle = "dropdown";
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", `Options for ${list.title}`);
    toggle.append(el("i", "bi bi-three-dots-vertical"));

    const menu = el("ul", "dropdown-menu");
    menu.append(
      buildMenuItem("rename", "Rename"),
      buildMenuItem("duplicate", "Duplicate"),
      buildMenuItem("delete", "Delete", "text-danger")
    );

    dropdown.append(toggle, menu);
    caption.append(dropdown);

    item.append(wrap, caption);
    col.append(item);
    allListsEl.append(col);
  });
}

// The server will now handle the duplication (once its implemented)
// So the duplicateList function will be reworked (eventually)

function duplicateList(list, offset = 0) {
  lists.push({
    ...list,
    id: Date.now() + offset,   // offset avoids duplicate ids when copying several at once
    title: `${list.title} (copy)`,
    created: new Date().toISOString().slice(0, 10),
  });
}

// ---------- Grid clicks (selection & kebab menu actions) ---------- 
allListsEl.addEventListener("click", async (e) => {

  // Manage mode - clicking a tile or its circle toggles selection instead of opening the list
  if (manageMode) {
    const target = e.target.closest(".list-tile, .select-circle");
    if (!target) return;
    e.preventDefault();

    const id = Number(target.closest(".list-item").dataset.id);
    if (selectedIds.has(id)) selectedIds.delete(id);
    else selectedIds.add(id);
    renderLists();
    return;
  }

  // Normal mode - kebab menu actions
  const btn = e.target.closest("[data-action]");
  if (!btn) return;

  const id = Number(btn.closest(".list-item").dataset.id);
  const list = lists.find(l => l.id === id);
  if (!list) return;

  // RENAME AND DUPLICATE ARE STILL TEMPORARY
  if (btn.dataset.action === "rename") {
    const name = prompt("Rename list:", list.title); 
    if (name && name.trim()) list.title = name.trim();
  } else if (btn.dataset.action === "duplicate") {
    duplicateList(list);

    // Deletes the selected list(s)
  } else if (btn.dataset.action === "delete") {
    if (confirm(`Delete "${list.title}"?`)) {
      await runAction(() => api(`/api/lists/${id}`, { method: "DELETE" }));
    };
  }
});

// ---------- Manage Mode Toolbar ---------- 
document.getElementById("manageListsBtn").addEventListener("click", () => {
  manageMode = true;
  selectedIds.clear();
  renderLists();
});

document.getElementById("doneBtn").addEventListener("click", () => {
  manageMode = false;
  selectedIds.clear();
  renderLists();
});


// WILL UPDATE LATER -------------------- [PLACEHOLDER]
duplicateSelectedBtn.addEventListener("click", () => {
  lists.filter(l => selectedIds.has(l.id)).forEach((list, i) => duplicateList(list, i));
  selectedIds.clear();
  renderLists();
});

// -- DELETE SELECTED ------------------------------------------
deleteSelectedBtn.addEventListener("click", () => {
  const count = selectedIds.size;
  if (count === 0) return;
  document.getElementById("deleteModalTitle").textContent =
    `Delete ${count} ${count === 1 ? "List" : "Lists"}?`;
  deleteModal.show();
});

// Make the user confirm if they want to delete the selected list(s)
document.getElementById("confirmDeleteBtn").addEventListener("click", async () => {
  const ids = [...selectedIds];
  selectedIds.clear();
  deleteModal.hide();
  await runAction(async () => {
    const results = await Promise.allSettled(
      ids.map(id => api(`/api/lists/${id}`, { method: "DELETE" }))
    );

    if(results.some(r => r.status === "rejected")) {
      throw new Error("Some lists couldn't be deleted.");
    };
  });
});

// ---------- Sort ---------- 
document.getElementById("sortMenu").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-sort]");
  if (!btn) return;
  sortMode = btn.dataset.sort;
  renderLists();
});

renderLists();
loadLists();