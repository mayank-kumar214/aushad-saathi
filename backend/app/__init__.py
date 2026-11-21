"""Aushadhi Setu backend package.

FastAPI application core: auth/RBAC, stock ledger, dashboards, and the only
writer to PostgreSQL. AI/voice engines must be called over HTTP from here, never
reached directly by the frontend.
"""