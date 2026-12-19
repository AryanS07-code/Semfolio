// --- DEFAULT DATA ---
const defaultUsers = [
  {
    name: "Demo Student",
    userId: "student@semfolio.in",
    course: "B.Tech CS & Data Science",
    password: "1234",
    lastLogin: "Initial Demo Account"
  }
];

// --- STATE ---
// CODE_RESOURCES (data.js) = starter cards, also used as a fallback if the live database is not set up.
const CODE_RESOURCES = (window.SEMFOLIO_RESOURCES || []).map((r) => ({ ...r }));

// --- LIVE DATABASE (Firebase) ---
const FB = window.FIREBASE_CONFIG || {};
const ADMIN_EMAIL = String(window.ADMIN_EMAIL || "").trim().toLowerCase();
const cloudEnabled = Boolean(
  window.firebase && FB.apiKey && !/PASTE/i.test(FB.apiKey) && ADMIN_EMAIL && !/PASTE/i.test(ADMIN_EMAIL)
);
let db = null;
let auth = null;
if (cloudEnabled) {
  firebase.initializeApp(FB);
  db = firebase.firestore();
  auth = firebase.auth();
}
let cloudResources = [];
let cloudState = cloudEnabled ? "loading" : "off"; // loading | ready | error | off

const LOCAL_KEY = "semfolio_local_resources"; // resources a student adds in their own browser only

function readJSON(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value === null || value === undefined ? fallback : value;
  } catch (_) {
    return fallback;
  }
}
function writeJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

// Student accounts live in this browser. Admin is NEVER stored locally (it uses Firebase sign-in).
let users = (readJSON("semfolio_users", null) || defaultUsers).filter((u) => u.role !== "admin");
let currentUser = readJSON("semfolio_current_user", null);
if (currentUser && currentUser.role === "admin") currentUser = null;

// Clean up the old storage format that froze cards in the browser.
const legacyResources = readJSON("semfolio_resources", null);
if (legacyResources && localStorage.getItem(LOCAL_KEY) === null) {
  writeJSON(LOCAL_KEY, legacyResources.filter((r) => Number(r.id) > 1e12));
}
["semfolio_resources", "semfolio_seed_version", "semfolio_link_overrides", "semfolio_removed_ids"].forEach((k) =>
  localStorage.removeItem(k)
);

let localResources = readJSON(LOCAL_KEY, []);
let resources = [];

function buildResources() {
  let shared;
  if (cloudState === "ready") shared = cloudResources;
  else if (cloudState === "loading") shared = [];
  else shared = CODE_RESOURCES; // off or error
  resources = [...localResources, ...shared.map((r) => ({ ...r }))];
}
buildResources();

let savedIds = readJSON("semfolio_saved", []);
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
const seedCloudBtn = document.getElementById("seedCloudBtn");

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

// --- LOGIN HANDLER ---
loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  const idInput = document.getElementById("loginUserId").value.trim().toLowerCase();
  const passInput = document.getElementById("loginPassword").value;

  // Admin signs in through Firebase (password is kept in Firebase, not in this code)
  if (cloudEnabled && idInput === ADMIN_EMAIL) {
    try {
      await auth.signInWithEmailAndPassword(idInput, passInput);
    } catch (err) {
      loginError.textContent = "Invalid admin email or password.";
      loginError.classList.remove("hidden");
      return;
    }
    form.reset();
    authModal.classList.add("hidden");
    showToast("Welcome, Admin!");
    if (pendingOpenResourceModal) {
      pendingOpenResourceModal = false;
      resourceModal.classList.remove("hidden");
    }
    return;
  }

  const userIndex = users.findIndex(
    (u) => u.userId.toLowerCase() === idInput && u.password === passInput
  );

  if (userIndex === -1) {
    loginError.textContent = "Invalid ID/Email or Password. Try registering or use the demo login.";
    loginError.classList.remove("hidden");
    return;
  }

  users[userIndex].lastLogin = new Date().toLocaleString();
  writeJSON("semfolio_users", users);

  currentUser = users[userIndex];
  writeJSON("semfolio_current_user", currentUser);
  form.reset();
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

  const exists =
    users.some((u) => u.userId.toLowerCase() === userId.toLowerCase()) ||
    (ADMIN_EMAIL && userId.toLowerCase() === ADMIN_EMAIL);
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
  writeJSON("semfolio_users", users);

  currentUser = newUser;
  writeJSON("semfolio_current_user", currentUser);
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
  const wasAdmin = isAdmin();
  currentUser = null;
  localStorage.removeItem("semfolio_current_user");
  if (wasAdmin && auth) auth.signOut();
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
  savedCountEl.textContent = savedIds.filter((id) => resources.some((r) => r.id === id)).length;
  statTotalResources.textContent = resources.length;

  const hasActiveFilters =
    activeCourse !== "All Courses" ||
    activeSubject !== "All" ||
    activeType !== "All" ||
    showSavedOnly ||
    query.length > 0;

  resetFiltersBtn.classList.toggle("hidden", !hasActiveFilters);
  seedCloudBtn.classList.toggle(
    "hidden",
    !(cloudEnabled && isAdmin() && cloudState === "ready" && cloudResources.length === 0)
  );

  if (cloudState === "loading" && resources.length === 0) {
    resultsCountEl.textContent = "Loading library…";
    grid.innerHTML = `<div class="empty-state"><h3>Loading latest resources…</h3></div>`;
    return;
  }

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
  writeJSON("semfolio_saved", savedIds);
  renderResources();
}

// --- ADMIN: REMOVE RESOURCE / SET LINK (saved to the live database) ---
let editingLinkId = null;
const linkModal = document.getElementById("linkModal");
const linkForm = document.getElementById("linkForm");
const linkModalTitle = document.getElementById("linkModalTitle");
const adminLinkInput = document.getElementById("adminLinkInput");

const isLocalResource = (id) => localResources.some((r) => r.id === id);

async function removeResource(id) {
  if (!isAdmin()) return;
  const item = resources.find((r) => r.id === id);
  if (!item || !window.confirm(`Remove "${item.title}" from the library?`)) return;
  try {
    if (isLocalResource(id)) {
      localResources = localResources.filter((r) => r.id !== id);
      writeJSON(LOCAL_KEY, localResources);
      buildResources();
    } else {
      await db.collection("resources").doc(String(id)).delete(); // live update arrives via listener
    }
    savedIds = savedIds.filter((savedId) => savedId !== id);
    writeJSON("semfolio_saved", savedIds);
    renderResources();
    showToast("Resource removed for everyone.");
  } catch (err) {
    console.error(err);
    showToast("Could not remove. Check your connection / admin sign-in.");
  }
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

linkForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!isAdmin() || editingLinkId === null) return;
  const id = editingLinkId;
  const newLink = adminLinkInput.value.trim();
  try {
    if (isLocalResource(id)) {
      const local = localResources.find((r) => r.id === id);
      local.link = newLink;
      writeJSON(LOCAL_KEY, localResources);
      buildResources();
    } else {
      await db.collection("resources").doc(String(id)).update({ link: newLink });
    }
    linkModal.classList.add("hidden");
    editingLinkId = null;
    renderResources();
    showToast("Link saved for everyone.");
  } catch (err) {
    console.error(err);
    showToast("Could not save the link. Check your connection / admin sign-in.");
  }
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

document.getElementById("resourceForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  const newItem = {
    id: Date.now(),
    title: document.getElementById("resTitle").value.trim(),
    course: document.getElementById("resCourse").value,
    subject: document.getElementById("resSubject").value,
    type: document.getElementById("resType").value,
    link: document.getElementById("resLink").value.trim()
  };

  if (isAdmin() && cloudEnabled) {
    // Admin: publish to the shared live library
    try {
      const minOrder = Math.min(0, ...cloudResources.map((r) => Number(r.order) || 0));
      await db.collection("resources").doc(String(newItem.id)).set({ ...newItem, order: minOrder - 1 });
      form.reset();
      resourceModal.classList.add("hidden");
      showToast("Resource published for everyone!");
    } catch (err) {
      console.error(err);
      showToast("Could not publish. Check your connection / admin sign-in.");
    }
    return;
  }

  // Student: saved only in their own browser
  localResources.unshift(newItem);
  writeJSON(LOCAL_KEY, localResources);
  buildResources();
  form.reset();
  resourceModal.classList.add("hidden");
  renderResources();
  showToast("Resource added to your library (visible only to you).");
});

// --- ADMIN: upload the starter cards from data.js into the empty live database (one time) ---
seedCloudBtn.addEventListener("click", async () => {
  if (!isAdmin() || !cloudEnabled) return;
  try {
    const batch = db.batch();
    CODE_RESOURCES.forEach((r, i) => {
      batch.set(db.collection("resources").doc(String(r.id)), { ...r, order: i });
    });
    await batch.commit();
    showToast("Starter cards uploaded to the live library.");
  } catch (err) {
    console.error(err);
    showToast("Upload failed. Check your Firestore rules and admin sign-in.");
  }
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

if (cloudEnabled) {
  // Live library: every change the admin makes appears here instantly for all visitors.
  db.collection("resources").onSnapshot(
    (snap) => {
      cloudResources = snap.docs
        .map((d) => d.data())
        .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
      cloudState = "ready";
      buildResources();
      renderResources();
    },
    (err) => {
      console.error("Live library error:", err);
      cloudState = "error";
      buildResources();
      renderResources();
      showToast("Live library unavailable — showing the saved copy.");
    }
  );

  // Admin session (real Firebase sign-in)
  auth.onAuthStateChanged((user) => {
    if (user && user.email && user.email.toLowerCase() === ADMIN_EMAIL) {
      currentUser = { name: "Admin", userId: user.email, course: "Administrator", role: "admin" };
    } else if (currentUser && currentUser.role === "admin") {
      currentUser = null;
    }
    syncAuthUI();
  });
}
