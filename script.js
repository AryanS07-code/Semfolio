// --- DEFAULT DATA ---
const defaultUsers = [
  {
    name: "Demo Student",
    userId: "student@semfolio.in",
    course: "B.Tech CS & Data Science",
    password: "1234",
    lastLogin: "Initial Demo Account"
  },
  {
    name: "Admin",
    userId: "admin@semfolio.in",
    course: "Administrator",
    password: "admin123",
    role: "admin",
    lastLogin: "Initial Admin Account"
  }
];

const defaultResources = [
  {
    id: 1,
    title: "Unit 1 & 2: Arrays, Linked Lists & Complexity",
    course: "B.Tech CS & Data Science",
    subject: "DSA",
    type: "Notes",
    link: "https://example.com/dsa-notes"
  },
  {
    id: 2,
    title: "End-Semester Previous Year Paper (2024–2025)",
    course: "B.Tech CSE / IT",
    subject: "DSA",
    type: "PYQ",
    link: "https://example.com/dsa-pyq"
  },
  {
    id: 3,
    title: "SQL Queries & Normalization Lab Manual",
    course: "BCA / MCA",
    subject: "DBMS",
    type: "Lab",
    link: "https://example.com/dbms-lab"
  },
  {
    id: 4,
    title: "CPU Scheduling & Deadlocks Complete Notes",
    course: "B.Tech CSE / IT",
    subject: "OS",
    type: "Notes",
    link: "https://example.com/os-notes"
  },
  {
    id: 5,
    title: "Random Variables & Bayes Theorem Solved PYQs",
    course: "B.Tech CS & Data Science",
    subject: "Probability",
    type: "PYQ",
    link: "https://example.com/prob-pyq"
  },
  {
    id: 6,
    title: "Statics, Friction & Trusses Formula Sheet",
    course: "B.Tech Mechanical / Civil",
    subject: "Mechanics",
    type: "Notes",
    link: "https://example.com/mechanics-notes"
  },
  {
    id: 7,
    title: "OOPM Previous Year Question Paper (PYQ)",
    course: "B.Tech CS & Data Science",
    subject: "OOPM",
    type: "PYQ",
    link: ""
  },
  {
    id: 8,
    title: "CD304 DBMS Previous Year Question Paper (Dec 2024 & Dec 2025)",
    course: "B.Tech CS & Data Science",
    subject: "DBMS",
    type: "PYQ",
    link: ""
  }
];

// --- STATE ---
let users = JSON.parse(localStorage.getItem("semfolio_users")) || defaultUsers;
// Make sure the admin account exists for returning visitors
if (!users.some((u) => u.role === "admin")) {
  users.push(defaultUsers.find((u) => u.role === "admin"));
  localStorage.setItem("semfolio_users", JSON.stringify(users));
}
let currentUser = JSON.parse(localStorage.getItem("semfolio_current_user")) || null;
let resources = JSON.parse(localStorage.getItem("semfolio_resources")) || defaultResources.map((r) => ({ ...r }));

// One-time seed update: drop the earlier demo PYQs (ids 7-13) and add the OOPM + DBMS PYQ cards.
// Runs once, so resources an admin removes later stay removed.
if (localStorage.getItem("semfolio_seed_version") !== "2") {
  resources = resources.filter((r) => r.id < 7 || r.id > 13);
  defaultResources
    .filter((d) => d.id >= 7)
    .forEach((d) => resources.push({ ...d }));
  localStorage.setItem("semfolio_resources", JSON.stringify(resources));
  localStorage.setItem("semfolio_seed_version", "2");
}
// Links written in defaultResources (the code you push to GitHub) fill in any card whose link is still empty
// in this browser, so a link added in the code shows up for every visitor.
let linksSynced = false;
defaultResources.forEach((def) => {
  const stored = resources.find((r) => r.id === def.id);
  if (stored && def.link && def.link.trim() && !(stored.link && stored.link.trim())) {
    stored.link = def.link;
    linksSynced = true;
  }
});
if (linksSynced) localStorage.setItem("semfolio_resources", JSON.stringify(resources));
let savedIds = JSON.parse(localStorage.getItem("semfolio_saved")) || [];
let activeSubject = "All";
let activeType = "All";
let activeCourse = "All Courses";
let showSavedOnly = false;
let pendingOpenResourceModal = false;
let toastTimer = null;

// --- DOM ELEMENTS ---
const guestActions = document.getElementById("guestActions");
const userActions = document.getElementById("userActions");
const welcomeUser = document.getElementById("welcomeUser");

const mobileMenuBtn = document.getElementById("mobileMenuBtn");
const mobileDrawer = document.getElementById("mobileDrawer");
const mobileGuestActions = document.getElementById("mobileGuestActions");
const mobileUserActions = document.getElementById("mobileUserActions");
const mobileWelcomeUser = document.getElementById("mobileWelcomeUser");

const authModal = document.getElementById("authModal");
const loginTabBtn = document.getElementById("loginTabBtn");
const registerTabBtn = document.getElementById("registerTabBtn");
const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");
const loginError = document.getElementById("loginError");
const regError = document.getElementById("regError");

const resourceModal = document.getElementById("resourceModal");

const courseSelect = document.getElementById("courseSelect");
const searchInput = document.getElementById("searchInput");
const savedToggleBtn = document.getElementById("savedToggleBtn");
const savedCountEl = document.getElementById("savedCount");
const filterBtns = document.querySelectorAll(".filter-btn");
const typeBtns = document.querySelectorAll(".type-btn");
const courseTiles = document.querySelectorAll(".course-tile");
const resultsCountEl = document.getElementById("resultsCount");
const resetFiltersBtn = document.getElementById("resetFiltersBtn");
const grid = document.getElementById("resourceGrid");

const statTotalResources = document.getElementById("statTotalResources");
const statRegisteredUsers = document.getElementById("statRegisteredUsers");
const toastEl = document.getElementById("toast");

// --- HELPERS ---
function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
  } catch (_) {
    // Fall through to safe anchor
  }
  return "#resources";
}

function isAdmin() {
  return Boolean(currentUser && currentUser.role === "admin");
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.add("hidden");
  }, 2800);
}

function switchAuthTab(tab) {
  const isLogin = tab === "login";
  loginTabBtn.classList.toggle("active", isLogin);
  registerTabBtn.classList.toggle("active", !isLogin);
  loginForm.classList.toggle("hidden", !isLogin);
  registerForm.classList.toggle("hidden", isLogin);
  loginError.classList.add("hidden");
  regError.classList.add("hidden");
}

function openAuthModal(tab = "login") {
  switchAuthTab(tab);
  authModal.classList.remove("hidden");
}

function openResourceWorkflow() {
  if (!currentUser) {
    pendingOpenResourceModal = true;
    openAuthModal("login");
    showToast("Sign in first to add a new resource.");
    return;
  }
  resourceModal.classList.remove("hidden");
}

function closeMobileDrawer() {
  mobileDrawer.classList.add("hidden");
  mobileMenuBtn.setAttribute("aria-expanded", "false");
}

// --- HEADER & MOBILE MENU ---
mobileMenuBtn.addEventListener("click", () => {
  const isHidden = mobileDrawer.classList.toggle("hidden");
  mobileMenuBtn.setAttribute("aria-expanded", String(!isHidden));
});

document.querySelectorAll(".mobile-nav-link").forEach((link) => {
  link.addEventListener("click", closeMobileDrawer);
});

// --- AUTH MODAL & TRIGGERS ---
loginTabBtn.addEventListener("click", () => switchAuthTab("login"));
registerTabBtn.addEventListener("click", () => switchAuthTab("register"));

document.getElementById("openLoginBtn").addEventListener("click", () => openAuthModal("login"));
document.getElementById("openRegisterBtn").addEventListener("click", () => openAuthModal("register"));
document.getElementById("mobileLoginBtn").addEventListener("click", () => {
  closeMobileDrawer();
  openAuthModal("login");
});
document.getElementById("mobileRegisterBtn").addEventListener("click", () => {
  closeMobileDrawer();
  openAuthModal("register");
});
document.getElementById("footerLoginBtn").addEventListener("click", () => openAuthModal("login"));
document.getElementById("footerRegisterBtn").addEventListener("click", () => openAuthModal("register"));
document.getElementById("ctaAuthBtn").addEventListener("click", () => openAuthModal("login"));
document.getElementById("closeAuthModalBtn").addEventListener("click", () => {
  pendingOpenResourceModal = false;
  authModal.classList.add("hidden");
});

document.getElementById("fillDemoBtn").addEventListener("click", () => {
  document.getElementById("loginUserId").value = "student@semfolio.in";
  document.getElementById("loginPassword").value = "1234";
  loginError.classList.add("hidden");
});

document.getElementById("fillAdminBtn").addEventListener("click", () => {
  document.getElementById("loginUserId").value = "admin@semfolio.in";
  document.getElementById("loginPassword").value = "admin123";
  loginError.classList.add("hidden");
});

// --- LOGIN HANDLER ---
loginForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const idInput = document.getElementById("loginUserId").value.trim().toLowerCase();
  const passInput = document.getElementById("loginPassword").value;

  const userIndex = users.findIndex(
    (u) => u.userId.toLowerCase() === idInput && u.password === passInput
  );

  if (userIndex === -1) {
    loginError.textContent = "Invalid ID/Email or Password. Try registering or use the demo login.";
    loginError.classList.remove("hidden");
    return;
  }

  users[userIndex].lastLogin = new Date().toLocaleString();
  localStorage.setItem("semfolio_users", JSON.stringify(users));

  currentUser = users[userIndex];
  localStorage.setItem("semfolio_current_user", JSON.stringify(currentUser));
  e.target.reset();
  authModal.classList.add("hidden");
  syncAuthUI();
  showToast(`Welcome back, ${currentUser.name}!`);

  if (pendingOpenResourceModal) {
    pendingOpenResourceModal = false;
    resourceModal.classList.remove("hidden");
  }
});

// --- REGISTER HANDLER ---
registerForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = document.getElementById("regName").value.trim();
  const userId = document.getElementById("regUserId").value.trim();
  const course = document.getElementById("regCourse").value;
  const password = document.getElementById("regPassword").value;

  const exists = users.some((u) => u.userId.toLowerCase() === userId.toLowerCase());
  if (exists) {
    regError.textContent = "This Email or Enrollment ID is already registered. Please sign in.";
    regError.classList.remove("hidden");
    return;
  }

  const newUser = {
    name,
    userId,
    course,
    password,
    lastLogin: new Date().toLocaleString()
  };

  users.unshift(newUser);
  localStorage.setItem("semfolio_users", JSON.stringify(users));

  currentUser = newUser;
  localStorage.setItem("semfolio_current_user", JSON.stringify(currentUser));
  e.target.reset();
  authModal.classList.add("hidden");
  syncAuthUI();
  showToast(`Account created! Welcome, ${currentUser.name}.`);

  if (pendingOpenResourceModal) {
    pendingOpenResourceModal = false;
    resourceModal.classList.remove("hidden");
  }
});

// --- LOGOUT ---
function handleLogout() {
  currentUser = null;
  localStorage.removeItem("semfolio_current_user");
  closeMobileDrawer();
  syncAuthUI();
  showToast("Signed out of student portal.");
}

document.getElementById("logoutBtn").addEventListener("click", handleLogout);
document.getElementById("mobileLogoutBtn").addEventListener("click", handleLogout);

// --- SYNC AUTH UI & STATS ---
function syncAuthUI() {
  const isLoggedIn = Boolean(currentUser);

  guestActions.classList.toggle("hidden", isLoggedIn);
  userActions.classList.toggle("hidden", !isLoggedIn);
  mobileGuestActions.classList.toggle("hidden", isLoggedIn);
  mobileUserActions.classList.toggle("hidden", !isLoggedIn);

  if (isLoggedIn) {
    const label = isAdmin() ? `${currentUser.name} (Admin)` : `${currentUser.name} (${currentUser.course})`;
    welcomeUser.textContent = label;
    mobileWelcomeUser.textContent = label;
  }

  statRegisteredUsers.textContent = users.length;
  statTotalResources.textContent = resources.length;
  renderResources();
}

// --- FILTER HELPERS ---
function syncCourseSelectionUI() {
  courseSelect.value = activeCourse;
  courseTiles.forEach((tile) => {
    tile.classList.toggle("selected", tile.dataset.course === activeCourse);
  });
}

function syncSubjectUI() {
  filterBtns.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.subject === activeSubject);
  });
}

function syncTypeUI() {
  typeBtns.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.type === activeType);
  });
}

function resetAllFilters() {
  activeCourse = "All Courses";
  activeSubject = "All";
  activeType = "All";
  showSavedOnly = false;
  searchInput.value = "";
  savedToggleBtn.classList.remove("active");
  syncCourseSelectionUI();
  syncSubjectUI();
  syncTypeUI();
  renderResources();
}

// --- RENDER RESOURCES ---
function renderResources() {
  const query = searchInput.value.toLowerCase().trim();
  savedCountEl.textContent = savedIds.length;
  statTotalResources.textContent = resources.length;

  const hasActiveFilters =
    activeCourse !== "All Courses" ||
    activeSubject !== "All" ||
    activeType !== "All" ||
    showSavedOnly ||
    query.length > 0;

  resetFiltersBtn.classList.toggle("hidden", !hasActiveFilters);

  const filtered = resources.filter((item) => {
    const matchesCourse = activeCourse === "All Courses" || item.course === activeCourse;
    const matchesSubject = activeSubject === "All" || item.subject === activeSubject;
    const matchesType = activeType === "All" || item.type === activeType;
    const matchesSaved = !showSavedOnly || savedIds.includes(item.id);
    const matchesQuery =
      item.title.toLowerCase().includes(query) ||
      item.subject.toLowerCase().includes(query) ||
      item.course.toLowerCase().includes(query) ||
      item.type.toLowerCase().includes(query);
    return matchesCourse && matchesSubject && matchesType && matchesSaved && matchesQuery;
  });

  resultsCountEl.textContent = `Showing ${filtered.length} of ${resources.length} resources`;

  if (filtered.length === 0) {
    grid.innerHTML = `
      <div class="empty-state">
        <h3>No matching resources found</h3>
        <p>Try clearing a subject or branch filter, or add a new resource link.</p>
        <button class="btn-outline" type="button" onclick="resetAllFilters()">Reset Filters</button>
      </div>
    `;
    return;
  }

  grid.innerHTML = filtered
    .map((item) => {
      const isSaved = savedIds.includes(item.id);
      const hasLink = Boolean(item.link && item.link.trim());
      const href = safeUrl(item.link);
      const admin = isAdmin();
      const safeTypeClass = ["Notes", "PYQ", "Lab"].includes(item.type) ? item.type : "Notes";
      return `
        <article class="card">
          <div>
            <div class="card-top">
              <span class="badge ${safeTypeClass}">${escapeHtml(item.type)}</span>
              <button
                class="bookmark-btn ${isSaved ? "saved" : ""}"
                type="button"
                onclick="toggleSave(${Number(item.id)})"
                title="${isSaved ? "Remove bookmark" : "Bookmark resource"}"
                aria-label="${isSaved ? "Remove bookmark" : "Bookmark resource"}"
              >
                ${isSaved ? "★" : "☆"}
              </button>
            </div>
            <h3>${escapeHtml(item.title)}</h3>
            <div class="card-meta-tags">
              <span class="meta-chip">${escapeHtml(item.subject)}</span>
              <span class="meta-chip course-chip">${escapeHtml(item.course)}</span>
            </div>
          </div>
          <div class="card-actions">
            ${
              hasLink
                ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" class="card-link">Open Resource ↗</a>
                   <button
                     class="copy-btn"
                     type="button"
                     onclick="copyResourceLink('${escapeHtml(href)}')"
                     title="Copy link"
                   >Copy</button>`
                : `<span class="card-link disabled">Link coming soon</span>`
            }
          </div>
          ${
            admin
              ? `<div class="admin-actions">
                   <button class="admin-btn" type="button" onclick="openLinkModal(${Number(item.id)})">
                     ${hasLink ? "✎ Edit Link" : "+ Add Link"}
                   </button>
                   <button class="admin-btn remove-btn" type="button" onclick="removeResource(${Number(item.id)})">
                     🗑 Remove
                   </button>
                 </div>`
              : ""
          }
        </article>
      `;
    })
    .join("");
}

function toggleSave(id) {
  const wasSaved = savedIds.includes(id);
  if (wasSaved) {
    savedIds = savedIds.filter((savedId) => savedId !== id);
    showToast("Removed from saved bookmarks.");
  } else {
    savedIds.push(id);
    showToast("Resource bookmarked for exam prep.");
  }
  localStorage.setItem("semfolio_saved", JSON.stringify(savedIds));
  renderResources();
}

// --- ADMIN: REMOVE RESOURCE / SET LINK ---
let editingLinkId = null;
const linkModal = document.getElementById("linkModal");
const linkForm = document.getElementById("linkForm");
const linkModalTitle = document.getElementById("linkModalTitle");
const adminLinkInput = document.getElementById("adminLinkInput");

function removeResource(id) {
  if (!isAdmin()) return;
  const item = resources.find((r) => r.id === id);
  if (!item || !window.confirm(`Remove "${item.title}" from the library?`)) return;
  resources = resources.filter((r) => r.id !== id);
  savedIds = savedIds.filter((savedId) => savedId !== id);
  localStorage.setItem("semfolio_resources", JSON.stringify(resources));
  localStorage.setItem("semfolio_saved", JSON.stringify(savedIds));
  renderResources();
  showToast("Resource removed.");
}

function openLinkModal(id) {
  if (!isAdmin()) return;
  const item = resources.find((r) => r.id === id);
  if (!item) return;
  editingLinkId = id;
  linkModalTitle.textContent = item.link ? "Edit Resource Link" : "Add Resource Link";
  document.getElementById("linkModalResource").textContent = item.title;
  adminLinkInput.value = item.link || "";
  linkModal.classList.remove("hidden");
  adminLinkInput.focus();
}

linkForm.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!isAdmin() || editingLinkId === null) return;
  const item = resources.find((r) => r.id === editingLinkId);
  if (!item) return;
  item.link = adminLinkInput.value.trim();
  localStorage.setItem("semfolio_resources", JSON.stringify(resources));
  linkModal.classList.add("hidden");
  editingLinkId = null;
  renderResources();
  showToast("Resource link saved.");
});

document.getElementById("closeLinkModalBtn").addEventListener("click", () => {
  linkModal.classList.add("hidden");
});

function copyResourceLink(url) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(() => {
      showToast("Resource link copied to clipboard.");
    });
  } else {
    showToast("Link ready: " + url);
  }
}

// --- FILTER & NAVIGATION LISTENERS ---
courseSelect.addEventListener("change", (e) => {
  activeCourse = e.target.value;
  syncCourseSelectionUI();
  renderResources();
});

courseTiles.forEach((tile) => {
  tile.addEventListener("click", () => {
    const chosen = tile.dataset.course;
    activeCourse = activeCourse === chosen ? "All Courses" : chosen;
    syncCourseSelectionUI();
    renderResources();
    document.getElementById("resources").scrollIntoView({ behavior: "smooth" });
  });
});

filterBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    activeSubject = btn.dataset.subject;
    syncSubjectUI();
    renderResources();
  });
});

typeBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    activeType = btn.dataset.type;
    syncTypeUI();
    renderResources();
  });
});

document.querySelectorAll("[data-footer-subject]").forEach((link) => {
  link.addEventListener("click", () => {
    activeSubject = link.dataset.footerSubject;
    syncSubjectUI();
    renderResources();
  });
});

searchInput.addEventListener("input", renderResources);

savedToggleBtn.addEventListener("click", () => {
  showSavedOnly = !showSavedOnly;
  savedToggleBtn.classList.toggle("active", showSavedOnly);
  renderResources();
});

resetFiltersBtn.addEventListener("click", resetAllFilters);

// --- ADD RESOURCE MODAL ---
document.getElementById("openModalBtn").addEventListener("click", openResourceWorkflow);
document.getElementById("libraryAddBtn").addEventListener("click", openResourceWorkflow);
document.getElementById("heroPortalBtn").addEventListener("click", openResourceWorkflow);
document.getElementById("footerAddBtn").addEventListener("click", openResourceWorkflow);
document.getElementById("mobileAddResourceBtn").addEventListener("click", () => {
  closeMobileDrawer();
  openResourceWorkflow();
});

document.getElementById("closeModalBtn").addEventListener("click", () => {
  resourceModal.classList.add("hidden");
});

document.getElementById("resourceForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const newItem = {
    id: Date.now(),
    title: document.getElementById("resTitle").value.trim(),
    course: document.getElementById("resCourse").value,
    subject: document.getElementById("resSubject").value,
    type: document.getElementById("resType").value,
    link: document.getElementById("resLink").value.trim()
  };
  resources.unshift(newItem);
  localStorage.setItem("semfolio_resources", JSON.stringify(resources));
  e.target.reset();
  resourceModal.classList.add("hidden");
  renderResources();
  showToast("Resource added to library!");
});

// --- MODAL BACKDROP & ESCAPE CLOSE ---
[authModal, resourceModal, linkModal].forEach((modalEl) => {
  modalEl.addEventListener("click", (e) => {
    if (e.target === modalEl) {
      modalEl.classList.add("hidden");
      pendingOpenResourceModal = false;
    }
  });
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    authModal.classList.add("hidden");
    resourceModal.classList.add("hidden");
    linkModal.classList.add("hidden");
    pendingOpenResourceModal = false;
  }
});

// --- INIT ---
document.getElementById("footerYear").textContent = new Date().getFullYear();
syncAuthUI();
syncCourseSelectionUI();
renderResources();
