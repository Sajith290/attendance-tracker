(() => {
  "use strict";

  const STORAGE_KEY = "rollcall_attendance_v1";
  const STATUS_LIST = ["present", "late", "absent", "excused"];
  const STATUS_META = {
    present: { label: "Present", short: "P" },
    late: { label: "Late", short: "L" },
    absent: { label: "Absent", short: "A" },
    excused: { label: "Excused", short: "E" },
  };
  const CYCLE_ORDER = [null, "present", "late", "absent", "excused"];

  // ---- Date Helpers ----
  const pad = (n) => String(n).padStart(2, "0");

  function toDateKey(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function parseDateKey(key) {
    const [y, m, d] = key.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function shiftDate(key, days) {
    const d = parseDateKey(key);
    d.setDate(d.getDate() + days);
    return toDateKey(d);
  }

  function getInitials(name) {
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("");
  }

  function escapeCsv(value) {
    const str = String(value ?? "");
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  }

  function escapeHtml(value) {
    const div = document.createElement("div");
    div.textContent = value;
    return div.innerHTML;
  }

  // ---- Seed Sample Data ----
  function createSampleState() {
    const people = [
      { id: "p1", name: "Aarav Mehta", code: "ST-101", group: "CS-101" },
      { id: "p2", name: "Maya Lin", code: "ST-102", group: "CS-101" },
      { id: "p3", name: "Rohan Kulkarni", code: "ST-103", group: "CS-101" },
      { id: "p4", name: "Sofia Alvarez", code: "ST-104", group: "Design" },
      { id: "p5", name: "Daniel Okafor", code: "ST-105", group: "Design" },
      { id: "p6", name: "Priya Nair", code: "ST-106", group: "CS-101" },
      { id: "p7", name: "Liam Brooks", code: "ST-107", group: "Design" },
      { id: "p8", name: "Nadia Hassan", code: "ST-108", group: "CS-101" },
    ];

    const records = {};
    const today = new Date();

    // Populate 6 recent weekdays with realistic history
    let added = 0;
    for (let offset = 1; added < 6 && offset < 14; offset++) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      if (d.getDay() === 0 || d.getDay() === 6) continue;
      const key = toDateKey(d);
      records[key] = {};
      people.forEach((p, idx) => {
        const roll = (idx + offset * 3) % 11;
        let status = "present";
        let note = "";
        if (roll === 2) {
          status = "late";
          note = "Arrived 10m late";
        } else if (roll === 5) {
          status = "absent";
        } else if (roll === 8) {
          status = "excused";
          note = "Medical leave";
        }
        records[key][p.id] = { status, note };
      });
      added++;
    }

    // Pre-mark a few for today so the summary feels live immediately
    const todayKey = toDateKey(today);
    records[todayKey] = {
      p1: { status: "present", note: "" },
      p2: { status: "present", note: "" },
      p3: { status: "late", note: "Bus delay" },
      p4: { status: "present", note: "" },
      p5: { status: "excused", note: "Prior notice" },
    };

    return { people, records };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.people) && parsed.records && typeof parsed.records === "object") {
          return parsed;
        }
      }
    } catch {
      // Fallback to sample data if storage is unavailable or corrupted
    }
    return createSampleState();
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      showToast("Could not save to local storage");
    }
  }

  // ---- App State ----
  const todayKey = toDateKey(new Date());
  let state = loadState();
  let currentView = "daily";
  let selectedDate = todayKey;
  let monthCursor = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  let statusFilter = "all";
  let groupFilter = "all";
  let searchQuery = "";
  let toastTimer = null;

  // ---- DOM References ----
  const els = {
    headerSubtitle: document.getElementById("headerSubtitle"),
    tabDaily: document.getElementById("tabDaily"),
    tabMonthly: document.getElementById("tabMonthly"),
    dailyView: document.getElementById("dailyView"),
    monthlyView: document.getElementById("monthlyView"),
    exportCsvBtn: document.getElementById("exportCsvBtn"),
    addPersonBtn: document.getElementById("addPersonBtn"),
    resetDataBtn: document.getElementById("resetDataBtn"),

    rateLabel: document.getElementById("rateLabel"),
    statRate: document.getElementById("statRate"),
    rateProgress: document.getElementById("rateProgress"),
    statPresent: document.getElementById("statPresent"),
    statLate: document.getElementById("statLate"),
    statAbsent: document.getElementById("statAbsent"),
    statExcused: document.getElementById("statExcused"),
    statUnmarked: document.getElementById("statUnmarked"),

    prevDayBtn: document.getElementById("prevDayBtn"),
    nextDayBtn: document.getElementById("nextDayBtn"),
    todayBtn: document.getElementById("todayBtn"),
    datePicker: document.getElementById("datePicker"),
    groupFilter: document.getElementById("groupFilter"),
    searchInput: document.getElementById("searchInput"),
    filterPills: document.querySelectorAll("[data-status-filter]"),
    markAllPresentBtn: document.getElementById("markAllPresentBtn"),
    clearDayBtn: document.getElementById("clearDayBtn"),
    rosterBody: document.getElementById("rosterBody"),
    emptyState: document.getElementById("emptyState"),

    prevMonthBtn: document.getElementById("prevMonthBtn"),
    nextMonthBtn: document.getElementById("nextMonthBtn"),
    currentMonthBtn: document.getElementById("currentMonthBtn"),
    monthLabel: document.getElementById("monthLabel"),
    matrixHead: document.getElementById("matrixHead"),
    matrixBody: document.getElementById("matrixBody"),

    personModal: document.getElementById("personModal"),
    modalTitle: document.getElementById("modalTitle"),
    personForm: document.getElementById("personForm"),
    editPersonId: document.getElementById("editPersonId"),
    personName: document.getElementById("personName"),
    personCode: document.getElementById("personCode"),
    personGroup: document.getElementById("personGroup"),
    groupOptions: document.getElementById("groupOptions"),
    closeModalBtn: document.getElementById("closeModalBtn"),
    cancelModalBtn: document.getElementById("cancelModalBtn"),

    toast: document.getElementById("toast"),
  };

  // ---- Calculations ----
  function getRecord(dateKey, personId) {
    return state.records[dateKey]?.[personId] || { status: null, note: "" };
  }

  function setStatus(dateKey, personId, status) {
    if (!state.records[dateKey]) state.records[dateKey] = {};
    const existing = state.records[dateKey][personId] || { status: null, note: "" };
    if (status === null && !existing.note) {
      delete state.records[dateKey][personId];
      if (Object.keys(state.records[dateKey]).length === 0) {
        delete state.records[dateKey];
      }
    } else {
      state.records[dateKey][personId] = { ...existing, status };
    }
    saveState();
  }

  function setNote(dateKey, personId, note) {
    if (!state.records[dateKey]) state.records[dateKey] = {};
    const existing = state.records[dateKey][personId] || { status: null, note: "" };
    const trimmed = note.trim();
    if (!existing.status && !trimmed) {
      delete state.records[dateKey][personId];
      if (Object.keys(state.records[dateKey]).length === 0) {
        delete state.records[dateKey];
      }
    } else {
      state.records[dateKey][personId] = { ...existing, note: trimmed };
    }
    saveState();
  }

  function getOverallRate(personId) {
    let attended = 0;
    let counted = 0;
    for (const dayRecords of Object.values(state.records)) {
      const rec = dayRecords[personId];
      if (!rec?.status) continue;
      if (rec.status === "excused") continue;
      counted++;
      if (rec.status === "present" || rec.status === "late") attended++;
    }
    return counted === 0 ? null : Math.round((attended / counted) * 100);
  }

  function getFilteredPeople() {
    const q = searchQuery.trim().toLowerCase();
    return state.people.filter((p) => {
      if (groupFilter !== "all" && p.group !== groupFilter) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.code.toLowerCase().includes(q)) return false;
      if (currentView === "daily" && statusFilter !== "all") {
        const status = getRecord(selectedDate, p.id).status || "unmarked";
        if (status !== statusFilter) return false;
      }
      return true;
    });
  }

  function getGroups() {
    return [...new Set(state.people.map((p) => p.group).filter(Boolean))].sort();
  }

  // ---- Toast ----
  function showToast(message) {
    clearTimeout(toastTimer);
    els.toast.textContent = message;
    els.toast.classList.remove("hidden");
    toastTimer = setTimeout(() => els.toast.classList.add("hidden"), 2200);
  }

  // ---- Rendering ----
  function syncGroupOptions() {
    const groups = getGroups();
    const current = els.groupFilter.value;
    els.groupFilter.innerHTML =
      `<option value="all">All Groups</option>` +
      groups.map((g) => `<option value="${escapeHtml(g)}">${escapeHtml(g)}</option>`).join("");
    els.groupFilter.value = groups.includes(current) ? current : "all";
    groupFilter = els.groupFilter.value;

    els.groupOptions.innerHTML = groups.map((g) => `<option value="${escapeHtml(g)}"></option>`).join("");
  }

  function renderSummary() {
    const scopedPeople = state.people.filter((p) => groupFilter === "all" || p.group === groupFilter);
    const counts = { present: 0, late: 0, absent: 0, excused: 0, unmarked: 0 };

    if (currentView === "daily") {
      els.rateLabel.textContent = "Day Rate";
      scopedPeople.forEach((p) => {
        const s = getRecord(selectedDate, p.id).status || "unmarked";
        counts[s]++;
      });
    } else {
      els.rateLabel.textContent = "Month Rate";
      const year = monthCursor.getFullYear();
      const month = monthCursor.getMonth();
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      for (let d = 1; d <= daysInMonth; d++) {
        const key = `${year}-${pad(month + 1)}-${pad(d)}`;
        const dayRecords = state.records[key];
        if (!dayRecords) continue;
        scopedPeople.forEach((p) => {
          const s = dayRecords[p.id]?.status;
          if (s) counts[s]++;
        });
      }
      counts.unmarked = 0;
    }

    const graded = counts.present + counts.late + counts.absent;
    const rate = graded > 0 ? Math.round(((counts.present + counts.late) / graded) * 100) : null;

    els.statRate.textContent = rate !== null ? `${rate}%` : "—";
    els.rateProgress.style.width = `${rate ?? 0}%`;
    els.rateProgress.style.backgroundColor =
      rate === null ? "var(--border-strong)" : rate >= 85 ? "var(--present)" : rate >= 70 ? "var(--late)" : "var(--absent)";

    els.statPresent.textContent = counts.present;
    els.statLate.textContent = counts.late;
    els.statAbsent.textContent = counts.absent;
    els.statExcused.textContent = counts.excused;
    els.statUnmarked.textContent = currentView === "daily" ? counts.unmarked : "—";
  }

  function renderDaily() {
    els.datePicker.value = selectedDate;
    const dateObj = parseDateKey(selectedDate);
    els.headerSubtitle.textContent = dateObj.toLocaleDateString(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });

    const filtered = getFilteredPeople();
    if (filtered.length === 0) {
      els.rosterBody.innerHTML = "";
      els.emptyState.classList.remove("hidden");
      return;
    }
    els.emptyState.classList.add("hidden");

    els.rosterBody.innerHTML = filtered
      .map((person) => {
        const rec = getRecord(selectedDate, person.id);
        const rate = getOverallRate(person.id);
        const barColor =
          rate === null ? "var(--border)" : rate >= 85 ? "var(--present)" : rate >= 70 ? "var(--late)" : "var(--absent)";

        const statusButtons = STATUS_LIST.map((s) => {
          const active = rec.status === s ? "is-active" : "";
          return `<button
            type="button"
            class="status-btn ${active}"
            data-action="mark"
            data-id="${person.id}"
            data-status="${s}"
            aria-pressed="${rec.status === s}"
          >${STATUS_META[s].label}</button>`;
        }).join("");

        return `
          <tr data-person-id="${person.id}">
            <td>
              <div class="person-cell">
                <div class="avatar" aria-hidden="true">${escapeHtml(getInitials(person.name))}</div>
                <div>
                  <div class="person-name">${escapeHtml(person.name)}</div>
                  <div class="person-code">${escapeHtml(person.code)}</div>
                </div>
              </div>
            </td>
            <td><span class="group-tag">${escapeHtml(person.group || "General")}</span></td>
            <td><div class="status-group" role="group" aria-label="Status for ${escapeHtml(person.name)}">${statusButtons}</div></td>
            <td>
              <input
                type="text"
                class="note-input"
                data-action="note"
                data-id="${person.id}"
                value="${escapeHtml(rec.note)}"
                placeholder="Add note..."
                maxlength="80"
                aria-label="Note for ${escapeHtml(person.name)}"
              />
            </td>
            <td>
              <div class="overall-cell">
                <div class="mini-bar" aria-hidden="true">
                  <div class="mini-bar-fill" style="width:${rate ?? 0}%;background:${barColor}"></div>
                </div>
                <span style="color:${rate !== null && rate < 75 ? "var(--absent)" : "var(--ink-secondary)"}">${rate !== null ? `${rate}%` : "—"}</span>
              </div>
            </td>
            <td>
              <div class="row-actions">
                <button type="button" class="row-icon-btn" data-action="edit" data-id="${person.id}" title="Edit ${escapeHtml(person.name)}" aria-label="Edit ${escapeHtml(person.name)}">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                </button>
                <button type="button" class="row-icon-btn danger" data-action="delete" data-id="${person.id}" title="Remove ${escapeHtml(person.name)}" aria-label="Remove ${escapeHtml(person.name)}">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
                </button>
              </div>
            </td>
          </tr>`;
      })
      .join("");
  }

  function renderMonthly() {
    const year = monthCursor.getFullYear();
    const month = monthCursor.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const monthTitle = monthCursor.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    els.monthLabel.textContent = monthTitle;
    els.headerSubtitle.textContent = `Monthly matrix · ${monthTitle}`;

    const dayHeaders = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const date = new Date(year, month, d);
      const key = toDateKey(date);
      const isWeekend = date.getDay() === 0 || date.getDay() === 6;
      const isToday = key === todayKey;
      const dow = date.toLocaleDateString(undefined, { weekday: "narrow" });
      dayHeaders.push(
        `<th class="${isWeekend ? "is-weekend" : ""} ${isToday ? "is-today" : ""}">
          <span class="day-num">${d}</span>
          <span class="day-dow">${dow}</span>
        </th>`
      );
    }

    els.matrixHead.innerHTML = `<tr><th class="sticky-col">Person</th>${dayHeaders.join("")}<th class="matrix-rate-col">Rate</th></tr>`;

    const people = state.people.filter((p) => groupFilter === "all" || p.group === groupFilter);
    els.matrixBody.innerHTML = people
      .map((p) => {
        let attended = 0;
        let graded = 0;
        const cells = [];

        for (let d = 1; d <= daysInMonth; d++) {
          const date = new Date(year, month, d);
          const key = toDateKey(date);
          const isWeekend = date.getDay() === 0 || date.getDay() === 6;
          const status = getRecord(key, p.id).status;
          if (status && status !== "excused") {
            graded++;
            if (status === "present" || status === "late") attended++;
          }
          const short = status ? STATUS_META[status].short : "·";
          const label = status ? STATUS_META[status].label : "Unmarked";
          cells.push(
            `<td class="${isWeekend ? "is-weekend" : ""}">
              <button
                type="button"
                class="matrix-cell-btn"
                data-action="cycle"
                data-date="${key}"
                data-id="${p.id}"
                data-status="${status || ""}"
                title="${escapeHtml(p.name)} · ${key}: ${label}"
                aria-label="${escapeHtml(p.name)} on ${key}: ${label}"
              >${short}</button>
            </td>`
          );
        }

        const rate = graded > 0 ? Math.round((attended / graded) * 100) : null;
        const rateColor = rate !== null && rate < 75 ? "var(--absent)" : "var(--ink)";

        return `
          <tr>
            <td class="sticky-col">
              <div class="person-name">${escapeHtml(p.name)}</div>
              <div class="person-code">${escapeHtml(p.code)}</div>
            </td>
            ${cells.join("")}
            <td class="matrix-rate-col" style="color:${rateColor}">${rate !== null ? `${rate}%` : "—"}</td>
          </tr>`;
      })
      .join("");
  }

  function render() {
    syncGroupOptions();
    const isDaily = currentView === "daily";
    els.dailyView.classList.toggle("hidden", !isDaily);
    els.monthlyView.classList.toggle("hidden", isDaily);
    els.tabDaily.classList.toggle("is-active", isDaily);
    els.tabMonthly.classList.toggle("is-active", !isDaily);
    els.tabDaily.setAttribute("aria-pressed", String(isDaily));
    els.tabMonthly.setAttribute("aria-pressed", String(!isDaily));

    renderSummary();
    if (isDaily) {
      renderDaily();
    } else {
      renderMonthly();
    }
  }

  // ---- Modal Logic ----
  function openModal(person = null) {
    els.editPersonId.value = person ? person.id : "";
    els.modalTitle.textContent = person ? "Edit Person" : "Add Person";
    els.personName.value = person ? person.name : "";
    els.personCode.value = person ? person.code : `ST-${101 + state.people.length}`;
    els.personGroup.value = person ? person.group : "";
    els.personModal.classList.remove("hidden");
    setTimeout(() => els.personName.focus(), 20);
  }

  function closeModal() {
    els.personModal.classList.add("hidden");
    els.personForm.reset();
  }

  // ---- CSV Export ----
  function exportCsv() {
    if (currentView === "daily") {
      const rows = [["Date", "ID", "Name", "Group", "Status", "Note", "Overall %"]];
      state.people.forEach((p) => {
        const rec = getRecord(selectedDate, p.id);
        const rate = getOverallRate(p.id);
        rows.push([
          selectedDate,
          p.code,
          p.name,
          p.group || "General",
          rec.status ? STATUS_META[rec.status].label : "Unmarked",
          rec.note,
          rate !== null ? `${rate}%` : "",
        ]);
      });
      downloadCsv(rows, `attendance-${selectedDate}.csv`);
    } else {
      const year = monthCursor.getFullYear();
      const month = monthCursor.getMonth();
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const header = ["ID", "Name", "Group"];
      for (let d = 1; d <= daysInMonth; d++) header.push(`${year}-${pad(month + 1)}-${pad(d)}`);
      header.push("Rate %");

      const rows = [header];
      state.people.forEach((p) => {
        let attended = 0;
        let graded = 0;
        const line = [p.code, p.name, p.group || "General"];
        for (let d = 1; d <= daysInMonth; d++) {
          const key = `${year}-${pad(month + 1)}-${pad(d)}`;
          const s = getRecord(key, p.id).status;
          if (s && s !== "excused") {
            graded++;
            if (s === "present" || s === "late") attended++;
          }
          line.push(s ? STATUS_META[s].short : "");
        }
        line.push(graded > 0 ? `${Math.round((attended / graded) * 100)}%` : "");
        rows.push(line);
      });
      downloadCsv(rows, `attendance-${year}-${pad(month + 1)}.csv`);
    }
    showToast("Exported CSV report");
  }

  function downloadCsv(rows, filename) {
    const csv = rows.map((row) => row.map(escapeCsv).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  // ---- Event Listeners ----
  els.tabDaily.addEventListener("click", () => {
    currentView = "daily";
    render();
  });

  els.tabMonthly.addEventListener("click", () => {
    currentView = "monthly";
    render();
  });

  els.prevDayBtn.addEventListener("click", () => {
    selectedDate = shiftDate(selectedDate, -1);
    render();
  });

  els.nextDayBtn.addEventListener("click", () => {
    selectedDate = shiftDate(selectedDate, 1);
    render();
  });

  els.todayBtn.addEventListener("click", () => {
    selectedDate = todayKey;
    render();
  });

  els.datePicker.addEventListener("change", (e) => {
    if (e.target.value) {
      selectedDate = e.target.value;
      render();
    }
  });

  els.groupFilter.addEventListener("change", (e) => {
    groupFilter = e.target.value;
    render();
  });

  els.searchInput.addEventListener("input", (e) => {
    searchQuery = e.target.value;
    renderDaily();
  });

  els.filterPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      statusFilter = pill.dataset.statusFilter;
      els.filterPills.forEach((p) => p.classList.toggle("is-active", p === pill));
      renderDaily();
    });
  });

  els.markAllPresentBtn.addEventListener("click", () => {
    const targets = state.people.filter((p) => groupFilter === "all" || p.group === groupFilter);
    targets.forEach((p) => setStatus(selectedDate, p.id, "present"));
    render();
    showToast(`Marked ${targets.length} present`);
  });

  els.clearDayBtn.addEventListener("click", () => {
    if (!state.records[selectedDate]) return;
    if (!confirm(`Clear all attendance marks for ${selectedDate}?`)) return;
    delete state.records[selectedDate];
    saveState();
    render();
    showToast("Cleared attendance for this day");
  });

  // Delegated roster clicks
  els.rosterBody.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const { action, id, status } = btn.dataset;

    if (action === "mark") {
      const current = getRecord(selectedDate, id).status;
      setStatus(selectedDate, id, current === status ? null : status);
      renderSummary();
      renderDaily();
    } else if (action === "edit") {
      const person = state.people.find((p) => p.id === id);
      if (person) openModal(person);
    } else if (action === "delete") {
      const person = state.people.find((p) => p.id === id);
      if (!person) return;
      if (!confirm(`Remove ${person.name} and their attendance history?`)) return;
      state.people = state.people.filter((p) => p.id !== id);
      for (const dayKey of Object.keys(state.records)) {
        delete state.records[dayKey][id];
        if (Object.keys(state.records[dayKey]).length === 0) delete state.records[dayKey];
      }
      saveState();
      render();
      showToast(`Removed ${person.name}`);
    }
  });

  els.rosterBody.addEventListener("change", (e) => {
    if (e.target.dataset.action === "note") {
      setNote(selectedDate, e.target.dataset.id, e.target.value);
    }
  });

  // Monthly controls
  els.prevMonthBtn.addEventListener("click", () => {
    monthCursor = new Date(monthCursor.getFullYear(), monthCursor.getMonth() - 1, 1);
    render();
  });

  els.nextMonthBtn.addEventListener("click", () => {
    monthCursor = new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 1);
    render();
  });

  els.currentMonthBtn.addEventListener("click", () => {
    const now = new Date();
    monthCursor = new Date(now.getFullYear(), now.getMonth(), 1);
    render();
  });

  els.matrixBody.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action='cycle']");
    if (!btn) return;
    const { date, id } = btn.dataset;
    const current = getRecord(date, id).status;
    const next = CYCLE_ORDER[(CYCLE_ORDER.indexOf(current) + 1) % CYCLE_ORDER.length];
    setStatus(date, id, next);
    renderSummary();
    renderMonthly();
  });

  // Modal events
  els.addPersonBtn.addEventListener("click", () => openModal());
  els.closeModalBtn.addEventListener("click", closeModal);
  els.cancelModalBtn.addEventListener("click", closeModal);
  els.personModal.addEventListener("click", (e) => {
    if (e.target === els.personModal) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !els.personModal.classList.contains("hidden")) closeModal();
  });

  els.personForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const id = els.editPersonId.value;
    const name = els.personName.value.trim();
    const code = els.personCode.value.trim();
    const group = els.personGroup.value.trim() || "General";
    if (!name || !code) return;

    if (id) {
      const target = state.people.find((p) => p.id === id);
      if (target) {
        target.name = name;
        target.code = code;
        target.group = group;
        showToast(`Updated ${name}`);
      }
    } else {
      state.people.push({ id: `p${Date.now()}`, name, code, group });
      showToast(`Added ${name}`);
    }

    saveState();
    closeModal();
    render();
  });

  // Export & Reset
  els.exportCsvBtn.addEventListener("click", exportCsv);

  els.resetDataBtn.addEventListener("click", () => {
    if (!confirm("Reset roster and attendance records back to sample data?")) return;
    state = createSampleState();
    saveState();
    render();
    showToast("Sample data restored");
  });

  // Initial render
  render();
})();
