from __future__ import annotations

from typing import Any

import httpx

from .models import (
    ApiError,
    AuthResult,
    Column,
    FilterGroup,
    PaginatedResult,
    Project,
    Row,
    Table,
    User,
)


class DBCreateClient:
    def __init__(self, base_url: str = "http://127.0.0.1:3000", api_key: str | None = None, api_version: str | None = None):
        self.base_url = base_url.rstrip("/")
        headers = {"x-api-key": api_key} if api_key else {}
        if api_version:
            headers["X-API-Version"] = api_version
        self._client = httpx.Client(base_url=self.base_url, headers=headers)

    def _request(self, method: str, path: str, **kwargs) -> Any:
        resp = self._client.request(method, path, **kwargs)
        if resp.status_code >= 400:
            body = resp.json() if resp.content else {"error": resp.reason_phrase}
            raise ApiError(
                status=resp.status_code,
                message=body.get("error", "Unknown"),
                code=body.get("code"),
                details=body,
            )
        return resp.json()

    # Auth
    def register(self, email: str, password: str) -> AuthResult:
        data = self._request("POST", "/api/auth/register", json={"email": email, "password": password})
        return AuthResult(user=User(**data["user"]), token=data["token"], expiresAt=data["expiresAt"])

    def login(self, email: str, password: str) -> AuthResult:
        data = self._request("POST", "/api/auth/login", json={"email": email, "password": password})
        return AuthResult(user=User(**data["user"]), token=data["token"], expiresAt=data["expiresAt"])

    def me(self) -> User:
        data = self._request("GET", "/api/auth/me")
        return User(**data)

    # Projects
    def list_projects(self) -> list[Project]:
        return [Project(**p) for p in self._request("GET", "/api/projects")]

    def create_project(self, name: str) -> Project:
        return Project(**self._request("POST", "/api/projects", json={"name": name}))

    def get_project(self, project_id: str) -> Project:
        return Project(**self._request("GET", f"/api/projects/{project_id}"))

    def delete_project(self, project_id: str) -> bool:
        return self._request("DELETE", f"/api/projects/{project_id}")["ok"]

    # Tables
    def list_tables(self, project_id: str) -> list[Table]:
        return [Table(**t) for t in self._request("GET", f"/api/projects/{project_id}/tables")]

    def create_table(self, project_id: str, name: str) -> Table:
        return Table(**self._request("POST", f"/api/projects/{project_id}/tables", json={"name": name}))

    def get_table(self, project_id: str, table_id: str) -> Table:
        return Table(**self._request("GET", f"/api/projects/{project_id}/tables/{table_id}"))

    def delete_table(self, project_id: str, table_id: str) -> bool:
        return self._request("DELETE", f"/api/projects/{project_id}/tables/{table_id}")["ok"]

    # Columns
    def list_columns(self, project_id: str, table_id: str) -> list[Column]:
        return [Column(**c) for c in self._request("GET", f"/api/projects/{project_id}/tables/{table_id}/columns")]

    def create_column(self, project_id: str, table_id: str, name: str, type: str, **kwargs) -> Column:
        body = {"name": name, "type": type, **kwargs}
        return Column(**self._request("POST", f"/api/projects/{project_id}/tables/{table_id}/columns", json=body))

    # Rows
    def list_rows(self, project_id: str, table_id: str, **params) -> PaginatedResult:
        data = self._request("GET", f"/api/projects/{project_id}/tables/{table_id}/rows", params=params)
        return PaginatedResult(
            rows=[Row(**r) for r in data["rows"]],
            total=data.get("total"),
            nextCursor=data.get("nextCursor"),
        )

    def insert_row(self, project_id: str, table_id: str, data: dict[str, Any]) -> Row:
        return Row(**self._request("POST", f"/api/projects/{project_id}/tables/{table_id}/rows", json=data))

    def get_row(self, project_id: str, table_id: str, row_id: str) -> Row:
        return Row(**self._request("GET", f"/api/projects/{project_id}/tables/{table_id}/rows/{row_id}"))

    def update_row(self, project_id: str, table_id: str, row_id: str, data: dict[str, Any]) -> Row:
        return Row(**self._request("PATCH", f"/api/projects/{project_id}/tables/{table_id}/rows/{row_id}", json=data))

    def delete_row(self, project_id: str, table_id: str, row_id: str) -> bool:
        return self._request("DELETE", f"/api/projects/{project_id}/tables/{table_id}/rows/{row_id}")["ok"]

    def search_rows(self, project_id: str, table_id: str, filter: FilterGroup | None = None, **params) -> PaginatedResult:
        body = {**params}
        if filter:
            body["filter"] = {"logic": filter.logic, "conditions": [_serialize_condition(c) for c in filter.conditions]}
        data = self._request("POST", f"/api/projects/{project_id}/tables/{table_id}/rows/search", json=body)
        return PaginatedResult(
            rows=[Row(**r) for r in data["rows"]],
            total=data.get("total"),
            nextCursor=data.get("nextCursor"),
        )

    # Export
    def export_sql(self, project_id: str, **params) -> str:
        return self._client.request("GET", f"/api/projects/{project_id}/export/sql", params=params).text

    def export_json(self, project_id: str) -> Any:
        return self._request("GET", f"/api/projects/{project_id}/export/json")

    def export_csv(self, project_id: str, table_id: str, **params) -> str:
        return self._client.request("GET", f"/api/projects/{project_id}/export/csv", params={"tableId": table_id, **params}).text

    # Snapshot
    def create_snapshot(self, project_id: str) -> dict[str, Any]:
        return self._request("POST", f"/api/projects/{project_id}/snapshots")

    def restore_snapshot(self, project_id: str, snapshot_id: str) -> dict[str, Any]:
        return self._request("POST", f"/api/projects/{project_id}/snapshots/{snapshot_id}/restore")

    # Health
    def health(self) -> dict[str, Any]:
        return self._request("GET", "/health")

    # Close
    def close(self) -> None:
        self._client.close()


def _serialize_condition(c: Any) -> dict:
    if isinstance(c, FilterGroup):
        return {"logic": c.logic, "conditions": [_serialize_condition(cc) for cc in c.conditions]}
    return {"field": c.field, "op": c.op, "value": c.value}
