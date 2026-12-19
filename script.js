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

const NEW_DAYS = 7; // cards published in the last 7 days get a NEW badge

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

// Accounts now live in Firebase (shared across devices). Remove the old browser-only data.
[
  "semfolio_users", "semfolio_current_user", "semfolio_local_resources", "semfolio_resources",
  "semfolio_seed_version", "semfolio_link_overrides", "semfolio_removed_ids"
].forEach((k) => localStorage.removeItem(k));

let currentUser = null; // set by Firebase sign-in
let submissions = []; // admin: every submission, student: only their own
let unsubscribeSubmissions = null;
let registeringProfile = null; // name/course while a new account is being created
let announceLogin = false;
let resources = [];

function buildResources() {
  resources = cloudState === "loading" ? [] : (cloudState === "ready" ? cloudResources : CODE_RESOURCES).map((r) => ({ ...r }));
}
function isNew(item) {
  return Boolean(item.createdAt) && Date.now() - Number(item.createdAt) < NEW_DAYS * 86400000;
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
const submissionsBtn = document.getElementById("submissionsBtn");
const submissionsBadge = document.getElementById("submissionsBadge");
const submissionsModal = document.getElementById("submissionsModal");
const submissionsList = document.getElementById("submissionsList");
const resourceModalTitle = document.getElementById("resourceModalTitle");
const resourceModalNote = document.getElementById("resourceModalNote");
const resourceSubmitBtn = document.getElementById("resourceSubmitBtn");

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
  if (!cloudEnabled) {
    showToast("Contributions are unavailable right now.");
    return;
  }
  if (!currentUser) {
    pendingOpenResourceModal = true;
    openAuthModal("login");
    showToast("Sign in first to add a new resource.");
    return;
  }
  if (isAdmin()) {
    resourceModalTitle.textContent = "Add Study Resource";
    resourceModalNote.textContent = "As admin, this is published for everyone immediately.";
    resourceSubmitBtn.textContent = "Publish Resource";
  } else {
    resourceModalTitle.textContent = "Suggest a Resource";
    resourceModalNote.textContent = "The admin reviews every suggestion. Approved ones appear in the library for everyone.";
    resourceSubmitBtn.textContent = "Submit for Review";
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

// --- ACCOUNT HELPERS ---
// Enrollment IDs are turned into a private pseudo-email so Firebase can sign the student in.
function toAuthEmail(raw) {
  const v = String(raw).trim().toLowerCase().replace(/\s+/g, "");
  return v.includes("@") ? v : `${v}@students.semfolio.app`;
}

function authMessage(err) {
  switch (err && err.code) {
    case "auth/email-already-in-use":
      return "This Email/ID is already registered. Please sign in.";
    case "auth/weak-password":
      return "Password must be at least 6 characters.";
    case "auth/invalid-email":
      return "That Email/ID isn't valid. Use a full email, or letters and numbers only.";
    case "auth/invalid-credential":
    case "auth/invalid-login-credentials":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Invalid Email/ID or password.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a few minutes and try again.";
    case "auth/network-request-failed":
      return "Network problem. Check your connection and try again.";
    default:
      return "Something went wrong. Please try again.";
  }
}

document.getElementById("forgotPasswordBtn").addEventListener("click", async () => {
  const raw = document.getElementById("loginUserId").value.trim();
  if (!cloudEnabled) return;
  if (!raw.includes("@")) {
    loginError.textContent = "Type your email address above first. Password reset needs an email, not an enrollment ID.";
    loginError.classList.remove("hidden");
    return;
  }
  try {
    await auth.sendPasswordResetEmail(raw.toLowerCase());
    loginError.classList.add("hidden");
    showToast("Password reset email sent. Check your inbox and spam folder.");
  } catch (err) {
    loginError.textContent = authMessage(err);
    loginError.classList.remove("hidden");
  }
});

// --- LOGIN HANDLER ---
loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  if (!cloudEnabled) {
    loginError.textContent = "Sign-in is unavailable right now. Please try again later.";
    loginError.classList.remove("hidden");
    return;
  }
  const email = toAuthEmail(document.getElementById("loginUserId").value);
  const password = document.getElementById("loginPassword").value;
  announceLogin = true;
  try {
    await auth.signInWithEmailAndPassword(email, password);
  } catch (err) {
    announceLogin = false;
    loginError.textContent = authMessage(err);
    loginError.classList.remove("hidden");
    return;
  }
  form.reset();
  loginError.classList.add("hidden");
  authModal.classList.add("hidden");
});

// --- REGISTER HANDLER ---
registerForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  if (!cloudEnabled) {
    regError.textContent = "Registration is unavailable right now. Please try again later.";
    regError.classList.remove("hidden");
    return;
  }
  const name = document.getElementById("regName").value.trim();
  const course = document.getElementById("regCourse").value;
  const password = document.getElementById("regPassword").value;
  const email = toAuthEmail(document.getElementById("regUserId").value);

  registeringProfile = { name, course };
  announceLogin = true;
  try {
    const cred = await auth.createUserWithEmailAndPassword(email, password);
    try {
      await db.collection("users").doc(cred.user.uid).set({ name, course, email, createdAt: Date.now() });
    } catch (profileErr) {
      console.error("Could not save profile:", profileErr);
    }
  } catch (err) {
    announceLogin = false;
    registeringProfile = null;
    regError.textContent = authMessage(err);
    regError.classList.remove("hidden");
    return;
  }
  registeringProfile = null;
  form.reset();
  regError.classList.add("hidden");
  authModal.classList.add("hidden");
});

// --- LOGOUT ---
function handleLogout() {
  currentUser = null;
  if (auth) auth.signOut();
  stopSubmissionsListener();
  submissions = [];
  closeMobileDrawer();
  syncAuthUI();
  showToast("Signed out.");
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
  submissionsBtn.classList.toggle("hidden", !isLoggedIn);

  if (isLoggedIn) {
    const label = isAdmin() || !currentUser.course ? `${currentUser.name}${isAdmin() ? " (Admin)" : ""}` : `${currentUser.name} (${currentUser.course})`;
    welcomeUser.textContent = label;
    mobileWelcomeUser.textContent = label;
  }

  renderResources();
  renderSubmissionsUI();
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
  statRegisteredUsers.textContent = resources.filter(isNew).length;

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
              <div class="card-badges">
                <span class="badge ${safeTypeClass}">${escapeHtml(item.type)}</span>
                ${isNew(item) ? '<span class="badge-new">NEW</span>' : ""}
              </div>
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

async function removeResource(id) {
  if (!isAdmin()) return;
  const item = resources.find((r) => r.id === id);
  if (!item || !window.confirm(`Remove "${item.title}" from the library?`)) return;
  try {
    await db.collection("resources").doc(String(id)).delete(); // live update arrives via listener
    savedIds = savedIds.filter((savedId) => savedId !== id);
    writeJSON("semfolio_saved", savedIds);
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
  try {
    await db.collection("resources").doc(String(id)).update({ link: adminLinkInput.value.trim() });
    linkModal.classList.add("hidden");
    editingLinkId = null;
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
  if (!currentUser || !cloudEnabled) return;
  const form = e.target;
  const now = Date.now();
  const item = {
    title: document.getElementById("resTitle").value.trim(),
    course: document.getElementById("resCourse").value,
    subject: document.getElementById("resSubject").value,
    type: document.getElementById("resType").value,
    link: document.getElementById("resLink").value.trim()
  };

  try {
    if (isAdmin()) {
      // Admin: publish straight to the shared library
      const minOrder = Math.min(0, ...cloudResources.map((r) => Number(r.order) || 0));
      await db.collection("resources").doc(String(now)).set({ id: now, ...item, order: minOrder - 1, createdAt: now });
      showToast("Resource published for everyone!");
    } else {
      // Student: goes to the admin's review queue
      await db.collection("submissions").doc(String(now)).set({
        ...item,
        status: "pending",
        submittedBy: currentUser.uid,
        submitterName: currentUser.name,
        submitterEmail: currentUser.userId,
        createdAt: now
      });
      showToast("Submitted! The admin will review it soon.");
    }
    form.reset();
    resourceModal.classList.add("hidden");
  } catch (err) {
    console.error(err);
    showToast("Could not save. Check your connection and try again.");
  }
});

// --- SUBMISSIONS (student: my submissions, admin: review queue) ---
function stopSubmissionsListener() {
  if (unsubscribeSubmissions) {
    unsubscribeSubmissions();
    unsubscribeSubmissions = null;
  }
}

function startSubmissionsListener() {
  stopSubmissionsListener();
  if (!cloudEnabled || !currentUser) return;
  const col = db.collection("submissions");
  const query = isAdmin() ? col : col.where("submittedBy", "==", currentUser.uid);
  unsubscribeSubmissions = query.onSnapshot(
    (snap) => {
      submissions = snap.docs
        .map((d) => ({ ...d.data(), docId: d.id }))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      renderSubmissionsUI();
    },
    (err) => console.error("Submissions listener error:", err)
  );
}

function renderSubmissionsUI() {
  const pending = submissions.filter((s) => s.status === "pending").length;
  submissionsBtn.firstElementChild.textContent = isAdmin() ? "Review Submissions" : "My Submissions";
  submissionsBadge.textContent = pending;
  submissionsBadge.classList.toggle("hidden", pending === 0);
  if (!submissionsModal.classList.contains("hidden")) renderSubmissionsList();
}

function renderSubmissionsList() {
  const admin = isAdmin();
  document.getElementById("submissionsTitle").textContent = admin ? "Student Submissions" : "My Submissions";
  document.getElementById("submissionsSub").textContent = admin
    ? "Approve to publish a resource for everyone, or reject it."
    : "Resources you suggested. Approved ones now appear in the library.";

  if (submissions.length === 0) {
    submissionsList.innerHTML = `<div class="empty-state"><h3>No submissions yet</h3><p>${
      admin ? "New student suggestions will show up here." : "Use “+ Add Resource” to suggest one."
    }</p></div>`;
    return;
  }

  const order = { pending: 0, approved: 1, rejected: 2 };
  const sorted = [...submissions].sort(
    (a, b) => (order[a.status] ?? 3) - (order[b.status] ?? 3) || (b.createdAt || 0) - (a.createdAt || 0)
  );

  submissionsList.innerHTML = sorted
    .map((s) => {
      const status = ["pending", "approved", "rejected"].includes(s.status) ? s.status : "pending";
      const id = escapeHtml(s.docId);
      return `
        <div class="sub-item">
          <div class="sub-main">
            <div class="sub-title">${escapeHtml(s.title)}</div>
            <div class="card-meta-tags">
              <span class="meta-chip">${escapeHtml(s.subject)}</span>
              <span class="meta-chip">${escapeHtml(s.type)}</span>
              <span class="meta-chip course-chip">${escapeHtml(s.course)}</span>
            </div>
            ${admin ? `<div class="sub-by">From ${escapeHtml(s.submitterName || "Student")} · ${escapeHtml(s.submitterEmail || "")}</div>` : ""}
            <a class="sub-link" href="${escapeHtml(safeUrl(s.link))}" target="_blank" rel="noopener noreferrer">Open link ↗</a>
          </div>
          <div class="sub-side">
            <span class="status-chip ${status}">${status}</span>
            ${
              admin
                ? `<div class="sub-actions">
                     ${status === "pending" ? `<button class="admin-btn approve-btn" type="button" data-action="approve" data-id="${id}">✓ Approve</button>
                     <button class="admin-btn remove-btn" type="button" data-action="reject" data-id="${id}">✕ Reject</button>` : `<button class="admin-btn" type="button" data-action="delete" data-id="${id}">Delete</button>`}
                   </div>`
                : ""
            }
          </div>
        </div>`;
    })
    .join("");
}

async function approveSubmission(docId) {
  const sub = submissions.find((x) => x.docId === docId);
  if (!isAdmin() || !sub || sub.status !== "pending") return;
  const now = Date.now();
  const minOrder = Math.min(0, ...cloudResources.map((r) => Number(r.order) || 0));
  const batch = db.batch();
  batch.set(db.collection("resources").doc(String(now)), {
    id: now,
    title: sub.title,
    course: sub.course,
    subject: sub.subject,
    type: sub.type,
    link: sub.link,
    order: minOrder - 1,
    createdAt: now
  });
  batch.update(db.collection("submissions").doc(docId), { status: "approved", reviewedAt: now });
  await batch.commit();
  showToast("Approved and published for everyone.");
}

submissionsList.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn || !isAdmin()) return;
  const { action, id } = btn.dataset;
  btn.disabled = true;
  try {
    if (action === "approve") await approveSubmission(id);
    else if (action === "reject") {
      await db.collection("submissions").doc(id).update({ status: "rejected", reviewedAt: Date.now() });
      showToast("Submission rejected.");
    } else if (action === "delete") {
      await db.collection("submissions").doc(id).delete();
    }
  } catch (err) {
    console.error(err);
    btn.disabled = false;
    showToast("Action failed. Check your connection / admin sign-in.");
  }
});

submissionsBtn.addEventListener("click", () => {
  renderSubmissionsList();
  submissionsModal.classList.remove("hidden");
});
document.getElementById("closeSubmissionsBtn").addEventListener("click", () => {
  submissionsModal.classList.add("hidden");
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
[authModal, resourceModal, linkModal, submissionsModal].forEach((modalEl) => {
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
    submissionsModal.classList.add("hidden");
    pendingOpenResourceModal = false;
  }
});

// --- INIT ---
document.getElementById("footerYear").textContent = new Date().getFullYear();
syncAuthUI();
syncCourseSelectionUI();
renderResources();

if (cloudEnabled) {
  // Live library: every change appears here instantly for all visitors.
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

  // Real accounts (shared across devices) via Firebase Authentication
  auth.onAuthStateChanged(async (user) => {
    stopSubmissionsListener();
    if (!user) {
      currentUser = null;
      submissions = [];
      syncAuthUI();
      return;
    }

    const email = String(user.email || "").toLowerCase();
    if (email === ADMIN_EMAIL) {
      currentUser = { uid: user.uid, name: "Admin", userId: user.email, course: "Administrator", role: "admin" };
    } else {
      let profile = registeringProfile;
      if (!profile) {
        try {
          const snap = await db.collection("users").doc(user.uid).get();
          if (snap.exists) profile = snap.data();
        } catch (err) {
          console.error("Could not load profile:", err);
        }
      }
      currentUser = {
        uid: user.uid,
        name: (profile && profile.name) || email.split("@")[0],
        userId: user.email,
        course: (profile && profile.course) || "",
        role: "student"
      };
    }

    syncAuthUI();
    startSubmissionsListener();

    if (announceLogin) {
      announceLogin = false;
      showToast(`Welcome, ${currentUser.name}!`);
    }
    if (pendingOpenResourceModal) {
      pendingOpenResourceModal = false;
      openResourceWorkflow();
    }
  });
}
