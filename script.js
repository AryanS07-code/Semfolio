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
  }
];

// --- STATE ---
let users = JSON.parse(localStorage.getItem("semfolio_users")) || defaultUsers;
let currentUser = JSON.parse(localStorage.getItem("semfolio_current_user")) || null;
let resources = JSON.parse(localStorage.getItem("semfolio_resources")) || defaultResources;
let savedIds = JSON.parse(localStorage.getItem("semfolio_saved")) || [];
let activeSubject = "All";
let activeCourse = "All Courses";
let showSavedOnly = false;

// --- DOM ELEMENTS ---
const authGate = document.getElementById("authGate");
const appShell = document.getElementById("appShell");
const loginTabBtn = document.getElementById("loginTabBtn");
const registerTabBtn = document.getElementById("registerTabBtn");
const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");
const loginError = document.getElementById("loginError");
const regError = document.getElementById("regError");

const welcomeUser = document.getElementById("welcomeUser");
const logCount = document.getElementById("logCount");
const courseSelect = document.getElementById("courseSelect");
const searchInput = document.getElementById("searchInput");
const savedToggleBtn = document.getElementById("savedToggleBtn");
const savedCountEl = document.getElementById("savedCount");
const filterBtns = document.querySelectorAll(".filter-btn");
const grid = document.getElementById("resourceGrid");

// --- AUTH TABS ---
loginTabBtn.addEventListener("click", () => {
  loginTabBtn.classList.add("active");
  registerTabBtn.classList.remove("active");
  loginForm.classList.remove("hidden");
  registerForm.classList.add("hidden");
  loginError.classList.add("hidden");
});

registerTabBtn.addEventListener("click", () => {
  registerTabBtn.classList.add("active");
  loginTabBtn.classList.remove("active");
  registerForm.classList.remove("hidden");
  loginForm.classList.add("hidden");
  regError.classList.add("hidden");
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
  initApp();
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
  initApp();
});

// --- LOGOUT ---
document.getElementById("logoutBtn").addEventListener("click", () => {
  currentUser = null;
  localStorage.removeItem("semfolio_current_user");
  appShell.classList.add("hidden");
  authGate.classList.remove("hidden");
});

// --- INITIALIZE APP ---
function initApp() {
  if (!currentUser) {
    authGate.classList.remove("hidden");
    appShell.classList.add("hidden");
    return;
  }

  authGate.classList.add("hidden");
  appShell.classList.remove("hidden");
  welcomeUser.textContent = `${currentUser.name} (${currentUser.course})`;
  logCount.textContent = users.length;
  renderResources();
}

// --- RENDER RESOURCES ---
function renderResources() {
  const query = searchInput.value.toLowerCase().trim();
  savedCountEl.textContent = savedIds.length;

  const filtered = resources.filter((item) => {
    const matchesCourse = activeCourse === "All Courses" || item.course === activeCourse;
    const matchesSubject = activeSubject === "All" || item.subject === activeSubject;
    const matchesSaved = !showSavedOnly || savedIds.includes(item.id);
    const matchesQuery =
      item.title.toLowerCase().includes(query) ||
      item.subject.toLowerCase().includes(query) ||
      item.course.toLowerCase().includes(query) ||
      item.type.toLowerCase().includes(query);
    return matchesCourse && matchesSubject && matchesSaved && matchesQuery;
  });

  if (filtered.length === 0) {
    grid.innerHTML = `<p style="color:#64748b;">No matching resources found for this filter.</p>`;
    return;
  }

  grid.innerHTML = filtered
    .map((item) => {
      const isSaved = savedIds.includes(item.id);
      return `
        <article class="card">
          <div>
            <div class="card-top">
              <span class="badge ${item.type}">${item.type}</span>
              <button class="bookmark-btn ${isSaved ? "saved" : ""}" onclick="toggleSave(${item.id})" title="Bookmark">
                ${isSaved ? "★" : "☆"}
              </button>
            </div>
            <h3>${item.title}</h3>
            <p class="card-sub">Subject: ${item.subject}</p>
            <p class="card-course">${item.course}</p>
          </div>
          <a href="${item.link}" target="_blank" rel="noopener noreferrer" class="card-link">
            Open Resource ↗
          </a>
        </article>
      `;
    })
    .join("");
}

function toggleSave(id) {
  if (savedIds.includes(id)) {
    savedIds = savedIds.filter((savedId) => savedId !== id);
  } else {
    savedIds.push(id);
  }
  localStorage.setItem("semfolio_saved", JSON.stringify(savedIds));
  renderResources();
}

// --- FILTER LISTENERS ---
courseSelect.addEventListener("change", (e) => {
  activeCourse = e.target.value;
  renderResources();
});

filterBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    filterBtns.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activeSubject = btn.dataset.subject;
    renderResources();
  });
});

searchInput.addEventListener("input", renderResources);

savedToggleBtn.addEventListener("click", () => {
  showSavedOnly = !showSavedOnly;
  savedToggleBtn.classList.toggle("active", showSavedOnly);
  renderResources();
});

// --- ADD RESOURCE MODAL ---
const modal = document.getElementById("resourceModal");
document.getElementById("openModalBtn").onclick = () => modal.classList.remove("hidden");
document.getElementById("closeModalBtn").onclick = () => modal.classList.add("hidden");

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
  modal.classList.add("hidden");
  renderResources();
});

// --- ACCESS LOG MODAL ---
const accessModal = document.getElementById("accessModal");
const accessTableBody = document.getElementById("accessTableBody");

document.getElementById("accessLogBtn").onclick = () => {
  accessTableBody.innerHTML = users
    .map(
      (u) => `
      <tr>
        <td>${u.name}</td>
        <td>${u.userId}</td>
        <td>${u.course}</td>
        <td>${u.lastLogin}</td>
      </tr>
    `
    )
    .join("");
  accessModal.classList.remove("hidden");
};

document.getElementById("closeAccessModalBtn").onclick = () => accessModal.classList.add("hidden");

// Start
initApp();
