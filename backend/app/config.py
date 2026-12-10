from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    db_host: str = "127.0.0.1"
    db_port: int = 3306
    db_name: str = "eventflow"
    db_user: str = "eventflow"
    db_password: SecretStr
    jwt_secret: SecretStr = Field(min_length=32)
    cookie_secure: bool = True
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: SecretStr = SecretStr("")
    smtp_from_email: str = "noreply@eventflow.local"
    smtp_use_tls: bool = True
    smtp_use_ssl: bool = False
    admin_email: str = ""
    admin_password: SecretStr = SecretStr("")
    admin_name: str = "Platform Admin"
