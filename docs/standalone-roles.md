# Standalone HomeConnect: roles and features

Standalone HomeConnect is for households that are not part of a camp. A family runs its home, staff, tasks, groceries,
payroll and budgets in one place. Staff get their own workspace.

This page lists every standalone role, how to sign in as it in the demo, and what it can see and do.

## How to sign in

1. Open `/login`.
2. Under **Demo accounts**, tap a role button. It fills in the email and password. You can also type any email below with
   the password `collabmint-demo`.
3. Family members land on `/homeconnect`. Staff land on `/homeconnect/work`.

## Demo accounts

| Role | Person | Email | Household | Plan | Opens at |
| --- | --- | --- | --- | --- | --- |
| Owner | Adjoa Asante | adjoa.asante@home.example | Asante household (2 properties) | Family | `/homeconnect` |
| Manager | Kofi Asante | kofi.asante@home.example | Asante household | Family | `/homeconnect` |
| Adult | Efua Asante | efua.asante@home.example | Asante household | Family | `/homeconnect` |
| Teen | Yaw Asante | yaw.asante@home.example | Asante household | Family | `/homeconnect` |
| Viewer | Abena Owusu | abena.owusu@home.example | Asante household | Family | `/homeconnect` |
| Owner (second household) | Petra Varga | petra.varga@home.example | Varga household (1 property) | Home, on trial | `/homeconnect` |
| Owner who also lives in a camp | Ama Osei | ama.osei@birch.example | Osei household, linked to Birch Hollow camp | Home | `/homeconnect` |
| Household staff | Lucía Morales | lucia.m@staff.example | Works for Asante | — | `/homeconnect/work` |
| Staff for two households | Zsófia Kiss | zsofia.kiss@staff.example | Works for Asante and Varga | — | `/homeconnect/work` |

Password for every account: `collabmint-demo`.

The login page has buttons for HomeConnect owner (Adjoa), HomeConnect manager (Kofi), HomeConnect teen (Yaw),
HomeConnect 2nd household (Petra), Household staff (standalone) (Lucía) and Staff for two households (Zsófia). Sign
in as Efua, Abena and Ama by typing their email.

## Family roles at a glance

✅ = can use it · 👁 = can see it but not change it · ❌ = hidden

| Feature | Owner | Manager | Adult | Teen | Viewer |
| --- | :---: | :---: | :---: | :---: | :---: |
| Overview dashboard | ✅ | ✅ | ✅ | ✅ | 👁 |
| Tasks (create, assign, move between properties) | ✅ | ✅ | ✅ | ✅ | 👁 |
| Checklists (Checklist Builder) | ✅ | ✅ | ✅ | ✅ | ❌ |
| Groceries (lists, pantry, approve requests) | ✅ | ✅ | ✅ | ❌ | ❌ |
| Meals (weekly planner, own nutrition preferences) | ✅ | ✅ | ✅ | ✅ | ✅ |
| Staff list and staff profiles | ✅ | ✅ | 👁 (message only) | ❌ | ❌ |
| Message staff | ✅ | ✅ | ✅ | ❌ | ❌ |
| Find staff (directory and hiring) | ✅ | ✅ | ❌ | ❌ | ❌ |
| Attendance and leave | ✅ | ✅ | ❌ | ❌ | ❌ |
| Rewards and bonuses | ✅ | ✅ | ❌ | ❌ | ❌ |
| Payroll | ✅ | ✅ * | ❌ | ❌ | ❌ |
| Budgets and spending | ✅ | ✅ | ❌ | ❌ | ❌ |
| Maintenance | ✅ | ✅ | 👁 | ❌ | ❌ |
| Household Assistant (AI) | ✅ | ✅ | ✅ | ❌ | ❌ |
| Properties (add, assign staff) | ✅ | ✅ | 👁 | 👁 | 👁 |
| Family (members list) | ✅ | 👁 | 👁 | 👁 | 👁 |
| Add family members, change roles, edit role permissions | ✅ | ❌ | ❌ | ❌ | ❌ |
| CampConnect (link to a camp) | ✅ | ✅ | 👁 | 👁 | 👁 |
| Plan and billing | ✅ | ❌ | ❌ | ❌ | ❌ |

\* Payroll is not in the Manager role by default. The Asante owner turned it on for Managers, which is why Kofi sees it.

The owner can change what each role may do in **Family → Role permissions**. The table above shows the defaults. Two
things only the owner can ever do: manage family members and manage plan and billing.

**Meals:** everyone in the household can use the meal planner and set their own nutrition preferences. The owner and
Manager can also change other people's preferences.

Some features also need the right plan. See [Plans](#plans) below.

## What each role can do

### Owner (Adjoa Asante)

The owner can do everything in the household.

- **Overview:** staff, tasks and properties counts, a tasks-by-property chart, who is working today, the plan card and
  monthly payroll. Quick actions: Add staff, Add task, Grocery list, Find staff.
- **Tasks and Checklists:** create one-time or recurring tasks at each property, use templates, build checklists.
- **Groceries:** shopping lists, the pantry with low-stock alerts ("Buy all low items"), recurring orders, approve or
  decline grocery requests from staff.
- **Meals:** weekly meal planner, nutrition preferences for each family member, AI meal ideas that can add ingredients
  to the grocery list.
- **Staff:** staff list with filters, staff profiles (employment, schedule, documents, messages), change status
  (active, on leave, ended), invite a staff member to log in.
- **Find staff:** search the staff directory (verified agencies and workers only), view public profiles, request
  contact, then follow each hiring record from first contact through interview, checks and offer to assignment.
  Hiring notes stay private to the household.
- **Attendance and leave:** daily and weekly timesheets, reports with CSV export, leave requests and balances.
- **Payroll:** pay records for each staff member, pay periods worked out from timesheets or salary, bonuses,
  deductions and advances; approve pay and record each payment with a receipt; history with CSV export.
- **Budgets:** budgets by category against what was spent, spending reports by category, property or month, add bills.
- **Maintenance:** recurring maintenance schedules with reminders, job history, vendor directory, repair requests.
- **Rewards:** reward rules and points, propose and approve bonuses (approved bonuses join the next pay period),
  staff recognition.
- **Household Assistant:** chat with the AI to draft checklists, reminders and shopping. Each suggestion must be
  confirmed. It never hires staff or changes staff schedules.
- **Properties:** add properties and assign staff and tasks to each one.
- **Family:** add family members, change roles, and choose what each role may do.
- **CampConnect:** link the household to a camp, choose exactly which calendar items the camp sees, and plan staff
  shifts around community events.
- **Plan and billing:** see the plan, switch monthly or annual, pay through secure checkout, download invoices.

### Manager (Kofi Asante)

Runs the household day to day. Same as the owner, except:

- Cannot add family members or change roles.
- Cannot see or change the plan and billing.
- Payroll is off by default. In the Asante household the owner has turned it on for Managers, so Kofi can see payroll
  and approve bonuses.

### Adult (Efua Asante)

A grown-up family member who helps with the home but does not manage staff or money.

- Can: Overview, Tasks, Checklists, Groceries (including approving requests), Meals, message staff, view Maintenance,
  use the Household Assistant, and view Properties, Family and CampConnect.
- Cannot: manage staff, Find staff, Attendance and leave, Rewards, Payroll, Budgets, or Plan and billing.

### Teen (Yaw Asante)

- Can: Overview, Tasks (create and manage), Checklists, Meals, and view Properties, Family and CampConnect.
- Cannot: Groceries, Staff, Find staff, Attendance, Payroll, Budgets, Maintenance, Rewards, the Household Assistant,
  or Plan and billing.

### Viewer (Abena Owusu)

View-only access, for example for a grandparent.

- Can view: Overview, Tasks, Properties, Family and CampConnect.
- Can use Meals: plan meals and set their own nutrition preferences.
- Cannot change anything else, and does not see Staff, Groceries, Checklists, Payroll, Budgets, Maintenance, Rewards
  or the Assistant.

### Owner on the Home plan (Petra Varga)

Petra owns a second household, Varga, on the Home plan trial. She has every owner permission, but these features need
the Family plan, so she sees an upgrade message instead:

- Payroll
- Household Assistant and AI meal ideas
- Staff documents
- A second property

Petra also shows that households are private: if she opens an Asante household link, she gets a "not found" message.

### Owner who also lives in a camp (Ama Osei)

Ama lives in Birch Hollow camp and owns her own Osei household. Use her account to show **CampConnect**: connect
the household to her camp, approve which items the camp sees (staff times only), preview what the camp sees,
disconnect, and the "Plan around events" view with community events next to staff shifts. Conversations and payroll
are never shared with the camp.

## Staff roles

Staff do not see the family's screens. They have their own **Staff workspace** at `/homeconnect/work`.

| Feature | Household staff (Lucía) | Staff for two households (Zsófia) |
| --- | :---: | :---: |
| Today: check in and out, My Checklist, today's tasks, shopping | ✅ | ✅ |
| Tasks: Today, Upcoming, Done | ✅ | ✅ |
| Schedule: agenda, week or month | ✅ | ✅ (both households together) |
| Messages with their employer | ✅ | ✅ |
| Requests: ask for leave, grocery requests | ✅ | ✅ |
| Profile: my work, working hours, recognition | ✅ | ✅ |
| Works offline: check-ins and ticks sync later | ✅ | ✅ |
| Switch between households | ❌ | ✅ (Asante and Varga) |

Staff can only message households they work for. They never see payroll, budgets, family members or other staff's
private details.

## Plans

| Feature | Home | Family | Estate |
| --- | :---: | :---: | :---: |
| Price | $19 a month | $39 a month | $79 a month |
| Properties | 1 | Up to 3 | Unlimited |
| Staff | Up to 5 | Up to 15 | Unlimited |
| Tasks, groceries, meals, staff, attendance, family roles | ✅ | ✅ | ✅ |
| Find staff and hiring | ✅ | ✅ | ✅ |
| Staff documents | ❌ | ✅ | ✅ |
| Payroll | ❌ | ✅ | ✅ |
| Household Assistant and AI meal ideas | ❌ | ✅ | ✅ |
| More than one property | ❌ | ✅ | ✅ |

Every plan has a 14-day free trial. Annual billing costs the same as 10 months.
