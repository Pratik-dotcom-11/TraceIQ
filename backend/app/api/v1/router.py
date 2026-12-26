"""Aggregate API v1 routes."""

from fastapi import APIRouter

from app.api.v1 import account, benchmarks, find, health, inspect
from app.api.v1 import open as open_route

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(health.router)
api_router.include_router(account.router)
api_router.include_router(benchmarks.router)
api_router.include_router(find.router)
api_router.include_router(inspect.router)
api_router.include_router(open_route.router)
