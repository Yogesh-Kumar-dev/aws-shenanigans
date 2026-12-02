"""Storage layer. Routers depend on the `Repository` protocol, never on a backend."""

from app.config import Settings
from app.repositories.base import Repository
from app.repositories.memory import InMemoryRepository


def build_repository(settings: Settings) -> Repository:
    if settings.storage == "dynamodb":
        # Imported lazily so the memory backend doesn't need AWS credentials.
        from app.repositories.dynamodb import DynamoDBRepository

        return DynamoDBRepository.from_settings(settings)
    return InMemoryRepository()


__all__ = ["Repository", "InMemoryRepository", "build_repository"]
