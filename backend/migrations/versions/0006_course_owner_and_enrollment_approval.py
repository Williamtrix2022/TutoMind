"""Subjects have an owner teacher and a join code; enrollments need the teacher's approval.

Revision ID: 0006
Revises: 0005

Data: the teacher who was enrolled in each course becomes its owner (`teacher_id`) and leaves
`enrollments`, which from now on only holds students. Existing student enrollments are
`approved` (they already had access). Open tickets are assigned to the course's teacher. Numeric
course ids were Moodle ids: they are copied to `moodle_course_id`.
"""

import logging
import secrets

import sqlalchemy as sa
from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None

_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # frozen copy: a migration never imports app code


def _code() -> str:
    return "".join(secrets.choice(_ALPHABET) for _ in range(8))


def upgrade() -> None:
    op.add_column(
        "courses",
        sa.Column("teacher_id", sa.String(32), sa.ForeignKey("users.id", ondelete="SET NULL")),
    )
    op.add_column("courses", sa.Column("join_code", sa.String(16)))
    op.add_column("courses", sa.Column("moodle_course_id", sa.String(64)))
    op.add_column(
        "enrollments",
        sa.Column("status", sa.String(20), nullable=False, server_default="pending"),
    )
    op.add_column(
        "enrollments",
        sa.Column(
            "requested_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
    )
    op.add_column("enrollments", sa.Column("decided_at", sa.DateTime(timezone=True)))
    op.add_column(
        "support_tickets",
        sa.Column("teacher_id", sa.String(32), sa.ForeignKey("users.id", ondelete="SET NULL")),
    )
    op.add_column("support_tickets", sa.Column("resolved_at", sa.DateTime(timezone=True)))

    # One owner per subject: if a course had several enrolled teachers, say who loses access.
    bind = op.get_bind()
    for course_id, teachers in bind.execute(
        sa.text(
            "SELECT e.course_id, array_agg(e.user_id ORDER BY e.user_id) FROM enrollments e "
            "JOIN users u ON u.id = e.user_id WHERE u.role = 'teacher' "
            "GROUP BY e.course_id HAVING count(*) > 1"
        )
    ).all():
        logging.getLogger("alembic.runtime.migration").warning(
            "Course %s had several teachers %s; %s becomes the owner, the others lose access.",
            course_id,
            teachers,
            teachers[0],
        )

    op.execute(
        """
        UPDATE courses c SET teacher_id = (
            SELECT e.user_id FROM enrollments e JOIN users u ON u.id = e.user_id
            WHERE e.course_id = c.id AND u.role = 'teacher'
            ORDER BY e.user_id LIMIT 1
        )
        """
    )
    op.execute(
        "DELETE FROM enrollments e USING users u WHERE e.user_id = u.id AND u.role = 'teacher'"
    )
    op.execute("UPDATE enrollments SET status = 'approved', decided_at = now()")
    op.execute(
        "UPDATE support_tickets t SET teacher_id = c.teacher_id "
        "FROM courses c WHERE c.id = t.course_id"
    )
    op.execute("UPDATE courses SET moodle_course_id = id WHERE id ~ '^[0-9]+$'")

    used: set[str] = set()
    for (course_id,) in bind.execute(sa.text("SELECT id FROM courses")).all():
        code = _code()
        while code in used:
            code = _code()
        used.add(code)
        bind.execute(
            sa.text("UPDATE courses SET join_code = :code WHERE id = :id"),
            {"code": code, "id": course_id},
        )

    op.alter_column("courses", "join_code", nullable=False)
    op.create_unique_constraint("uq_courses_join_code", "courses", ["join_code"])
    op.create_index("ix_courses_teacher_id", "courses", ["teacher_id"])
    op.create_index("ix_support_tickets_teacher_id", "support_tickets", ["teacher_id"])
    op.create_check_constraint(
        "ck_enrollments_status", "enrollments", "status IN ('pending', 'approved', 'rejected')"
    )


def downgrade() -> None:
    # Only approved students had access before: drop the rest so a rollback grants no access.
    op.execute("DELETE FROM enrollments WHERE status <> 'approved'")
    op.execute(
        """
        INSERT INTO enrollments (course_id, user_id)
        SELECT id, teacher_id FROM courses WHERE teacher_id IS NOT NULL
        ON CONFLICT DO NOTHING
        """
    )
    op.drop_constraint("ck_enrollments_status", "enrollments", type_="check")
    op.drop_index("ix_support_tickets_teacher_id", table_name="support_tickets")
    op.drop_index("ix_courses_teacher_id", table_name="courses")
    op.drop_constraint("uq_courses_join_code", "courses", type_="unique")
    op.drop_column("support_tickets", "resolved_at")
    op.drop_column("support_tickets", "teacher_id")
    op.drop_column("enrollments", "decided_at")
    op.drop_column("enrollments", "requested_at")
    op.drop_column("enrollments", "status")
    op.drop_column("courses", "moodle_course_id")
    op.drop_column("courses", "join_code")
    op.drop_column("courses", "teacher_id")
