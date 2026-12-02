"""App settings, read from environment variables (and an optional .env file)."""

from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # "memory" needs nothing and resets on restart; "dynamodb" is the real store.
    storage: Literal["memory", "dynamodb"] = "memory"

    aws_region: str = "ap-south-2"
    tasks_table: str = "fastapi-dev-tasks"
    comments_table: str = "fastapi-dev-comments"
    # Set to e.g. http://dynamodb-local:8000 to use DynamoDB Local instead of AWS.
    dynamodb_endpoint_url: str | None = None

    log_level: str = "INFO"


@lru_cache
def get_settings() -> Settings:
    return Settings()
