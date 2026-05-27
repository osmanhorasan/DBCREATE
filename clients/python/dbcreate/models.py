from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass
class Project:
    id: str
    name: str
    user_id: str | None
    created_at: str
    updated_at: str


@dataclass
class Table:
    id: str
    projectId: str
    name: str
    createdAt: str
    updatedAt: str


@dataclass
class Column:
    id: str
    name: str
    type: str
    nullable: bool
    isPrimary: bool
    isUnique: bool
    defaultValue: str | None
    sortOrder: int


@dataclass
class Row:
    id: str
    projectId: str
    tableId: str
    data: dict[str, Any]
    createdAt: str
    updatedAt: str


@dataclass
class PaginatedResult:
    rows: list[Row]
    total: int | None
    nextCursor: str | None


@dataclass
class FilterCondition:
    field: str
    op: str
    value: Any = None


@dataclass
class FilterGroup:
    logic: str = "and"
    conditions: list[FilterCondition | FilterGroup] = field(default_factory=list)


@dataclass
class User:
    id: str
    email: str


@dataclass
class AuthResult:
    user: User
    token: str
    expiresAt: str


class ErrorCode:
    VALIDATION = "ERR_VALIDATION"
    NOT_FOUND = "ERR_NOT_FOUND"
    CONFLICT = "ERR_CONFLICT"
    UNAUTHORIZED = "ERR_UNAUTHORIZED"
    FORBIDDEN = "ERR_FORBIDDEN"
    RATE_LIMIT = "ERR_RATE_LIMIT"
    INTERNAL = "ERR_INTERNAL"
    TOKEN_EXPIRED = "ERR_TOKEN_EXPIRED"
    UNSUPPORTED = "ERR_UNSUPPORTED"


@dataclass
class ApiError(Exception):
    status: int
    message: str
    code: str | None = None
    details: Any = None
