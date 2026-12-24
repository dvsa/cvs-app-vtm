---
okf:
  type: concept
description: Microsoft sign-in, where roles come from, and how routes and buttons are protected.
---

# Authentication

VTM signs users in with Microsoft Entra ID (formerly Azure AD) through MSAL (`@azure/msal-angular`).

## Sign-in

```mermaid
sequenceDiagram
    participant U as User
    participant V as VTM
    participant E as Entra ID
    U->>V: Open a page
    V->>E: MsalGuard redirects
    E->>V: Return with tokens
    V->>V: UserService reads roles
    V->>U: Show the page
```

On a successful sign-in, `src/app/services/user-service/user-service.ts`:

1. decodes the access token to get `roles` and `employeeid`
2. takes the name, email and object ID (`oid`) from the account
3. dispatches `Login`, which fills the `user` slice
4. sets the Sentry user to the object ID only

MSAL keeps its tokens in local storage and `MsalInterceptor` adds one to each backend call.

## Checking roles

| Where | How |
| --- | --- |
| Routes | `RoleGuard` waits for MSAL to finish, then compares the user's roles with the route's `data.roles` |
| Templates | `*appRoleRequired` hides an element the user cannot use |

Always do both for a new action. Hiding a button does not stop someone opening its address. Neither replaces the backend's own checks.

Each value in the `Roles` enum is a comma-separated string that starts with `CVSFullAccess`, which is how full access opens everything. See [Users and roles](/business/users-and-roles).

## Testing as a limited user

Set `RemoveAADFullAccessRole` to `true` in a local `.env` file. VTM then ignores `CVSFullAccess`, so you see the app as your other roles allow.

## Other guards

| Guard | Purpose |
| --- | --- |
| `FeatureToggleGuard` | Opens a route only when its flag is on |
| `CancelEditTechGuard`, `CancelEditTestGuard`, `cancelBatchGuard` | Clear drafts |
| `NoEditGuard` | Removes the `edit` query parameter |
| `NoQueryParamsGuard` | Turns away a route opened without its query parameters |
