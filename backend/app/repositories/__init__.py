"""Data access repositories."""

from app.repositories.base import BaseRepository
from app.repositories.health_repository import HealthRepository
from app.repositories.search_repository import SearchRepository

__all__ = ["BaseRepository", "HealthRepository", "SearchRepository"]
