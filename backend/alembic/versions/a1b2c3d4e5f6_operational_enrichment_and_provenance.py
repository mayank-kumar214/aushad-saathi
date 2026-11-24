"""operational enrichment + provenance

Operational signals move to the spec shape: a Staff roster, footfall
breakdown (OPD/IPD/deliveries), per-person attendance, oxygen/ICU beds,
and honest provenance labels on every operational + intelligence row.

Revision ID: a1b2c3d4e5f6
Revises: 350c6aa86eb2
Create Date: 2026-09-13 00:20:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "a1b2c3d4e5f6"
down_revision: str | None = "350c6aa86eb2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

PROVENANCE = sa.Enum(
    "OFFICIAL", "DERIVED", "OPERATIONAL", "SIMULATED", "REFERENCE_SEED",
    name="provenance", native_enum=False, length=24,
)


def upgrade() -> None:
    # ── 1. Staff roster (new table) ────────────────────────────────────
    op.create_table(
        "staff",
        sa.Column("facility_id", sa.BigInteger(), nullable=False),
        sa.Column("full_name", sa.String(length=120), nullable=False),
        sa.Column(
            "staff_category",
            sa.Enum("doctor", "nurse", "pharmacist", "anm", "other",
                    name="staffcategory", native_enum=False, length=20),
            nullable=False,
        ),
        sa.Column("shift", sa.String(length=16), nullable=False),
        sa.Column("active", sa.Boolean(), nullable=False),
        sa.Column("provenance", PROVENANCE, nullable=False),
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True),
                  server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True),
                  server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["facility_id"], ["facilities.id"],
                                name=op.f("fk_staff_facility_id_facilities")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_staff")),
        sa.UniqueConstraint("facility_id", "full_name", name="uq_staff_facility_name"),
    )
    op.create_index(op.f("ix_staff_facility_id"), "staff", ["facility_id"], unique=False)

    # ── 2. footfall_log → OPD/IPD/deliveries + provenance ─────────────
    op.add_column("footfall_log", sa.Column("opd_count", sa.Integer(), nullable=True))
    op.add_column("footfall_log", sa.Column("ipd_count", sa.Integer(), nullable=True))
    op.add_column("footfall_log", sa.Column("deliveries", sa.Integer(), nullable=True))
    op.add_column("footfall_log", sa.Column("provenance", PROVENANCE, nullable=True))
    # Backfill: existing patient_count rows become opd_count.
    op.execute("UPDATE footfall_log SET opd_count = patient_count, ipd_count = 0, "
               "deliveries = 0, provenance = 'OPERATIONAL'")
    op.alter_column("footfall_log", "opd_count", nullable=False)
    op.alter_column("footfall_log", "ipd_count", nullable=False)
    op.alter_column("footfall_log", "deliveries", nullable=False)
    op.alter_column("footfall_log", "provenance", nullable=False)
    op.drop_column("footfall_log", "patient_count")
    op.drop_column("footfall_log", "source")

    # ── 3. staff_attendance → per-person attendance ────────────────────
    op.drop_constraint("uq_staff_facility_cat_date", "staff_attendance", type_="unique")
    op.drop_column("staff_attendance", "staff_category")
    op.drop_column("staff_attendance", "expected_staff")
    op.drop_column("staff_attendance", "present_staff")
    op.add_column("staff_attendance", sa.Column("staff_id", sa.BigInteger(), nullable=True))
    op.add_column("staff_attendance", sa.Column("present", sa.Boolean(), nullable=True))
    op.add_column("staff_attendance", sa.Column("shift", sa.String(length=16), nullable=True))
    op.add_column("staff_attendance", sa.Column("provenance", PROVENANCE, nullable=True))
    op.execute("UPDATE staff_attendance SET present = TRUE, shift = 'MORNING', "
               "provenance = 'OPERATIONAL'")
    op.alter_column("staff_attendance", "staff_id", nullable=False)
    op.alter_column("staff_attendance", "present", nullable=False)
    op.alter_column("staff_attendance", "shift", nullable=False)
    op.alter_column("staff_attendance", "provenance", nullable=False)
    op.create_unique_constraint("uq_staff_facility_staff_date", "staff_attendance",
                                ["facility_id", "staff_id", "log_date"])
    op.create_foreign_key(op.f("fk_staff_attendance_staff_id_staff"),
                          "staff_attendance", "staff", ["staff_id"], ["id"])
    op.create_index(op.f("ix_staff_attendance_staff_id"), "staff_attendance",
                    ["staff_id"], unique=False)

    # ── 4. bed_status → oxygen/ICU + provenance ───────────────────────
    op.add_column("bed_status", sa.Column("oxygen_beds", sa.Integer(), nullable=False,
                                          server_default="0"))
    op.add_column("bed_status", sa.Column("icu_beds", sa.Integer(), nullable=False,
                                          server_default="0"))
    op.add_column("bed_status", sa.Column("provenance", PROVENANCE, nullable=False,
                                          server_default="OPERATIONAL"))
    op.alter_column("bed_status", "oxygen_beds", server_default=None)
    op.alter_column("bed_status", "icu_beds", server_default=None)
    op.alter_column("bed_status", "provenance", server_default=None)

    # ── 5. forecast_runs / forecast_predictions provenance ─────────────
    op.add_column("forecast_runs", sa.Column("provenance", PROVENANCE, nullable=False,
                                             server_default="DERIVED"))
    op.alter_column("forecast_runs", "provenance", server_default=None)

    op.add_column("forecast_predictions", sa.Column("provenance", PROVENANCE,
                                                    nullable=False,
                                                    server_default="DERIVED"))
    op.alter_column("forecast_predictions", "provenance", server_default=None)

    # ── 6. anomalies → confidence + provenance ─────────────────────────
    op.add_column("anomalies", sa.Column("confidence", sa.Float(), nullable=True))
    op.add_column("anomalies", sa.Column("provenance", PROVENANCE, nullable=False,
                                         server_default="DERIVED"))
    op.alter_column("anomalies", "provenance", server_default=None)

    # ── 7. transfer_events provenance ──────────────────────────────────
    op.add_column("transfer_events", sa.Column("provenance", sa.String(length=24),
                                               nullable=False,
                                               server_default="OPERATIONAL"))
    op.alter_column("transfer_events", "provenance", server_default=None)


def downgrade() -> None:
    op.drop_column("transfer_events", "provenance")
    op.drop_column("anomalies", "provenance")
    op.drop_column("anomalies", "confidence")
    op.drop_column("forecast_predictions", "provenance")
    op.drop_column("forecast_runs", "provenance")

    op.drop_column("bed_status", "provenance")
    op.drop_column("bed_status", "icu_beds")
    op.drop_column("bed_status", "oxygen_beds")

    op.drop_index(op.f("ix_staff_attendance_staff_id"), table_name="staff_attendance")
    op.drop_constraint("uq_staff_facility_staff_date", "staff_attendance", type_="unique")
    op.drop_constraint(op.f("fk_staff_attendance_staff_id_staff"), "staff_attendance",
                       type_="foreignkey")
    op.drop_column("staff_attendance", "provenance")
    op.drop_column("staff_attendance", "shift")
    op.drop_column("staff_attendance", "present")
    op.drop_column("staff_attendance", "staff_id")
    op.add_column("staff_attendance",
                  sa.Column("present_staff", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("staff_attendance",
                  sa.Column("expected_staff", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("staff_attendance",
                  sa.Column("staff_category", sa.Enum("doctor", "nurse", "pharmacist",
                                                      "anm", "other", name="staffcategory",
                                                      native_enum=False, length=20),
                            nullable=False, server_default="other"))
    op.create_unique_constraint("uq_staff_facility_cat_date", "staff_attendance",
                                ["facility_id", "staff_category", "log_date"])
    op.alter_column("staff_attendance", "staff_category", server_default=None)
    op.alter_column("staff_attendance", "expected_staff", server_default=None)
    op.alter_column("staff_attendance", "present_staff", server_default=None)

    op.add_column("footfall_log", sa.Column("source",
                                            sa.Enum("e-aushadhi-sync", "manual",
                                                    "operational", "voice", "demo",
                                                    name="ledgersource",
                                                    native_enum=False, length=32),
                                            nullable=False, server_default="operational"))
    op.add_column("footfall_log", sa.Column("patient_count", sa.Integer(), nullable=True))
    op.execute("UPDATE footfall_log SET patient_count = opd_count")
    op.alter_column("footfall_log", "patient_count", nullable=False)
    op.drop_column("footfall_log", "provenance")
    op.drop_column("footfall_log", "deliveries")
    op.drop_column("footfall_log", "ipd_count")
    op.drop_column("footfall_log", "opd_count")

    op.drop_index(op.f("ix_staff_facility_id"), table_name="staff")
    op.drop_table("staff")