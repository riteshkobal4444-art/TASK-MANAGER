# Garad Foundation — Task Management Workspace

A responsive internal task management web application for Garad Foundation administrators and volunteers, built with React, TypeScript, Tailwind CSS, Lucide icons, Firebase Authentication, and Cloud Firestore.

## Features

- **Role-Based Access Control (RBAC)** enforced in both the UI and `firestore.rules`:
  - **Admin**: Full dashboard metrics, create/edit/reassign/delete tasks, view all tasks, manage volunteers (invite, edit name, activate/deactivate), view task activity history, and optional development sample data loader.
  - **Volunteer**: Personalized My Tasks view showing only tasks assigned to their verified email address, status/remark updates (locked after completion unless reopened by admin), task detail view, activity history, and profile/password settings.
- **No Public Registration**: Uninvited accounts cannot read or write workspace data.
- **Automatic Overdue & Due Soon Calculation**: Computed dynamically from deadline and status (`Completed` and `On Hold` tasks are never marked overdue).
- **Immutable Activity History**: Every task creation, reassignment, deadline change, status update, completion, and remark is recorded in `/tasks/{taskId}/activity`.
- **Responsive Design**: Slim sidebar and table layout on desktop; compact top header, stacked cards, and bottom navigation on mobile.

## Firebase Configuration

1. Firebase configuration is loaded from `firebase-applet-config.json` (explicitly targeting `firestoreDatabaseId`).
2. Required Firebase services:
   - **Cloud Firestore** (database configured via `firebase-applet-config.json`)
   - **Firebase Authentication**:
     - **Google** sign-in is enabled by default.
     - To also enable **Email/Password** login and password reset emails, open **Firebase Console → Authentication → Sign-in method** and enable **Email/Password**.
   - **Firebase Hosting** (`firebase.json` is pre-configured with SPA rewrites to `dist/`).

## First Admin Account & Volunteer Onboarding

1. **Bootstrapped Admin Accounts**: The verified emails `garadfoundation@gmail.com` and `riteshkobal4444@gmail.com` are bootstrapped as admins in `firestore.rules` and `src/types/index.ts`. Signing in with either verified Google account automatically initializes the admin profile in `/users/{uid}`.
2. **Adding Volunteers (Free Starter-Tier Invitation Links)**:
   - Sign in as Admin and open **Volunteers**.
   - Click **Add Volunteer**, enter only the volunteer's **Full Name** and **Email Address**, and click **Send Invitation** (role is automatically assigned as `volunteer`).
   - This creates a single-use invitation link valid for **7 days** (no automated email is sent, keeping the app 100% free on the Firebase Starter Tier).
   - Copy the unique link or full message, or click **Share via Gmail** / **Share via WhatsApp** to send it directly to the volunteer.
   - Use **Share Invite** / **Resend** on any pending volunteer row to view the current link or generate a fresh one (which immediately invalidates any previously shared link).
   - When the volunteer opens `/invite?id=...&token=...`, they verify their email via Google Sign-In (or Email/Password once enabled in Firebase Console) to activate their account. The token is cleared immediately upon activation so each link works only once.
   - If you ever want automated server-side email delivery in the future, upgrade to your own Firebase Blaze project and add a Cloud Function with a transactional email provider.

## Local Development

```bash
npm install
npm run dev
```

## Build & Security Rules Verification

```bash
npm run lint
npm run build
npx eslint firestore.rules
```

## Deploying to Firebase Hosting

```bash
npm install -g firebase-tools
firebase login
firebase use <your-firebase-project-id>
npm run build
firebase deploy --only firestore:rules,hosting
```

## Sample Development Data

On an empty workspace, the Admin Dashboard provides a **Load Sample Data** button (explicit admin click only; never runs automatically) that creates 4 sample volunteer invites and the 6 sample Garad Foundation tasks:

1. Website Development & Completion
2. Activity Report Preparation & Generation
3. Annual Report Preparation
4. Concept Note Development
5. CSR & Funding Opportunities Research
6. Statutory Compliance & Regulatory Requirements Completion

## Security Notes

Please review and harden `firestore.rules` before sharing the application broadly, especially if you add new collections, change the bootstrapped admin email, or enable additional authentication providers.
