# Legal Suise Mobile

A React Native mobile application for Legal Suise, built with Expo. This app provides users with mobile access to legal services, dashboards, and communication tools.

## Features

### For Clients
- View case progress, matter documents, messages, tasks, dates, payments, and disputes
- Request practitioner quotations and compare responses
- Manage profile and account settings
- Use authenticated API access, show/hide password controls, and recover access with email password-reset links

### For Lawyers
- Work matters, quotations, client communications, documents, tasks, payments, and dispute activity
- Manage a virtual office, team access, and matter queues
- Edit practitioner profiles, service fees, availability, and marketplace settings (role-dependent)
- Use package-aware dashboard navigation
- Manage accounting books, invoices and supplier bills, contacts, matters, billable time, business and trust transactions, bank reconciliation, approvals, ledgers, reports, trust month-end reviews, interest/LPFF, audit exports, and team access

### For Administrators
- Manage users and practitioner verification
- Configure marketplace services and review system reports

Feature access depends on the signed-in user's role, practitioner package, and practice permissions. Financial entries and exports use the authenticated accounting API; transaction records do not initiate bank transfers or submit tax returns.

## Backend URL

In development, the app uses the Expo host's private LAN address on port `3001` when available, so a physical phone can reach a backend running on the development computer. Android emulators use `10.0.2.2`; iOS simulators and web use `127.0.0.1`. When building for production, the default backend is `https://sharuh-law-backend-cqj0.onrender.com`; a non-local `EXPO_PUBLIC_API_URL` or platform-specific `EXPO_PUBLIC_API_URL_*` value can override it.

For a physical phone, start Expo in LAN mode and ensure the backend accepts connections from the local network. If using Expo tunnel mode, set `EXPO_PUBLIC_API_URL` to a backend URL reachable from the phone.

## Tech Stack

- **Framework**: React Native with Expo
- **State Management**: Redux Toolkit
- **Navigation**: React Navigation v6
- **API Integration**: Axios
- **Persistence**: Redux Persist + AsyncStorage
- **UI Components**: Custom components with consistent theming

## Prerequisites

Before you begin, ensure you have the following installed:

- **Node.js** (v18 or higher)
- **npm** or **yarn**
