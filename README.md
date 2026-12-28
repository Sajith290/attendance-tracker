# Attendance Tracker

A lightweight, responsive attendance tracker built with **HTML**, **CSS**, and **JavaScript**—no build step, frameworks, or backend required.

## Features

- **Daily Roll Call**
  - Navigate between dates with previous/next controls, a date picker, and a **Today** shortcut.
  - Mark each person as **Present**, **Late**, **Absent**, or **Excused** (click the active status again to clear it).
  - Add inline notes per entry, filter by group or status pill, and search by name or ID.
  - Bulk actions to **Mark all present** or **Clear day** for the current view.
- **Monthly Matrix View**
  - Inspect an entire month at a glance with weekend shading and today's column highlighted.
  - Click any cell to cycle through statuses (`· → P → L → A → E`) with live rate recalculation.
  - Sticky **Person** and **Rate** columns for easier horizontal scrolling on smaller screens.
- **Live Summary Strip**
  - Tracks `Day Rate` (or `Month Rate` in the monthly view) with a color-coded progress bar alongside counts for Present, Late, Absent, Excused, and Unmarked.
- **Roster Management**
  - Add, edit, or remove people via an accessible modal with group autocomplete.
- **Local Persistence & Sample Data**
  - Changes are saved automatically in the browser using `localStorage` (`rollcall_attendance_v1`).
  - Ships with sample roster and recent weekday records; click **Reset sample data** in the footer at any time to restore them.
- **CSV Export**
  - Downloads either the selected day's roll call (`attendance-YYYY-MM-DD.csv`) or the full monthly matrix (`attendance-YYYY-MM.csv`).

## Project Structure

```text
attendance-tracker/
├── index.html   # Semantic HTML5 markup and modal dialog
├── styles.css   # Responsive CSS design system and layout
├── script.js    # State management, localStorage, rendering, and CSV export
└── README.md    # Project documentation
```

## Getting Started

1. Clone or download this repository:
   ```bash
   git clone https://github.com/Sajith290/attendance-tracker.git
   cd attendance-tracker
   ```
2. Open `index.html` directly in any modern web browser.

> **Optional:** If you prefer serving it over HTTP locally:
> ```bash
> python3 -m http.server 8000
> ```
> Then visit `http://localhost:8000`.

## Attendance Rate Calculation

- **Counted as attended:** `Present`, `Late`
- **Counted against rate:** `Absent`
- **Excluded from denominator:** `Excused`, `Unmarked`

```text
Rate (%) = round((Present + Late) / (Present + Late + Absent) × 100)
```

Rates below `75%` are highlighted in red for quick visibility.

## Notes

- All data lives strictly in your browser's `localStorage`; clearing site data removes saved records.
- Uses Google Fonts (`DM Sans` and `JetBrains Mono`) with system font fallbacks if offline.
