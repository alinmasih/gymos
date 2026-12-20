# GymOS
## Product Requirements Document (PRD) v1.0

**Product:** GymOS  
**Product Type:** Multi-tenant Gym Management SaaS  
**Target Users:** Gym owners, managers, receptionists and fitness businesses  
**Primary Market:** India  
**Payment Gateway:** Razorpay  
**Automation Platform:** n8n  
**Document Status:** Development Source of Truth

---

# 1. Product Overview

GymOS is a multi-tenant Gym Management SaaS platform that allows multiple independent gyms to manage their daily operations through a single web application.

Each gym can register, create its own workspace, manage members, configure membership plans, track trials, collect payments, generate receipts, manage staff and view business analytics.

The platform will also provide APIs and webhook integrations so that gym owners can connect their operations with external automation tools such as n8n.

The application should be designed as a scalable SaaS product rather than a management system for only one gym.

## Core objectives

- Allow multiple gyms to register and operate independently.
- Keep every gym's business data isolated.
- Simplify member and membership management.
- Automate membership and payment-related workflows.
- Support online payments through Razorpay.
- Generate downloadable payment receipts.
- Provide useful business analytics.
- Support staff accounts with permission-based access.
- Provide APIs and webhooks for n8n integration.
- Keep the application easy to use for non-technical gym owners.

---

# 2. Product Model and Multi-Tenancy

GymOS will follow a multi-tenant SaaS architecture.

This means multiple gyms use the same application and database infrastructure, but each gym has access only to its own data.

## Example

Gym A:
- Owner A
- Members of Gym A
- Membership plans of Gym A
- Payments of Gym A
- Staff of Gym A

Gym B:
- Owner B
- Members of Gym B
- Membership plans of Gym B
- Payments of Gym B
- Staff of Gym B

Gym A must never be able to access Gym B's information.

## Tenant identification

Every gym-owned database record must be associated with a `gym_id`.

PostgreSQL Row Level Security (RLS) must enforce tenant-level data isolation.

Frontend filtering alone is not sufficient for security.

## Supported roles

1. Platform Admin
2. Gym Owner
3. Gym Manager
4. Receptionist

The permission system must support restricting individual actions based on the user's role and assigned permissions.

The architecture should also allow a user to belong to multiple gyms in the future.

---

# 3. User Authentication and Gym Onboarding

## 3.1 Public landing page

The application will have a public landing page containing:

- Product introduction
- Features
- Benefits
- Pricing information
- Sign-up button
- Login button
- Contact information

## 3.2 Authentication

Supabase Auth will handle user authentication.

Required functionality:

- User registration
- Email and password login
- Logout
- Password reset
- Email verification
- Protected application routes
- Session management

## 3.3 Gym registration

After registration, the user must create a gym workspace.

Required gym information:

- Gym name
- Owner name
- Contact email
- Phone number
- Address
- City
- State
- Country
- Currency
- Timezone
- Business hours

## 3.4 Onboarding flow

1. User opens the GymOS landing page.
2. User creates an account.
3. User verifies their email.
4. User creates a gym profile.
5. System creates the gym workspace.
6. User becomes the gym owner.
7. Owner configures business settings.
8. Owner enters the dashboard.

A user must not access gym management features before being associated with an authorized gym.

---

# 4. Dashboard

The dashboard will provide a quick overview of the gym's operations.

## 4.1 Dashboard metrics

Display:

- Total members
- Active members
- Trial members
- Expired members
- Inactive members
- Suspended members
- Today's revenue
- Monthly revenue
- Pending payments
- Upcoming membership renewals

## 4.2 Dashboard sections

### Member overview

Display the current member statistics.

### Revenue overview

Show revenue information for:

- Today
- This week
- This month
- Custom date range

### Upcoming renewals

Display members whose memberships are approaching expiration.

### Recent activity

Display recent events such as:

- New member registration
- Trial creation
- Membership activation
- Membership renewal
- Payment received
- Receipt generated

### Quick actions

Provide shortcuts for:

- Add member
- Create trial
- Create membership
- Record or initiate payment
- View members
- View reports

Dashboard figures must be calculated using gym-specific records and the gym's configured timezone.

---

# 5. Member Management

Member management is one of the primary modules of GymOS.

## 5.1 Add member

The owner or authorized staff member can register a new gym member.

### Member information

- Full name
- Phone number
- Email address
- Date of birth
- Gender
- Address
- Emergency contact
- Profile photo (optional)

### System-generated information

- Member ID
- Registration date
- Gym ID
- Created by
- Member status

## 5.2 Member status

Supported statuses:

- Active
- Trial
- Expired
- Inactive
- Suspended

Where possible, membership and trial statuses should be derived from their dates and state rather than manually assigned.

## 5.3 Member listing

The members page should provide:

- Member table
- Search by name
- Search by phone
- Search by email
- Filter by status
- Filter by registration date
- Sorting
- Pagination

## 5.4 Member profile

Each member should have a dedicated profile page.

The profile should display:

### Personal information
- Name
- Phone
- Email
- Date of birth
- Gender
- Address
- Emergency contact
- Profile photo

### Membership information
- Current membership
- Membership plan
- Start date
- Expiry date
- Membership status

### Trial information
- Trial start date
- Trial end date
- Trial status

### Payment history
- Payment amount
- Payment date
- Payment method
- Payment status
- Receipt

### Activity history

Display important events associated with the member.

## 5.5 Edit and manage members

Authorized users can:

- Edit member information
- View member details
- Deactivate members
- Suspend members
- Reactivate eligible members
- View historical memberships
- View payment history

Member records should not be permanently deleted when doing so would break financial or membership history.

## 5.6 Bulk Member Import (Excel/CSV)

Gym owners and authorized staff should be able to import existing member records using Excel or CSV files.

### Supported formats

- `.xlsx`
- `.csv`
- `.xls` if supported by the selected file parser

### Import workflow

1. Open the Members section.
2. Select Import Members.
3. Upload an Excel or CSV file.
4. System reads the file and detects available columns.
5. User maps file columns to GymOS member fields.
6. System displays a preview of the records.
7. System validates the records.
8. System identifies possible duplicates.
9. User reviews the results.
10. User confirms the import.
11. Valid records are imported.
12. System displays an import summary.

### Supported member fields

- Full name
- Phone number
- Email
- Date of birth
- Gender
- Address
- Joining date

### Column mapping

The system should automatically recognize common column names where possible.

For example:

| Uploaded column | GymOS field |
|---|---|
| Name | Full name |
| Mobile | Phone number |
| Email ID | Email |
| DOB | Date of birth |
| Sex | Gender |
| Address | Address |
| Joining Date | Joining date |

Users must be able to change the mapping before importing.

### Validation

Validate:

- Required fields
- Missing names
- Invalid phone numbers
- Invalid email addresses
- Invalid dates
- Invalid gender values
- Unsupported file formats
- Empty rows
- Duplicate records

### Duplicate detection

Duplicate checking must be scoped to the current gym.

The system should check normalized phone numbers and email addresses where available.

A duplicate should be flagged for review rather than silently creating another record.

Users should be able to review duplicate rows before confirming the import.

### Import preview

Before importing, display:

- Total rows
- Valid rows
- Invalid rows
- Possible duplicates
- Rows that will be imported

### Import results

After processing, display:

- Total records
- Successfully imported
- Skipped duplicates
- Failed records

Provide a downloadable CSV containing failed rows and their failure reasons.

### Additional requirements

- Provide downloadable Excel and CSV templates.
- Maintain import history.
- Record who performed each import.
- Prevent accidental duplicate submissions.
- Enforce gym-level authorization.
- Validate file type and size on the server.
- Support background processing for large files.
- Do not silently discard invalid rows.

Importing member information must not automatically create a paid membership or payment record.

---

# 6. Free Trial Management

GymOS must support free trials for prospective gym members.

## 6.1 Create trial

The owner or authorized staff can create a trial for a member.

Required fields:

- Member
- Trial start date
- Trial duration
- Trial end date
- Notes

## 6.2 Trial statuses

- Upcoming
- Active
- Expired
- Converted
- Cancelled

## 6.3 Trial management

Authorized users can:

- Create trials
- View trial details
- Extend a trial
- Cancel a trial
- Convert a trial into a paid membership
- View trial history

## 6.4 Trial conversion

When a trial member purchases a membership:

1. User selects a membership plan.
2. System creates a payment request.
3. Payment is verified.
4. Membership is activated.
5. Trial is marked as converted.
6. Activity history is updated.

Trial conversion must not result in duplicate or overlapping membership records unintentionally.

---

# 7. Membership Plan Management

Each gym should be able to create and manage its own membership plans.

## 7.1 Create membership plan

Fields:

- Plan name
- Description
- Duration
- Duration unit
- Price
- Currency
- Features
- Status

## 7.2 Supported durations

- Monthly
- Quarterly
- Half-yearly
- Yearly
- Custom duration

## 7.3 Plan management

Authorized users can:

- Create plans
- Edit plans
- Activate plans
- Deactivate plans
- View plans
- Assign plans to members

Existing memberships must retain their historical plan and price information even if the original plan is edited later.

## 7.4 Assign membership

When assigning a membership:

- Select member
- Select membership plan
- Set start date
- Calculate expiry date
- Calculate payable amount
- Initiate payment

## 7.5 Membership renewal

The system should support:

- Renewing expired memberships
- Renewing active memberships
- Changing plans during renewal
- Custom membership durations
- Viewing previous memberships

Membership history must be retained.

Membership activation should follow the configured payment rules. For online payments, it should occur only after verified payment success.

---

# 8. Payment Management

GymOS will integrate Razorpay for online payments.

The system should support payment collection for membership purchases and renewals.

## 8.1 Payment creation

The owner or authorized staff member should be able to:

1. Select a member.
2. Select a membership plan or enter a custom amount.
3. Review the payment details.
4. Generate a Razorpay Payment Link.
5. Save the payment record.
6. Share the payment link with the member.

## 8.2 Razorpay Payment Links

The backend will communicate with Razorpay APIs.

Razorpay credentials must remain on the server and must never be exposed in frontend code.

Each payment record should store relevant information, such as:

- Gym ID
- Member ID
- Membership ID, if applicable
- Payment amount
- Currency
- Razorpay Payment Link ID
- Payment Link URL
- Payment status
- Created date
- Payment date

## 8.3 WhatsApp payment sharing

Initially, GymOS will use WhatsApp Click-to-Chat.

The system generates a message containing the payment link.

The owner clicks the WhatsApp button and manually sends the message.

Example:

"Hello [Member Name], your membership payment is pending. Please complete your payment using this link: [Payment Link]."

Automated WhatsApp Business messaging can be added in a later phase.

## 8.4 Payment verification

Razorpay webhooks will notify GymOS about payment events.

The backend must:

1. Receive the webhook.
2. Verify its signature.
3. Validate the event.
4. Check whether it has already been processed.
5. Update the payment status.
6. Activate or renew the membership when appropriate.
7. Generate the receipt.
8. Trigger relevant automation events.

Payment processing must be idempotent so that duplicate webhook deliveries do not create duplicate memberships or receipts.

## 8.5 Payment statuses

- Pending
- Successful
- Failed
- Partially Paid
- Refunded
- Cancelled

## 8.6 Partial payments

The system should support partial payments.

The remaining balance should be tracked until the required amount has been collected.

## 8.7 Refunds

Refunds should be represented separately from the original payment.

The original payment history must remain available.

## 8.8 Gym-specific Razorpay accounts

The long-term product requirement is that each gym should receive payments into its own Razorpay account.

GymOS must not collect every gym's money into one personal account.

The Razorpay account and credential model must be designed to support this requirement.

The exact onboarding and account-connection method must be confirmed against Razorpay's supported platform or partner capabilities before production implementation.

---

# 9. Payment History and Receipts

## 9.1 Payment history

Each gym should have a payment history page.

Display:

- Member name
- Payment amount
- Payment date
- Payment method
- Payment status
- Membership
- Receipt number

Provide filtering by:

- Date
- Member
- Payment status
- Amount

## 9.2 Receipt generation

After verified payment success, GymOS should generate a receipt.

Receipt details:

- Gym name
- Gym address
- Gym contact details
- Receipt number
- Receipt date
- Member name
- Member contact information
- Membership plan
- Payment amount
- Currency
- Payment reference
- Payment status

## 9.3 Receipt functionality

Users should be able to:

- View receipts
- Download receipts as PDF
- Share receipts
- Access previous receipts

Receipts should be immutable.

Corrections and refunds should be represented through separate records rather than silently changing an issued receipt.

Receipt numbers should be unique within the appropriate gym-level numbering scheme.

---

# 10. WhatsApp Integration

WhatsApp will be used for member communication.

## Initial implementation

Use WhatsApp Click-to-Chat.

Supported actions:

- Share payment links
- Share receipts
- Send membership reminders manually
- Send trial-related messages manually

## Future implementation

Integrate WhatsApp Business Cloud API.

Potential automated messages:

- Welcome message
- Trial confirmation
- Trial expiration reminder
- Membership activation
- Membership renewal reminder
- Payment confirmation
- Receipt delivery

The integration must respect applicable messaging policies and user consent requirements.

---

# 11. Staff Management

Gym owners should be able to invite staff members.

## 11.1 Staff roles

### Owner

Full control over the gym workspace.

### Manager

Access to assigned operational and management features.

### Receptionist

Access to permitted member registration, membership and payment operations.

## 11.2 Staff functionality

- Invite staff
- Assign roles
- Manage permissions
- Deactivate staff
- Reactivate staff
- View staff list
- View staff activity

## 11.3 Permission system

Permissions should be checked on the backend.

Do not rely only on hiding frontend buttons.

Examples of permissions:

- View members
- Create members
- Edit members
- Manage trials
- Manage membership plans
- Create memberships
- Initiate payments
- View payment reports
- Manage staff
- Configure gym settings

The permission model should be extensible.

---

# 12. Reports and Analytics

GymOS should provide business reports for gym owners.

## 12.1 Member reports

- Total members
- Active members
- Expired members
- New registrations
- Trial members
- Member growth

## 12.2 Revenue reports

- Daily revenue
- Weekly revenue
- Monthly revenue
- Custom date range
- Payment status breakdown
- Refund information

## 12.3 Membership reports

- Active memberships
- Expiring memberships
- Expired memberships
- Renewals
- Plan popularity

## 12.4 Trial reports

- Total trials
- Active trials
- Expired trials
- Converted trials
- Trial conversion rate

## 12.5 Export

Users should be able to export reports as CSV.

All reports must be restricted to the current gym.

---

# 13. n8n Automation Integration

One of GymOS's important capabilities will be its integration with n8n.

The platform should expose secure webhooks and APIs so gym owners can automate their workflows.

## 13.1 Webhook events

GymOS should support events such as:

### Member events
- `member.created`
- `member.updated`

### Trial events
- `trial.created`
- `trial.expiring`
- `trial.expired`
- `trial.converted`

### Membership events
- `membership.created`
- `membership.expiring`
- `membership.expired`
- `membership.renewed`

### Payment events
- `payment.created`
- `payment.successful`
- `payment.failed`
- `payment.refunded`

### Receipt events
- `receipt.generated`

## 13.2 Webhook configuration

Each gym should be able to configure its own webhook destinations.

Webhook security should include:

- Secret-based signing
- HTTPS destinations
- Event selection
- Delivery logs
- Retry handling
- Failure tracking

Secrets must be stored securely and must not be exposed to unauthorized users.

## 13.3 n8n automation examples

### New member welcome

Trigger: `member.created`

Actions:
- Send WhatsApp welcome message.
- Notify gym owner.
- Add member to a CRM or spreadsheet.

### Trial follow-up

Trigger: `trial.expiring`

Actions:
- Send reminder.
- Notify reception staff.
- Create follow-up task.

### Membership renewal reminder

Trigger: `membership.expiring`

Actions:
- Send renewal message.
- Generate a payment link.
- Notify the gym owner.

### Payment confirmation

Trigger: `payment.successful`

Actions:
- Send payment confirmation.
- Deliver receipt.
- Update an external spreadsheet.

### Payment failure

Trigger: `payment.failed`

Actions:
- Notify the owner.
- Send payment retry instructions.

GymOS should not require n8n to function. Its core management features must work independently.

---

# 14. API Design

GymOS should follow an API-first approach.

The backend should expose documented REST APIs.

## Example endpoints

### Members

`POST /api/members`

Create a member.

`GET /api/members`

List members.

`GET /api/members/:id`

Get member details.

`PATCH /api/members/:id`

Update member information.

### Trials

`POST /api/trials`

Create a trial.

`GET /api/trials`

List trials.

### Memberships

`POST /api/memberships`

Create a membership.

`POST /api/memberships/:id/renew`

Renew a membership.

`GET /api/memberships`

List memberships.

### Payments

`POST /api/payments/create-link`

Create a Razorpay Payment Link.

`GET /api/payments`

List payments.

`POST /api/webhooks/razorpay`

Receive Razorpay webhook events.

### Receipts

`GET /api/receipts/:id`

Get receipt information.

### Imports

`POST /api/members/import`

Start a member import.

`GET /api/members/import/:id`

Get import job status and results.

`GET /api/members/import/:id/errors`

Download or retrieve import errors.

## API requirements

- Authentication
- Authorization
- Tenant isolation
- Input validation
- Consistent error responses
- Pagination
- Rate limiting
- Logging
- API documentation

OpenAPI/Swagger should be used to document the API.

---

# 15. Database Architecture

The application will use PostgreSQL through Supabase.

The database must support multiple gyms and enforce tenant isolation.

## Initial database tables

### `profiles`

Stores application user profile information.

Possible fields:

- id
- full_name
- email
- phone
- created_at
- updated_at

### `gyms`

Stores gym workspace information.

Possible fields:

- id
- name
- owner_id
- email
- phone
- address
- city
- state
- country
- currency
- timezone
- business_hours
- created_at
- updated_at

### `gym_members`

Connects users to gyms.

Possible fields:

- id
- gym_id
- user_id
- role
- status
- created_at

### `members`

Stores gym customers.

Possible fields:

- id
- gym_id
- member_code
- full_name
- phone
- email
- date_of_birth
- gender
- address
- emergency_contact
- photo_url
- joining_date
- status
- created_at
- updated_at

### `membership_plans`

Stores gym-specific plans.

Possible fields:

- id
- gym_id
- name
- description
- duration
- duration_unit
- price
- currency
- status
- created_at
- updated_at

### `memberships`

Stores assigned memberships.

Possible fields:

- id
- gym_id
- member_id
- plan_id
- plan_name_snapshot
- price_snapshot
- start_date
- end_date
- status
- created_at
- updated_at

### `trials`

Stores free trial information.

Possible fields:

- id
- gym_id
- member_id
- start_date
- end_date
- status
- notes
- created_at
- updated_at

### `payments`

Stores payment information.

Possible fields:

- id
- gym_id
- member_id
- membership_id
- amount
- currency
- payment_status
- payment_method
- razorpay_payment_link_id
- razorpay_payment_id
- created_at
- paid_at

### `receipts`

Stores receipt information.

Possible fields:

- id
- gym_id
- member_id
- payment_id
- receipt_number
- file_url
- issued_at

### `webhook_events`

Stores incoming webhook processing information.

Possible fields:

- id
- provider
- event_id
- event_type
- processing_status
- received_at
- processed_at

### `automation_webhooks`

Stores gym webhook configurations.

Possible fields:

- id
- gym_id
- endpoint_url
- secret
- subscribed_events
- is_active
- created_at

### `notifications`

Stores notification records.

Possible fields:

- id
- gym_id
- member_id
- type
- title
- message
- status
- created_at

### `audit_logs`

Stores important user actions.

Possible fields:

- id
- gym_id
- user_id
- action
- entity_type
- entity_id
- metadata
- created_at

### `gym_settings`

Stores gym-specific configuration.

Possible fields:

- id
- gym_id
- setting_key
- setting_value
- updated_at

### `staff_invitations`

Stores staff invitation information.

Possible fields:

- id
- gym_id
- email
- role
- invitation_token
- status
- expires_at
- created_at

### `member_import_jobs`

Stores member import job information.

Possible fields:

- id
- gym_id
- created_by
- original_filename
- status
- total_rows
- imported_rows
- duplicate_rows
- failed_rows
- created_at
- completed_at

### `member_import_errors`

Stores import row errors.

Possible fields:

- id
- gym_id
- import_job_id
- row_number
- original_data
- error_reason
- created_at

## Database rules

1. Every gym-owned record must include `gym_id`.
2. Foreign keys must maintain data integrity.
3. RLS must protect tenant-owned records.
4. Sensitive operations must be authorized server-side.
5. Important financial and membership history must be retained.
6. Payment webhook processing must be idempotent.
7. Database indexes should support common search and filtering operations.

---

# 16. Security Requirements

Security is a core requirement, not an optional enhancement.

## 16.1 Authentication

Use Supabase Auth rather than building a custom authentication system.

## 16.2 Authorization

Authentication and authorization are different.

A logged-in user must not automatically receive access to every gym or every operation.

Check permissions on the server.

## 16.3 Row Level Security

Use PostgreSQL RLS to enforce tenant isolation.

A gym must never be able to read or modify another gym's data.

## 16.4 Secret management

Never expose:

- Supabase service-role keys
- Razorpay secret keys
- Webhook signing secrets
- Private integration credentials

Secrets must be stored in server-side environment variables or secure storage.

## 16.5 Input validation

Validate user input using Zod or an equivalent validation layer.

Validate uploaded files on the server.

## 16.6 Rate limiting

Use rate limiting to protect sensitive endpoints.

Upstash Redis can be used for rate limiting and related infrastructure.

## 16.7 Webhook security

- Verify Razorpay webhook signatures.
- Validate webhook payloads.
- Prevent duplicate event processing.
- Protect outbound webhook secrets.
- Log webhook delivery attempts.

## 16.8 Audit logging

Record sensitive actions, including:

- Member creation
- Member updates
- Membership changes
- Payment operations
- Refund operations
- Staff permission changes
- Gym settings changes

## 16.9 Testing

Test:

- Unauthorized access
- Cross-gym data access
- Invalid permissions
- Webhook signature failures
- Duplicate webhook delivery
- Invalid file uploads
- Import validation
- Payment state transitions

---

# 17. Technology Stack

The application should use the following technology stack.

| Layer | Technology |
|---|---|
| Frontend | Next.js |
| Programming language | TypeScript |
| Styling | Tailwind CSS |
| UI components | shadcn/ui |
| Backend | Next.js server-side functionality |
| Database | PostgreSQL |
| Database platform | Supabase |
| Authentication | Supabase Auth |
| Database access | Supabase client |
| Validation | Zod |
| Payment gateway | Razorpay |
| Automation | n8n |
| Rate limiting | Upstash Redis |
| Error monitoring | Sentry |
| Unit testing | Vitest |
| Browser testing | Playwright |
| API documentation | OpenAPI / Swagger |
| Source control | Git and GitHub |
| Deployment | Vercel |

The implementation must preserve PostgreSQL RLS protections when accessing gym-owned data.

Database schema changes should be version-controlled through migrations.

---

# 18. UI/UX Requirements

GymOS should have a clean, modern SaaS interface.

## Design principles

- Simple navigation
- Responsive design
- Mobile-friendly layouts
- Consistent spacing
- Clear typography
- Accessible forms
- Useful empty states
- Clear error messages
- Loading indicators
- Confirmation dialogs for destructive actions

## Main application layout

### Sidebar

- Dashboard
- Members
- Trials
- Memberships
- Plans
- Payments
- Receipts
- Reports
- Staff
- Integrations
- Settings

### Top navigation

- Gym name
- Search
- Notifications
- User profile
- Logout

### Design objective

The interface should be easy for receptionists and gym owners who are not technically experienced.

Common tasks such as registering a member, creating a trial and collecting a payment should require as few steps as reasonably possible.

---

# 19. Deployment and Infrastructure

The application should use managed services where possible to reduce infrastructure maintenance.

## Initial deployment architecture

- Frontend and server-side application: Vercel
- Database: Supabase PostgreSQL
- Authentication: Supabase Auth
- Automation: n8n
- Rate limiting: Upstash Redis
- Monitoring: Sentry
- Source control: GitHub

## Environment configuration

Separate development and production environments.

Sensitive credentials must be configured through environment variables or secure deployment settings.

## Backups and recovery

The system must have a documented backup and recovery strategy.

The availability of automatic backups and point-in-time recovery depends on the selected service plan.

A production deployment must not assume that a free tier provides unlimited backups, uptime or capacity.

## Monitoring

Monitor:

- Application errors
- Failed API requests
- Payment webhook failures
- Failed automation deliveries
- Background import failures
- Database errors

## Cost considerations

Prefer free tiers during development and testing.

However, production costs may arise from:

- Hosting
- Database usage
- Payment processing
- Messaging
- File storage
- Monitoring
- Automation infrastructure

The architecture should avoid unnecessary paid services, but production reliability and security must not be sacrificed merely to remain free.

---

# 20. Development Roadmap

Development should happen in phases.

## Phase 1: Existing Codebase Assessment and Foundation

- Inspect the existing codebase.
- Understand its structure.
- Review dependencies.
- Identify implemented features.
- Identify incomplete or incorrect functionality.
- Configure environment variables.
- Verify application startup.
- Establish database migrations.
- Configure Supabase.
- Configure authentication.

Do not create a replacement project before inspecting the existing codebase.

## Phase 2: Multi-Tenant Foundation

- Gym registration
- Gym onboarding
- Gym profiles
- User-to-gym relationships
- Roles and permissions
- RLS policies
- Protected routes
- Tenant isolation tests

## Phase 3: Member Management

- Add members
- Edit members
- Member listing
- Search and filtering
- Member profile
- Member history
- Member status
- Excel/CSV member import
- Import preview and validation
- Import history and error reports

## Phase 4: Trials and Memberships

- Trial creation
- Trial management
- Trial expiration
- Trial conversion
- Membership plans
- Membership assignment
- Membership renewal
- Membership history

## Phase 5: Payments and Receipts

- Razorpay integration
- Payment Link creation
- Payment persistence
- Webhook verification
- Payment status management
- Partial payments
- Refund tracking
- PDF receipt generation
- Payment history

## Phase 6: Dashboard and Reports

- Dashboard metrics
- Revenue overview
- Member reports
- Membership reports
- Trial reports
- CSV exports

## Phase 7: Staff Management

- Staff invitations
- Role assignment
- Permission management
- Staff deactivation
- Audit history

## Phase 8: n8n Integration

- Webhook configuration
- Event generation
- Webhook signing
- Delivery logs
- Retry handling
- API documentation
- n8n workflow testing

## Phase 9: Testing and Security

- Unit tests
- Integration tests
- End-to-end tests
- RLS tests
- Permission tests
- Payment webhook tests
- Import tests
- Security testing
- Performance testing

## Phase 10: Deployment

- Production configuration
- Environment setup
- Database migration
- Domain configuration
- Monitoring
- Backup and recovery procedures
- Production smoke tests

---

# 21. Acceptance Criteria

GymOS v1.0 will be considered ready when the following requirements are satisfied.

## Authentication and onboarding

- Users can register and log in.
- Users can create gym workspaces.
- Owners can access their gym dashboard.
- Unauthorized users cannot access protected routes.

## Multi-tenancy

- Multiple gyms can use the same application.
- Each gym can manage its own records.
- Cross-gym data access is prevented by RLS.
- Server-side authorization is enforced.

## Member management

- Members can be created and updated.
- Members can be searched and filtered.
- Member profiles display relevant history.
- Member statuses are correctly maintained.
- Excel and CSV files can be imported.
- Import preview and validation work correctly.
- Duplicate records are identified.
- Import results and errors are available.

## Trials and memberships

- Trials can be created and managed.
- Trial expiration is handled correctly.
- Trials can be converted into memberships.
- Membership plans can be created.
- Memberships can be assigned and renewed.
- Historical membership information is retained.

## Payments

- Payment Links can be generated.
- Payment records are saved.
- Razorpay webhooks are verified.
- Duplicate webhook events do not cause duplicate processing.
- Membership activation follows verified payment status.
- Partial payments and refunds are represented correctly.

## Receipts

- Receipts are generated after verified payment.
- Receipts can be viewed and downloaded.
- Receipt numbers are unique.
- Historical receipts remain available.

## Staff

- Owners can invite staff.
- Roles and permissions are enforced.
- Unauthorized staff cannot perform restricted operations.

## Reports

- Dashboard metrics display correct gym-specific information.
- Reports can be filtered.
- Reports can be exported as CSV.

## n8n integration

- Gym owners can configure webhook endpoints.
- Events are delivered securely.
- Failed deliveries are logged.
- Retry handling is available.
- APIs are documented.

## Security

- Secrets are not exposed in the frontend.
- RLS protects gym-owned records.
- Server-side authorization is enforced.
- Payment webhooks are verified.
- Sensitive actions are logged.
- Security tests cover cross-gym access.

---

# Final Product Principle

GymOS must be developed as a real multi-tenant SaaS platform.

The system should prioritize:

1. Correct tenant isolation.
2. Secure authentication and authorization.
3. Reliable membership and payment records.
4. Accurate financial history.
5. Simple user experience.
6. Maintainable architecture.
7. API-first integrations.
8. Reliable automation events.
9. Testing and monitoring.
10. Scalability without unnecessary complexity.

The existing codebase must be inspected before implementation begins. Development should proceed incrementally, with each phase tested before moving to the next.