"""Standardized API response envelope."""

from __future__ import annotations

from typing import Any, Generic, Optional, TypeVar

from pydantic import BaseModel

T = TypeVar("T")


class PaginationMeta(BaseModel):
    page: int = 1
    limit: int = 20
    total: int = 0


class ApiResponse(BaseModel, Generic[T]):
    success: bool = True
    data: Optional[T] = None
    error: Optional[dict[str, Any]] = None
    meta: Optional[dict[str, Any]] = None


def ok(data: Any = None, meta: Optional[dict[str, Any]] = None) -> dict[str, Any]:
    """Build a uniform success envelope."""
    payload: dict[str, Any] = {"success": True, "data": data, "error": None}
    if meta is not None:
        payload["meta"] = meta
    return payload
