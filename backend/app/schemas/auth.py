from typing import Literal

from pydantic import BaseModel, EmailStr, Field

from app.schemas.common import Role


class User(BaseModel):
    id: str
    name: str
    email: EmailStr
    role: Role


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, json_schema_extra={"format": "password"})
    # Deprecated: the role comes from the account. Removed once the login screen stops sending it.
    role: Role | None = Field(default=None, deprecated=True)


class RegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    email: EmailStr
    password: str = Field(min_length=8, json_schema_extra={"format": "password"})
    # Without it the account is a student's; with the server's invite code, a teacher's.
    teacher_invite_code: str | None = Field(default=None, max_length=200)


class LoginResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"]
    expires_in: int
    user: User
