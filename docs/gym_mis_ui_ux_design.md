# Gym Management System (MIS) — UI/UX Design Blueprint

> [!NOTE]
> **Design Philosophy:** Calm, high-clarity, desktop-first operational UI inspired by modern SaaS admin tools (e.g., Linear / Stripe Dashboard). Built for front-desk speed and manager readability—generous whitespace, crisp typography, subtle 1px borders, zero gratuitous animations, and consistent patterns across every module.

---

## 1. Design System Foundations

### 1.1 Color Palette (Light Mode Primary)
A neutral slate canvas keeps tables and numbers effortless to scan, while a single confident primary accent and semantic status badges guide attention only where action is needed.

| Role | Token | Hex | Usage |
| :--- | :--- | :--- | :--- |
| **App Canvas** | `--bg-canvas` | `#F8FAFC` | Main page background |
| **Surface / Card** | `--bg-surface` | `#FFFFFF` | Cards, tables, modals, sidebar |
| **Subtle Surface** | `--bg-subtle` | `#F1F5F9` | Table headers, hover rows, input backgrounds |
| **Border** | `--border-default` | `#E2E8F0` | 1px dividers, card borders, input strokes |
| **Primary Text** | `--text-primary` | `#0F172A` | Headings, table primary cells, KPI figures |
| **Secondary Text** | `--text-secondary` | `#475569` | Labels, metadata, helper text |
| **Muted Text** | `--text-muted` | `#94A3B8` | Placeholders, disabled text, timestamps |
| **Primary Brand** | `--brand-primary` | `#2563EB` | Primary buttons, active nav indicator, links |
| **Primary Hover** | `--brand-hover` | `#1D4ED8` | Hover state for primary buttons |
| **Success** | `--status-success` | `#15803D` / `#DCFCE7` | `Active`, `Completed` badges |
| **Warning** | `--status-warning` | `#B45309` / `#FEF3C7` | `Expiring Soon` (≤ 7 days) badges |
| **Danger** | `--status-danger` | `#B91C1C` / `#FEE2E2` | `Expired`, `Cancelled`, `Voided`, destructive confirm |
| **Neutral Badge** | `--status-neutral` | `#475569` / `#F1F5F9` | `Inactive`, `Ended`, `Refunded` badges |

### 1.2 Typography & Spacing
- **Font Family:** `Inter` (fallback: `system-ui, -apple-system, sans-serif`) with `tabular-nums` (`font-variant-numeric: tabular-nums`) on all currency amounts, dates, IDs, and KPI numbers so columns align vertically.
- **Type Scale:**
  - Page Title: `24px / 600` (SemiBold)
  - Section / Modal Title: `16px / 600`
  - KPI Figure: `28px / 700`
  - Body & Table Cell: `14px / 400`
  - Table Header / Micro Label: `12px / 600` uppercase, `0.04em` tracking
- **Spacing Scale:** Strict **8px grid** (`4, 8, 12, 16, 24, 32px`). Standard card padding `20px–24px`, section gap `24px`, table row height `48px` (comfortable density).
- **Iconography:** Single consistent outline icon set (**Lucide Icons**, `18px` in sidebar/buttons, `16px` in table actions, `1.75px` stroke).
- **Border Radius & Elevation:** `8px` for cards/modals, `6px` for buttons/inputs, `9999px` for status pills. Flat design with `1px solid #E2E8F0` borders; shadows reserved strictly for modals and dropdowns.

---

## 2. Global Desktop-First Application Shell

All authenticated pages share one predictable shell so staff never lose orientation.

```text
+--------------------+--------------------------------------------------------------------+
|  GYM MIS LOGO      |  Page Title / Breadcrumb                     [Role Badge] [User v] |  <- Top Bar (64px)
+--------------------+--------------------------------------------------------------------+
|                    |                                                                    |
|  [■] Dashboard     |  +--------------------------------------------------------------+  |
|  [ ] Members       |  |  Page Header: Title + Subtitle             [+ Primary CTA]  |  |
|  [ ] Plans         |  +--------------------------------------------------------------+  |
|  [ ] Subscriptions |                                                                    |
|  [ ] Payments      |  +--------------------------------------------------------------+  |
|  [ ] Trainers      |  |  Filter Toolbar: [Search...] [Status v] [Date v]  [Reset]    |  |
|                    |  +--------------------------------------------------------------+  |
|  --- ADMIN ---     |                                                                    |
|  [ ] Reports       |  +--------------------------------------------------------------+  |
|  [ ] Staff Users*  |  |  Main Content Area (KPI Cards / Charts / Clean Data Table)   |  |
|                    |  |                                                              |  |
|                    |  |                                    Showing 1-10 of 42  < 1 2 > |  |
|                    |  +--------------------------------------------------------------+  |
|  [Logout]          |                                                                    |
+--------------------+--------------------------------------------------------------------+
  Sidebar (240px)      Fluid Main Canvas (max-width: 1280px, 24px-32px padding)
```

> [!TIP]
> **Role-Based Visibility:**
> - **Admin** sees all 7 modules (plus optional `Staff Users` management under an Admin divider) and has access to create/edit plans, refund/void payments, and view financial reports.
> - **Staff** sees Dashboard, Members, Plans (read-only), Subscriptions, Payments, and Trainers; restricted actions (e.g., Edit Plan, Refund Payment, Reports) are cleanly hidden rather than showing dead buttons.

---

## 3. Proposed Page Structure (All 7 Modules)

### 3.1 Dashboard (`/dashboard`)
**Goal:** Give staff an instant operational pulse and immediate access to renewals.
- **Top Row — 4 KPI Stat Cards:**
  1. **Active Members** (count + `%` or count added this month)
  2. **Active Subscriptions** (count)
  3. **Expiring Within 7 Days** (amber highlight badge if `> 0`, clickable to filter)
  4. **Monthly Revenue** (Admin sees exact currency total; Staff can see "Payments Recorded Today" instead)
- **Middle Row — 2 Simple Charts (2-column grid, 7/5 split):**
  - *Left (7 cols):* **Monthly Revenue (Last 6 Months)** — clean vertical bar chart with simple hover tooltip.
  - *Right (5 cols):* **Active Subscriptions by Plan** — simple donut or horizontal bar chart with legend.
- **Bottom Row — Actionable Table:**
  - **Expiring Soon & Recently Expired** (top 5–8 rows): Member Name, Plan, End Date, Days Left pill, and a direct **`Renew`** button that opens the Renewal Modal pre-filled for that member.

### 3.2 Members Management (`/members`)
**Goal:** Fast member lookup, registration, and 360-degree member profile access.
- **Header:** Title + **`+ Add Member`** button.
- **Filter Toolbar:** Live search input (Name, Phone, Email) + Status dropdown (`All`, `Active`, `Inactive`).
- **Data Table Columns:** `Member Name & ID` | `Phone & Email` | `Current Plan` | `Expiry Date` | `Status` | `Actions (View, Edit, Deactivate)`.
- **Member Detail View (Slide-Over Drawer or Dedicated Page `/members/:id`):**
  - Top profile card (contact info, emergency contact, join date, active trainer badge, quick **`+ New Subscription`** and **`Edit`** buttons).
  - Clean 3-tab section underneath: **Subscriptions History** | **Payments History** | **Trainer Assignments**.
- **Modals:**
  - *Add / Edit Member Modal* (2-column compact form: Full Name, Gender, DOB, Phone, Email, Emergency Contact, Address).
  - *Deactivate Confirmation Dialog* (explains soft-delete: historical subscriptions/payments are preserved).

### 3.3 Membership Plans (`/plans`)
**Goal:** Manage gym packages cleanly without disrupting active subscribers.
- **Header:** Title + **`+ Add Plan`** button (Admin only).
- **Filter Toolbar:** Search by plan name + Toggle (`Active Plans` / `Show Archived Plans`).
- **Data Table Columns:** `Plan Name & Description` | `Duration (Days)` | `Price` | `Active Subscribers` | `Status` | `Actions (View, Edit, Deactivate)`.
- **Modals:**
  - *Add / Edit Plan Modal* (Plan Name, Duration in Days, Price, Description, helper note: *"Price changes apply only to future subscriptions."*).
  - *Deactivate Plan Dialog* (confirms plan will be hidden from new signups while existing subscriptions remain valid).

### 3.4 Subscriptions (`/subscriptions`)
**Goal:** Track all enrollments, renewals, expirations, and cancellations.
- **Header:** Title + **`+ New Subscription`** button.
- **Filter Toolbar:** Status segmented tabs (`All` | `Active` | `Expiring Soon` | `Expired` | `Cancelled`) + Search member + Plan filter dropdown.
- **Data Table Columns:** `Member` | `Plan` | `Start Date` | `End Date` | `Price Snapshot` | `Payment Status` | `Status` | `Actions (View, Renew, Cancel)`.
- **Modals:**
  - *Create / Renew Subscription Modal*: Select Active Member (searchable dropdown) → Select Active Plan → Start Date (defaults to today or `current_end_date + 1` on renewal) → **Auto-calculated End Date & Price Preview** (read-only box) → Optional checkbox *"Record Payment Now"* to complete onboarding in one flow.
  - *Cancel Subscription Dialog*: Requires confirmation and updates status to `Cancelled`.

### 3.5 Payments (`/payments`)
**Goal:** Maintain an auditable financial ledger and generate simple receipts.
- **Header:** Title + **`+ Record Payment`** button.
- **Mini Summary Strip:** `Total Collected (Filtered)` | `Completed Count` | `Refunded / Voided Count`.
- **Filter Toolbar:** Search (Member Name / Reference #) + Payment Method (`All`, `Cash`, `Card`, `Bank Transfer`) + Status (`All`, `Completed`, `Refunded`, `Voided`) + Date Range picker.
- **Data Table Columns:** `Receipt #` | `Member` | `Plan / Sub #` | `Amount` | `Method` | `Date` | `Status` | `Recorded By` | `Actions (View Receipt, Refund/Void)`.
- **Modals:**
  - *Record Payment Modal*: Select Subscription (shows member, plan, and `price_snapshot`) → Amount (pre-filled) → Method → Payment Date → Reference # → Notes.
  - *Receipt Preview Modal*: Clean, printable receipt card with **`Print Receipt`** button.
  - *Refund / Void Dialog (Admin only)*: Updates `payment_status` and requires a short reason in `notes` (never hard-deletes).

### 3.6 Trainers (`/trainers`)
**Goal:** Manage coaches and monitor/assign their active client lists.
- **Header:** Title + **`+ Add Trainer`** (Admin) and **`Assign Trainer`** buttons.
- **Filter Toolbar:** Search (Name, Specialization) + Status (`All`, `Active`, `Inactive`).
- **Data Table Columns:** `Trainer Name` | `Specialization` | `Phone & Email` | `Hire Date` | `Active Clients` | `Status` | `Actions (View Clients, Edit, Deactivate)`.
- **Trainer Detail Drawer:** Shows trainer profile + table of currently assigned `Active` members (with quick **`End Assignment`** action) and past `Ended` assignments.
- **Assign Trainer Modal:** Select Active Member + Select Active Trainer + Start Date + Notes. If the member already has an active trainer, displays an inline amber warning: *"This will automatically end their current assignment with [Coach Name]."*

### 3.7 Reports (`/reports` — Admin Only)
**Goal:** Turn operational records into clear management summaries.
- **Header:** Title + Date Range Picker (default: Current Month) + **`Export CSV`** / **`Print`** buttons.
- **Report Tabs:**
  1. **Revenue Report:** Total net revenue (excluding Refunded/Voided), breakdown by Payment Method & by Plan (simple bar chart + summary table).
  2. **Expiring & Expired Memberships:** Filterable list of members needing renewal outreach with phone numbers and days overdue/remaining.
  3. **Trainer Workload Report:** Each active trainer, specialization, active client count, and total historical clients.

---

## 4. Reusable Component Library

To keep the codebase clean and visually consistent, all 7 pages are assembled from **11 reusable UI components**:

| Component | Purpose |
| :--- | :--- |
| `AppShell` | Fixed sidebar + top header + role-aware navigation + main container. |
| `PageHeader` | Standardizes page title, optional subtitle, and primary/secondary action buttons. |
| `StatCard` | KPI card with label, large tabular number, icon, and optional trend/alert pill. |
| `FilterToolbar` | Horizontal bar combining search input, dropdown filters, date pickers, and a Reset button. |
| `DataTable` | Sortable columns, consistent 48px row height, subtle hover state, action menu, and pagination footer. |
| `StatusBadge` | Pill component mapping statuses (`Active`, `Expiring Soon`, `Expired`, `Cancelled`, `Completed`, `Refunded`, `Inactive`) to semantic colors. |
| `FormModal` | Standardized modal wrapper for Add/Edit workflows with sticky header, validated form fields, and Cancel/Save footer. |
| `DetailDrawer` | Right-side slide-over panel (`480px–600px`) for viewing Member/Trainer profiles and Payment Receipts without losing table scroll position. |
| `ConfirmDialog` | Compact confirmation modal for soft-deletes, cancellations, and refunds, clearly stating data-retention impact. |
| `EmptyState` | Clean placeholder with icon, brief message, and primary CTA when a table or search returns 0 results. |
| `ToastNotification` | Non-intrusive top-right feedback banner confirming actions (e.g., *"Subscription renewed and payment recorded"*). |

---

## 5. Core User Flows

### 5.1 Entry & Navigation Flow
```mermaid
flowchart LR
    A["Login Page"] --> B{"Valid Credentials?"}
    B -- "No" --> C["Inline Error Message"]
    B -- "Yes" --> D{"User Role?"}
    D -- "Admin" --> E["Dashboard (Full Sidebar + Reports & Plan Edit)"]
    D -- "Staff" --> F["Dashboard (Operational Sidebar, Read-Only Plans)"]
```

### 5.2 New Member Onboarding Flow (Streamlined 1-Stop Flow)
```mermaid
flowchart TD
    A["Members Page -> Click '+ Add Member'"] --> B["Fill Member Form & Save"]
    B --> C{"Assign Plan Now?"}
    C -- "Later" --> D["Return to Members Table (Toast Confirmed)"]
    C -- "Yes (Default CTA)" --> E["New Subscription Modal (Member Pre-Selected)"]
    E --> F["Select Plan & Start Date -> Auto-Preview End Date & Price"]
    F --> G["Record Payment Section (Method + Ref)"]
    G --> H["Save -> Show Printable Receipt Modal"]
```

### 5.3 Quick Subscription Renewal Flow
```mermaid
flowchart LR
    A["Dashboard 'Expiring Soon' Table"] --> B["Click 'Renew' on Member Row"]
    B --> C["Renewal Modal Opens (Member & Plan Pre-Filled, Start Date = End Date + 1)"]
    C --> D["Confirm Plan & Record Payment"]
    D --> E["Subscription Renewed & Row Leaves Alert List"]
```

### 5.4 Trainer Assignment & Reassignment Flow
```mermaid
flowchart LR
    A["Member Detail Drawer or Trainers Page"] --> B["Click 'Assign Trainer'"]
    B --> C{"Member Already Has Active Trainer?"}
    C -- "No" --> D["Create Active Trainer Assignment"]
    C -- "Yes" --> E["Show Inline Warning: End Previous Assignment?"]
    E --> F["Confirm -> Mark Old 'Ended' & Create New 'Active'"]
```
