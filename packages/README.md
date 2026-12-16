# Packages

Shared code used by more than one app:

- `types/`: TypeScript types shared by the apps and the backend
- `api-client/`: typed client for the LetsGo API, used by the apps and the dashboard
- `ui/`: shared app components and the Solar Yellow & Slate Blue theme (light and dark)

Apps depend on these with the workspace protocol, for example `"@letsgo/types": "workspace:*"`.
